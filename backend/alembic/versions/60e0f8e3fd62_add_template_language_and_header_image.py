"""add_template_language_and_header_image

Revision ID: 60e0f8e3fd62
Revises: 001_initial
Create Date: 2026-06-13 20:04:24.593039

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '60e0f8e3fd62'
down_revision: Union[str, None] = '001_initial'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("templates", sa.Column("language_code", sa.String(length=50), nullable=False, server_default="en"))
    op.add_column("templates", sa.Column("header_image_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("templates", "header_image_url")
    op.drop_column("templates", "language_code")

