# Email channel

Send campaigns by **email** as well as WhatsApp. Emails need no Meta approval, no template review and
no allowed-number list, so you can send to any address right away. This folder holds the whole backend
side of the feature. The frontend is in [`frontend/src/features/email/`](../../../frontend/src/features/email/).

## What it does

| Feature | How it works |
|---|---|
| **Email settings (per company)** | Each company connects its own mailbox in the app (Gmail, Outlook, Zoho, Yahoo or custom SMTP) with an App Password. The login is **tested before saving**, and the password is stored **encrypted** (Fernet, key derived from `JWT_SECRET_KEY` or `EMAIL_ENCRYPTION_KEY`) and never returned by the API. `SMTP_*` in `.env` is only a fallback for companies that haven't connected one. `accounts.py`, `settings_service.py` |
| **Brand kit** | Industry, voice, logo URL, colours, website, social links, address, sign-off. Injected into the AI prompt for every template. |
| **Industry & goal presets** | 12 industries (fashion, beauty, food…) and 9 goals (welcome, sale, abandoned cart…), each with a style guide for the AI (`INDUSTRIES` / `GOALS` in `ai_templates.py`). |
| **Unsubscribes** | Per-company opt-out list; campaigns skip it. Filled automatically by the reply poller when someone uses Gmail's Unsubscribe link (our `List-Unsubscribe` mailto) or replies "unsubscribe" / "stop", and manually in settings. |
| **Add a contact** | `POST /api/email/contacts` adds one contact without a CSV (upsert by phone number, shared with WhatsApp). |
| **AI template assistant** | Describe an email in plain words ("Diwali sale, 20% off for loyal customers"). An LLM writes the subject and HTML body (Groq's free `openai/gpt-oss-120b`, or Claude), and you can ask for changes in a chat. `ai_templates.py` |
| **Templates** | Subject + HTML body with placeholders `{{name}}`, `{{first_name}}`, `{{company_name}}`, filled per recipient. |
| **Campaigns** | Same flow as WhatsApp: Draft → Running → Completed. Sends to every contact that has an `email` (same Contacts / CSV upload). `service.py` |
| **Sending** | Plain SMTP (works with Gmail and an App Password). One connection per campaign. `mailer.py` |
| **Open & click tracking** | A 1×1 pixel and signed redirect links that point at `PUBLIC_BASE_URL`. **Opt-in per campaign** (`track_engagement`, off by default): tracking links on a tunnel domain like ngrok are a strong spam signal. |
| **Deliverability (inbox placement)** | `spam_check.py` scores a template 0–100 (trigger words, caps, links, shorteners, tunnels, images, hidden text, unsubscribe) with concrete fixes. Every email gets a `List-Unsubscribe` header, a `Date` header and an opt-out footer if the template has none (`mailer.py`). The AI prompt follows the same rules. A **test send** shows where a draft really lands. |
| **Reply tracking** | Polls the sending mailbox over IMAP every `IMAP_POLL_SECONDS` and matches replies to the sent email by its `Message-ID` (`In-Reply-To` / `References`). Mail is read with `BODY.PEEK`, so nothing is marked as read. `inbox.py` |

Message status goes **Sent → Opened → Clicked**, and replies are recorded separately (`replied_at` and the `email_replies` table).

## Files

```
email_channel/
├── config.py        # EmailSettings – reads SMTP/IMAP/AI settings from backend/.env
├── models.py        # email_templates, email_campaigns, email_messages, email_replies
├── schemas.py       # Pydantic request/response models (EmailDraft = AI output schema)
├── mailer.py        # rendering, tracking links, SMTP sending
├── inbox.py         # IMAP reply detection + background poller
├── ai_templates.py  # AI template assistant (Groq or Claude)
├── spam_check.py    # deliverability score + fixes
├── accounts.py      # which mailbox a company uses; password encryption; login test
├── settings_service.py  # mailbox connect/disconnect, brand kit, unsubscribes, quick-add contact
├── service.py       # campaigns: create/start/stop, background send, stats
└── router.py        # /api/email/* routes
```

Changes outside this folder are kept small:
- `app/main.py`: registers the router and starts the reply poller on startup
- `alembic/env.py`: imports these models
- `alembic/versions/002_email_channel.py`: migration for the 4 tables
- `alembic/versions/003_email_tracking_toggle.py`: adds `email_campaigns.track_engagement`
- `alembic/versions/004_email_settings.py`: `email_accounts`, `email_brand_kits`, `email_unsubscribes`
- `requirements.txt`: adds `anthropic` (Groq is called over plain HTTP with `httpx`) and `cryptography`
- `.env.example`: adds the new settings

## Setup

1. `pip install -r requirements.txt`, then `alembic upgrade head`
2. In `backend/.env` (see `.env.example`), only server-level settings are needed:
   ```env
   PUBLIC_BASE_URL=https://<your-tunnel> # optional: enables open/click tracking
   GROQ_API_KEY=gsk_...                   # AI assistant, free: https://console.groq.com/keys
   # or ANTHROPIC_API_KEY=sk-ant-...     # use Claude instead (Groq wins if both are set)
   ```
3. Restart the backend, sign in, and open **Email → Email settings** to connect the mailbox to send from
   (the page explains how to create a Gmail App Password). `GET /api/email/status` and the banners in the
   UI show what is still missing.

   Optional for development: `SMTP_USERNAME` / `SMTP_PASSWORD` in `.env` act as a fallback mailbox for
   companies that haven't connected their own.

## API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/email/status` | Which parts are configured, plus the number of contacts with an email |
| GET/POST | `/api/email/templates` | List / create templates |
| PUT/DELETE | `/api/email/templates/{id}` | Update / delete a template |
| POST | `/api/email/templates/spam-check` | `{subject, body_html}` → `{score, verdict, issues[], word_count, link_count, image_count}` |
| POST | `/api/email/templates/test-send` | `{subject, body_html, to_email?}`: sends one copy (sample values, no tracking); defaults to the sending address |
| POST | `/api/email/templates/generate` | AI assistant: `{messages: [{role, content}]}` → `{reply, name, subject, body_html}` |
| GET/POST | `/api/email/campaigns` | List (with stats) / create a draft |
| GET/DELETE | `/api/email/campaigns/{id}` | Get (with stats) / delete |
| POST | `/api/email/campaigns/{id}/start` · `/stop` | Start sending in the background / stop |
| GET | `/api/email/campaigns/{id}/messages` · `/replies` | Per-recipient status / replies |
| POST | `/api/email/inbox/check` | Check this company's mailbox for replies now |
| GET/PUT/DELETE | `/api/email/settings/account` | Mailbox in use / test and connect (`{provider, email, password, from_name, reply_to, track_replies, …}`) / disconnect |
| GET/PUT | `/api/email/settings/brand` | Brand kit |
| GET/POST | `/api/email/settings/unsubscribes` | Opt-out list / add `{email}` |
| DELETE | `/api/email/settings/unsubscribes/{id}` | Remove from the list |
| POST | `/api/email/contacts` | Add one contact `{name, email, phone_number}` (updates the contact with that phone if it exists) |
| GET | `/api/email/templates/presets` | Industries and goals for the AI assistant |
| GET | `/api/email/track/open/{message_id}.gif` | Open pixel (public) |
| GET | `/api/email/track/click/{message_id}?u=&s=` | Click redirect (public, HMAC-signed so it can't be used as an open redirect) |

## Limits

- **Opens are approximate.** Some mail apps block or pre-load images. Gmail loads images through its
  own proxy, which needs a tunnel that doesn't show a warning page. The **free ngrok plan shows one**, so
  opens are not recorded through it (clicks are, after one "Visit Site" page). A Cloudflare tunnel
  (`cloudflared tunnel --url http://localhost:8000`) doesn't have this problem.
- **Gmail sends at most about 500 emails a day.** For real volume, use a provider's SMTP (Brevo, SendGrid, Amazon SES):
  only `SMTP_*` changes.
- Mailboxes use App Passwords. "Sign in with Google" (OAuth) would be smoother, but Gmail's send scope
  needs Google's app verification before the public can use it.
- The reply poller reads every connected mailbox in one process; for many companies it should move to a worker.
