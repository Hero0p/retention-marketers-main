"""
Campaign service – create, start (background send), stop, stats.
"""

import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy import select, func, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.db.session import async_session_factory
from app.models.campaign import Campaign
from app.models.campaign_message import CampaignMessage
from app.models.contact import Contact
from app.models.company import Company
from app.models.reply import Reply
from app.schemas.campaign import (
    CampaignCreateRequest,
    CampaignStatsResponse,
)
from app.services import whatsapp_service

logger = logging.getLogger(__name__)


async def create_campaign(
    db: AsyncSession, company_id: uuid.UUID, data: CampaignCreateRequest
) -> Campaign:
    """Create a new campaign in Draft status."""
    campaign = Campaign(
        company_id=company_id,
        template_id=data.template_id,
        campaign_name=data.campaign_name,
        status="Draft",
    )
    db.add(campaign)
    await db.flush()
    await db.refresh(campaign)
    return campaign


async def list_campaigns(
    db: AsyncSession, company_id: uuid.UUID
) -> list[Campaign]:
    """Return all campaigns for a company."""
    result = await db.execute(
        select(Campaign)
        .where(Campaign.company_id == company_id)
        .order_by(Campaign.created_at.desc())
    )
    return list(result.scalars().all())


async def get_campaign(
    db: AsyncSession, company_id: uuid.UUID, campaign_id: uuid.UUID
) -> Campaign | None:
    """Return a single campaign belonging to the company."""
    result = await db.execute(
        select(Campaign).where(
            and_(Campaign.id == campaign_id, Campaign.company_id == company_id)
        )
    )
    return result.scalar_one_or_none()


async def delete_campaign(
    db: AsyncSession, company_id: uuid.UUID, campaign_id: uuid.UUID
) -> bool:
    """Delete a campaign. Returns True if a row was removed."""
    campaign = await get_campaign(db, company_id, campaign_id)
    if campaign is None:
        return False
    await db.delete(campaign)
    await db.flush()
    return True


async def stop_campaign(
    db: AsyncSession, company_id: uuid.UUID, campaign_id: uuid.UUID
) -> Campaign | None:
    """Set a running campaign to Failed (stopped)."""
    campaign = await get_campaign(db, company_id, campaign_id)
    if campaign is None:
        return None
    campaign.status = "Failed"
    await db.flush()
    await db.refresh(campaign)
    return campaign


# ── Background task: send messages ───────────────────────


async def start_campaign_background(
    campaign_id: uuid.UUID, company_id: uuid.UUID
) -> None:
    """
    Background task that:
    1. Loads all contacts for the company
    2. Sends WhatsApp template messages
    3. Creates campaign_message records
    4. Updates campaign status to Completed or Failed
    """
    async with async_session_factory() as db:
        try:
            # Load campaign + template + company
            result = await db.execute(
                select(Campaign).where(Campaign.id == campaign_id)
            )
            campaign = result.scalar_one_or_none()
            if campaign is None:
                return

            result = await db.execute(
                select(Company).where(Company.id == company_id)
            )
            company = result.scalar_one_or_none()
            if company is None:
                return

            # Get template name
            from app.models.template import Template

            tmpl_result = await db.execute(
                select(Template).where(Template.id == campaign.template_id)
            )
            template = tmpl_result.scalar_one_or_none()
            if template is None:
                campaign.status = "Failed"
                await db.commit()
                print(f"\n[CAMPAIGN FAILURE] Campaign {campaign_id}: Template not found!\n", flush=True)
                return

            # Load contacts
            contact_result = await db.execute(
                select(Contact).where(Contact.company_id == company_id)
            )
            contacts = list(contact_result.scalars().all())

            campaign.status = "Running"
            campaign.total_contacts = len(contacts)
            campaign.sent_at = datetime.now(timezone.utc)
            await db.commit()

            # Send messages
            access_token = company.whatsapp_access_token
            phone_number_id = company.whatsapp_phone_number_id

            for contact in contacts:
                try:
                    resp = await whatsapp_service.send_template_message(
                        phone_number=contact.phone_number,
                        template_name=template.meta_template_name,
                        language_code=template.language_code,
                        header_image_url=template.header_image_url,
                        access_token=access_token,
                        phone_number_id=phone_number_id,
                    )

                    wa_msg_id = None
                    status = "Failed"
                    error_reason = None

                    if "messages" in resp:
                        wa_msg_id = resp["messages"][0].get("id")
                        status = "Sent"
                    elif "error" in resp:
                        error_reason = str(resp["error"])
                        print(f"\n[CAMPAIGN MESSAGE SEND FAILURE] Contact: {contact.phone_number} | Error: {error_reason}\n", flush=True)

                    msg = CampaignMessage(
                        campaign_id=campaign_id,
                        contact_id=contact.id,
                        whatsapp_message_id=wa_msg_id,
                        status=status,
                        error_reason=error_reason,
                    )
                    db.add(msg)

                except Exception as exc:
                    logger.error("Send error for contact %s: %s", contact.id, exc)
                    print(f"\n[CAMPAIGN MESSAGE SEND EXCEPTION] Contact: {contact.phone_number} | Exception: {exc}\n", flush=True)
                    msg = CampaignMessage(
                        campaign_id=campaign_id,
                        contact_id=contact.id,
                        status="Failed",
                        error_reason=str(exc),
                    )
                    db.add(msg)

            campaign.status = "Completed"
            await db.commit()

        except Exception as exc:
            logger.exception("Campaign %s failed: %s", campaign_id, exc)
            print(f"\n[CAMPAIGN EXCEPTION FAILURE] Campaign ID: {campaign_id} | Exception: {exc}\n", flush=True)
            try:
                campaign.status = "Failed"
                await db.commit()
            except Exception:
                await db.rollback()


# ── Stats & messages ─────────────────────────────────────


async def get_campaign_stats(
    db: AsyncSession, campaign_id: uuid.UUID
) -> CampaignStatsResponse:
    """Aggregate message status counts for a campaign."""
    result = await db.execute(
        select(CampaignMessage.status, func.count())
        .where(CampaignMessage.campaign_id == campaign_id)
        .group_by(CampaignMessage.status)
    )
    counts = {row[0]: row[1] for row in result.all()}
    
    sent = counts.get("Sent", 0)
    delivered = counts.get("Delivered", 0)
    read = counts.get("Read", 0)
    failed = counts.get("Failed", 0)
    
    return CampaignStatsResponse(
        sent=sent + delivered + read,
        delivered=delivered + read,
        read=read,
        failed=failed,
    )


async def list_campaign_messages(
    db: AsyncSession,
    campaign_id: uuid.UUID,
    page: int = 1,
    limit: int = 50,
) -> tuple[list[CampaignMessage], int]:
    """Return paginated campaign messages and total count."""
    offset = (page - 1) * limit

    count_result = await db.execute(
        select(func.count())
        .select_from(CampaignMessage)
        .where(CampaignMessage.campaign_id == campaign_id)
    )
    total = count_result.scalar() or 0

    result = await db.execute(
        select(CampaignMessage)
        .options(joinedload(CampaignMessage.contact))
        .where(CampaignMessage.campaign_id == campaign_id)
        .order_by(CampaignMessage.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    messages = list(result.scalars().all())
    return messages, total


async def list_campaign_replies(
    db: AsyncSession,
    company_id: uuid.UUID,
    campaign_id: uuid.UUID,
) -> list[Reply]:
    """Return all replies for a specific campaign."""
    result = await db.execute(
        select(Reply)
        .where(Reply.campaign_id == campaign_id)
        .order_by(Reply.created_at.desc())
    )
    return list(result.scalars().all())
