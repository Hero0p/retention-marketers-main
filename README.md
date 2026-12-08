# Retention Marketers

**Bringing past customers back to local shops, on WhatsApp and email.**

🌐 **Website:** [retentionmarketers.in](https://www.retentionmarketers.in)

Local shops collect customer phone numbers at billing and then almost never contact those customers again. Retention Marketers is a done-for-you retention service built on Meta's official WhatsApp Business Platform: a shop sends well-made offers to customers who agreed to hear from it, and pays only for messages that are delivered. Email works as a second channel from the same customer list and dashboard.

> Capstone project, Semester 7 · **Bennett University** · Supervised by Dr. Avishek Sinha

## Team

| Name | Enrolment no. |
|------|---------------|
| Nishant Chaudhary | E23CSEU0842 |
| Vishal Yadav | E23CSEU0729 |
| Aditya Sharma | E23CSEU0722 |

## Architecture

![Final system architecture](docs/architecture.png)

```mermaid
flowchart LR
    owner["Shop team<br/>browser or phone"]

    subgraph platform["Retention Marketers platform"]
        dash["React dashboard<br/>WhatsApp + email · video guide"]
        api["FastAPI backend · 59 endpoints<br/>auth · contacts · WhatsApp templates & campaigns<br/>webhooks · dashboard · email templates & campaigns<br/>AI assistant · email settings · tracking"]
        db[("PostgreSQL<br/>14 tables, each row tied to one company")]
        workers["Background tasks<br/>WhatsApp sender · email sender · inbox poller"]
    end

    meta["Meta Cloud API<br/>WhatsApp delivery"]
    ai["Groq LLM<br/>writes email drafts"]
    mailbox["Shop's own mailbox<br/>Gmail · Outlook · Zoho · Yahoo · SMTP/IMAP"]
    customers["Customers<br/>WhatsApp and email"]

    owner <--> dash
    dash <-->|"HTTPS · JSON + JWT"| api
    api <--> db
    api -->|"start campaign"| workers
    workers <--> db
    api <-->|"send · webhooks: delivered, read, replies"| meta
    api -->|"prompt"| ai
    workers <-->|"send via SMTP · replies and opt-outs via IMAP"| mailbox
    meta --> customers
    mailbox <--> customers

    subgraph planned["Planned"]
        celery["Redis + Celery workers"]
        signup["Meta Embedded Signup"]
        credits["Razorpay prepaid credits"]
    end
```

**How one campaign flows**

1. The owner picks customers and a template in the dashboard.
2. The API saves the campaign and hands it to a background task.
3. The task sends each message through Meta (WhatsApp) or the shop's own mailbox (email), saving each result as it goes.
4. Meta's webhooks return delivered, read and reply events; the inbox poller picks up email replies and unsubscribe requests.
5. The dashboard updates live with the results.

## Features

**WhatsApp channel**
- Import customers from CSV or Excel, with number clean-up and duplicate detection
- Meta-approved message templates with image headers and any number of body variables
- Campaigns with live progress, stop control, delivery and read receipts
- Replies inbox and a dashboard with a unique-contact funnel

**Email channel**
- AI template assistant that writes on-brand emails for 12 industries and 9 campaign goals
- Deliverability score, test send, unsubscribe link and `List-Unsubscribe` header
- Each shop sends from its own mailbox (Gmail, Outlook, Zoho, Yahoo or custom SMTP); passwords encrypted at rest
- Per-recipient results, reply tracking and automatic unsubscribe handling

**For every shop**
- Secure login per company; each company sees only its own data
- Brand kit (industry, voice, colours, links, address, sign-off) used by the AI
- Narrated, captioned video guide on first login
- Light and dark themes, phone-friendly layout

## Tech stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Recharts, Zustand |
| Backend | Python 3.12, FastAPI, Pydantic v2, async SQLAlchemy, httpx |
| Database | PostgreSQL (Supabase) with Alembic migrations |
| Messaging | Meta WhatsApp Cloud API; SMTP / IMAP for email |
| AI | Groq (`openai/gpt-oss-120b`) with structured JSON output |
| Security | bcrypt, JWT, Fernet encryption |

## Project structure

```
backend/            FastAPI app, models, services, Alembic migrations
  app/email_channel/  email campaigns, AI templates, mailbox settings, inbox poller
frontend/           React dashboard
  src/features/email/       email pages
  src/features/onboarding/  first-login video guide
capstone/           milestone reports, presentations and test evidence
docs/               architecture diagram
```

## Running locally

**Backend**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # add your database URL, JWT secret and keys
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

> Using Supabase? Use the **session pooler** connection string (`…pooler.supabase.com:5432`, user `postgres.<project-ref>`). The direct `db.<ref>.supabase.co` host is IPv6-only and fails on many networks.

**Frontend**

```bash
cd frontend
npm install
npm run dev
```

Dashboard: http://localhost:5173

More detail: [backend/README.md](backend/README.md) · [email channel](backend/app/email_channel/README.md) · [onboarding guide](frontend/src/features/onboarding/README.md)
