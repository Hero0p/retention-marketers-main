"""
Contact request / response schemas.
"""

from uuid import UUID
from datetime import datetime
from pydantic import BaseModel


class ContactOut(BaseModel):
    id: UUID
    company_id: UUID
    name: str | None = None
    phone_number: str
    email: str | None = None
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class ContactUploadResponse(BaseModel):
    total_rows: int
    inserted: int
    duplicates: int
    invalid: int = 0


class ContactStatsResponse(BaseModel):
    total_contacts: int


class ContactListResponse(BaseModel):
    contacts: list[ContactOut]
    total: int
    page: int
    limit: int
