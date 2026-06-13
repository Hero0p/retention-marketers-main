"""
Dashboard API routes – overview, funnel, recent replies.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_company
from app.models.company import Company
from app.schemas.dashboard import (
    DashboardOverviewResponse,
    DashboardFunnelResponse,
    RecentReplyOut,
)
from app.services import dashboard_service

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/overview", response_model=DashboardOverviewResponse)
async def overview(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """High-level dashboard metrics."""
    return await dashboard_service.get_overview(db, company.id)


@router.get("/funnel", response_model=DashboardFunnelResponse)
async def funnel(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Marketing funnel breakdown."""
    return await dashboard_service.get_funnel(db, company.id)


@router.get("/recent-replies", response_model=list[RecentReplyOut])
async def recent_replies(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Most recent customer replies."""
    return await dashboard_service.get_recent_replies(db, company.id)
