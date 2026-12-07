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
from app.services.campaign_service import CampaignError

router = APIRouter(prefix="/api/campaigns", tags=["Campaigns"])


async def _get_owned_campaign(db: AsyncSession, company: Company, campaign_id: UUID):
    campaign = await campaign_service.get_campaign(db, company.id, campaign_id)
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    return campaign


@router.post("", response_model=CampaignOut, status_code=status.HTTP_201_CREATED)
async def create_campaign(
    data: CampaignCreateRequest,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Create a new campaign in Draft status."""
    try:
        campaign = await campaign_service.create_campaign(db, company.id, data)
    except CampaignError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    # Commit before responding so an immediate follow-up request (e.g. start)
    # always sees the new row.
    await db.commit()
    return campaign


@router.get("", response_model=list[CampaignOut])
async def list_campaigns(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """List all campaigns for the authenticated company, with delivery stats."""
    campaigns = await campaign_service.list_campaigns(db, company.id)
    stats = await campaign_service.get_stats_for_campaigns(db, [c.id for c in campaigns])
    out = []
    for c in campaigns:
        item = CampaignOut.model_validate(c)
        item.stats = stats.get(c.id)
        out.append(item)
    return out


@router.get("/{campaign_id}", response_model=CampaignOut)
async def get_campaign(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Get a single campaign by ID."""
    return await _get_owned_campaign(db, company, campaign_id)


@router.post("/{campaign_id}/start", response_model=MessageResponse)
async def start_campaign(
    campaign_id: UUID,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Validate and start sending messages for a campaign in the background."""
    campaign = await _get_owned_campaign(db, company, campaign_id)
    try:
        campaign = await campaign_service.prepare_campaign_start(db, company, campaign)
    except CampaignError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    background_tasks.add_task(
        campaign_service.start_campaign_background,
        campaign_id=campaign.id,
        company_id=company.id,
    )
    return MessageResponse(message=f"Campaign started – sending to {campaign.total_contacts} contact(s)")


@router.post("/{campaign_id}/stop", response_model=CampaignOut)
async def stop_campaign(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Stop a running campaign."""
    try:
        campaign = await campaign_service.stop_campaign(db, company.id, campaign_id)
    except CampaignError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    if campaign is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    await db.commit()
    return campaign


@router.delete("/{campaign_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_campaign(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Delete a campaign."""
    try:
        deleted = await campaign_service.delete_campaign(db, company.id, campaign_id)
    except CampaignError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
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
    await _get_owned_campaign(db, company, campaign_id)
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
    await _get_owned_campaign(db, company, campaign_id)
    return await campaign_service.get_campaign_stats(db, campaign_id)


@router.get("/{campaign_id}/replies", response_model=list[ReplyOut])
async def campaign_replies(
    campaign_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Get all replies for a campaign."""
    await _get_owned_campaign(db, company, campaign_id)
    return await campaign_service.list_campaign_replies(db, company.id, campaign_id)
