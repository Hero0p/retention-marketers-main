"""email channel: email_templates, email_campaigns, email_messages, email_replies

Revision ID: 002_email_channel
Revises: 60e0f8e3fd62
Create Date: 2026-12-08

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "002_email_channel"
down_revision: Union[str, None] = "60e0f8e3fd62"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

UUID = postgresql.UUID(as_uuid=True)
TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "email_templates",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("company_id", UUID, sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("subject", sa.String(500), nullable=False),
        sa.Column("body_html", sa.Text(), nullable=False),
        sa.Column("created_at", TS, nullable=True),
        sa.Column("updated_at", TS, nullable=True),
    )
    op.create_index("ix_email_templates_company_id", "email_templates", ["company_id"])

    op.create_table(
        "email_campaigns",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("company_id", UUID, sa.ForeignKey("companies.id", ondelete="CASCADE"), nullable=False),
        sa.Column("template_id", UUID, sa.ForeignKey("email_templates.id", ondelete="SET NULL"), nullable=True),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("status", sa.String(50), nullable=True),
        sa.Column("total_contacts", sa.Integer(), nullable=True),
        sa.Column("created_at", TS, nullable=True),
        sa.Column("sent_at", TS, nullable=True),
    )
    op.create_index("ix_email_campaigns_company_id", "email_campaigns", ["company_id"])

    op.create_table(
        "email_messages",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("campaign_id", UUID, sa.ForeignKey("email_campaigns.id", ondelete="CASCADE"), nullable=False),
        sa.Column("contact_id", UUID, sa.ForeignKey("contacts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("to_email", sa.String(255), nullable=False),
        sa.Column("message_id_header", sa.String(255), nullable=True),
        sa.Column("status", sa.String(50), nullable=True),
        sa.Column("error_reason", sa.Text(), nullable=True),
        sa.Column("sent_at", TS, nullable=True),
        sa.Column("opened_at", TS, nullable=True),
        sa.Column("clicked_at", TS, nullable=True),
        sa.Column("replied_at", TS, nullable=True),
        sa.Column("created_at", TS, nullable=True),
    )
    op.create_index("ix_email_messages_campaign_id", "email_messages", ["campaign_id"])
    op.create_index("ix_email_messages_contact_id", "email_messages", ["contact_id"])
    op.create_index("ix_email_messages_message_id_header", "email_messages", ["message_id_header"])

    op.create_table(
        "email_replies",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("campaign_id", UUID, sa.ForeignKey("email_campaigns.id", ondelete="CASCADE"), nullable=False),
        sa.Column("email_message_id", UUID, sa.ForeignKey("email_messages.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_email", sa.String(255), nullable=False),
        sa.Column("from_name", sa.String(255), nullable=True),
        sa.Column("subject", sa.String(500), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("reply_message_id", sa.String(512), nullable=False, unique=True),
        sa.Column("received_at", TS, nullable=True),
    )
    op.create_index("ix_email_replies_campaign_id", "email_replies", ["campaign_id"])
    op.create_index("ix_email_replies_email_message_id", "email_replies", ["email_message_id"])


def downgrade() -> None:
    op.drop_table("email_replies")
    op.drop_table("email_messages")
    op.drop_table("email_campaigns")
    op.drop_table("email_templates")
