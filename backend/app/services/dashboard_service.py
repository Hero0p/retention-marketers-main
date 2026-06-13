"""
Dashboard service – aggregate analytics queries.
"""

import uuid

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.models.campaign import Campaign
from app.models.campaign_message import CampaignMessage
from app.models.contact import Contact
from app.models.reply import Reply
from app.schemas.dashboard import (
    DashboardOverviewResponse,
    DashboardFunnelResponse,
    RecentReplyOut,
)


async def get_overview(
    db: AsyncSession, company_id: uuid.UUID
) -> DashboardOverviewResponse:
    """Return high-level counts for the dashboard overview card."""

    # Total contacts
    contacts_count = (
        await db.execute(
            select(func.count()).select_from(Contact).where(Contact.company_id == company_id)
        )
    ).scalar() or 0

    # Total campaigns
    campaigns_count = (
        await db.execute(
            select(func.count()).select_from(Campaign).where(Campaign.company_id == company_id)
        )
    ).scalar() or 0

    # Message status counts (join through campaign to filter by company)
    status_query = (
        select(CampaignMessage.status, func.count())
        .join(Campaign, CampaignMessage.campaign_id == Campaign.id)
        .where(Campaign.company_id == company_id)
        .group_by(CampaignMessage.status)
    )
    status_result = await db.execute(status_query)
    counts = {row[0]: row[1] for row in status_result.all()}

    sent = counts.get("Sent", 0)
    delivered = counts.get("Delivered", 0)
    read = counts.get("Read", 0)

    messages_sent = sent + delivered + read
    delivered_count = delivered + read
    read_count = read

    # Total replies
    replies_count = (
        await db.execute(
            select(func.count())
            .select_from(Reply)
            .join(Campaign, Reply.campaign_id == Campaign.id)
            .where(Campaign.company_id == company_id)
        )
    ).scalar() or 0

    return DashboardOverviewResponse(
        contacts=contacts_count,
        campaigns=campaigns_count,
        messages_sent=messages_sent,
        delivered=delivered_count,
        read=read_count,
        replies=replies_count,
    )


async def get_funnel(
    db: AsyncSession, company_id: uuid.UUID
) -> DashboardFunnelResponse:
    """Return the marketing funnel metrics."""

    contacts_count = (
        await db.execute(
            select(func.count()).select_from(Contact).where(Contact.company_id == company_id)
        )
    ).scalar() or 0

    # Status counts for messages belonging to this company's campaigns
    status_query = (
        select(CampaignMessage.status, func.count())
        .join(Campaign, CampaignMessage.campaign_id == Campaign.id)
        .where(Campaign.company_id == company_id)
        .group_by(CampaignMessage.status)
    )
    status_result = await db.execute(status_query)
    counts = {row[0]: row[1] for row in status_result.all()}

    sent = counts.get("Sent", 0) + counts.get("Delivered", 0) + counts.get("Read", 0)
    delivered = counts.get("Delivered", 0) + counts.get("Read", 0)
    read = counts.get("Read", 0)

    replied = (
        await db.execute(
            select(func.count())
            .select_from(Reply)
            .join(Campaign, Reply.campaign_id == Campaign.id)
            .where(Campaign.company_id == company_id)
        )
    ).scalar() or 0

    return DashboardFunnelResponse(
        contacts=contacts_count,
        sent=sent,
        delivered=delivered,
        read=read,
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
    result = await db.execute(query)
    rows = result.all()

    return [
        RecentReplyOut(
            id=reply.id,
            contact_name=contact_name,
            contact_phone=contact_phone,
            message=reply.message,
            campaign_name=campaign_name,
            created_at=reply.created_at,
        )
        for reply, contact_name, contact_phone, campaign_name in rows
    ]
