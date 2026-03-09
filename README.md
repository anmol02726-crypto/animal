/**
 * filename: README.md
 * purpose: Developer documentation for RESQ backend.
 * author: RESQ Backend Team
 */

# RESQ Backend

RESQ is a real-time animal emergency rescue dispatch platform for city-scale deployments. Citizens can report injured or distressed animals, NGO operators coordinate field units, veterinarians provide remote triage, and public observers see city-level analytics. This backend powers the RESQ Progressive Web App with production-style architecture designed for a 24–48 hour hackathon build.

The stack is Node.js + Express with Socket.io for realtime, PostgreSQL for relational data, Redis for live location/OTP/session state, and OpenAI for AI-powered photo triage. Twilio and Nodemailer provide SMS and email notifications to keep reporters, rescuers, vets, and NGOs in sync.

## Prerequisites

- Node.js **18+**
- PostgreSQL **14+**
- Redis **7+**
- A Twilio account (or phone number) for SMS OTP
- An OpenAI API key (or accept the mock VitaScore fallback)

## Setup

1. **Clone and install**

   ```bash
   cd resq-backend
   npm install
   ```

2. **Create environment file**

   ```bash
   cp .env.example .env
   # then edit .env with your credentials
   ```

3. **Create PostgreSQL database**

   ```bash
   createdb resq_db
   ```

4. **Apply schema**

   ```bash
   npm run db:schema
   ```

5. **Seed demo data**

   ```bash
   npm run db:seed
   ```

6. **Start Redis locally**

   ```bash
   redis-server
   ```

7. **Run the backend**

   ```bash
   npm run dev
   ```

   The server will start on `http://localhost:5000` by default.

## API Overview

All responses are JSON and follow the format:

```json
{
  "success": true,
  "message": "OK",
  "data": {}
}
```

or

```json
{
  "success": false,
  "error": "Reason",
  "details": null
}
```

### Health

| Method | Path         | Auth | Description                                             |
|--------|--------------|------|---------------------------------------------------------|
| GET    | `/api/health` | None | Service health with DB/Redis/Twilio/OpenAI indicators |

### Auth (`/api/auth`)

| Method | Path              | Auth | Description                                  |
|--------|-------------------|------|----------------------------------------------|
| POST   | `/register`       | None | Register user and send OTP via SMS          |
| POST   | `/verify-otp`     | None | Verify OTP and issue JWT                    |
| POST   | `/resend-otp`     | None | Resend OTP with cooldown                    |
| POST   | `/login`          | None | Email/password login with OTP fallback      |
| POST   | `/logout`         | JWT  | Blacklist JWT in Redis                      |
| GET    | `/me`             | JWT  | Get own profile (masked PII for others)     |

### Cases (`/api/cases`)

| Method | Path                | Auth               | Description                                                |
|--------|---------------------|--------------------|------------------------------------------------------------|
| POST   | `/report`           | JWT (citizen/volunteer) | Report a case with photo, AI VitaScore, and chain start |
| GET    | `/`                 | JWT (ngo/vet/admin)     | Paginated case list with severity/stage filters          |
| GET    | `/public`           | None               | Public cases for dashboards (no PII)                       |
| GET    | `/:id`              | JWT                | Full case + chain + vet assessments                        |
| GET    | `/:id/chain`        | None (if public)   | Public rescue chain timeline                                |
| PATCH  | `/:id/stage`        | JWT                | Stage transition via Rescue Chain service                  |

### Analytics (`/api/analytics`)

| Method | Path               | Auth | Description                                          |
|--------|--------------------|------|------------------------------------------------------|
| GET    | `/city-stats`      | None | City-wide counters and hourly patterns               |
| GET    | `/heatmap`         | None | Zone-level incident density + risk level             |
| GET    | `/live-feed`       | None | Last 20 public rescue chain events (activity feed)   |
| GET    | `/ngo-leaderboard` | None | NGOs ranked by performance                           |

> Additional routes such as `/api/dispatch`, `/api/users`, `/api/ngos`, `/api/vets`, and `/api/notify` follow the design in the hackathon spec and can be extended on top of this core.

## WebSocket Events

Socket.io is initialized with JWT auth (token in `socket.auth.token`). Rooms:

- `user:{userId}` — per-user
- `ngo:{ngoId}` — by NGO
- `zone:{zone}` — geographic zone
- `case:{caseId}` — per-case
- `public_dashboard` — city dashboards
- `vets_online` — available vets
- `admin_room` — admins

### Client → Server

