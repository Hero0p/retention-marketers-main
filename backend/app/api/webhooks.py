"""
Webhook API routes – Meta verification & event receiver.
"""

import hashlib
import hmac
import json
import logging

# pyrefly: ignore [missing-import]
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
# pyrefly: ignore [missing-import]
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_db
from app.services import webhook_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/webhooks", tags=["Webhooks"])


@router.get("/whatsapp")
async def verify_webhook(
    hub_mode: str = Query(None, alias="hub.mode"),
    hub_verify_token: str = Query(None, alias="hub.verify_token"),
    hub_challenge: str = Query(None, alias="hub.challenge"),
):
    """
    Meta webhook verification endpoint.

    Meta sends a GET request with hub.mode, hub.verify_token, and hub.challenge.
    If the token matches, we return the challenge string.
    """
    if hub_mode == "subscribe" and hub_verify_token == settings.WHATSAPP_VERIFY_TOKEN:
        return Response(content=hub_challenge, media_type="text/plain")
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Verification failed")


def _valid_signature(body: bytes, header: str | None) -> bool:
    if not settings.WHATSAPP_APP_SECRET:
        return True  # verification disabled
    if not header or not header.startswith("sha256="):
        return False
    expected = hmac.new(settings.WHATSAPP_APP_SECRET.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header.removeprefix("sha256="))


@router.post("/whatsapp", status_code=status.HTTP_200_OK)
async def receive_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Receive and process incoming webhook events from Meta.

    Events include: message status updates (delivered, read, failed) and replies.
    """
    body = await request.body()
    if not _valid_signature(body, request.headers.get("X-Hub-Signature-256")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid signature")

    try:
        payload = json.loads(body or b"{}")
    except json.JSONDecodeError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON")
    if not isinstance(payload, dict):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid payload")

    logger.info("Webhook received: %s", json.dumps(payload)[:2000])

    # Store raw event for auditing
    await webhook_service.store_raw_event(db, event_type="whatsapp", payload=payload)

    # Process the payload. Errors are logged but we still return 200 so Meta
    # doesn't keep retrying a payload we can't handle.
    # A savepoint keeps the raw event even if processing fails half-way.
    try:
        async with db.begin_nested():
            await webhook_service.process_webhook_payload(db, payload)
    except Exception:
        logger.exception("Failed to process webhook payload")

    return {"status": "ok"}
