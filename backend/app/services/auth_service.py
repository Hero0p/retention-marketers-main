"""
Authentication service – register, login, profile.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password, verify_password, create_access_token
from app.models.company import Company
from app.schemas.auth import RegisterRequest, LoginRequest


async def register_company(db: AsyncSession, data: RegisterRequest) -> None:
    """Create a new company account. Raises ValueError if email is taken."""
    existing = await db.execute(
        select(Company).where(Company.email == data.email)
    )
    if existing.scalar_one_or_none():
        raise ValueError("Email already registered")

    company = Company(
        company_name=data.company_name,
        email=data.email,
        password_hash=hash_password(data.password),
    )
    db.add(company)
    await db.flush()


async def authenticate_company(db: AsyncSession, data: LoginRequest) -> str:
    """Verify credentials and return a JWT. Raises ValueError on failure."""
    result = await db.execute(
        select(Company).where(Company.email == data.email)
    )
    company = result.scalar_one_or_none()
    if company is None or not verify_password(data.password, company.password_hash):
        raise ValueError("Invalid email or password")

    return create_access_token(subject=str(company.id))
