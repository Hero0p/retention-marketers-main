"""
WhatsApp API routes – connect credentials, check status.
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import get_db, get_current_company
from app.models.company import Company
from app.schemas.auth import MessageResponse
from app.schemas.whatsapp import WhatsAppConnectRequest, WhatsAppStatusResponse
from app.services import whatsapp_service

router = APIRouter(prefix="/api/whatsapp", tags=["WhatsApp"])


@router.post("/connect", response_model=MessageResponse)
async def connect_whatsapp(
    data: WhatsAppConnectRequest,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Verify and store WhatsApp Cloud API credentials for this company."""
    info = await whatsapp_service.get_phone_number_info(
        access_token=data.access_token,
        phone_number_id=data.phone_number_id,
    )
    if not info["ok"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not verify credentials with Meta: {info['error']}",
        )
    company.whatsapp_phone_number_id = data.phone_number_id
    company.whatsapp_access_token = data.access_token
    await db.flush()
    return MessageResponse(message="WhatsApp connected successfully")


@router.delete("/connect", response_model=MessageResponse)
async def disconnect_whatsapp(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Remove the company's stored WhatsApp credentials."""
    company.whatsapp_phone_number_id = None
    company.whatsapp_access_token = None
    await db.flush()
    return MessageResponse(message="WhatsApp disconnected")


@router.get("/status", response_model=WhatsAppStatusResponse)
async def whatsapp_status(
    verify: bool = Query(False, description="Also verify the credentials against the Meta API"),
    company: Company = Depends(get_current_company),
):
    """
    Report which WhatsApp credentials campaigns will use. Company credentials
    take precedence; the backend's environment credentials are the fallback.
    """
    if company.whatsapp_phone_number_id and company.whatsapp_access_token:
        source, token, pid = "company", company.whatsapp_access_token, company.whatsapp_phone_number_id
    elif settings.WHATSAPP_ACCESS_TOKEN and settings.WHATSAPP_PHONE_NUMBER_ID:
        source, token, pid = "env", settings.WHATSAPP_ACCESS_TOKEN, settings.WHATSAPP_PHONE_NUMBER_ID
    else:
        return WhatsAppStatusResponse(connected=False, source="none")

    resp = WhatsAppStatusResponse(connected=True, source=source, phone_number_id=pid)
    if verify:
        info = await whatsapp_service.get_phone_number_info(token, pid)
        resp.verified = info["ok"]
        if info["ok"]:
            resp.display_phone_number = info.get("display_phone_number")
            resp.verified_name = info.get("verified_name")
        else:
            resp.error = info["error"]
    return resp
