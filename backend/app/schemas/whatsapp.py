"""
WhatsApp request / response schemas.
"""

from typing import Literal

from pydantic import BaseModel, field_validator


class WhatsAppConnectRequest(BaseModel):
    phone_number_id: str
    access_token: str

    @field_validator("phone_number_id", "access_token")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be empty")
        return v


class WhatsAppStatusResponse(BaseModel):
    connected: bool
    # "company": credentials saved for this account; "env": server-wide
    # credentials from the backend environment; "none": nothing configured.
    source: Literal["company", "env", "none"] = "none"
    phone_number_id: str | None = None
    display_phone_number: str | None = None
    verified_name: str | None = None
    verified: bool | None = None
    error: str | None = None
