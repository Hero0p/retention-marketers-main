"""
Webhook service – process incoming Meta webhook events.
"""

import logging
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.phone import to_wa_id
from app.models.campaign_message import CampaignMessage
from app.models.contact import Contact
from app.models.reply import Reply
from app.models.webhook_event import WebhookEvent

logger = logging.getLogger(__name__)

# Map Meta status strings to our enum
_STATUS_MAP = {"delivered": "Delivered", "read": "Read", "failed": "Failed"}
# Only advance status forward (Sent → Delivered → Read), never backward.
_STATUS_ORDER = {"Sent": 0, "Delivered": 1, "Read": 2}


def _reply_text(msg_obj: dict) -> str:
    """Extract a human-readable body from any inbound message type."""
    mtype = msg_obj.get("type")
    if mtype == "text":
        return msg_obj.get("text", {}).get("body", "")
    if mtype == "button":
        return msg_obj.get("button", {}).get("text", "")
    if mtype == "interactive":
        inter = msg_obj.get("interactive", {})
        reply = inter.get("button_reply") or inter.get("list_reply") or {}
        return reply.get("title", "")
    if mtype == "reaction":
        emoji = msg_obj.get("reaction", {}).get("emoji")
        return f"Reacted {emoji}" if emoji else ""
    if mtype in ("image", "video", "audio", "document", "sticker", "location", "contacts"):
        caption = (msg_obj.get(mtype) or {}).get("caption") if isinstance(msg_obj.get(mtype), dict) else None
        return f"[{mtype}] {caption}" if caption else f"[{mtype}]"
    return msg_obj.get("text", {}).get("body", "")


async def _apply_status(db: AsyncSession, status_obj: dict) -> None:
    wa_msg_id = status_obj.get("id")
    mapped = _STATUS_MAP.get((status_obj.get("status") or "").lower())
    if not wa_msg_id or mapped is None:
        return

    msg = (
        await db.execute(
            select(CampaignMessage).where(CampaignMessage.whatsapp_message_id == wa_msg_id)
        )
    ).scalars().first()
    if msg is None:
        return

    if mapped == "Failed":
        msg.status = "Failed"
        errors = status_obj.get("errors") or []
        if errors:
            e = errors[0]
            detail = (e.get("error_data") or {}).get("details")
            msg.error_reason = " – ".join(
                p for p in (e.get("title") or e.get("message") or "Unknown error", detail) if p
            ) + (f" (code {e['code']})" if e.get("code") else "")
    elif msg.status != "Failed" and _STATUS_ORDER.get(mapped, 0) > _STATUS_ORDER.get(msg.status, 0):
        msg.status = mapped


async def _record_reply(db: AsyncSession, msg_obj: dict) -> None:
    from_wa = to_wa_id(msg_obj.get("from"))
    text_body = _reply_text(msg_obj).strip()
    if not from_wa or not text_body:
        return

    # Find the most recent campaign message sent to a contact with this phone.
    # Matching on the message (not just the contact) picks the right tenant
    # when several companies have the same customer.
    candidates = (
        await db.execute(
            select(CampaignMessage, Contact)
            .join(Contact, CampaignMessage.contact_id == Contact.id)
            .where(Contact.phone_number.in_([from_wa, f"+{from_wa}"]))
            .order_by(CampaignMessage.created_at.desc())
            .limit(1)
        )
    ).first()
    if candidates is None:
        logger.warning("Reply from unknown or never-messaged phone: %s", from_wa)
        return

    campaign_msg, contact = candidates
    db.add(Reply(contact_id=contact.id, campaign_id=campaign_msg.campaign_id, message=text_body))


async def process_webhook_payload(db: AsyncSession, payload: dict) -> None:
    """
    Parse a Meta Cloud API webhook payload and update the database.

    Handles:
    - Message status updates (delivered, read, failed)
    - Incoming messages (replies)
    """
    for entry in payload.get("entry", []) or []:
        for change in entry.get("changes", []) or []:
            value = change.get("value", {}) or {}

            for status_obj in value.get("statuses", []) or []:
                await _apply_status(db, status_obj)

            for msg_obj in value.get("messages", []) or []:
                await _record_reply(db, msg_obj)

    await db.flush()


async def store_raw_event(
    db: AsyncSession,
    event_type: str,
    payload: dict,
    company_id: uuid.UUID | None = None,
) -> None:
    """Persist the raw webhook payload for auditing."""
    event = WebhookEvent(
        company_id=company_id,
        event_type=event_type,
        payload=payload,
    )
    db.add(event)
    await db.flush()
