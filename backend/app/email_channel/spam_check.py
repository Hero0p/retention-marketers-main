"""
Deliverability check – a quick, local "will this land in spam?" review of a template.

It is a heuristic modelled on the signals Gmail / Outlook / SpamAssassin are
known to weigh (trigger words, shouting, link and image patterns, missing
unsubscribe, URL shorteners, tunnels…). It doesn't guarantee inbox placement –
sender reputation matters too – but it catches the mistakes that most often
send a legitimate campaign to spam.
"""

import re
from urllib.parse import urlparse

from app.email_channel.mailer import html_to_text
from app.email_channel.schemas import SpamCheckIssue, SpamCheckResult

# Phrases that spam filters weigh heavily. Lower-case; matched on word boundaries.
_TRIGGER_PHRASES = [
    "100% free", "act now", "apply now", "as seen on", "buy now", "call now", "cash bonus",
    "click here", "click below", "congratulations", "dear friend", "double your", "earn money",
    "extra cash", "free gift", "free money", "free access", "guaranteed", "incredible deal",
    "limited time only", "lowest price", "make money", "no catch", "no cost", "no credit check",
    "no obligation", "not spam", "once in a lifetime", "order now", "risk-free", "risk free",
    "special promotion", "this is not spam", "urgent", "winner", "you have been selected",
    "you won", "100% off", "best price", "cheap", "bargain", "earn $", "$$$", "miracle",
    "act immediately", "don't delete", "exclusive deal", "hurry", "instant", "offer expires",
]

_SHORTENERS = {"bit.ly", "tinyurl.com", "goo.gl", "t.co", "ow.ly", "is.gd", "buff.ly", "rebrand.ly", "cutt.ly", "shorturl.at"}
_TUNNELS = ("ngrok", "trycloudflare.com", "loca.lt", "localhost", "127.0.0.1", "serveo")

_HREF = re.compile(r'href\s*=\s*"([^"]*)"', re.IGNORECASE)
_IMG = re.compile(r"<img\b[^>]*>", re.IGNORECASE)


def _issue(level: str, title: str, fix: str, points: int) -> tuple[SpamCheckIssue, int]:
    return SpamCheckIssue(level=level, title=title, fix=fix), points


