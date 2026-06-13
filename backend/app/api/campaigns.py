"""
Campaign API routes – create, start, stop, stats, messages, replies.
"""

from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_company
from app.models.company import Company
from app.schemas.auth import MessageResponse
from app.schemas.campaign import (
    CampaignCreateRequest,
    CampaignOut,
    CampaignMessageOut,
    CampaignStatsResponse,
    CampaignMessageListResponse,
)
from app.schemas.reply import ReplyOut
from app.services import campaign_service

router = APIRouter(prefix="/api/campaigns", tags=["Campaigns"])


@router.post("", response_model=CampaignOut, status_code=status.HTTP_201_CREATED)
async def create_campaign(
    data: CampaignCreateRequest,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Create a new campaign in Draft status."""
    campaign = await campaign_service.create_campaign(db, company.id, data)
    return campaign


@router.get("", response_model=list[CampaignOut])
async def list_campaigns(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """List all campaigns for the authenticated company."""
    return await campaign_service.list_campaigns(db, company.id)


@router.get("/{campaign_id}", response_model=CampaignOut)
async def get_campaign(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Get a single campaign by ID."""
    campaign = await campaign_service.get_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    return campaign


@router.post("/{campaign_id}/start", response_model=MessageResponse)
async def start_campaign(
    campaign_id: UUID,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Start sending messages for a campaign in the background."""
    campaign = await campaign_service.get_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    if campaign.status != "Draft":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Campaign cannot be started from '{campaign.status}' status",
        )
    background_tasks.add_task(
        campaign_service.start_campaign_background,
        campaign_id=campaign.id,
        company_id=company.id,
    )
    return MessageResponse(message="Campaign started")


@router.post("/{campaign_id}/stop", response_model=CampaignOut)
async def stop_campaign(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Stop a running campaign."""
    campaign = await campaign_service.stop_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    return campaign


@router.delete("/{campaign_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_campaign(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Delete a campaign."""
    deleted = await campaign_service.delete_campaign(db, company.id, campaign_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")


@router.get("/{campaign_id}/messages", response_model=CampaignMessageListResponse)
async def campaign_messages(
    campaign_id: UUID,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """List messages for a campaign with pagination."""
    # Verify campaign belongs to company
    campaign = await campaign_service.get_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")

    messages, total = await campaign_service.list_campaign_messages(db, campaign_id, page, limit)
    return CampaignMessageListResponse(
        messages=[CampaignMessageOut.model_validate(m) for m in messages],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/{campaign_id}/stats", response_model=CampaignStatsResponse)
async def campaign_stats(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Get delivery stats for a campaign."""
    campaign = await campaign_service.get_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    return await campaign_service.get_campaign_stats(db, campaign_id)


@router.get("/{campaign_id}/replies", response_model=list[ReplyOut])
async def campaign_replies(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Get all replies for a campaign."""
    campaign = await campaign_service.get_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    return await campaign_service.list_campaign_replies(db, company.id, campaign_id)
