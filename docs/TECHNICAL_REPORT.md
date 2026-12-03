# VoiceBox — Final Technical Report

**Anonymous Academic Feedback & Complaints Platform**
CS-3XX Web Engineering & Architecture — Course Project

---

## 1. Introduction

VoiceBox is a full-stack web platform that lets university students rate their lecturers and
report serious issues to the dean **without ever exposing their identity**. Anonymity is not a
toggle or a promise: it is a structural property of the database. A feedback row carries no
student reference at all, and a complaint carries one only when the student deliberately files
it in their name. For an anonymous complaint no role in the system — not even the
administrator — can trace the row back to its author.

The platform serves four roles:

| Role | Capabilities |
|---|---|
| Student | Rate courses/lecturers anonymously, file complaints to the dean, track complaint replies via a random code |
| Lecturer | View aggregated, anonymous dashboards: category averages, trends, top issues, comments |
| Dean | Private complaints inbox, reply to cases, manage statuses, view complaint analytics |
| Admin | Manage courses, accounts and lecturer assignments |

## 2. System Architecture

```
React 18 (Vite)  ──HTTPS──▶  Express API (/api/v1)  ──▶  PostgreSQL
     │                            │
     │                            ├── WebSocket (ws) — live notifications
     │                            ├── node-cron locally, Vercel Cron in production — summaries, digests, escalation
     │                            └── Cloudinary — complaint evidence uploads
```

- **Frontend:** React 18 + Vite, React Router with role-based protected routes, recharts for
  data visualization, a custom design system (Sora/Inter, CSS custom properties).
- **Backend:** Node.js + Express, layered as routes → middleware → database. Centralized error
  handling, consistent HTTP status codes, API versioning under `/api/v1`.
- **Database:** PostgreSQL, 12 normalized tables, accessed exclusively through parameterized
  queries (`pg`).
- **Real-time:** a `ws` WebSocket server shares the HTTP server; on a dean reply, the student
  holding the case's tracking-code session and the dean receive live notification events.

## 3. Database Design & the Anonymity Model

Twelve interrelated tables: `users`, `courses`, `course_lecturers` (many-to-many), `feedback`,
`feedback_submissions`, `complaints`, `complaint_responses`, `notifications`, `issue_summaries`,
`refresh_tokens`, `email_verifications` and the runner's `schema_migrations` — with foreign
keys, check constraints and indexes on the frequently filtered columns (course, lecturer,
semester, status).

The anonymity model separates three facts into three unlinked places:

1. **What was written** lives in `feedback` — with **no student column at all** — and in
   `complaints`, which carries `is_anonymous` (default true) and `reporter_id`. The database
   enforces the rule with `complaints_identity_check`
   (`CHECK (NOT is_anonymous OR reporter_id IS NULL)`), so an anonymous complaint cannot
   physically carry a reporter even if the API had a bug.
2. **That a student already rated a course** lives in `feedback_submissions` (prevents
   duplicates) — with no link to the feedback row.
3. **Tracking a complaint** uses a random code stored only as a SHA-256 hash; the plaintext
   code is shown once and never persisted.
4. **A named complaint is a declared exception**: it stores `reporter_id`, and the dean sees
   the student's name, email and 9-digit university ID (`users.university_id`, unique when
   set). The identity persists after the complaint is resolved, by design, and the UI warns
   the student before they submit. Migration 005 dropped `complaint_owners`, which had linked
   anonymous complaints back to their author.

Migrations (`npm run migrate`) build the schema from scratch; the seed script
(`npm run seed`) inserts realistic demo data (7 users, 4 courses, ratings, complaints, a
complaint with the known demo code `VB-DEMO1234`).

## 4. API Design

REST under `/api/v1`, grouped by domain: `auth`, `catalog`, `feedback`, `complaints`, `dean`,
`admin`, `notifications`, plus `/api/health` for uptime checks. The full contract is published
as `docs/openapi.yaml` (OpenAPI 3). Highlights:

- Server-side pagination and multi-criteria filtering (`/feedback/received?courseId=&semester=&page=`,
  `/dean/complaints?status=&category=`).
- Consistent error shape `{ error: { code, message } }` from a single error middleware.
- Role enforcement in backend middleware (`requireRole('dean')`) — never in the UI alone.

## 5. Security

- **Passwords:** bcrypt (12 rounds in production config).
- **Sessions:** short-lived JWT access tokens + rotating refresh tokens stored hashed; logout
  revokes the family.
- **OWASP:** parameterized queries everywhere (no string-built SQL), `helmet` headers, strict
  CORS allow-list, API rate limiting, profanity/abuse rejection on free-text input, output
  encoding by React, no secrets in the repository (`.env` git-ignored, `.env.example`
  committed).