def check(subject: str, body_html: str) -> SpamCheckResult:
    found: list[tuple[SpamCheckIssue, int]] = []
    text = html_to_text(body_html or "")
    subject = subject or ""
    lower_all = f"{subject}\n{text}".lower()
    words = re.findall(r"[A-Za-z]{2,}", text)

    # ── Subject line ──
    if not subject.strip():
        found.append(_issue("high", "Subject line is empty", "Write a short, specific subject.", 25))
    else:
        if len(subject) > 70:
            found.append(_issue("low", "Subject line is long", "Keep it under ~60 characters so it isn't cut off.", 4))
        if subject.count("!") >= 2 or "!!" in subject:
            found.append(_issue("medium", "Several exclamation marks in the subject", "Use one at most – or none.", 10))
        caps = re.findall(r"\b[A-Z]{4,}\b", subject)
        if caps:
            found.append(_issue("medium", f"Shouting in the subject ({', '.join(caps[:3])})", "Write it in normal sentence case.", 10))
        if re.search(r"[$₹€£]\s?\d", subject) or "%" in subject:
            found.append(_issue("low", "Price or percentage in the subject", "Fine occasionally – but subjects without numbers land in Primary more often.", 4))
        if re.match(r"(?i)\s*(re|fwd?)\s*:", subject):
            found.append(_issue("high", "Fake “Re:” / “Fwd:” prefix", "Remove it – filters treat it as deceptive.", 20))
        emojis = re.findall(r"[\U0001F300-\U0001FAFF☀-➿]", subject)
        if len(emojis) > 1:
            found.append(_issue("low", "Several emojis in the subject", "Use one emoji at most.", 4))

    # ── Trigger words ──
    hits = sorted({p for p in _TRIGGER_PHRASES if re.search(r"(?<!\w)" + re.escape(p) + r"(?!\w)", lower_all)})
    if hits:
        pts = min(6 * len(hits), 24)
        found.append(_issue(
            "high" if len(hits) >= 3 else "medium",
            f"Spam-trigger phrases: {', '.join(hits[:6])}",
            "Rephrase naturally, e.g. “See the new collection” instead of “Buy now”, “Shop the sale” instead of “Click here”.",
            pts,
        ))

    # ── Body text ──
    if len(words) < 25:
        found.append(_issue("medium", "Very little text", "Add 2–3 sentences of real text; image-only or near-empty emails look like spam.", 10))
    elif len(words) > 450:
        found.append(_issue("low", "Very long email", "Shorter emails (50–200 words) perform and deliver better.", 3))
    if words:
        caps_ratio = sum(1 for w in words if len(w) > 2 and w.isupper()) / len(words)
        if caps_ratio > 0.1:
            found.append(_issue("medium", "Lots of ALL-CAPS words", "Use normal capitalisation; emphasise with bold instead.", 10))
    if text.count("!") > 3:
        found.append(_issue("low", f"{text.count('!')} exclamation marks in the body", "Keep it to one or two.", 5))

    # ── Links ──
    hrefs = [h.strip() for h in _HREF.findall(body_html or "")]
    web = [h for h in hrefs if h.lower().startswith(("http://", "https://"))]
    hosts = {(urlparse(h).hostname or "").lower() for h in web}
    if len(web) > 6:
        found.append(_issue("medium", f"{len(web)} links", "Keep it to 1–3 links pointing at your own website.", 8))
    if any(h.lower().startswith("http://") for h in web):
        found.append(_issue("medium", "Insecure http:// link", "Use https:// links only.", 8))
    if hosts & _SHORTENERS:
        found.append(_issue("high", "URL shortener link", "Link to your real website – shorteners are heavily abused by spammers.", 18))
    if any(any(t in h for t in _TUNNELS) for h in hosts):
        found.append(_issue("high", "Link to a temporary tunnel (ngrok etc.)", "Link only to your real website domain.", 20))
    if len({h for h in hosts if h}) > 3:
        found.append(_issue("low", "Links to many different websites", "Point links at one domain – your own.", 4))
    if re.search(r"(?is)<a[^>]*>\s*(https?://|www\.)", body_html or ""):
        found.append(_issue("low", "Raw URL used as link text", "Use descriptive text like “View the collection”.", 4))

    # ── Images ──
    imgs = _IMG.findall(body_html or "")
    if imgs:
        if len(words) < 50 and len(imgs) >= 2:
            found.append(_issue("medium", "Mostly images, little text", "Aim for at least ~60% text; filters can't read images.", 10))
        no_alt = [i for i in imgs if not re.search(r'alt\s*=\s*"[^"]+"', i, re.I) and 'width="1"' not in i]
        if no_alt:
            found.append(_issue("low", f"{len(no_alt)} image(s) without alt text", "Add a short alt description to every image.", 3))

    # ── Code hygiene ──
    if re.search(r"(?is)<script|<form|<iframe|<embed|<object", body_html or ""):
        found.append(_issue("high", "Script, form or embedded content", "Remove it – email clients block it and filters penalise it.", 25))
    if re.search(r"(?i)display\s*:\s*none|font-size\s*:\s*[01]px|color\s*:\s*#?fff(fff)?\b[^>]*background(-color)?\s*:\s*#?fff", body_html or ""):
        found.append(_issue("high", "Hidden text", "Remove hidden content – filters treat it as an evasion trick.", 20))

    # ── Unsubscribe ──
    if "unsubscribe" not in lower_all:
        found.append(_issue(
            "low",
            "No unsubscribe line in the body",
            "One is added automatically when sending, but writing your own (“Reply ‘unsubscribe’ to stop these emails”) reads better.",
            2,
        ))

    score = max(0, 100 - sum(p for _, p in found))
    verdict = "good" if score >= 85 else "fair" if score >= 65 else "poor"
    order = {"high": 0, "medium": 1, "low": 2}
    issues = sorted((i for i, _ in found), key=lambda i: order[i.level])
    return SpamCheckResult(score=score, verdict=verdict, issues=issues, word_count=len(words), link_count=len(web), image_count=len(imgs))
