"""
Contact model – customer contacts uploaded by a company.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import String, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Contact(Base):
    __tablename__ = "contacts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone_number: Mapped[str] = mapped_column(String(50), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    # ── Constraints ──────────────────────────────────────
    __table_args__ = (
        UniqueConstraint("company_id", "phone_number", name="uq_company_phone"),
    )

    # ── Relationships ────────────────────────────────────
    company = relationship("Company", back_populates="contacts")
    campaign_messages = relationship("CampaignMessage", back_populates="contact", cascade="all, delete-orphan")
    replies = relationship("Reply", back_populates="contact", cascade="all, delete-orphan")
