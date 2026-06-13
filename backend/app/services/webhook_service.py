"""
Webhook service – process incoming Meta webhook events.
"""

import logging
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.campaign_message import CampaignMessage
from app.models.contact import Contact
from app.models.reply import Reply
from app.models.webhook_event import WebhookEvent

logger = logging.getLogger(__name__)


async def process_webhook_payload(
    db: AsyncSession, payload: dict
) -> None:
    """
    Parse a Meta Cloud API webhook payload and update the database.

    Handles:
    - Message status updates (delivered, read, failed)
    - Incoming messages (replies)
    """
    entry_list = payload.get("entry", [])

    for entry in entry_list:
        changes = entry.get("changes", [])
        for change in changes:
            value = change.get("value", {})

            # ── Status updates ───────────────────────────
            statuses = value.get("statuses", [])
            for status_obj in statuses:
                wa_msg_id = status_obj.get("id")
                status = status_obj.get("status", "").lower()

                if not wa_msg_id:
                    continue

                # Map Meta status strings to our enum
                status_map = {
                    "delivered": "Delivered",
                    "read": "Read",
                    "failed": "Failed",
                }
                mapped_status = status_map.get(status)
                if mapped_status is None:
                    continue

                result = await db.execute(
                    select(CampaignMessage).where(
                        CampaignMessage.whatsapp_message_id == wa_msg_id
                    )
                )
                msg = result.scalar_one_or_none()
                if msg:
                    # Only advance status forward (Sent → Delivered → Read), never backward
                    order = {"Sent": 0, "Delivered": 1, "Read": 2, "Failed": 3}
                    if order.get(mapped_status, 0) > order.get(msg.status, 0):
                        msg.status = mapped_status

                    if mapped_status == "Failed":
                        errors = status_obj.get("errors", [])
                        if errors:
                            msg.error_reason = errors[0].get("title", "Unknown error")
                        msg.status = "Failed"

            # ── Incoming messages (replies) ───────────────
            messages = value.get("messages", [])
            for msg_obj in messages:
                from_phone = msg_obj.get("from", "")
                text_body = msg_obj.get("text", {}).get("body", "")

                if not from_phone or not text_body:
                    continue

                # Find contact by phone number (handle phone numbers with or without a leading '+')
                result = await db.execute(
                    select(Contact).where(
                        (Contact.phone_number == from_phone) |
                        (Contact.phone_number == f"+{from_phone}") |
                        (Contact.phone_number == from_phone.lstrip("+"))
                    ).limit(1)
                )
                contact = result.scalar_one_or_none()
                if contact is None:
                    logger.warning("Reply from unknown phone: %s", from_phone)
                    continue

                # Find the most recent campaign message for this contact
                result = await db.execute(
                    select(CampaignMessage)
                    .where(CampaignMessage.contact_id == contact.id)
                    .order_by(CampaignMessage.created_at.desc())
                    .limit(1)
                )
                campaign_msg = result.scalar_one_or_none()
                if campaign_msg is None:
                    continue

                reply = Reply(
                    contact_id=contact.id,
                    campaign_id=campaign_msg.campaign_id,
                    message=text_body,
                )
                db.add(reply)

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
