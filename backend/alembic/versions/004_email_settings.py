"""email settings: per-company mailbox, brand kit, unsubscribe list

Revision ID: 004_email_settings
Revises: 003_email_tracking_toggle
Create Date: 2026-12-08
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "004_email_settings"
down_revision = "003_email_tracking_toggle"
branch_labels = None
depends_on = None


def _company_fk(**kw):
    return sa.Column("company_id", UUID(as_uuid=True), sa.ForeignKey("companies.id", ondelete="CASCADE"), **kw)


def upgrade() -> None:
    op.create_table(
        "email_accounts",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        _company_fk(nullable=False, unique=True),
        sa.Column("provider", sa.String(30), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("password_encrypted", sa.Text(), nullable=False),
        sa.Column("from_name", sa.String(255), nullable=True),
        sa.Column("reply_to", sa.String(255), nullable=True),
        sa.Column("smtp_host", sa.String(255), nullable=False),
        sa.Column("smtp_port", sa.Integer(), nullable=False),
        sa.Column("imap_host", sa.String(255), nullable=True),
        sa.Column("imap_port", sa.Integer(), nullable=False),
        sa.Column("track_replies", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "email_brand_kits",
        _company_fk(primary_key=True),
        sa.Column("industry", sa.String(50), nullable=True),
        sa.Column("tone", sa.String(100), nullable=True),
        sa.Column("logo_url", sa.String(1000), nullable=True),
        sa.Column("primary_color", sa.String(20), nullable=True),
        sa.Column("accent_color", sa.String(20), nullable=True),
        sa.Column("website", sa.String(500), nullable=True),
        sa.Column("instagram", sa.String(500), nullable=True),
        sa.Column("facebook", sa.String(500), nullable=True),
        sa.Column("address", sa.String(500), nullable=True),
        sa.Column("signature", sa.String(255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "email_unsubscribes",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        _company_fk(nullable=False, index=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("source", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("company_id", "email", name="uq_email_unsubscribe"),
    )


def downgrade() -> None:
    op.drop_table("email_unsubscribes")
    op.drop_table("email_brand_kits")
    op.drop_table("email_accounts")
