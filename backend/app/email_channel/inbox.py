"""
Reply tracking over IMAP.

When a customer hits "Reply", their mail client puts our Message-ID in the
In-Reply-To / References headers. We poll the sending mailbox, match those
headers against email_messages.message_id_header and store an EmailReply.

Messages are read with BODY.PEEK so nothing is marked as read in the inbox.
Every connected mailbox is read (each company's, plus the .env fallback).

Opt-outs are handled here too: a mail with subject "unsubscribe" (what Gmail's
Unsubscribe button sends, via our List-Unsubscribe header) or a short reply
saying "unsubscribe" / "stop" adds the sender to the company's unsubscribe list.
"""

import asyncio
import email
import imaplib
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from email.header import decode_header, make_header
from email.message import Message
from email.utils import parseaddr, parsedate_to_datetime

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.db.session import async_session_factory
from app.email_channel import accounts, settings_service
from app.email_channel.accounts import MailAccount
from app.email_channel.config import email_settings
from app.email_channel.models import EmailCampaign, EmailMessage, EmailReply

logger = logging.getLogger(__name__)

_MSGID = re.compile(r"<[^<>\s]+>")
_UNSUB_SUBJECT = re.compile(r"^\s*unsubscribe\b", re.IGNORECASE)
# Either mentions "unsubscribe", or the whole reply is just "stop" / "remove me" / "opt out".
_OPT_OUT = re.compile(r"\bunsubscribe\b|^\W*(stop|remove me|opt[ -]?out)\W*$")
_LOOKBACK_DAYS = 3
# UIDs already examined in this process (per mailbox), so each poll only fetches new mail.
_seen_uids: dict[str, set[bytes]] = {}
_lock = asyncio.Lock()


def _decode(value: str | None) -> str:
    if not value:
        return ""
    try:
        return str(make_header(decode_header(value)))
    except Exception:
        return value


def _plain_body(msg: Message) -> str:
    """The text/plain part (or stripped HTML) without the quoted original."""
    part_text = ""
    html_text = ""
    for part in msg.walk() if msg.is_multipart() else [msg]:
        if part.get_content_maintype() == "multipart" or part.get("Content-Disposition", "").startswith("attachment"):
            continue
        payload = part.get_payload(decode=True)
        if payload is None:
            continue
        text = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
        if part.get_content_type() == "text/plain" and not part_text:
            part_text = text
        elif part.get_content_type() == "text/html" and not html_text:
            html_text = re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<(style|script).*?</\1>", "", text))
    text = (part_text or html_text).replace("\r\n", "\n")

    # Cut the quoted original: "On Mon, 8 Dec … <x@y.com> wrote:" (Gmail may wrap
    # it over two lines) or Outlook's "-----Original Message-----".
    text = re.split(r"(?m)^[ \t]*On [^\n]{0,300}(?:\n[^\n]{0,300})?wrote:[ \t]*$", text, maxsplit=1)[0]
    text = re.split(r"(?m)^[ \t]*-+ ?Original Message ?-+", text, maxsplit=1)[0]
    kept = [line.rstrip() for line in text.splitlines() if not line.lstrip().startswith(">")]
    return "\n".join(kept).strip()[:5000]


def _fetch_new_mail(acc: MailAccount) -> tuple[list[Message], list[Message]]:
    """Blocking: new inbox mail of one mailbox → (replies to some email, unsubscribe requests)."""
    since = (datetime.now(timezone.utc) - timedelta(days=_LOOKBACK_DAYS)).strftime("%d-%b-%Y")
    seen = _seen_uids.setdefault(acc.key, set())
    replies: list[Message] = []
    unsubscribes: list[Message] = []
    with imaplib.IMAP4_SSL(acc.imap_host, acc.imap_port, timeout=30) as imap:
        imap.login(acc.email, acc.password)
        imap.select("INBOX", readonly=True)
        status, data = imap.uid("search", None, "SINCE", since)
        if status != "OK" or not data or not data[0]:
            return replies, unsubscribes
        new_uids = [u for u in data[0].split() if u not in seen]
        if not new_uids:
            return replies, unsubscribes

        # Headers first (cheap), then full bodies only for mail that matters.
        status, rows = imap.uid(
            "fetch", b",".join(new_uids), "(BODY.PEEK[HEADER.FIELDS (IN-REPLY-TO REFERENCES SUBJECT FROM)])"
        )
        wanted: list[tuple[bytes, bool]] = []  # (uid, is_unsubscribe_request)
        for row in rows or []:
            if not isinstance(row, tuple):
                continue
            m = re.search(rb"UID (\d+)", row[0])
            if not m:
                continue
            headers = email.message_from_bytes(row[1])
            if _UNSUB_SUBJECT.match(_decode(headers.get("Subject"))):
                wanted.append((m.group(1), True))  # Gmail's "Unsubscribe" button / mailto link
            elif _MSGID.search(f"{headers.get('In-Reply-To', '')} {headers.get('References', '')}"):
                wanted.append((m.group(1), False))
        seen.update(new_uids)

        for uid, is_unsub in wanted:
            status, rows = imap.uid("fetch", uid, "(BODY.PEEK[])")
            for row in rows or []:
                if isinstance(row, tuple):
                    (unsubscribes if is_unsub else replies).append(email.message_from_bytes(row[1]))
    return replies, unsubscribes


