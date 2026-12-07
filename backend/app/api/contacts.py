"""
Contact API routes – upload CSV, CRUD, stats.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_company
from app.models.company import Company
from app.schemas.contact import (
    ContactOut,
    ContactUploadResponse,
    ContactStatsResponse,
    ContactListResponse,
)
from app.services import contact_service

router = APIRouter(prefix="/api/contacts", tags=["Contacts"])


@router.post("/upload", response_model=ContactUploadResponse)
async def upload_contacts(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Upload a CSV file of contacts. Skips duplicates by phone number."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only CSV files are accepted",
        )
    contents = await file.read()
    try:
        result = await contact_service.upload_contacts_csv(db, company.id, contents)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    return result


@router.get("/stats", response_model=ContactStatsResponse)
async def contact_stats(
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Return total contact count."""
    return await contact_service.get_contact_stats(db, company.id)


@router.get("", response_model=ContactListResponse)
async def list_contacts(
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    search: str | None = Query(None, max_length=100),
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """List contacts with pagination and optional search (name, phone, email)."""
    contacts, total = await contact_service.list_contacts(db, company.id, page, limit, search)
    return ContactListResponse(
        contacts=[ContactOut.model_validate(c) for c in contacts],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/{contact_id}", response_model=ContactOut)
async def get_contact(
    contact_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Get a single contact by ID."""
    contact = await contact_service.get_contact(db, company.id, contact_id)
    if contact is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found")
    return contact


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_contact(
    contact_id: UUID,
    db: AsyncSession = Depends(get_db),
    company: Company = Depends(get_current_company),
):
    """Delete a contact by ID."""
    deleted = await contact_service.delete_contact(db, company.id, contact_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found")
