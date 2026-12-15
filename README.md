# VoiceBox

Anonymous academic feedback and complaints platform for universities.

Students rate lecturers and file complaints to the dean without their identity ever being exposed. A feedback row contains **no student reference at all**; a separate, unlinked table only records *that* a student submitted feedback for a course (to prevent duplicates), never *what* they wrote. A complaint is anonymous by default, and a student who chooses to file in their own name is warned first: the dean then sees their name, email and university ID, and that link stays after the case is resolved.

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
| Frontend (Vercel, root `client`) | https://voiceboxapp-shahinaz-mohamed.vercel.app |
| API (Vercel, root `server`) | https://voicebox-api-puce.vercel.app |
| Health check | https://voicebox-api-puce.vercel.app/api/health |
| API docs (Swagger UI) | https://voicebox-api-puce.vercel.app/api/docs/ |
| Database | Neon PostgreSQL (private) |

## Test credentials (seeded demo data)

The public deployment runs the seed with `SEED_PROFILE=hosted`, which builds fictional staff and
students and takes every password from an environment variable (`SEED_ADMIN_PASSWORD`,
`SEED_DEAN_PASSWORD`, `SEED_LECTURER_PASSWORD`, `SEED_TA_PASSWORD`, `SEED_STUDENT_PASSWORD`).
Those passwords are deliberately **not** published here, so the demo cannot be taken over from
the README; the owner keeps the single password used for all five variables.

| Role | Email | Notes |
|---|---|---|
| Admin | `admin@example.com` | System Administrator |
| Dean | `dean@example.com` | Dean of Students |
| Lecturer | `lecturer1@example.com` … `lecturer7@example.com` | 7 fictional lecturers |
| TA | `teaching.assistant.1@example.com` … | 19 teaching assistants |
| Student | `student1@example.com` … `student14@example.com` | university IDs `692400001` … `692400014` |

Running the seed locally without `SEED_PROFILE=hosted` builds the private roster instead, with
the documented local defaults `admin@voicebox.dev` / `Admin123!`, `dean@voicebox.dev` /
`Dean1234!`, `lecturer@voicebox.dev` / `Lecturer123!`, `student@voicebox.dev` / `Student123!`.
Seeded demo tracking codes: `VB-DEMO1234`, `VB-DEMO2000`, `VB-DEMO3000`, `VB-DEMO4000` (more are printed when you run `npm run seed`).

## Stack

- **Frontend:** React 18 + Vite, React Router, Recharts, plain responsive CSS
- **Backend:** Node.js + Express, `/api/v1` versioning, centralized error handling
- **Database:** PostgreSQL, SQL migrations + seed script, 11 tables, foreign keys, check constraints and indexes
- **Auth:** bcrypt password hashing, short-lived JWT access tokens, rotating refresh tokens in HTTP-only cookies, 5 roles with backend-enforced middleware, email verification on self-registration (provider-agnostic, see below)
- **Advanced features:** (1) WebSocket real-time notifications when the dean replies, (2) background job queue with node-cron: weekly keyword-summary computation and email digests, daily stale-complaint escalation, (3) cloud file uploads for complaint evidence via Cloudinary (optional, graceful fallback)
- **Security:** helmet, strict CORS, parameterized queries everywhere, rate limiting, profanity filter, daily submission caps, no secrets in git
- **Anonymity by design:** feedback rows carry no student id; a separate `feedback_submissions` table records only *that* a student rated a course (duplicate guard), never *what* they wrote. Complaints are anonymous by default (`is_anonymous`, `reporter_id`, enforced by the `complaints_identity_check` constraint); a named complaint stores the reporter and shows the dean their name, email and 9-digit university ID, permanently, after an explicit warning in the UI. EXIF/GPS metadata is stripped from evidence images, lecturers only see results once a course has at least 5 responses, and anonymous complaints are never linked to an account. Public explainer page at `/how-anonymity-works`.
- **Bilingual UI:** full Arabic/English switch with automatic RTL layout, Cairo font, and translated charts and toasts. The choice is remembered per browser.
- **API docs:** interactive Swagger UI at `/api/docs` generated from `docs/openapi.yaml` (25 documented paths).
- **Observability:** structured `pino` request logs (pretty in dev, JSON in production), request ids, `/api/health` that checks the database and returns 503 when it is down.
- **UX details:** skeleton loaders instead of blank screens, toast notifications instead of `alert()`, custom 404 page, hover/press micro-animations on every button.
- **Machine learning (bonus):** every complaint is scored from its text only — sentiment
  (TF-IDF + softmax, 0.749 accuracy on a held-out public test set) and urgency (low/medium/high,
  0.575 cross-validated on a hand-written seed set plus a published rule overlay). The dean's
  inbox shows the urgency label, filters on it and sorts by it; sentiment is still computed and
  stored but deliberately hidden from the dean (see the technical report). Training is Python standard
  library (`ml/`), the artifacts are JSON under `server/ml/models/`, and the API scores in
  JavaScript (`server/src/ml/scorer.js`) — see `ml/DATA.md` and the technical report.
  Sentiment is applied to **lecturer feedback comments** instead: each comment gets a positive or
  negative label (a word list first, the model only when it is at least 70% sure), shown to the
  lecturer next to the comment and only once the five-response gate is open. Empty, very short,
  mixed or unsure comments get no label. The dean sees nothing new. Limits: the model was
  trained on tweets and reviews, sarcasm and unlisted dialect words are missed, and no label
  means "not sure", not "neutral".
