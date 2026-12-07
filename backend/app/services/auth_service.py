"""
Authentication service – register, login, profile.
"""

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password, verify_password, create_access_token
from app.models.company import Company
from app.schemas.auth import RegisterRequest, LoginRequest


async def _find_by_email(db: AsyncSession, email: str) -> Company | None:
    # Case-insensitive: "Me@Example.com" and "me@example.com" are the same account.
    result = await db.execute(
        select(Company).where(func.lower(Company.email) == email.strip().lower())
    )
    return result.scalars().first()


async def register_company(db: AsyncSession, data: RegisterRequest) -> None:
    """Create a new company account. Raises ValueError if email is taken."""
    if await _find_by_email(db, data.email):
        raise ValueError("Email already registered")

    company = Company(
        company_name=data.company_name.strip(),
        email=data.email.strip().lower(),
        password_hash=hash_password(data.password),
    )
    db.add(company)
    await db.flush()


async def authenticate_company(db: AsyncSession, data: LoginRequest) -> str:
    """Verify credentials and return a JWT. Raises ValueError on failure."""
    company = await _find_by_email(db, data.email)
    if company is None or not verify_password(data.password, company.password_hash):
        raise ValueError("Invalid email or password")

    return create_access_token(subject=str(company.id))
