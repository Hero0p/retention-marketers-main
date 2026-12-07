"""
Dashboard response schemas.
"""

from datetime import datetime
from uuid import UUID
from pydantic import BaseModel


class DashboardOverviewResponse(BaseModel):
    contacts: int
    campaigns: int
    messages_sent: int
    delivered: int
    read: int
    replies: int
    failed: int = 0


class DashboardFunnelResponse(BaseModel):
    contacts: int
    sent: int
    delivered: int
    read: int
    replied: int


class RecentReplyOut(BaseModel):
    id: UUID
    contact_name: str | None = None
    contact_phone: str
    message: str
    campaign_id: UUID | None = None
    campaign_name: str | None = None
    created_at: datetime


class CampaignPerformanceOut(BaseModel):
    id: UUID
    campaign_name: str
    status: str
    created_at: datetime
    total_contacts: int
    sent: int
    delivered: int
    read: int
    failed: int
    replies: int
