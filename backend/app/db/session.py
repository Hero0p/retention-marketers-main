"""
Async SQLAlchemy engine and session factory.
"""

import uuid

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker

from app.core.config import settings


def _connect_args(database_url: str) -> dict:
    """
    Supabase's pooler (Supavisor / PgBouncer in *transaction* mode, port 6543)
    does not support named prepared statements, which asyncpg uses by default.
    Without this, queries fail intermittently with
    `prepared statement "__asyncpg_stmt_x__" already exists`.
    """
    url = make_url(database_url)
    uses_pooler = url.port == 6543 or "pooler" in (url.host or "")
    if not uses_pooler:
        return {}
    return {
        "statement_cache_size": 0,
        "prepared_statement_name_func": lambda: f"__asyncpg_{uuid.uuid4()}__",
    }


def _pool_args(database_url: str) -> dict:
    # Pool sizing only applies to server databases (SQLite uses NullPool).
    if make_url(database_url).get_backend_name() == "sqlite":
        return {}
    return {"pool_size": 10, "max_overflow": 20}


engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    pool_pre_ping=True,
    connect_args=_connect_args(settings.DATABASE_URL),
    **_pool_args(settings.DATABASE_URL),
)

async_session_factory = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)
