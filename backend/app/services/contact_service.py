"""
Contact service – CSV upload, CRUD, stats.
"""

import io
import uuid

import pandas as pd
from sqlalchemy import select, func, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.phone import normalize_phone
from app.models.contact import Contact
from app.schemas.contact import ContactUploadResponse, ContactStatsResponse

# Accept common header spellings for the phone column.
_PHONE_ALIASES = ("phone_number", "phone", "mobile", "mobile_number", "whatsapp", "number")


def _clean(value) -> str | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    s = str(value).strip()
    return s or None


async def upload_contacts_csv(
    db: AsyncSession, company_id: uuid.UUID, file_bytes: bytes
) -> ContactUploadResponse:
    """
    Parse a CSV file, validate rows, skip duplicates, and bulk-insert contacts.

    Expected CSV columns: name, phone_number, email (name/email optional).
    """
    try:
        # dtype=str keeps phone numbers intact: otherwise pandas turns them into
        # floats ("916265424813.0") whenever a column contains blank cells.
        df = pd.read_csv(
            io.BytesIO(file_bytes),
            dtype=str,
            keep_default_na=False,
            skip_blank_lines=True,
            encoding="utf-8-sig",
        )
    except (pd.errors.EmptyDataError, pd.errors.ParserError, UnicodeDecodeError) as exc:
        raise ValueError(f"Could not read CSV file: {exc}") from exc

    # Normalise column names
    df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]
    phone_col = next((c for c in _PHONE_ALIASES if c in df.columns), None)
    if phone_col is None:
        raise ValueError("CSV must contain a 'phone_number' column")

    # Fetch existing phone numbers for this company
    result = await db.execute(
        select(Contact.phone_number).where(Contact.company_id == company_id)
    )
    existing_phones: set[str] = {normalize_phone(row[0]) for row in result.all()}

    new_rows: list[dict] = []
    duplicates = 0
    invalid = 0
    total_rows = 0

    for record in df.to_dict(orient="records"):
        raw_phone = _clean(record.get(phone_col))
        if raw_phone is None and not any(_clean(v) for v in record.values()):
            continue  # fully blank line
        total_rows += 1

        phone = normalize_phone(raw_phone)
        digits = phone.lstrip("+")
        if not (8 <= len(digits) <= 15):
            invalid += 1
            continue
        if phone in existing_phones:
            duplicates += 1
            continue
        existing_phones.add(phone)
        new_rows.append(
            {
                "id": uuid.uuid4(),
                "company_id": company_id,
                "name": _clean(record.get("name")),
                "phone_number": phone,
                "email": _clean(record.get("email")),
            }
        )

    if new_rows:
        await db.execute(Contact.__table__.insert(), new_rows)
        await db.flush()

    return ContactUploadResponse(
        total_rows=total_rows,
        inserted=len(new_rows),
        duplicates=duplicates,
        invalid=invalid,
    )


async def list_contacts(
    db: AsyncSession,
    company_id: uuid.UUID,
    page: int = 1,
    limit: int = 50,
    search: str | None = None,
) -> tuple[list[Contact], int]:
    """Return paginated contacts and total count, optionally filtered by search."""
    offset = (page - 1) * limit

    conditions = [Contact.company_id == company_id]
    if search and search.strip():
        term = f"%{search.strip()}%"
        conditions.append(
            or_(
                Contact.name.ilike(term),
                Contact.phone_number.ilike(term),
                Contact.email.ilike(term),
            )
        )

    count_result = await db.execute(
        select(func.count()).select_from(Contact).where(*conditions)
    )
    total = count_result.scalar() or 0

    result = await db.execute(
        select(Contact)
        .where(*conditions)
        .order_by(Contact.uploaded_at.desc(), Contact.id)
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
