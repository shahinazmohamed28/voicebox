# VoiceBox

Anonymous academic feedback and complaints platform for universities.

Students rate lecturers and file complaints to the dean without their identity ever being exposed. Feedback rows and complaint rows contain **no student reference at all**; a separate, unlinked table only records *that* a student submitted feedback for a course (to prevent duplicates), never *what* they wrote.

## Screenshots

| Landing | Lecturer dashboard | Dean inbox |
|---|---|---|
| ![Landing](docs/screenshots/landing.png) | ![Lecturer dashboard](docs/screenshots/lecturer-dashboard.png) | ![Dean inbox](docs/screenshots/dean-inbox.png) |

| Admin panel | Track a complaint | Give feedback |
|---|---|---|
| ![Admin panel](docs/screenshots/admin-panel.png) | ![Track a complaint](docs/screenshots/track-complaint.png) | ![Give feedback](docs/screenshots/give-feedback.png) |

| Arabic (RTL) landing | Arabic lecturer dashboard | How anonymity works |
|---|---|---|
| ![Arabic landing](docs/screenshots/landing-arabic.png) | ![Arabic dashboard](docs/screenshots/lecturer-dashboard-arabic.png) | ![How anonymity works](docs/screenshots/how-anonymity-works.png) |

| Mobile landing | Mobile dashboard | 404 page |
|---|---|---|
| ![Mobile landing](docs/screenshots/mobile-landing.png) | ![Mobile dashboard](docs/screenshots/mobile-dashboard.png) | ![404 page](docs/screenshots/404-page.png) |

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

Seeded demo tracking codes: `VB-DEMO1234`, `VB-DEMO2000`, `VB-DEMO3000`, `VB-DEMO4000` (more are printed when you run `npm run seed`).

## Stack

- **Frontend:** React 18 + Vite, React Router, Recharts, plain responsive CSS
- **Backend:** Node.js + Express, `/api/v1` versioning, centralized error handling
- **Database:** PostgreSQL, SQL migrations + seed script, 11 tables, foreign keys and indexes
- **Auth:** bcrypt password hashing, short-lived JWT access tokens, rotating refresh tokens in HTTP-only cookies, 4 roles with backend-enforced middleware, email verification on self-registration (provider-agnostic, see below)
- **Advanced features:** (1) WebSocket real-time notifications when the dean replies, (2) background job queue with node-cron: weekly keyword-summary computation and email digests, daily stale-complaint escalation, (3) cloud file uploads for complaint evidence via Cloudinary (optional, graceful fallback)
- **Security:** helmet, strict CORS, parameterized queries everywhere, rate limiting, profanity filter, daily submission caps, no secrets in git
- **Anonymity by design:** feedback and complaint rows carry no student id; a separate `feedback_participation` table records only *that* a student rated a course (duplicate guard), never *what* they wrote. EXIF/GPS metadata is stripped from evidence images, lecturers only see results once a course has at least 5 responses, and complaint owners are never exposed to the student. Public explainer page at `/how-anonymity-works`.
- **Bilingual UI:** full Arabic/English switch with automatic RTL layout, Cairo font, and translated charts and toasts. The choice is remembered per browser.
- **API docs:** interactive Swagger UI at `/api/docs` generated from `docs/openapi.yaml` (25 documented paths).
- **Observability:** structured `pino` request logs (pretty in dev, JSON in production), request ids, `/api/health` that checks the database and returns 503 when it is down.
- **UX details:** skeleton loaders instead of blank screens, toast notifications instead of `alert()`, custom 404 page, hover/press micro-animations on every button.
- **Testing:** 46 backend API tests (Jest + Supertest) + 5 frontend component tests (Vitest + Testing Library)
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
cd server && npm test      # 46 API tests (needs TEST_DATABASE_URL or DATABASE_URL)
cd client && npm test      # component tests
```

## Email (account activation)

Email is optional and provider-agnostic. Without a key the server logs the activation link to the console and returns it as `devVerifyUrl` outside production, so local demos and the test suite never need an account.

| Variable | Meaning |
|---|---|
| `EMAIL_PROVIDER` | `resend` or `brevo` (optional; inferred from whichever key is set) |
| `RESEND_API_KEY` | Resend API key (`re_...`) |
| `BREVO_API_KEY` | Brevo API key (fallback if no Resend key) |
| `EMAIL_FROM` | Verified sender, e.g. `VoiceBox <no-reply@yourdomain.com>` |

See `docs/EMAIL_SETUP_AR.md` for the five-minute setup.

## Deployment (free tier)

1. **Database (Neon):** create a project at neon.tech, copy the pooled connection string.
2. **Backend (Render):** New → Blueprint → pick this repo (`render.yaml` included). Set `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, optional `RESEND_API_KEY` / `BREVO_API_KEY`, `EMAIL_FROM` and `CLOUDINARY_URL`.
3. **Frontend (Vercel):** import `client/` as the root directory, set env `VITE_API_URL=https://<your-render-service>.onrender.com`.
4. Push to `main` — GitHub Actions runs the test suite, then Render/Vercel auto-deploy.

See `docs/` for the SRS, ERD, OpenAPI spec, wireframes, the Arabic defense guide (`docs/DEFENSE_GUIDE_AR.md`) and the Arabic team walkthrough (`docs/WALKTHROUGH_AR.md`).