- **Abuse controls:** one rating per student/course/lecturer/semester, daily feedback cap.

## 6. Advanced Features (beyond CRUD)

1. **Real-time notifications (WebSockets):** dean replies and escalation events push instantly
   to connected clients; the bell badge updates without a refresh.
2. **Background jobs:** a weekly job computes keyword summaries of comments and emails
   lecturers a digest; a daily job escalates complaints idle for more than 7 days. They run on
   `node-cron` locally and through protected `/api/v1/internal/cron/*` endpoints triggered by
   Vercel Cron in production.
3. **Cloud media uploads (Cloudinary):** complaint evidence (image/PDF) uploads via signed
   server-side stream; the database stores only the resulting URL.

## 7. Testing

66 automated tests, all passing:

- **Backend (Jest + supertest, real PostgreSQL):** 61 integration tests covering auth flows,
  RBAC rejection, feedback submission rules, anonymity guarantees (responses never include
  student identifiers), complaint lifecycle, tracking-code privacy, admin operations.
- **Frontend (Vitest + Testing Library):** 5 component tests covering login validation,
  protected-route redirection and the star-rating input.

CI (GitHub Actions) provisions a PostgreSQL service and runs both suites on every push to
`main`.

## 8. Deployment & DevOps

The system is deployed and running on free-tier infrastructure, with no card on file:

| Part | Where | URL |
|---|---|---|
| Frontend | Vercel (project `voiceboxapp`, root directory `client`, preset Vite) | https://voiceboxapp-shahinaz-mohamed.vercel.app |
| API | Vercel (project `voicebox-api`, root directory `server`) | https://voicebox-api-puce.vercel.app |
| Database | Neon (serverless PostgreSQL, pooled connection string) | private |

- The API is one Express app behind Vercel's Express preset: `server/src/index.js` imports
  express, exports the app, and skips `listen()`, the WebSocket server and the cron scheduler
  when `VERCEL` is set. Routes that need a socket fall back to polling.
- `CLIENT_URL` on the API project must equal the frontend origin, or CORS blocks the browser.
  Changing the client domain means updating that variable and redeploying the API.
- `/api/health` proves the database is reachable and returns
  `{"status":"ok","db":"up","dbLatencyMs":…}`; when the database is down it answers 503 with
  `{"status":"error","db":"down","dependency":"postgres","error":"…"}`, and a bad production
  configuration answers 500 with `{"stage":"init","dependency":"env","missingEnv":[…]}`.
- **CI/CD pipeline (two stages):** every push and pull request to `main` runs
  `.github/workflows/ci.yml` — a PostgreSQL service container, `npm run migrate && npm test`
  for the API (61 tests) and `npm test && npm run build` for the client (5 tests). Merging to
  `main` is the deploy trigger: Vercel builds and promotes a production deployment for both
  projects automatically, so a green CI run is followed by a live deployment with no manual
  step. A commit whose Git author is not the Vercel account owner is blocked from deploying,
  which is why every commit on `main` is authored by the repository owner.
- `Dockerfile` at the repository root remains as an alternative self-hosted path (build
  context = repository root, port 4000, migrations and seed on start); it is not the live
  deployment.

## 9. UI/UX

Custom design system: Sora display + Inter body type, gradient brand, layered shadows,
entrance animations and micro-animated interactive states. Fully responsive at 1440 / 768 /
375 px, keyboard navigable with visible focus rings, aria-labeled custom controls, and
dashboards built on recharts with themed tooltips and gradient fills.

## 10. Conclusion

VoiceBox meets the course brief's definition of a production-grade system: a realistic multi-user
domain, a relational model with a deliberate anonymity architecture, enforced RBAC, real-time
and scheduled processing, a tested API, and a polished, accessible interface. It is deployed and
reachable over public HTTPS — React on Vercel, the Express API on Vercel, PostgreSQL on Neon —
with the demo data seeded and the CI pipeline running on every push.

## 11. Future work

- **Let a student anonymize a named complaint after it is resolved.** Today a named complaint
  keeps the student's name, email and university ID visible to the dean permanently, which is
  the declared rule. A future version could let the student revoke that link once the case is
  closed, turning the row into an anonymous one (`is_anonymous = true`, `reporter_id = NULL`)
  while keeping the dean's replies and the audit trail of the status change.
- Move the WebSocket notifications to a platform that supports long-lived connections on the
  free tier, so the client does not need the polling fallback.
- Train and host the sentiment/urgency model described in the project plan, behind the same
  `/api/v1` contract, with the text stripped of names and numbers before it leaves the API.
