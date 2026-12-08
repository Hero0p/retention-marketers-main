"""
Email settings – connected mailbox, brand kit, unsubscribe list, and adding a
single contact from the dashboard.
"""

import asyncio
import smtplib
import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.phone import normalize_phone
from app.email_channel import accounts
from app.email_channel.models import EmailAccount, EmailBrandKit, EmailUnsubscribe
from app.email_channel.schemas import BrandKitIn, EmailAccountIn, EmailAccountOut, EmailContactIn
from app.email_channel.service import EmailError
from app.models.contact import Contact


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ── Mailbox ──────────────────────────────────────────────


def account_out(row: EmailAccount | None) -> EmailAccountOut:
    if row is not None:
        return EmailAccountOut(
            connected=True,
            source="company",
            provider=row.provider,
            email=row.email,
            from_name=row.from_name,
            reply_to=row.reply_to,
            smtp_host=row.smtp_host,
            smtp_port=row.smtp_port,
            imap_host=row.imap_host,
            imap_port=row.imap_port,
            track_replies=row.track_replies,
            verified_at=row.verified_at,
            password_ok=accounts.decrypt(row.password_encrypted) is not None,
        )
    server = accounts.server_account()
    if server is not None:
        return EmailAccountOut(connected=True, source="server", email=server.email, from_name=server.from_name,
                               track_replies=server.can_read_replies)
    return EmailAccountOut(connected=False)


def _describe_login_error(exc: Exception, provider: str) -> str:
    if isinstance(exc, accounts.ImapLoginError):
        return ("Sending works, but reading the inbox for replies was refused. In Gmail: Settings → "
                "Forwarding and POP/IMAP → enable IMAP, or turn off reply tracking.")
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        if provider == "gmail":
            return ("Gmail rejected the login. Use a 16-character App Password (myaccount.google.com/apppasswords, "
                    "needs 2-Step Verification on), not your normal Gmail password, and check the address.")
        return "The mail server rejected the login. Check the email address and the (app) password."
    if isinstance(exc, smtplib.SMTPServerDisconnected):  # Gmail sometimes just hangs up on a bad login
        return ("The mail server closed the connection during login. This usually means a wrong App Password "
                "or email address. Create a fresh App Password and try again.")
    if isinstance(exc, (TimeoutError, OSError)):
        return f"Couldn't reach the mail server ({exc}). Check the server name and port."
    return f"Connection failed: {exc}"


async def connect_account(db: AsyncSession, company_id: uuid.UUID, data: EmailAccountIn) -> EmailAccount:
    """Test the login, then save (create or update) the company's mailbox."""
    row = await accounts.get_row(db, company_id)
    password = (data.password or "").replace(" ", "")  # Google shows App Passwords as "abcd efgh ijkl mnop"
    if not password and row is not None:  # editing other fields: keep the saved password
        password = accounts.decrypt(row.password_encrypted) or ""
    if not password:
        raise EmailError("Enter the App Password.")

    if data.provider == "custom":
        if not data.smtp_host:
            raise EmailError("Enter the SMTP server for a custom mailbox.")
        servers = {"smtp_host": data.smtp_host.strip(), "smtp_port": data.smtp_port or 587,
                   "imap_host": (data.imap_host or "").strip() or None, "imap_port": data.imap_port or 993}
    else:
        servers = accounts.PROVIDERS[data.provider]

    email = str(data.email).strip().lower()
    candidate = accounts.MailAccount(
        key="test", company_id=company_id, source="company", email=email, password=password,
        smtp_host=servers["smtp_host"], smtp_port=servers["smtp_port"],
        imap_host=servers["imap_host"], imap_port=servers["imap_port"], track_replies=data.track_replies,
    )
    try:
        await asyncio.to_thread(accounts.verify, candidate)
    except Exception as exc:
        raise EmailError(_describe_login_error(exc, data.provider)) from exc

    if row is None:
        row = EmailAccount(company_id=company_id)
        db.add(row)
    row.provider = data.provider
    row.email = email
    row.password_encrypted = accounts.encrypt(password)
    row.from_name = (data.from_name or "").strip() or None
    row.reply_to = str(data.reply_to).strip().lower() if data.reply_to else None
    row.smtp_host, row.smtp_port = servers["smtp_host"], servers["smtp_port"]
    row.imap_host, row.imap_port = servers["imap_host"], servers["imap_port"]
    row.track_replies = data.track_replies
    row.verified_at = _now()
    await db.flush()
    await db.refresh(row)
    return row


