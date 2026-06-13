"""
Webhook API routes – Meta verification & event receiver.
"""

# pyrefly: ignore [missing-import]
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
# pyrefly: ignore [missing-import]
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_db
from app.services import webhook_service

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


@router.post("/whatsapp", status_code=status.HTTP_200_OK)
async def receive_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Receive and process incoming webhook events from Meta.

    Events include: message status updates (delivered, read, failed) and replies.
    """
    payload = await request.json()
    
    # Print payload to terminal in a readable JSON format
    import json
    print(f"\n📥 [Webhook Received] Payload:\n{json.dumps(payload, indent=2)}\n")

    # Store raw event for auditing
    await webhook_service.store_raw_event(db, event_type="whatsapp", payload=payload)

    # Process the payload
    await webhook_service.process_webhook_payload(db, payload)

    return {"status": "ok"}
