"""
Campaign request / response schemas.
"""

from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field


class CampaignCreateRequest(BaseModel):
    campaign_name: str = Field(min_length=1, max_length=255)
    template_id: UUID


class CampaignStatsResponse(BaseModel):
    sent: int
    delivered: int
    read: int
    failed: int
    # Number of contacts already attempted (sent + failed)
    processed: int = 0
    replies: int = 0


class CampaignOut(BaseModel):
    id: UUID
    company_id: UUID
    template_id: UUID | None = None
    campaign_name: str
    status: str
    total_contacts: int
    created_at: datetime
    sent_at: datetime | None = None
    stats: CampaignStatsResponse | None = None

    model_config = {"from_attributes": True}


class CampaignMessageOut(BaseModel):
    id: UUID
    campaign_id: UUID
    contact_id: UUID
    contact_name: str | None = None
    contact_phone_number: str | None = None
    whatsapp_message_id: str | None = None
    status: str
    error_reason: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class CampaignMessageListResponse(BaseModel):
    messages: list[CampaignMessageOut]
    total: int
    page: int
    limit: int
