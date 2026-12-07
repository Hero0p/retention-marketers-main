"""
Template request / response schemas.
"""

from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field, field_validator


class TemplateCreateRequest(BaseModel):
    template_name: str = Field(min_length=1, max_length=255)
    meta_template_name: str = Field(min_length=1, max_length=255)
    message_body: str = Field(min_length=1)
    language_code: str = "en"
    header_image_url: str | None = None

    @field_validator("template_name", "meta_template_name", "language_code")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("header_image_url")
    @classmethod
    def _blank_to_none(cls, v: str | None) -> str | None:
        # The form sends "" when the field is left empty – store NULL instead.
        if v is None or not v.strip():
            return None
        v = v.strip()
        if not v.lower().startswith(("http://", "https://")):
            raise ValueError("Header image URL must start with http:// or https://")
        return v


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
