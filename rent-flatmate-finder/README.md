# Nestfit — Rent & Flatmate Finder

A platform where owners list rooms and tenants create "looking for room" profiles.
An AI compatibility engine scores every tenant-listing pair (0–100) with an
explanation, real-time chat unlocks once an interest request is accepted, and
email notifications fire on key events.

## Stack

- **Backend:** Node.js, Express, Socket.IO, `node:sqlite` (Node's built-in SQLite
  module — no native build tools required), JWT auth, bcrypt, Nodemailer
- **Frontend:** React (Vite), React Router, Axios, Socket.IO client
- **LLM:** Anthropic Claude API for compatibility scoring, with a deterministic
  rule-based fallback

## Project structure

```
rent-flatmate-finder/
├── backend/
│   ├── src/
│   │   ├── db/            # schema + seed script
│   │   ├── middleware/     # JWT auth
│   │   ├── routes/         # auth, listings, interests, chat, admin
│   │   ├── services/       # llmService (scoring), emailService (notifications)
│   │   ├── sockets/        # Socket.IO chat handlers
│   │   └── index.js        # server entry point
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/          # Landing, Login, Register, Tenant/Owner/Admin dashboards
│   │   ├── components/     # Topbar, ChatPanel
│   │   ├── api.js          # Axios client with auth header
│   │   ├── socket.js        # Socket.IO client singleton
│   │   └── AuthContext.jsx
│   └── .env.example
└── SYSTEM_DESIGN.md
```

## Setup

### Prerequisites

- Node.js **22.5+** (for the built-in `node:sqlite` module). Check with `node -v`.

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run seed     # creates an admin user: admin@rentflat.local / Admin@12345
npm run dev       # http://localhost:5000
```

Edit `.env`:

- `JWT_SECRET` — set this to a long random string.
- `ANTHROPIC_API_KEY` — optional. If left blank, compatibility scoring
  automatically uses the rule-based fallback (see below) instead of failing.
- `SMTP_*` — optional. If left blank, notification emails are logged to the
  console instead of sent, so the app still works end-to-end without an email
  provider configured.

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev       # http://localhost:5173
```

Make sure `VITE_API_URL` in `frontend/.env` points at the backend
(`http://localhost:5000` by default).

### Try it out

1. Register as an **owner**, publish a room listing.
2. Register as a **tenant**, fill in your preferred location and budget under
   "My profile", then check "Browse" — listings are ranked by compatibility
   score.
3. Send an interest request from the tenant account. The owner gets an email
   (or console log) notification, with an "urgent" variant if the score is
   above the configured threshold.
4. Log in as the owner, accept the interest under "Interests received" — the
   tenant gets a decision email, and a **Chat** tab opens up for both sides.
5. Log in as `admin@rentflat.local` to see platform-wide stats and manage
   users/listings.

## API documentation

All endpoints are prefixed with `/api`. Authenticated endpoints require
`Authorization: Bearer <token>`.

### Auth

| Method | Endpoint | Body | Notes |
|---|---|---|---|
| POST | `/auth/register` | `{ name, email, password, role }` | `role` is `tenant` or `owner` |
| POST | `/auth/login` | `{ email, password }` | Returns `{ token, user }` |

### Tenant profile

| Method | Endpoint | Body | Role |
|---|---|---|---|
| PUT | `/tenant-profile` | `{ preferred_location, budget_min, budget_max, move_in_date?, notes? }` | tenant |
| GET | `/tenant-profile/me` | — | tenant |

### Listings

| Method | Endpoint | Body / Query | Role |
|---|---|---|---|
| POST | `/listings` | `{ location, rent, available_from, room_type, furnishing_status, description?, photo_urls? }` | owner |
| GET | `/listings/mine` | — | owner |
| PATCH | `/listings/:id/fill` | — | owner (marks listing as filled, hides it from search) |
| GET | `/listings` | `?location=&min_rent=&max_rent=` | tenant — returns listings ranked by cached/computed compatibility score |

### Interests

| Method | Endpoint | Body | Role |
|---|---|---|---|
| POST | `/interests` | `{ listing_id }` | tenant — triggers owner email (high-match variant above threshold) |
| GET | `/interests/mine` | — | tenant |
| GET | `/interests/received` | — | owner |
| PATCH | `/interests/:id` | `{ decision: "accepted" \| "declined" }` | owner — triggers tenant decision email |

