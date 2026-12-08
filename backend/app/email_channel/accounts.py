"""
Mailboxes – which account a company sends from and reads replies from.

Each company connects its own mailbox in Email settings (stored in
email_accounts, App Password encrypted). If it hasn't, the server-wide SMTP_*
settings from backend/.env are used as a fallback, so local development keeps
working without the settings page.
"""

import base64
import hashlib
import imaplib
import smtplib
import ssl
import uuid
from dataclasses import dataclass

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings as core_settings
from app.email_channel.config import email_settings
from app.email_channel.models import EmailAccount

# Server settings per provider. "custom" takes them from the form.
PROVIDERS: dict[str, dict] = {
    "gmail": {"smtp_host": "smtp.gmail.com", "smtp_port": 587, "imap_host": "imap.gmail.com", "imap_port": 993},
    "outlook": {"smtp_host": "smtp-mail.outlook.com", "smtp_port": 587, "imap_host": "outlook.office365.com", "imap_port": 993},
    "zoho": {"smtp_host": "smtp.zoho.in", "smtp_port": 465, "imap_host": "imap.zoho.in", "imap_port": 993},
    "yahoo": {"smtp_host": "smtp.mail.yahoo.com", "smtp_port": 465, "imap_host": "imap.mail.yahoo.com", "imap_port": 993},
}


@dataclass(frozen=True)
class MailAccount:
    """Everything needed to send from / read a mailbox."""

    key: str  # "company:<id>" or "server" – identifies the mailbox for reply polling
    company_id: uuid.UUID | None  # None for the server-wide fallback
    source: str  # "company" | "server"
    email: str
    password: str
    smtp_host: str
    smtp_port: int
    imap_host: str | None
    imap_port: int
    from_name: str | None = None
    reply_to: str | None = None
    track_replies: bool = True

    @property
    def can_read_replies(self) -> bool:
        return bool(self.track_replies and self.imap_host)


# ── Encryption of stored passwords ───────────────────────


def _fernet() -> Fernet:
    # Set EMAIL_ENCRYPTION_KEY to keep stored passwords readable if JWT_SECRET_KEY is ever rotated.
    secret = email_settings.EMAIL_ENCRYPTION_KEY or core_settings.JWT_SECRET_KEY
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(f"email-account|{secret}".encode()).digest()))


def encrypt(password: str) -> str:
    return _fernet().encrypt(password.encode()).decode()


def decrypt(token: str) -> str | None:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:  # secret changed – the user has to reconnect
        return None


# ── Resolving the account ────────────────────────────────


def from_row(row: EmailAccount) -> MailAccount | None:
    password = decrypt(row.password_encrypted)
    if password is None:
        return None
    return MailAccount(
        key=f"company:{row.company_id}",
        company_id=row.company_id,
        source="company",
        email=row.email,
        password=password,
        smtp_host=row.smtp_host,
        smtp_port=row.smtp_port,
        imap_host=row.imap_host,
        imap_port=row.imap_port,
        from_name=row.from_name,
        reply_to=row.reply_to,
        track_replies=row.track_replies,
    )


def server_account() -> MailAccount | None:
    """The fallback mailbox from backend/.env, if configured."""
    s = email_settings
    if not s.smtp_configured:
        return None
    return MailAccount(
        key="server",
        company_id=None,
        source="server",
        email=s.from_address,
        password=s.SMTP_PASSWORD,
        smtp_host=s.SMTP_HOST,
        smtp_port=s.SMTP_PORT,
        imap_host=s.IMAP_HOST if s.imap_configured else None,
        imap_port=s.IMAP_PORT,
        from_name=s.EMAIL_FROM_NAME or None,
    )


async def get_row(db: AsyncSession, company_id: uuid.UUID) -> EmailAccount | None:
    return (await db.execute(select(EmailAccount).where(EmailAccount.company_id == company_id))).scalar_one_or_none()


async def account_for(db: AsyncSession, company_id: uuid.UUID) -> MailAccount | None:
    """The company's own mailbox, else the server fallback, else None."""
    row = await get_row(db, company_id)
    if row is not None:
        return from_row(row)
    return server_account()


async def reply_accounts(db: AsyncSession) -> list[MailAccount]:
    """Every mailbox the reply poller should read (each mailbox once)."""
    out: dict[str, MailAccount] = {}
    for row in (await db.execute(select(EmailAccount).where(EmailAccount.track_replies.is_(True)))).scalars():
        acc = from_row(row)
        if acc and acc.can_read_replies:
            out.setdefault(acc.email.lower(), acc)
    server = server_account()
    if server and server.can_read_replies:
        out.setdefault(server.email.lower(), server)
    return list(out.values())


# ── Connection test (blocking – call via asyncio.to_thread) ──


def open_smtp(acc: MailAccount, timeout: int = 30) -> smtplib.SMTP:
    ctx = ssl.create_default_context()
    if acc.smtp_port == 465:
        smtp: smtplib.SMTP = smtplib.SMTP_SSL(acc.smtp_host, acc.smtp_port, timeout=timeout, context=ctx)
    else:
        smtp = smtplib.SMTP(acc.smtp_host, acc.smtp_port, timeout=timeout)
        smtp.starttls(context=ctx)
    smtp.login(acc.email, acc.password)
    return smtp


def verify(acc: MailAccount) -> None:
    """Log in to SMTP (and IMAP when reply tracking is on). Raises on failure."""
    smtp = open_smtp(acc, timeout=20)
    try:
        smtp.quit()
    except smtplib.SMTPException:
        pass
    if acc.can_read_replies:
        with imaplib.IMAP4_SSL(acc.imap_host, acc.imap_port, timeout=20) as imap:
            try:
                imap.login(acc.email, acc.password)
            except imaplib.IMAP4.error as exc:
                raise ImapLoginError(str(exc)) from exc


class ImapLoginError(Exception):
    """SMTP worked but reading the inbox (for reply tracking) didn't."""
