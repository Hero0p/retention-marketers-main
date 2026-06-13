# RetentionMarketers – Backend

WhatsApp Marketing Platform backend built with **FastAPI**, **SQLAlchemy 2.0 Async**, and **Supabase PostgreSQL**.

## Features

- **JWT Authentication** – Register, login, and token-based access control
- **Contact Management** – CSV upload with duplicate detection, CRUD operations
- **Template Management** – Create and manage WhatsApp message templates
- **Campaign Engine** – Create campaigns, send messages in background via WhatsApp Cloud API
- **Message Tracking** – Track sent, delivered, read, and failed statuses
- **Reply Tracking** – Capture and store inbound customer replies
- **Webhook Integration** – Receive and process Meta Cloud API webhooks
- **Dashboard Analytics** – Overview metrics, funnel analysis, recent replies

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | FastAPI |
| Database | Supabase PostgreSQL |
| ORM | SQLAlchemy 2.0 (async) |
| Migrations | Alembic |
| Auth | JWT (python-jose) + bcrypt |
| Validation | Pydantic v2 |
| HTTP Client | httpx |
| CSV Processing | pandas |
| Server | Uvicorn |

## Project Structure

```
backend/
├── app/
│   ├── api/            # Route handlers (auth, contacts, templates, campaigns, dashboard, whatsapp, webhooks)
│   ├── core/           # Config, security, dependencies
│   ├── db/             # Engine, session, declarative base
│   ├── models/         # SQLAlchemy ORM models (7 tables)
│   ├── schemas/        # Pydantic request/response schemas
│   ├── services/       # Business logic layer
│   └── main.py         # FastAPI app entry point
├── alembic/            # Database migrations
├── alembic.ini
├── requirements.txt
├── .env.example
└── README.md
```

## Quick Start

### 1. Clone & Install

```bash
cd backend
pip install -r requirements.txt
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your Supabase DB URL and secrets
```

### 3. Run Migrations

```bash
alembic upgrade head
```

### 4. Start Server

```bash
uvicorn app.main:app --reload
```

### 5. Open API Docs

Navigate to [http://localhost:8000/docs](http://localhost:8000/docs) for Swagger UI.

## API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a new company |
| POST | `/api/auth/login` | Login and get JWT |
| GET | `/api/auth/me` | Get current company profile |

### Contacts
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/contacts/upload` | Upload contacts CSV |
| GET | `/api/contacts` | List contacts (paginated) |
| GET | `/api/contacts/stats` | Contact statistics |
| GET | `/api/contacts/{id}` | Get single contact |
| DELETE | `/api/contacts/{id}` | Delete contact |

### Templates
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/templates` | Create template |
| GET | `/api/templates` | List templates |
| GET | `/api/templates/{id}` | Get template |
| DELETE | `/api/templates/{id}` | Delete template |

### Campaigns
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/campaigns` | Create campaign |
| GET | `/api/campaigns` | List campaigns |
| GET | `/api/campaigns/{id}` | Get campaign |
| POST | `/api/campaigns/{id}/start` | Start campaign |
| POST | `/api/campaigns/{id}/stop` | Stop campaign |
| DELETE | `/api/campaigns/{id}` | Delete campaign |
| GET | `/api/campaigns/{id}/messages` | Campaign messages |
| GET | `/api/campaigns/{id}/stats` | Campaign stats |
| GET | `/api/campaigns/{id}/replies` | Campaign replies |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/overview` | Overview metrics |
| GET | `/api/dashboard/funnel` | Marketing funnel |
| GET | `/api/dashboard/recent-replies` | Recent replies |

### WhatsApp
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/whatsapp/connect` | Connect WhatsApp credentials |
| GET | `/api/whatsapp/status` | Check connection status |

### Webhooks
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/webhooks/whatsapp` | Meta webhook verification |
| POST | `/api/webhooks/whatsapp` | Receive webhook events |

## Database Schema

7 tables: `companies`, `contacts`, `templates`, `campaigns`, `campaign_messages`, `replies`, `webhook_events`.

All tables use UUID primary keys and timezone-aware timestamps.

## Environment Variables

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Async PostgreSQL connection string |
| `JWT_SECRET_KEY` | Secret for JWT signing |
| `JWT_ALGORITHM` | JWT algorithm (HS256) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token expiry (default: 1440) |
| `WHATSAPP_ACCESS_TOKEN` | Meta Cloud API access token |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp phone number ID |
| `WHATSAPP_VERIFY_TOKEN` | Webhook verification token |
| `WHATSAPP_API_VERSION` | Graph API version (default: v21.0) |
