"""whatsapp templates: values for body variables {{2}}, {{3}} …

Revision ID: 005_template_body_variables
Revises: 004_email_settings
Create Date: 2026-12-08
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "005_template_body_variables"
down_revision = "004_email_settings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("templates", sa.Column("body_variables", JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("templates", "body_variables")
