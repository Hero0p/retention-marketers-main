"""
Webhook schemas – intentionally thin; payloads are stored as raw JSONB.
"""

from pydantic import BaseModel


class WebhookVerifyParams(BaseModel):
    """Query parameters for Meta webhook verification GET request."""
    hub_mode: str | None = None
    hub_verify_token: str | None = None
    hub_challenge: str | None = None
