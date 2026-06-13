"""
Contact service – CSV upload, CRUD, stats.
"""

import io
import uuid
from typing import BinaryIO

import pandas as pd
from sqlalchemy import select, func, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.models.contact import Contact
from app.schemas.contact import ContactUploadResponse, ContactStatsResponse


async def upload_contacts_csv(
    db: AsyncSession, company_id: uuid.UUID, file_bytes: bytes
) -> ContactUploadResponse:
    """
    Parse a CSV file, validate rows, skip duplicates, and bulk-insert contacts.

    Expected CSV columns: name, phone_number, email (email is optional).
    """
    df = pd.read_csv(io.BytesIO(file_bytes))

    # Normalise column names
    df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]

    if "phone_number" not in df.columns:
        raise ValueError("CSV must contain a 'phone_number' column")

    # Drop rows without a phone number
    df = df.dropna(subset=["phone_number"])
    df["phone_number"] = df["phone_number"].astype(str).str.strip()
    total_rows = len(df)

    if total_rows == 0:
        return ContactUploadResponse(total_rows=0, inserted=0, duplicates=0)

    # Fetch existing phone numbers for this company
    result = await db.execute(
        select(Contact.phone_number).where(Contact.company_id == company_id)
    )
    existing_phones: set[str] = {row[0] for row in result.all()}

    new_rows: list[dict] = []
    duplicates = 0

    for _, row in df.iterrows():
        phone = str(row["phone_number"]).strip()
        if phone in existing_phones:
            duplicates += 1
            continue
        existing_phones.add(phone)
        new_rows.append(
            {
                "id": uuid.uuid4(),
                "company_id": company_id,
                "name": str(row.get("name", "")) if pd.notna(row.get("name")) else None,
                "phone_number": phone,
                "email": str(row.get("email", "")) if pd.notna(row.get("email")) else None,
            }
        )

    if new_rows:
        await db.execute(Contact.__table__.insert(), new_rows)
        await db.flush()

    return ContactUploadResponse(
        total_rows=total_rows,
        inserted=len(new_rows),
        duplicates=duplicates,
    )


async def list_contacts(
    db: AsyncSession, company_id: uuid.UUID, page: int = 1, limit: int = 50
) -> tuple[list[Contact], int]:
    """Return paginated contacts and total count."""
    offset = (page - 1) * limit

    count_result = await db.execute(
        select(func.count()).select_from(Contact).where(Contact.company_id == company_id)
    )
    total = count_result.scalar() or 0

    result = await db.execute(
        select(Contact)
        .where(Contact.company_id == company_id)
        .order_by(Contact.uploaded_at.desc())
        .offset(offset)
        .limit(limit)
    )
    contacts = list(result.scalars().all())

    return contacts, total


async def get_contact(
    db: AsyncSession, company_id: uuid.UUID, contact_id: uuid.UUID
) -> Contact | None:
    """Return a single contact belonging to the company."""
    result = await db.execute(
        select(Contact).where(
            and_(Contact.id == contact_id, Contact.company_id == company_id)
        )
    )
    return result.scalar_one_or_none()


async def delete_contact(
    db: AsyncSession, company_id: uuid.UUID, contact_id: uuid.UUID
) -> bool:
    """Delete a contact. Returns True if a row was removed."""
    contact = await get_contact(db, company_id, contact_id)
    if contact is None:
        return False
    await db.delete(contact)
    await db.flush()
    return True


async def get_contact_stats(
    db: AsyncSession, company_id: uuid.UUID
) -> ContactStatsResponse:
    """Return total contact count for the company."""
    result = await db.execute(
        select(func.count()).select_from(Contact).where(Contact.company_id == company_id)
    )
    return ContactStatsResponse(total_contacts=result.scalar() or 0)