### Chat

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/chat/threads` | Accepted-interest threads for the logged-in user |
| GET | `/chat/threads/:interestId/messages` | Message history for a thread |

Real-time messaging is over Socket.IO (not REST):

```js
const socket = io(API_URL, { auth: { token } });
socket.emit('chat:join', { interestId });
socket.emit('chat:message', { interestId, body }, (ack) => {});
socket.on('chat:message', (message) => {});
```

### Admin

| Method | Endpoint |
|---|---|
| GET | `/admin/users` |
| DELETE | `/admin/users/:id` |
| GET | `/admin/listings` |
| DELETE | `/admin/listings/:id` |
| GET | `/admin/activity` — platform-wide stats |

## Database schema

SQLite (via `node:sqlite`), tables:

- **users** — `id, name, email, password_hash, role (tenant/owner/admin), created_at`
- **tenant_profiles** — `id, user_id (FK, unique), preferred_location, budget_min, budget_max, move_in_date, notes, updated_at`
- **listings** — `id, owner_id (FK), location, rent, available_from, room_type, furnishing_status, description, photo_urls (JSON), is_filled, created_at`
- **compatibility_scores** — `id, tenant_id (FK), listing_id (FK), score, explanation, source (llm/rule_based), created_at` — unique on `(tenant_id, listing_id)` so a score is computed once and cached, not recomputed on every browse request
- **interests** — `id, tenant_id (FK), listing_id (FK), status (pending/accepted/declined), created_at, responded_at` — unique on `(tenant_id, listing_id)`
- **messages** — `id, interest_id (FK), sender_id (FK), body, created_at`

## LLM prompt & example I/O

Compatibility scoring calls Anthropic's Claude API (`claude-3-5-haiku-20241022`
by default) with this prompt template (built in `backend/src/services/llmService.js`):

```
Given this room listing: {"location":"Gomti Nagar","rent":10000,"available_from":"2026-08-01","room_type":"single","furnishing_status":"furnished"} and this tenant profile: {"preferred_location":"Gomti Nagar","budget_min":8000,"budget_max":12000,"move_in_date":"2026-08-01"}, compute a compatibility score from 0 to 100 based on budget and location match. Return JSON only, no prose, no markdown fences, in this exact shape: { "score": number, "explanation": string }. The explanation must be one short sentence (max 30 words).
```

**Example LLM output:**

```json
{ "score": 92, "explanation": "Rent falls comfortably within budget and the location is an exact match." }
```

**Fallback (rule-based) output when the LLM is unavailable, times out, or
returns an unparsable response** — same shape, so the frontend and DB never
need to know which path produced it:

```json
{
  "score": 100,
  "explanation": "Rule-based fallback: rent is within budget; exact location match.",
  "source": "rule_based"
}
```

The rule-based formula: up to 60 points for how well the rent sits inside
`[budget_min, budget_max]` (linear penalty outside the range), plus up to 40
points for location match (exact / partial substring / no match).

Each score is computed once per `(tenant, listing)` pair and cached in
`compatibility_scores`; browsing again reuses the cached row instead of
re-calling the LLM.

## Notes

- Passwords are hashed with bcrypt; auth uses signed JWTs.
- CORS is restricted to `CLIENT_URL` from `.env`.
- The seed script creates one admin account — change its password after first login in a real deployment.

## Deployment (for the hosted URL deliverable)

This repo is two separate deployables:

**Backend (Render/Railway free tier):**
1. Push this repo to GitHub.
2. Create a new Web Service from the `backend/` folder.
3. Build command: `npm install`. Start command: `npm start`.
4. Set env vars from `.env.example` (at minimum `JWT_SECRET`; add `ANTHROPIC_API_KEY`/`SMTP_*` if you have them — both are optional, the app degrades gracefully without them).
5. Make sure the platform's Node version is **22.5+** (for `node:sqlite`) — e.g. add a `"engines"` field (already present in `package.json`) or an `.nvmrc` with `22.12.0`.
6. Note: SQLite is a single file on local disk — fine for a demo/assignment, but on Render's free tier the filesystem is ephemeral (resets on redeploy). For anything long-lived, swap in a managed Postgres later.

**Frontend (Vercel):**
1. Import the `frontend/` folder as a Vercel project (framework preset: Vite).
2. Set `VITE_API_URL` to your deployed backend's URL.
3. Deploy — Vercel builds with `npm run build` and serves `dist/` automatically.

Update `CLIENT_URL` in the backend's env vars to your deployed frontend URL so CORS allows it.
