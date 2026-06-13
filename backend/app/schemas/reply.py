"""
Reply schemas.
"""

from uuid import UUID
from datetime import datetime
from pydantic import BaseModel


class ReplyOut(BaseModel):
    id: UUID
    contact_id: UUID
    campaign_id: UUID
    message: str
    created_at: datetime

    model_config = {"from_attributes": True}