async def disconnect_account(db: AsyncSession, company_id: uuid.UUID) -> None:
    row = await accounts.get_row(db, company_id)
    if row is not None:
        await db.delete(row)
        await db.flush()


# ── Brand kit ────────────────────────────────────────────


async def get_brand_kit(db: AsyncSession, company_id: uuid.UUID) -> EmailBrandKit | None:
    return (await db.execute(select(EmailBrandKit).where(EmailBrandKit.company_id == company_id))).scalar_one_or_none()


async def save_brand_kit(db: AsyncSession, company_id: uuid.UUID, data: BrandKitIn) -> EmailBrandKit:
    kit = await get_brand_kit(db, company_id)
    if kit is None:
        kit = EmailBrandKit(company_id=company_id)
        db.add(kit)
    for field, value in data.model_dump().items():
        setattr(kit, field, (value.strip() or None) if isinstance(value, str) else value)
    kit.updated_at = _now()
    await db.flush()
    await db.refresh(kit)
    return kit


# ── Unsubscribes ─────────────────────────────────────────


async def list_unsubscribes(db: AsyncSession, company_id: uuid.UUID) -> list[EmailUnsubscribe]:
    rows = await db.execute(
        select(EmailUnsubscribe).where(EmailUnsubscribe.company_id == company_id).order_by(EmailUnsubscribe.created_at.desc())
    )
    return list(rows.scalars().all())


async def count_unsubscribes(db: AsyncSession, company_id: uuid.UUID) -> int:
    return (
        await db.execute(select(func.count()).select_from(EmailUnsubscribe).where(EmailUnsubscribe.company_id == company_id))
    ).scalar() or 0


async def add_unsubscribe(db: AsyncSession, company_id: uuid.UUID, email: str, source: str = "manual") -> EmailUnsubscribe:
    email = email.strip().lower()
    existing = (
        await db.execute(
            select(EmailUnsubscribe).where(EmailUnsubscribe.company_id == company_id, EmailUnsubscribe.email == email)
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing
    row = EmailUnsubscribe(company_id=company_id, email=email, source=source)
    db.add(row)
    await db.flush()
    await db.refresh(row)
    return row


async def remove_unsubscribe(db: AsyncSession, company_id: uuid.UUID, unsubscribe_id: uuid.UUID) -> bool:
    row = (
        await db.execute(
            select(EmailUnsubscribe).where(EmailUnsubscribe.id == unsubscribe_id, EmailUnsubscribe.company_id == company_id)
        )
    ).scalar_one_or_none()
    if row is None:
        return False
    await db.delete(row)
    await db.flush()
    return True


# ── Quick-add contact ────────────────────────────────────


async def add_contact(db: AsyncSession, company_id: uuid.UUID, data: EmailContactIn) -> tuple[Contact, bool]:
    """Add one contact, or update name/email if the phone number already exists. Returns (contact, created)."""
    phone = normalize_phone(data.phone_number)
    if not (8 <= len(phone.lstrip("+")) <= 15):
        raise EmailError("Enter a valid phone number with country code, e.g. +91 98765 43210.")
    email = str(data.email).strip().lower()
    name = (data.name or "").strip() or None

    contact = (
        await db.execute(select(Contact).where(Contact.company_id == company_id, Contact.phone_number == phone))
    ).scalar_one_or_none()
    created = contact is None
    if created:
        contact = Contact(company_id=company_id, phone_number=phone)
        db.add(contact)
    contact.email = email
    if name:
        contact.name = name
    await db.flush()
    await db.refresh(contact)
    return contact, created
