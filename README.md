# VoiceBox

Anonymous academic feedback and complaints platform for universities.

Students rate lecturers and file complaints to the dean without their identity ever being exposed. Feedback rows and complaint rows contain **no student reference at all**; a separate, unlinked table only records *that* a student submitted feedback for a course (to prevent duplicates), never *what* they wrote.

## Screenshots

| Landing | Lecturer dashboard | Dean inbox |
|---|---|---|
| ![Landing](docs/screenshots/landing.png) | ![Lecturer dashboard](docs/screenshots/lecturer-dashboard.png) | ![Dean inbox](docs/screenshots/dean-inbox.png) |

| Admin panel | Track a complaint | Mobile |
|---|---|---|
| ![Admin panel](docs/screenshots/admin-panel.png) | ![Track a complaint](docs/screenshots/track-complaint.png) | ![Mobile](docs/screenshots/mobile-landing.png) |

## Live URLs

| Service | URL |
|---|---|
| Frontend | _add after deployment (Vercel)_ |
| Backend API | _add after deployment (Render)_ |
| Health check | `/api/health` |

## Test credentials (seeded demo data)

| Role | Email | Password |
|---|---|---|
| Student | `student@voicebox.dev` | `Student123!` |
| Lecturer | `lecturer@voicebox.dev` | `Lecturer123!` |
| Dean | `dean@voicebox.dev` | `Dean1234!` |
| Admin | `admin@voicebox.dev` | `Admin123!` |

Demo complaint tracking code: printed once when a complaint is submitted (see `server/src/seed.js` output: `VB-DEMO1234`).

## Stack

- **Frontend:** React 18 + Vite, React Router, Recharts, plain responsive CSS
- **Backend:** Node.js + Express, `/api/v1` versioning, centralized error handling
- **Database:** PostgreSQL, SQL migrations + seed script, 11 tables, foreign keys and indexes
- **Auth:** bcrypt password hashing, short-lived JWT access tokens, rotating refresh tokens in HTTP-only cookies, 4 roles with backend-enforced middleware
- **Advanced features:** (1) WebSocket real-time notifications when the dean replies, (2) background job queue with node-cron: weekly keyword-summary computation and email digests, daily stale-complaint escalation, (3) cloud file uploads for complaint evidence via Cloudinary (optional, graceful fallback)
- **Security:** helmet, strict CORS, parameterized queries everywhere, rate limiting, profanity filter, daily submission caps, no secrets in git
- **Testing:** 20 backend API tests (Jest + Supertest) + frontend component tests (Vitest + Testing Library)
- **DevOps:** GitHub Actions CI on every push, `render.yaml` + `vercel.json` for one-click deployment, health endpoint

## Repository layout

```
voicebox/
├── client/            # React SPA (Vite)
├── server/            # Express API + jobs + WebSockets
│   ├── migrations/    # SQL migrations
│   └── tests/         # Jest + Supertest API tests
├── docs/              # SRS, ERD, OpenAPI spec, wireframes, defense guide (Arabic)
├── .github/workflows/ # CI pipeline
└── render.yaml        # Render deployment blueprint
```

## Architecture

```mermaid
flowchart LR
    S[Student] -->|HTTPS| FE[React SPA on Vercel]
    L[Lecturer] -->|HTTPS| FE
    D[Dean] -->|HTTPS| FE
    A[Admin] -->|HTTPS| FE
    FE -->|REST /api/v1 + JWT| BE[Express API on Render]
    FE -->|WebSocket /ws| BE
    BE -->|SQL| DB[(PostgreSQL on Neon)]
    BE -->|SMTP| M[Email digests]
    BE -->|upload| C[Cloudinary evidence storage]
    CRON[node-cron jobs] --> BE
```

## Local development

Prerequisites: Node 20+, PostgreSQL 14+.

```bash
# 1. Database
createdb voicebox

# 2. Backend
cd server
cp .env.example .env       # fill in DATABASE_URL and secrets
npm install
npm run migrate
npm run seed               # prints demo tracking code
npm run dev                # http://localhost:4000

# 3. Frontend (second terminal)
cd client
npm install
npm run dev                # http://localhost:5173
```

Run the tests:

```bash
cd server && npm test      # 20 API tests (needs TEST_DATABASE_URL or DATABASE_URL)
cd client && npm test      # component tests
```

## Deployment (free tier)

1. **Database (Neon):** create a project at neon.tech, copy the pooled connection string.
2. **Backend (Render):** New → Blueprint → pick this repo (`render.yaml` included). Set `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, optional `SMTP_*` and `CLOUDINARY_URL`.
3. **Frontend (Vercel):** import `client/` as the root directory, set env `VITE_API_URL=https://<your-render-service>.onrender.com`.
4. Push to `main` — GitHub Actions runs the test suite, then Render/Vercel auto-deploy.

See `docs/` for the SRS, ERD, OpenAPI spec, wireframes and the Arabic defense guide (`docs/DEFENSE_GUIDE_AR.md`).
