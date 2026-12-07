"""
Dashboard service – aggregate analytics queries.
"""

import uuid

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.campaign import Campaign
from app.models.campaign_message import CampaignMessage
from app.models.contact import Contact
from app.models.reply import Reply
from app.schemas.dashboard import (
    CampaignPerformanceOut,
    DashboardOverviewResponse,
    DashboardFunnelResponse,
    RecentReplyOut,
)
from app.services.campaign_service import get_stats_for_campaigns


async def _status_counts(db: AsyncSession, company_id: uuid.UUID) -> dict[str, int]:
    """Message status counts (joined through campaign to filter by company)."""
    result = await db.execute(
        select(CampaignMessage.status, func.count())
        .join(Campaign, CampaignMessage.campaign_id == Campaign.id)
        .where(Campaign.company_id == company_id)
        .group_by(CampaignMessage.status)
    )
    return {row[0]: row[1] for row in result.all()}


async def _count_contacts(db: AsyncSession, company_id: uuid.UUID) -> int:
    return (
        await db.execute(
            select(func.count()).select_from(Contact).where(Contact.company_id == company_id)
        )
    ).scalar() or 0


async def _count_replies(db: AsyncSession, company_id: uuid.UUID) -> int:
    return (
        await db.execute(
            select(func.count())
            .select_from(Reply)
            .join(Campaign, Reply.campaign_id == Campaign.id)
            .where(Campaign.company_id == company_id)
        )
    ).scalar() or 0


async def get_overview(
    db: AsyncSession, company_id: uuid.UUID
) -> DashboardOverviewResponse:
    """Return high-level counts for the dashboard overview card."""
    campaigns_count = (
        await db.execute(
            select(func.count()).select_from(Campaign).where(Campaign.company_id == company_id)
        )
    ).scalar() or 0

    counts = await _status_counts(db, company_id)
    sent = counts.get("Sent", 0)
    delivered = counts.get("Delivered", 0)
    read = counts.get("Read", 0)

    return DashboardOverviewResponse(
        contacts=await _count_contacts(db, company_id),
        campaigns=campaigns_count,
        messages_sent=sent + delivered + read,
        delivered=delivered + read,
        read=read,
        replies=await _count_replies(db, company_id),
        failed=counts.get("Failed", 0),
    )


async def _distinct_contacts_with_status(
    db: AsyncSession, company_id: uuid.UUID, statuses: tuple[str, ...]
) -> int:
    return (
        await db.execute(
            select(func.count(func.distinct(CampaignMessage.contact_id)))
            .join(Campaign, CampaignMessage.campaign_id == Campaign.id)
            .where(Campaign.company_id == company_id, CampaignMessage.status.in_(statuses))
        )
    ).scalar() or 0


async def get_funnel(
    db: AsyncSession, company_id: uuid.UUID
) -> DashboardFunnelResponse:
    """
    Return the marketing funnel in *unique contacts* per stage.

    Counting messages instead would let later stages exceed the audience as
    soon as a contact receives more than one campaign (e.g. "Sent: 283%").
    """
    replied = (
        await db.execute(
            select(func.count(func.distinct(Reply.contact_id)))
            .join(Campaign, Reply.campaign_id == Campaign.id)
            .where(Campaign.company_id == company_id)
        )
    ).scalar() or 0
    return DashboardFunnelResponse(
        contacts=await _count_contacts(db, company_id),
        sent=await _distinct_contacts_with_status(db, company_id, ("Sent", "Delivered", "Read")),
        delivered=await _distinct_contacts_with_status(db, company_id, ("Delivered", "Read")),
        read=await _distinct_contacts_with_status(db, company_id, ("Read",)),
        replied=replied,
    )


async def get_recent_replies(
    db: AsyncSession, company_id: uuid.UUID, limit: int = 20
) -> list[RecentReplyOut]:
    """Return the most recent replies with contact and campaign names."""
    query = (
        select(Reply, Contact.name, Contact.phone_number, Campaign.campaign_name)
        .join(Contact, Reply.contact_id == Contact.id)
        .join(Campaign, Reply.campaign_id == Campaign.id)
        .where(Campaign.company_id == company_id)
        .order_by(Reply.created_at.desc())
        .limit(limit)
    )
    rows = (await db.execute(query)).all()

    return [
        RecentReplyOut(
            id=reply.id,
            contact_name=contact_name,
            contact_phone=contact_phone,
            message=reply.message,
            campaign_id=reply.campaign_id,
            campaign_name=campaign_name,
            created_at=reply.created_at,
        )
        for reply, contact_name, contact_phone, campaign_name in rows
    ]


async def get_campaign_performance(
    db: AsyncSession, company_id: uuid.UUID, limit: int = 8
) -> list[CampaignPerformanceOut]:
    """Per-campaign delivery numbers for the most recent campaigns."""
    campaigns = list(
        (
            await db.execute(
                select(Campaign)
                .where(Campaign.company_id == company_id)
                .order_by(Campaign.created_at.desc())
                .limit(limit)
            )
        ).scalars().all()
    )
    stats = await get_stats_for_campaigns(db, [c.id for c in campaigns])
    return [
        CampaignPerformanceOut(
            id=c.id,
            campaign_name=c.campaign_name,
            status=c.status,
            created_at=c.created_at,
            total_contacts=c.total_contacts,
            sent=stats[c.id].sent,
            delivered=stats[c.id].delivered,
            read=stats[c.id].read,
            failed=stats[c.id].failed,
            replies=stats[c.id].replies,
        )
        for c in campaigns
    ]
