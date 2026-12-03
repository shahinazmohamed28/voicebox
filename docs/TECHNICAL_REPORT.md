# VoiceBox — Final Technical Report

**Anonymous Academic Feedback & Complaints Platform**
CS-3XX Web Engineering & Architecture — Course Project

---

## 1. Introduction

VoiceBox is a full-stack web platform that lets university students rate their lecturers and
report serious issues to the dean **without ever exposing their identity**. Anonymity is not a
toggle or a promise: it is a structural property of the database. Feedback rows and complaint
rows contain no student reference whatsoever, so no role in the system — not even the
administrator — can trace a submission back to its author.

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
     │                            ├── node-cron — weekly summaries, digests, escalation
     │                            └── Cloudinary — complaint evidence uploads
```

- **Frontend:** React 18 + Vite, React Router with role-based protected routes, recharts for
  data visualization, a custom design system (Sora/Inter, CSS custom properties).
- **Backend:** Node.js + Express, layered as routes → middleware → database. Centralized error
  handling, consistent HTTP status codes, API versioning under `/api/v1`.
- **Database:** PostgreSQL, 11 normalized tables, accessed exclusively through parameterized
  queries (`pg`).
- **Real-time:** a `ws` WebSocket server shares the HTTP server; on a dean reply, the student
  holding the case's tracking-code session and the dean receive live notification events.

## 3. Database Design & the Anonymity Model

Eleven interrelated tables: `users`, `courses`, `course_lecturers` (many-to-many), `feedback`,
`feedback_submissions`, `complaints`, `complaint_responses`, `notifications`,
`feedback_summaries`, `refresh_tokens`, `password_resets` — with foreign keys, check
constraints and indexes on the frequently filtered columns (course, lecturer, semester, status).

The anonymity model separates three facts into three unlinked places:

1. **What was written** lives in `feedback` / `complaints` — with **no student column at all**.
2. **That a student already rated a course** lives in `feedback_submissions` (prevents
   duplicates) — with no link to the feedback row.
3. **Tracking a complaint** uses a random code stored only as a SHA-256 hash; the plaintext
   code is shown once and never persisted.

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
2. **Background jobs (node-cron):** a weekly job computes keyword summaries of comments and
   emails lecturers a digest; a daily job escalates complaints idle for more than 7 days.
3. **Cloud media uploads (Cloudinary):** complaint evidence (image/PDF) uploads via signed
   server-side stream; the database stores only the resulting URL.

## 7. Testing

31 automated tests, all passing:

- **Backend (Jest + supertest, real PostgreSQL):** 26 integration tests covering auth flows,
  RBAC rejection, feedback submission rules, anonymity guarantees (responses never include
  student identifiers), complaint lifecycle, tracking-code privacy, admin operations.
- **Frontend (Vitest + Testing Library):** 5 component tests covering login validation,
  protected-route redirection and the star-rating input.

CI (GitHub Actions) provisions a PostgreSQL service and runs both suites on every push to
`main`.

## 8. Deployment & DevOps

- `render.yaml` (API + managed PostgreSQL) and `vercel.json` (SPA rewrites) make the cloud
  deployment a click-through; environment variables are documented in `server/.env.example`.
- `/api/health` returns uptime and server time for monitoring.
- GitHub Actions runs the test suites on every push, the first half of the CI/CD pipeline.

## 9. UI/UX

Custom design system: Sora display + Inter body type, gradient brand, layered shadows,
entrance animations and micro-animated interactive states. Fully responsive at 1440 / 768 /
375 px, keyboard navigable with visible focus rings, aria-labeled custom controls, and
dashboards built on recharts with themed tooltips and gradient fills.

## 10. Conclusion

VoiceBox meets the course brief's definition of a production-grade system: a realistic multi-user
domain, a relational model with a deliberate anonymity architecture, enforced RBAC, real-time
and scheduled processing, a tested API, and a polished, accessible interface — with the
remaining step being the public HTTPS deployment on Neon + Render + Vercel, for which every
artifact is prepared.
