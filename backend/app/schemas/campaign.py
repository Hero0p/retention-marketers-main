"""
Campaign request / response schemas.
"""

from uuid import UUID
from datetime import datetime
from pydantic import BaseModel


class CampaignCreateRequest(BaseModel):
    campaign_name: str
    template_id: UUID


class CampaignOut(BaseModel):
    id: UUID
    company_id: UUID
    template_id: UUID | None = None
    campaign_name: str
    status: str
    total_contacts: int
    created_at: datetime
    sent_at: datetime | None = None

    model_config = {"from_attributes": True}


class CampaignMessageOut(BaseModel):
    id: UUID
    campaign_id: UUID
    contact_id: UUID
    contact_phone_number: str | None = None
    whatsapp_message_id: str | None = None
    status: str
    error_reason: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class CampaignStatsResponse(BaseModel):
    sent: int
    delivered: int
    read: int
    failed: int


class CampaignMessageListResponse(BaseModel):
    messages: list[CampaignMessageOut]
    total: int
    page: int
    limit: int
