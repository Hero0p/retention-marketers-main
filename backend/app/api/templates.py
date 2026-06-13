"""
Template API routes – CRUD.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_company
from app.models.company import Company
from app.schemas.template import TemplateCreateRequest, TemplateOut
from app.services import template_service

router = APIRouter(prefix="/api/templates", tags=["Templates"])


@router.post("", response_model=TemplateOut, status_code=status.HTTP_201_CREATED)
async def create_template(
    data: TemplateCreateRequest,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Create a new WhatsApp message template."""
    template = await template_service.create_template(db, company.id, data)
    return template


@router.get("", response_model=list[TemplateOut])
async def list_templates(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """List all templates for the authenticated company."""
    return await template_service.list_templates(db, company.id)


@router.get("/{template_id}", response_model=TemplateOut)
async def get_template(
    template_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Get a single template by ID."""
    template = await template_service.get_template(db, company.id, template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    return template


@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_template(
    template_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Delete a template by ID."""
    deleted = await template_service.delete_template(db, company.id, template_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
