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
    # One value per {{n}} in the body, in order; "{name}" inserts the contact's name.
    body_variables: list[str] | None = Field(default=None, max_length=20)

    @field_validator("body_variables")
    @classmethod
    def _clean_vars(cls, v: list[str] | None) -> list[str] | None:
        if not v:
            return None
        v = [str(x).strip() for x in v]
        if any(not x for x in v):
            raise ValueError("Every template variable needs a value")
        if any(len(x) > 500 for x in v):
            raise ValueError("Template variable values must be under 500 characters")
        return v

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
    body_variables: list[str] | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
