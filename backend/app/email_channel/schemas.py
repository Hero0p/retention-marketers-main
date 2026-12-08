"""
Request / response schemas for the email channel API.
"""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


# ── Templates ────────────────────────────────────────────


class EmailTemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    subject: str = Field(min_length=1, max_length=500)
    body_html: str = Field(min_length=1)


class EmailTemplateOut(EmailTemplateIn):
    id: UUID
    created_at: datetime
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


# ── AI assistant ─────────────────────────────────────────


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=20000)


class GenerateTemplateRequest(BaseModel):
    """The chat so far. Assistant turns carry the previous draft as JSON text."""

    messages: list[ChatTurn] = Field(min_length=1, max_length=40)
    # Optional style hints chosen in the assistant (keys of ai_templates.INDUSTRIES / GOALS).
    industry: str | None = Field(default=None, max_length=50)
    goal: str | None = Field(default=None, max_length=50)


class EmailDraft(BaseModel):
    """What the assistant returns – also the structured-output schema for Claude."""

    reply: str = Field(description="One or two friendly sentences to the marketer about this draft.")
    name: str = Field(description="Short internal template name, e.g. 'Diwali sale – 20% off'.")
    subject: str = Field(description="Email subject line, under 70 characters. May use {{name}}.")
    body_html: str = Field(description="Complete email body as HTML with inline styles only.")


# ── Deliverability (spam) check ──────────────────────────


class SpamCheckRequest(BaseModel):
    subject: str = Field(default="", max_length=500)
    body_html: str = Field(default="", max_length=200_000)


class TestSendRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=500)
    body_html: str = Field(min_length=1, max_length=200_000)
    to_email: EmailStr | None = None  # defaults to the sending address


class SpamCheckIssue(BaseModel):
    level: Literal["high", "medium", "low"]
    title: str
    fix: str


class SpamCheckResult(BaseModel):
    score: int  # 0–100, higher is better
    verdict: Literal["good", "fair", "poor"]
    issues: list[SpamCheckIssue]
    word_count: int
    link_count: int
    image_count: int


# ── Campaigns ────────────────────────────────────────────


class EmailCampaignIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    template_id: UUID
    # Open pixel + click redirects. Off by default: tracking links that point at a
    # tunnel (ngrok) are a strong spam signal, so only enable it with a real domain.
    track_engagement: bool = False


class EmailCampaignStats(BaseModel):
    sent: int = 0  # successfully handed to the mail server (incl. opened/clicked)
    opened: int = 0
    clicked: int = 0
    replied: int = 0
    failed: int = 0
    processed: int = 0  # sent + failed


class EmailCampaignOut(BaseModel):
    id: UUID
    template_id: UUID | None = None
    name: str
    status: str
    total_contacts: int
    track_engagement: bool = False
    created_at: datetime
    sent_at: datetime | None = None
    stats: EmailCampaignStats | None = None

    model_config = {"from_attributes": True}


class EmailMessageOut(BaseModel):
    id: UUID
    contact_id: UUID
    contact_name: str | None = None
    to_email: str
    status: str
    error_reason: str | None = None
    sent_at: datetime | None = None
    opened_at: datetime | None = None
    clicked_at: datetime | None = None
    replied_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class EmailReplyOut(BaseModel):
    id: UUID
    campaign_id: UUID
    from_email: str
    from_name: str | None = None
    subject: str | None = None
    body: str
    received_at: datetime

    model_config = {"from_attributes": True}


# ── Status ───────────────────────────────────────────────


class EmailStatusOut(BaseModel):
    smtp_configured: bool
    from_address: str | None = None
    imap_configured: bool
    tracking_enabled: bool
    tracking_base_url: str | None = None
    ai_configured: bool
    contacts_with_email: int  # will receive campaigns (has email, not unsubscribed)
    unsubscribed: int = 0
    account_source: Literal["company", "server"] | None = None  # where the mailbox comes from


# ── Settings ─────────────────────────────────────────────

Provider = Literal["gmail", "outlook", "zoho", "yahoo", "custom"]


class EmailAccountIn(BaseModel):
    provider: Provider = "gmail"
    email: EmailStr
    password: str | None = Field(default=None, max_length=200)  # blank on edit = keep the saved one
    from_name: str | None = Field(default=None, max_length=255)
    reply_to: EmailStr | None = None
    track_replies: bool = True
    # Only for provider "custom"
    smtp_host: str | None = Field(default=None, max_length=255)
    smtp_port: int | None = Field(default=None, ge=1, le=65535)
    imap_host: str | None = Field(default=None, max_length=255)
    imap_port: int | None = Field(default=None, ge=1, le=65535)


class EmailAccountOut(BaseModel):
    """The mailbox in use. The password is never returned."""

    connected: bool
    source: Literal["company", "server"] | None = None  # server = fallback from backend/.env
    provider: str | None = None
    email: str | None = None
    from_name: str | None = None
    reply_to: str | None = None
    smtp_host: str | None = None
    smtp_port: int | None = None
    imap_host: str | None = None
    imap_port: int | None = None
    track_replies: bool = False
    verified_at: datetime | None = None
    password_ok: bool = True  # False if the stored password can't be decrypted any more


class BrandKitIn(BaseModel):
    industry: str | None = Field(default=None, max_length=50)
    tone: str | None = Field(default=None, max_length=100)
    logo_url: str | None = Field(default=None, max_length=1000, pattern=r"^(https://\S+)?$")
    primary_color: str | None = Field(default=None, max_length=20, pattern=r"^(#[0-9a-fA-F]{6})?$")
    accent_color: str | None = Field(default=None, max_length=20, pattern=r"^(#[0-9a-fA-F]{6})?$")
    website: str | None = Field(default=None, max_length=500, pattern=r"^(https?://\S+)?$")
    instagram: str | None = Field(default=None, max_length=500)
    facebook: str | None = Field(default=None, max_length=500)
    address: str | None = Field(default=None, max_length=500)
    signature: str | None = Field(default=None, max_length=255)


class BrandKitOut(BrandKitIn):
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


class UnsubscribeIn(BaseModel):
    email: EmailStr


class UnsubscribeOut(BaseModel):
    id: UUID
    email: str
    source: str
    created_at: datetime

    model_config = {"from_attributes": True}


class EmailContactIn(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    email: EmailStr
    phone_number: str = Field(min_length=6, max_length=30)


class EmailContactOut(BaseModel):
    id: UUID
    name: str | None = None
    email: str | None = None
    phone_number: str
    created: bool  # False = an existing contact (same phone) was updated
