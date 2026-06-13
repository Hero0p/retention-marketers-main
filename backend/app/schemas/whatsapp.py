"""
WhatsApp request / response schemas.
"""

from pydantic import BaseModel


class WhatsAppConnectRequest(BaseModel):
    phone_number_id: str
    access_token: str


class WhatsAppStatusResponse(BaseModel):
    connected: bool