- **Anonymous text check:** anonymous complaints and feedback comments are scanned server-side; a university ID (also in Arabic digits), email or phone number is rejected with `IDENTITY_IN_TEXT`, and a phrase like "my name is" / "أنا اسمي" is accepted with a warning. Named complaints are not scanned. Pattern matching only; it cannot catch every way to identify yourself.
- **Testing:** 102 backend API tests (Jest + Supertest) + 18 frontend component tests (Vitest + Testing Library)
- **DevOps:** GitHub Actions CI on every push and pull request, then Vercel builds and promotes both projects on merge to `main` (see the pipeline below)

## Repository layout

```
voicebox/
├── client/            # React SPA (Vite)
├── server/            # Express API + jobs + WebSockets
│   ├── migrations/    # SQL migrations
│   └── tests/         # Jest + Supertest API tests
├── ml/                # model training (Python, stdlib only), data notes, metrics, labeling sheet
├── docs/              # SRS, ERD, OpenAPI spec, wireframes, defense guide (Arabic)
├── .github/workflows/ # CI pipeline (tests on push and PR)
├── Dockerfile         # alternative self-hosted path (not the live deployment)
└── render.yaml        # legacy Render blueprint, kept for reference only
```

## Architecture

```mermaid
flowchart LR
    S[Student] -->|HTTPS| FE[React SPA on Vercel]
    L[Lecturer] -->|HTTPS| FE
    D[Dean] -->|HTTPS| FE
    A[Admin] -->|HTTPS| FE
    FE -->|REST /api/v1 + JWT| BE[Express API on Vercel]
    FE -.->|polling on Vercel, WebSocket /ws locally| BE
    BE -->|SQL| DB[(PostgreSQL on Neon)]
    BE -->|SMTP| M[Email digests]
    BE -->|upload| C[Cloudinary evidence storage]
    CRON[Vercel Cron] -->|bearer CRON_SECRET| BE
```

## Local development

Prerequisites: Node 20+, PostgreSQL 14+.

```bash
# 1. Database (run once; skip the CREATE ROLE line if the role already exists)
psql postgres -c "CREATE ROLE voicebox LOGIN PASSWORD 'voicebox' CREATEDB;"
createdb -O voicebox voicebox

# 2. Backend
cd server
cp .env.example .env       # the defaults work locally: DATABASE_URL, dev JWT secrets, CLIENT_URL
npm install
npm run migrate
npm run seed               # prints the demo logins and the demo tracking codes
node src/backfill-scoring.js             # urgency on the seeded complaints
node src/backfill-feedback-sentiment.js  # sentiment labels on the seeded comments
npm run dev                # http://localhost:4000

# 3. Frontend (second terminal)
cd client
npm install
npm run dev                # http://localhost:5173
```

Run the tests:

```bash
cd server && npm test      # 102 API tests (needs TEST_DATABASE_URL or DATABASE_URL)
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

## Deployment (free tier, as deployed)

| Part | Platform | Settings |
|---|---|---|
| Database | Neon | pooled connection string, used as `DATABASE_URL` |
| API | Vercel project `voicebox-api`, root directory `server` | framework preset Express, no build command |
| Frontend | Vercel project `voiceboxapp`, root directory `client` | framework preset Vite, `VITE_API_URL=https://voicebox-api-puce.vercel.app` |

API environment variables: `DATABASE_URL` (pooled Neon string), `JWT_ACCESS_SECRET`,
`JWT_REFRESH_SECRET`, `CLIENT_URL`, `CRON_SECRET`, `NODE_ENV=production`, `SEED_PROFILE=hosted`
and the five `SEED_*_PASSWORD` variables used the one time the seed runs. Optional:
`RESEND_API_KEY` / `BREVO_API_KEY`, `EMAIL_FROM`, `CLOUDINARY_URL`.

**What runs where.** Both projects are on Vercel (serverless). A serverless function cannot hold a
WebSocket open, so on Vercel the WebSocket server and the cron scheduler do **not** run: the
client polls `/notifications` every 30 seconds instead, and the weekly summary job is triggered
through the protected `/internal` cron routes. Run locally (`npm run dev`), the same code uses a
real WebSocket at `/ws` and node-cron.

`CLIENT_URL` must equal the frontend origin exactly (`https://voiceboxapp-shahinaz-mohamed.vercel.app`).
If the client moves to another domain, update `CLIENT_URL` and redeploy the API, otherwise the
browser blocks every call with a CORS error.

The seed runs once per empty database and skips a database that already has users, so a fresh
Neon project needs `npm run migrate && npm run seed` executed once against it (from a laptop,
or through the container `CMD`), not on every deploy.

### CI/CD pipeline

1. A push or pull request to `main` starts `.github/workflows/ci.yml`: a PostgreSQL 16 service
   container, then `npm run migrate && npm test` in `server` (102 tests) and
   `npm test && npm run build` in `client` (18 tests).
2. A merge to `main` is the deploy trigger. Vercel builds and promotes a production deployment
   for both projects automatically, so a green CI run is followed by a live deployment with no
   manual step and no deploy secret to manage.
3. Vercel refuses to build a commit whose Git author is not the account owner, so commits on
   `main` are authored by the repository owner.

### Alternative: self-hosted container

`Dockerfile` at the repository root builds the API for any container host (build context =
repository root, port 4000, runs migrations and the seed on start). It is not the live
deployment; the Vercel setup above is.

See `docs/` for the SRS, ERD, OpenAPI spec, wireframes, the Arabic defense guide (`docs/DEFENSE_GUIDE_AR.md`) and the Arabic team walkthrough (`docs/WALKTHROUGH_AR.md`).