| Event            | Payload                        | Description                               |
|------------------|--------------------------------|-------------------------------------------|
| `location:update` | `{ lat, lng, caseId? }`        | Rescuer/volunteer GPS update              |
| `case:join`      | `{ caseId }`                   | Subscribe to a case room                  |
| `case:leave`     | `{ caseId }`                   | Unsubscribe from case room                |
| `dispatch:accept` | `{ caseId }`                   | Operator accepts dispatch                  |
| `dashboard:subscribe` | none                       | Subscribe to public dashboard feed        |

### Server → Client

| Event               | Payload                                      | Description                                   |
|---------------------|----------------------------------------------|-----------------------------------------------|
| `location:broadcast` | `{ operatorId, lat, lng, timestamp }`        | Broadcast location to case watchers           |
| `dispatch:accepted` | `{ caseId, operatorId }`                     | Dispatch accepted by operator                 |
| `case:stage_updated` | `{ caseId, newStage, timestamp, notes }`     | Stage change broadcast (emitted in service)   |
| `dashboard:activity` | `{ eventType, species, zone, stage, timestamp }` | Public activity feed (emitted in service) |

## Architecture Diagram (ASCII)

```text
            ┌────────────────────┐
            │    Frontend PWA    │
            │  (Next.js, RESQ)   │
            └────────┬───────────┘
                     │ HTTP + WS
             ┌───────▼───────────────────────────┐
             │         Express API +             │
             │          Socket.io                │
             │            (server.js)            │
             └───────┬───────────────┬──────────┘
                     │               │
             ┌───────▼──────┐  ┌─────▼───────────┐
             │   Routes     │  │   Socket Layer  │
             │ /auth/cases/ │  │ location/dispatch│
             │ dispatch/... │  │ rescuechain     │
             └───────┬──────┘  └────────┬────────┘
                     │                  │
             ┌───────▼────────┐   ┌─────▼──────────┐
             │  Controllers   │   │   Services     │
             │  (auth, cases, │   │ otp/sms/email │
             │  analytics...) │   │ vitascore     │
             └───────┬────────┘   │ dispatch      │
                     │            │ rescuechain   │
             ┌───────▼──────────┐ │ location      │
             │   PostgreSQL     │ └─────┬────────┘
             │ (relational data)│       │
             └──────────────────┘ ┌─────▼──────────┐
                                  │    Redis       │
                                  │ (OTP, loc, WS) │
                                  └────────────────┘
```

## Demo Testing Guide

All examples assume `PORT=5000` and `FRONTEND_URL=http://localhost:3000`.

### 1. Register and request OTP

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "full_name": "Test Citizen",
    "email": "test.citizen@example.com",
    "phone": "+919800000099",
    "password": "Password@123",
    "role": "citizen"
  }'
```

Check logs for the mocked OTP (if Twilio not configured).

### 2. Verify OTP and obtain JWT

```bash
curl -X POST http://localhost:5000/api/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919800000099",
    "otp": "123456"
  }'
```

Use the token from the response for subsequent requests.

### 3. Report a case with photo

```bash
curl -X POST http://localhost:5000/api/cases/report \
  -H "Authorization: Bearer YOUR_JWT_HERE" \
  -F "species=dog" \
  -F "description=Dog injured near park" \
  -F "lat=19.0760" \
  -F "lng=72.8777" \
  -F "location_name=Andheri East, near park" \
  -F "city_zone=Andheri" \
  -F "photo=@/path/to/local/photo.jpg"
```

The response includes `vitaScore`, `severity`, `aiNotes`, and `case.id`.

### 4. Update stage (Rescue Chain)

```bash
curl -X PATCH http://localhost:5000/api/cases/CASE_ID_HERE/stage \
  -H "Authorization: Bearer YOUR_JWT_HERE" \
  -H "Content-Type: application/json" \
  -d '{ "stage": "DISPATCHED", "notes": "NGO accepted dispatch" }'
```

This writes a chain event, updates times, and sends mock SMS/email.

### 5. Fetch analytics

```bash
curl http://localhost:5000/api/analytics/city-stats
curl http://localhost:5000/api/analytics/heatmap
curl http://localhost:5000/api/analytics/live-feed
curl http://localhost:5000/api/analytics/ngo-leaderboard
```

## Notes

- This codebase is structured to feel production-ready while being hackathon-friendly: all external dependencies (Twilio, OpenAI, SMTP) degrade gracefully to logged mocks when credentials are missing.
- All queries use parameterized SQL via `pg`. Sensitive fields such as passwords are never logged or returned.
- For a full production rollout, you would add migrations, stronger auditing, and more comprehensive tests—this project focuses on a complete, working slice optimized for demo judges.

