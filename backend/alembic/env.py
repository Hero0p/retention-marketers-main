"""
Alembic environment configuration for async SQLAlchemy.
"""

import asyncio
from logging.config import fileConfig

# pyrefly: ignore [missing-import]
from sqlalchemy import pool
# pyrefly: ignore [missing-import]
from sqlalchemy.engine import Connection
# pyrefly: ignore [missing-import]
from sqlalchemy.ext.asyncio import async_engine_from_config

from alembic import context

# ── Alembic Config object ────────────────────────────────
config = context.config

# Interpret the config file for Python logging.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# ── Load our models so metadata is populated ─────────────
from app.db.base import Base  # noqa: E402
from app.core.config import settings  # noqa: E402

# Import all models so Base.metadata is populated
from app.models.company import Company  # noqa: F401, E402
from app.models.contact import Contact  # noqa: F401, E402
from app.models.template import Template  # noqa: F401, E402
from app.models.campaign import Campaign  # noqa: F401, E402
from app.models.campaign_message import CampaignMessage  # noqa: F401, E402
from app.models.reply import Reply  # noqa: F401, E402
from app.models.webhook_event import WebhookEvent  # noqa: F401, E402
import app.email_channel.models  # noqa: F401, E402  (email channel tables)

target_metadata = Base.metadata

# Override sqlalchemy.url from our app settings
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode (generates SQL scripts)."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Run migrations in 'online' mode with an async engine."""
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
    """Entry point for online migrations."""
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
