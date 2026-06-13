"""
Template request / response schemas.
"""

from uuid import UUID
from datetime import datetime
from pydantic import BaseModel


class TemplateCreateRequest(BaseModel):
    template_name: str
    meta_template_name: str
    message_body: str
    language_code: str = "en"
    header_image_url: str | None = None


class TemplateOut(BaseModel):
    id: UUID
    company_id: UUID
    template_name: str
    meta_template_name: str
    message_body: str
    language_code: str
    header_image_url: str | None = None
    created_at: datetime


    model_config = {"from_attributes": True}
