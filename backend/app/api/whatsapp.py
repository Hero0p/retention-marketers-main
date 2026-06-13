"""
WhatsApp API routes – connect credentials, check status.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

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
    """Store WhatsApp Cloud API credentials for this company."""
    # Optionally verify credentials first
    valid = await whatsapp_service.verify_credentials(
        access_token=data.access_token,
        phone_number_id=data.phone_number_id,
    )
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid WhatsApp credentials. Could not verify with Meta API.",
        )
    company.whatsapp_phone_number_id = data.phone_number_id
    company.whatsapp_access_token = data.access_token
    await db.flush()
    return MessageResponse(message="WhatsApp connected successfully")


@router.get("/status", response_model=WhatsAppStatusResponse)
async def whatsapp_status(
    company: Company = Depends(get_current_company),
):
    """Check if WhatsApp credentials are configured."""
    connected = bool(company.whatsapp_phone_number_id and company.whatsapp_access_token)
    return WhatsAppStatusResponse(connected=connected)
