"""
Campaign service – create, start (background send), stop, stats.
"""

import logging
import uuid
from datetime import datetime, timezone

import httpx
from sqlalchemy import select, func, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.db.session import async_session_factory
from app.models.campaign import Campaign
from app.models.campaign_message import CampaignMessage
from app.models.contact import Contact
from app.models.company import Company
from app.models.reply import Reply
from app.models.template import Template
from app.schemas.campaign import (
    CampaignCreateRequest,
    CampaignStatsResponse,
)
from app.services import whatsapp_service

logger = logging.getLogger(__name__)

# Campaign statuses
DRAFT, RUNNING, COMPLETED, FAILED, STOPPED = "Draft", "Running", "Completed", "Failed", "Stopped"


class CampaignError(ValueError):
    """Raised for invalid campaign operations (mapped to HTTP 400)."""


async def create_campaign(
    db: AsyncSession, company_id: uuid.UUID, data: CampaignCreateRequest
) -> Campaign:
    """Create a new campaign in Draft status."""
    # The template must belong to the same company (prevents using another
    # tenant's template by guessing its id).
    tmpl = await db.execute(
        select(Template.id).where(
            and_(Template.id == data.template_id, Template.company_id == company_id)
        )
    )
    if tmpl.scalar_one_or_none() is None:
        raise CampaignError("Template not found")

    campaign = Campaign(
        company_id=company_id,
        template_id=data.template_id,
        campaign_name=data.campaign_name.strip(),
        status=DRAFT,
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
    if campaign.status == RUNNING:
        raise CampaignError("Stop the campaign before deleting it")
    await db.delete(campaign)
    await db.flush()
    return True


async def stop_campaign(
    db: AsyncSession, company_id: uuid.UUID, campaign_id: uuid.UUID
) -> Campaign | None:
    """Stop a running campaign. The background sender checks this flag."""
    campaign = await get_campaign(db, company_id, campaign_id)
    if campaign is None:
        return None
    if campaign.status != RUNNING:
        raise CampaignError(f"Only running campaigns can be stopped (current: {campaign.status})")
    campaign.status = STOPPED
    await db.flush()
    await db.refresh(campaign)
    return campaign


async def prepare_campaign_start(
    db: AsyncSession, company: Company, campaign: Campaign
) -> Campaign:
    """
    Validate a campaign can be sent and atomically move it to Running.

    Done synchronously in the request (before the background task is queued) so
    that the API returns a meaningful error and a double-click can't start the
    same campaign twice.
    """
    if campaign.status != DRAFT:
        raise CampaignError(f"Campaign cannot be started from '{campaign.status}' status")

    template = None
    if campaign.template_id:
        template = (
            await db.execute(select(Template).where(Template.id == campaign.template_id))
        ).scalar_one_or_none()
    if template is None:
        raise CampaignError("The campaign's template no longer exists")

    token, pid = whatsapp_service.resolve_credentials(
        company.whatsapp_access_token, company.whatsapp_phone_number_id
    )
    if not token or not pid:
        raise CampaignError("WhatsApp is not connected. Add your credentials in Settings first.")

    total = (
        await db.execute(
            select(func.count()).select_from(Contact).where(Contact.company_id == company.id)
        )
    ).scalar() or 0
    if total == 0:
        raise CampaignError("You have no contacts. Upload contacts before starting a campaign.")

    # Conditional update guards against concurrent start requests.
    result = await db.execute(
        Campaign.__table__.update()
        .where(and_(Campaign.id == campaign.id, Campaign.status == DRAFT))
        .values(status=RUNNING, total_contacts=total, sent_at=datetime.now(timezone.utc))
    )
    if result.rowcount != 1:
        raise CampaignError("Campaign is already being started")
    await db.commit()
    await db.refresh(campaign)
    return campaign


# ── Background task: send messages ───────────────────────


async def _current_status(db: AsyncSession, campaign_id: uuid.UUID) -> str | None:
    return (
        await db.execute(select(Campaign.status).where(Campaign.id == campaign_id))
    ).scalar_one_or_none()


async def start_campaign_background(
    campaign_id: uuid.UUID, company_id: uuid.UUID
) -> None:
    """
    Background task that:
    1. Loads all contacts for the company
    2. Sends WhatsApp template messages (stopping early if the campaign is stopped)
    3. Creates campaign_message records (committed one by one so progress is visible)
    4. Updates campaign status to Completed / Failed / Stopped
    """
    async with async_session_factory() as db:
        try:
            campaign = (
                await db.execute(select(Campaign).where(Campaign.id == campaign_id))
            ).scalar_one_or_none()
            company = (
                await db.execute(select(Company).where(Company.id == company_id))
            ).scalar_one_or_none()
            if campaign is None or company is None:
                logger.error("Campaign %s or company %s vanished before sending", campaign_id, company_id)
                return

            template = (
                await db.execute(select(Template).where(Template.id == campaign.template_id))
            ).scalar_one_or_none()
            if template is None:
                await _finish(db, campaign_id, FAILED)
                logger.error("Campaign %s: template not found", campaign_id)
                return

            contacts = list(
                (
                    await db.execute(
                        select(Contact)
                        .where(Contact.company_id == company_id)
                        .order_by(Contact.uploaded_at, Contact.id)
                    )
                ).scalars().all()
            )

            # Skip contacts that already have a message for this campaign
            # (defensive – e.g. if a task is ever retried).
            already = {
                row[0]
                for row in (
                    await db.execute(
                        select(CampaignMessage.contact_id).where(
                            CampaignMessage.campaign_id == campaign_id
                        )
                    )
                ).all()
            }

            n_vars = whatsapp_service.count_body_placeholders(template.message_body)
            sent_ok = failed = 0

            async with httpx.AsyncClient(timeout=30.0) as client:
                for contact in contacts:
                    if contact.id in already:
                        continue
                    if await _current_status(db, campaign_id) != RUNNING:
                        logger.info("Campaign %s stopped – halting send loop", campaign_id)
                        return

                    wa_msg_id, status, error_reason = None, FAILED, None
                    if n_vars > 1:
                        error_reason = (
                            f"Template body uses {n_vars} variables; only {{{{1}}}} "
                            "(filled with the contact name) is supported"
                        )
                    else:
                        body_params = [contact.name or "Customer"] if n_vars == 1 else None
                        resp = await whatsapp_service.send_template_message(
                            phone_number=contact.phone_number,
                            template_name=template.meta_template_name,
                            language_code=template.language_code,
                            header_image_url=template.header_image_url,
                            access_token=company.whatsapp_access_token,
                            phone_number_id=company.whatsapp_phone_number_id,
                            body_params=body_params,
                            client=client,
                        )
                        if resp.get("messages"):
                            wa_msg_id = resp["messages"][0].get("id")
                            status = "Sent"
                        else:
                            error_reason = str(resp.get("error", "Unknown error"))

                    if status == "Sent":
                        sent_ok += 1
                    else:
                        failed += 1
                        logger.warning("Campaign %s → %s failed: %s", campaign_id, contact.phone_number, error_reason)

                    db.add(
                        CampaignMessage(
                            campaign_id=campaign_id,
                            contact_id=contact.id,
                            whatsapp_message_id=wa_msg_id,
                            status=status,
                            error_reason=error_reason,
                        )
                    )
                    await db.commit()

            final = FAILED if sent_ok == 0 and failed > 0 else COMPLETED
            await _finish(db, campaign_id, final)
            logger.info("Campaign %s finished: %s (sent=%d failed=%d)", campaign_id, final, sent_ok, failed)

        except Exception:
            logger.exception("Campaign %s crashed", campaign_id)
            try:
                await db.rollback()
                await _finish(db, campaign_id, FAILED)
            except Exception:
                logger.exception("Could not mark campaign %s as failed", campaign_id)


async def _finish(db: AsyncSession, campaign_id: uuid.UUID, status: str) -> None:
    """Set the final status unless the campaign was stopped meanwhile."""
    await db.execute(
        Campaign.__table__.update()
        .where(and_(Campaign.id == campaign_id, Campaign.status == RUNNING))
        .values(status=status)
    )
    await db.commit()


# ── Stats & messages ─────────────────────────────────────


def _stats_from_counts(counts: dict[str, int]) -> CampaignStatsResponse:
    sent = counts.get("Sent", 0)
    delivered = counts.get("Delivered", 0)
    read = counts.get("Read", 0)
    failed = counts.get("Failed", 0)
    # Funnel semantics: a read message was also delivered and sent.
    return CampaignStatsResponse(
        sent=sent + delivered + read,
        delivered=delivered + read,
        read=read,
        failed=failed,
        processed=sent + delivered + read + failed,
    )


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
    stats = _stats_from_counts(counts)
    stats.replies = (
        await db.execute(
            select(func.count()).select_from(Reply).where(Reply.campaign_id == campaign_id)
        )
    ).scalar() or 0
    return stats


async def get_stats_for_campaigns(
    db: AsyncSession, campaign_ids: list[uuid.UUID]
) -> dict[uuid.UUID, CampaignStatsResponse]:
    """Stats for many campaigns in two queries (used by list views)."""
    if not campaign_ids:
        return {}
    rows = (
        await db.execute(
            select(CampaignMessage.campaign_id, CampaignMessage.status, func.count())
            .where(CampaignMessage.campaign_id.in_(campaign_ids))
            .group_by(CampaignMessage.campaign_id, CampaignMessage.status)
        )
    ).all()
    counts: dict[uuid.UUID, dict[str, int]] = {}
    for cid, status, n in rows:
        counts.setdefault(cid, {})[status] = n
    replies = dict(
        (
            await db.execute(
                select(Reply.campaign_id, func.count())
                .where(Reply.campaign_id.in_(campaign_ids))
                .group_by(Reply.campaign_id)
            )
        ).all()
    )
    out = {}
    for cid in campaign_ids:
        s = _stats_from_counts(counts.get(cid, {}))
        s.replies = replies.get(cid, 0)
        out[cid] = s
    return out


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
        .order_by(CampaignMessage.created_at.desc(), CampaignMessage.id)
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
    """Return all replies for a specific campaign of this company."""
    result = await db.execute(
        select(Reply)
        .join(Campaign, Reply.campaign_id == Campaign.id)
        .where(and_(Reply.campaign_id == campaign_id, Campaign.company_id == company_id))
        .order_by(Reply.created_at.desc())
    )
    return list(result.scalars().all())
