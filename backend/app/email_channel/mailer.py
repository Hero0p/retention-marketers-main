"""
Rendering and SMTP sending.

Uses only the standard library (smtplib / email). smtplib is blocking, so every
network call runs in a worker thread via asyncio.to_thread.
"""

import asyncio
import hashlib
import hmac
import html
import logging
import re
import smtplib
from email.message import EmailMessage as MimeMessage
from email.utils import formataddr, formatdate, make_msgid
from urllib.parse import quote

from app.core.config import settings as core_settings
from app.email_channel.accounts import MailAccount, open_smtp
from app.email_channel.config import email_settings

logger = logging.getLogger(__name__)

_PLACEHOLDER = re.compile(r"\{\{\s*(\w+)\s*\}\}")
_HREF = re.compile(r'href="(https?://[^"]+)"', re.IGNORECASE)


# ── Personalisation ──────────────────────────────────────


def render(text: str, values: dict[str, str], *, escape: bool) -> str:
    """Replace {{name}}-style placeholders. Unknown placeholders are left as-is."""

    def sub(m: re.Match) -> str:
        key = m.group(1).lower()
        if key not in values:
            return m.group(0)
        return html.escape(values[key]) if escape else values[key]

    return _PLACEHOLDER.sub(sub, text)


def html_to_text(body_html: str) -> str:
    """Rough plain-text version for the text/plain part."""
    text = re.sub(r"(?is)<(script|style).*?</\1>", "", body_html)
    text = re.sub(r"(?i)<br\s*/?>|</p>|</div>|</h[1-6]>|</tr>|</li>", "\n", text)
    text = re.sub(r'(?is)<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', r"\2 (\1)", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()


# ── Tracking ─────────────────────────────────────────────


def _sign(message_id: str, url: str) -> str:
    key = core_settings.JWT_SECRET_KEY.encode()
    return hmac.new(key, f"{message_id}|{url}".encode(), hashlib.sha256).hexdigest()[:32]


def verify_click(message_id: str, url: str, sig: str) -> bool:
    return hmac.compare_digest(_sign(message_id, url), sig)


def add_tracking(body_html: str, message_id: str) -> str:
    """Rewrite links through the click tracker and append an open pixel."""
    base = email_settings.tracking_base
    if not base:
        return body_html

    def rewrite(m: re.Match) -> str:
        url = html.unescape(m.group(1))
        tracked = (
            f"{base}/api/email/track/click/{message_id}"
            f"?u={quote(url, safe='')}&s={_sign(message_id, url)}"
        )
        return f'href="{html.escape(tracked)}"'

    body_html = _HREF.sub(rewrite, body_html)
    pixel = (
        f'<img src="{base}/api/email/track/open/{message_id}.gif" width="1" height="1" '
        'alt="" style="display:block;border:0;width:1px;height:1px;" />'
    )
    if re.search(r"(?i)</body>", body_html):
        return re.sub(r"(?i)</body>", pixel + "</body>", body_html, count=1)
    return body_html + pixel


# ── Deliverability ───────────────────────────────────────


def ensure_unsubscribe_footer(body_html: str) -> str:
    """Append a small, honest opt-out line unless the template already has one.

    Mailbox providers expect bulk mail to offer a way out; its absence is a spam signal.
    """
    if "unsubscribe" in body_html.lower():
        return body_html
    footer = (
        '<p style="margin:16px auto 0;max-width:600px;font-family:Arial,Helvetica,sans-serif;'
        'font-size:12px;line-height:18px;color:#8a8a8a;text-align:center;">'
        "You're receiving this because you're a customer of ours. "
        "Don't want these emails? Reply with &ldquo;unsubscribe&rdquo; and we'll stop.</p>"
    )
    if re.search(r"(?i)</body>", body_html):
        return re.sub(r"(?i)</body>", footer + "</body>", body_html, count=1)
    return body_html + footer


# ── Building & sending ───────────────────────────────────


def build_message(
    account: MailAccount, *, to_email: str, to_name: str | None, from_name: str, subject: str, body_html: str
) -> tuple[MimeMessage, str]:
    """Return a multipart (text + HTML) message and its Message-ID."""
    sender = account.email
    domain = sender.split("@")[-1] if "@" in sender else None
    msg_id = make_msgid(domain=domain)

    msg = MimeMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr((from_name, sender))
    msg["To"] = formataddr((to_name or "", to_email))
    msg["Reply-To"] = account.reply_to or sender
    msg["Message-ID"] = msg_id
    msg["Date"] = formatdate(localtime=True)
    # RFC 2369 opt-out header: Gmail shows its own "Unsubscribe" link and trusts
    # senders that offer one far more than senders that don't. The request lands
    # in the sending mailbox, where the reply poller picks it up (inbox.py).
    msg["List-Unsubscribe"] = f"<mailto:{sender}?subject=unsubscribe>"
    msg.set_content(html_to_text(body_html) or " ")
    msg.add_alternative(body_html, subtype="html")
    return msg, msg_id


class SmtpSession:
    """One SMTP connection reused for a whole campaign, reconnecting if dropped."""

    def __init__(self, account: MailAccount) -> None:
        self.account = account
        self._smtp: smtplib.SMTP | None = None

    def _connect(self) -> smtplib.SMTP:
        return open_smtp(self.account)

    def _send(self, msg: MimeMessage) -> None:
        if self._smtp is None:
            self._smtp = self._connect()
        try:
            self._smtp.send_message(msg)
        except smtplib.SMTPServerDisconnected:
            self._smtp = self._connect()
            self._smtp.send_message(msg)

    async def open(self) -> None:
        self._smtp = await asyncio.to_thread(self._connect)

    async def send(self, msg: MimeMessage) -> None:
        await asyncio.to_thread(self._send, msg)

    async def close(self) -> None:
        if self._smtp is not None:
            smtp, self._smtp = self._smtp, None
            try:
                await asyncio.to_thread(smtp.quit)
            except Exception:  # connection already gone – nothing to clean up
                pass


def describe_smtp_error(exc: Exception) -> str:
    """Human-readable reason, with a hint for the most common Gmail mistake."""
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return (
            "The mail server rejected the login. For Gmail, use a 16-character App Password "
            "(not your normal password) and check the email address. Reconnect in Email settings."
        )
    if isinstance(exc, smtplib.SMTPRecipientsRefused):
        return "The mail server refused this recipient address."
    if isinstance(exc, smtplib.SMTPResponseException):
        msg = exc.smtp_error.decode(errors="replace") if isinstance(exc.smtp_error, bytes) else str(exc.smtp_error)
        return f"SMTP {exc.smtp_code}: {msg}"
    return f"{type(exc).__name__}: {exc}"
