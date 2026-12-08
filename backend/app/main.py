"""
RetentionMarketers – FastAPI application entry point.
"""

import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api import auth, contacts, templates, campaigns, dashboard, whatsapp, webhooks
from app.email_channel import inbox as email_inbox
from app.email_channel.config import email_settings
from app.email_channel.router import router as email_router

# ── Logging ──────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
)


# ── Lifespan ─────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup / shutdown hooks."""
    logging.getLogger(__name__).info("🚀 %s starting up", settings.APP_NAME)
    # Email channel: poll the mailbox for replies in the background.
    reply_poller = None
    if email_settings.IMAP_POLL_SECONDS > 0:  # reads every connected mailbox (none = no-op)
        reply_poller = asyncio.create_task(email_inbox.poll_forever())
    yield
    if reply_poller:
        reply_poller.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await reply_poller
    logging.getLogger(__name__).info("🛑 %s shutting down", settings.APP_NAME)


# ── App ──────────────────────────────────────────────────
app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "WhatsApp Marketing Platform – Upload contacts, create campaigns, "
        "send messages, and track delivery analytics."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ── CORS ─────────────────────────────────────────────────
# Auth uses a Bearer header (not cookies), so credentials are only enabled when
# explicit origins are configured – browsers reject "*" combined with credentials.
_origins = settings.cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ──────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(contacts.router)
app.include_router(templates.router)
app.include_router(campaigns.router)
app.include_router(dashboard.router)
app.include_router(whatsapp.router)
app.include_router(webhooks.router)
app.include_router(email_router)  # email channel – see app/email_channel/README.md


# ── Health check ─────────────────────────────────────────
@app.get("/", tags=["Health"])
async def root():
    """Health-check endpoint."""
    return {"status": "ok", "app": settings.APP_NAME}
