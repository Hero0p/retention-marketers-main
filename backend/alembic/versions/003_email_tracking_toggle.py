"""email campaigns: per-campaign open/click tracking toggle

Revision ID: 003_email_tracking_toggle
Revises: 002_email_channel
Create Date: 2026-12-08
"""

import sqlalchemy as sa
from alembic import op

revision = "003_email_tracking_toggle"
down_revision = "002_email_channel"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "email_campaigns",
        sa.Column("track_engagement", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("email_campaigns", "track_engagement")