def _wants_out(body: str) -> bool:
    """A short reply like "unsubscribe" / "stop" / "remove me"."""
    text = body.strip().lower()
    return len(text) <= 200 and bool(_OPT_OUT.search(text))


async def _record_unsubscribe(db, company_ids: list[uuid.UUID], address: str) -> None:
    for company_id in company_ids:
        await settings_service.add_unsubscribe(db, company_id, address, source="reply")


async def _companies_for(db, acc: MailAccount, address: str) -> list[uuid.UUID]:
    """Which companies an opt-out sent to this mailbox applies to."""
    if acc.company_id is not None:
        return [acc.company_id]
    # Server-wide fallback mailbox is shared: apply to every company that emailed this person from it.
    rows = await db.execute(
        select(EmailCampaign.company_id)
        .join(EmailMessage, EmailMessage.campaign_id == EmailCampaign.id)
        .where(func.lower(EmailMessage.to_email) == address)
        .distinct()
    )
    return list(rows.scalars().all())


async def _process(acc: MailAccount, replies: list[Message], unsubscribes: list[Message]) -> int:
    stored = 0
    for msg in unsubscribes:
        _name, address = parseaddr(_decode(msg.get("From")))
        if not address:
            continue
        async with async_session_factory() as db:
            await _record_unsubscribe(db, await _companies_for(db, acc, address.lower()), address)
            await db.commit()
        logger.info("Unsubscribe request from %s", address)

    for msg in replies:
        referenced = _MSGID.findall(f"{msg.get('In-Reply-To', '')} {msg.get('References', '')}")
        reply_id = (msg.get("Message-ID") or "").strip()
        if not referenced or not reply_id:
            continue
        async with async_session_factory() as db:
            row = (
                await db.execute(
                    select(EmailMessage, EmailCampaign.company_id)
                    .join(EmailCampaign, EmailCampaign.id == EmailMessage.campaign_id)
                    .where(EmailMessage.message_id_header.in_(referenced))
                    .limit(1)
                )
            ).first()
            if row is None:
                continue  # a reply to some other email in this mailbox
            original, company_id = row
            from_name, from_email = parseaddr(_decode(msg.get("From")))
            try:
                received = parsedate_to_datetime(msg.get("Date")) if msg.get("Date") else None
            except (TypeError, ValueError):
                received = None
            now = datetime.now(timezone.utc)
            body = _plain_body(msg)
            db.add(
                EmailReply(
                    campaign_id=original.campaign_id,
                    email_message_id=original.id,
                    from_email=from_email or "unknown",
                    from_name=from_name or None,
                    subject=_decode(msg.get("Subject"))[:500] or None,
                    body=body,
                    reply_message_id=reply_id[:512],
                    received_at=received or now,
                )
            )
            if original.replied_at is None:
                original.replied_at = received or now
            try:
                await db.commit()
                stored += 1
            except IntegrityError:  # already stored (e.g. after a restart)
                await db.rollback()
                continue
            if from_email and _wants_out(body):
                await settings_service.add_unsubscribe(db, company_id, from_email, source="reply")
                await db.commit()
                logger.info("%s replied asking to unsubscribe", from_email)
    return stored


async def check_inbox(company_id: uuid.UUID | None = None) -> int:
    """Poll the mailboxes once (or only the one a company uses). Returns new replies stored."""
    async with _lock:  # background poller and "Check now" button never overlap
        async with async_session_factory() as db:
            if company_id is None:
                mailboxes = await accounts.reply_accounts(db)
            else:
                acc = await accounts.account_for(db, company_id)
                mailboxes = [acc] if acc and acc.can_read_replies else []
        stored = 0
        errors: list[Exception] = []
        for acc in mailboxes:
            try:
                replies, unsubscribes = await asyncio.to_thread(_fetch_new_mail, acc)
                stored += await _process(acc, replies, unsubscribes)
            except Exception as exc:
                logger.warning("IMAP check failed for %s: %s", acc.email, exc)
                errors.append(exc)
        if company_id is not None and errors:
            raise errors[0]
        if stored:
            logger.info("Stored %d new email repl%s", stored, "y" if stored == 1 else "ies")
        return stored


async def poll_forever() -> None:
    """Background loop started at app startup: reads every connected mailbox."""
    interval = max(5, email_settings.IMAP_POLL_SECONDS)
    logger.info("Email reply polling every %ss", interval)
    while True:
        try:
            await check_inbox()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Reply polling round failed")
        await asyncio.sleep(interval)
