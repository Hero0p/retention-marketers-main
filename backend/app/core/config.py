"""
Application settings loaded from environment variables.
"""

from pathlib import Path

from pydantic_settings import BaseSettings
from pydantic import Field

# backend/.env – resolved relative to this file so the app works no matter
# which directory uvicorn / alembic is launched from.
BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"


class Settings(BaseSettings):
    """Central configuration – reads from .env automatically."""

    # ── App ──────────────────────────────────────────────
    APP_NAME: str = "RetentionMarketers"

    # Comma-separated list of allowed origins, or "*" for any origin.
    CORS_ORIGINS: str = "*"

    # ── Database ─────────────────────────────────────────
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://postgres:password@localhost:5432/postgres",
        description="Async PostgreSQL connection string",
    )

    # ── JWT ───────────────────────────────────────────────
    JWT_SECRET_KEY: str = "super-secret-key-change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours

    # ── WhatsApp Cloud API ────────────────────────────────
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_VERIFY_TOKEN: str = "my_verify_token"
    WHATSAPP_API_VERSION: str = "v21.0"
    # Optional: Meta App Secret. When set, incoming webhooks must carry a valid
    # X-Hub-Signature-256 header.
    WHATSAPP_APP_SECRET: str = ""

    model_config = {
        "env_file": str(ENV_FILE),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()] or ["*"]


settings = Settings()
