"""
FastAPI dependency-injection helpers.
"""

from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_access_token
from app.db.session import async_session_factory
from app.models.company import Company

# ── Bearer token scheme ──────────────────────────────────

bearer_scheme = HTTPBearer()

# ── Database session ─────────────────────────────────────


async def get_db() -> AsyncSession:  # type: ignore[misc]
    """Yield an async database session, closing it when done."""
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


# ── Current authenticated company ────────────────────────


async def get_current_company(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> Company:
    """Extract and validate the JWT, then return the matching Company row."""
    token = credentials.credentials
    company_id = decode_access_token(token)
    if company_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
    try:
        uid = UUID(company_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )
    result = await db.execute(select(Company).where(Company.id == uid))
    company = result.scalar_one_or_none()
    if company is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Company not found",
        )
    return company
