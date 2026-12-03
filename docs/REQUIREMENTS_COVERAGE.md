# VoiceBox — requirements coverage against the course specification

Audited against the requirements PDF (Web Engineering & Architecture, Level 3) and the code in
`feature/staff-seed` (commit e4deb86). Status: **done** = implemented and working, **partial** = exists
but incomplete for the wording of the requirement, **missing** = not built.

## 2.1 Frontend engineering

| Requirement (spec wording) | Status | Where it lives | Note |
|---|---|---|---|
| Component-based framework, reusable components, client-side routing | done | React 18 + Vite, `client/src/components/*`, `client/src/App.jsx` | 6 shared components (Layout, ProtectedRoute, StarRating, Stars, Toast, Skeleton) |
| Protected route guards | done | `client/src/components/ProtectedRoute.jsx`, routes in `App.jsx` | Frontend guard is cosmetic; the API re-checks every role |
| Responsive at 1440 / 768 / 375 | done | `client/src/styles.css` (`@media` 900px, 600px) | Verified with screenshots at all three widths (`docs/screenshots/`) |
| WCAG 2.1 AA contrast + keyboard navigation | partial | aria labels in Layout, StarRating, Toast, Skeleton; visible focus styles | No accessibility audit and no automated a11y test; contrast was chosen by eye, not measured |
| Interactive analytical dashboard with charts | done | `LecturerDashboard.jsx`, `DeanDashboard.jsx` (recharts: bars, line, pie) | Lecturer: per-criterion bars + semester trend. Dean: by category, per week, top lecturers |
| Server-side pagination | done | `server/src/routes/dean.js` (page/limit), `feedback.js` (page/limit) | Admin user list is capped at 200 rows, no pagination there |
| Multi-criteria filtering | done | dean: status + category; feedback: course + semester; admin: role | |
| Real-time form validation | partial | HTML `required`, `maxLength`, live error banners from the API | Validation fires on submit, not per keystroke |

## 2.2 Backend architecture and API

| Requirement | Status | Where it lives | Note |
|---|---|---|---|
| REST API, correct status codes, versioning `/api/v1` | done | `server/src/app.js`, all routes under `/api/v1/*` | |
| Centralised error handling | done | `server/src/middleware/errors.js` | Single error envelope `{error:{code,message}}` |
| Salted password hashing | done | bcrypt, `BCRYPT_ROUNDS=12` | |
| JWT + refresh token rotation | done | `server/src/routes/auth.js`, `middleware/auth.js` | Refresh token is an http-only cookie, hashed in `refresh_tokens`, old token revoked with `replaced_by` |
| 3+ roles with backend-enforced middleware | done | `middleware/auth.js` `requireRole(...)` | 5 roles: student, lecturer, ta, dean, admin |
| 3+ advanced workflows beyond CRUD | done | see below | 4 implemented |

Advanced workflows actually built:

1. **Real-time notifications over WebSocket** — `server/src/ws.js`, `client/src/hooks/useNotifications.js`, notification bell in the navbar.
2. **Background jobs** — `server/src/jobs.js` with `node-cron`: weekly per-lecturer issue summaries from comment keywords, plus email digests (nodemailer; needs SMTP/Resend key to actually send).
3. **Cloud file upload** — `server/src/routes/complaints.js` uploads evidence to Cloudinary and strips EXIF/GPS first (`utils/imageMeta.js`). Degrades to "no attachment" when `CLOUDINARY_URL` is unset.
4. **Email verification / account activation** — `migrations/003_email_verification.sql`, `routes/auth.js`, `utils/mailer.js`.

## 2.3 Database

| Requirement | Status | Where it lives | Note |
|---|---|---|---|
| 6–8 interrelated entities, one-to-many and many-to-many | done | `server/migrations/*.sql` | 12 tables; `course_lecturers` is the many-to-many between courses and staff |
| Foreign keys | done | every table | `ON DELETE CASCADE` / `SET NULL` chosen per relation |
| Schema validation | done | `express-validator` on all write routes, plus DB CHECK constraints (role, status, 1–5 stars) | |
| Migrations | done | 4 numbered SQL files + `npm run migrate` | |
| Seed scripts for realistic demo data | done | `server/src/seed.js`, `npm run seed` / `npm run seed:reset` | 42 accounts, 6 courses, 19 TAs, ~98 ratings, 15 complaints |
| Strategic indexing | done | 10 indexes on hot columns (feedback lecturer+course, complaints status, unread notifications, etc.) | |

## 2.4 Security, testing, code quality

| Requirement | Status | Where it lives | Note |
|---|---|---|---|
| SQL injection prevention | done | parameterised queries only (`pg` with `$1..$n`), no string-built SQL | |
| XSS sanitisation | done | `server/src/utils/sanitize.js` strips markup, control chars, bidi overrides on every free-text field | React escapes on render as the second layer |
| Strict CORS | done | `app.js`, single allowed origin from `CLIENT_URL` | |
| No secrets in Git | done | `.env.example` only, `.gitignore` covers `.env`, Render generates JWT secrets | |
| Rate limiting | done | global 600/15min on `/api`, stricter limiter on auth and on tracking-code lookups | |
| 15+ automated tests | done | 52 backend (jest+supertest) + 5 client (vitest) = 57 | Backend covers auth, RBAC, anonymity, feedback rules, complaints, TA scoping |
| GitHub with feature branches and PRs | partial | branches + PR #3 (merged) | The rubric also asks for *balanced contributions across all team members*; today the repo is single-author, so this is a real risk if the team has 2–4 members |

## 2.5 Cloud deployment and DevOps

| Requirement | Status | Where it lives | Note |
|---|---|---|---|
| Live HTTPS frontend + backend + managed DB | **missing** | `render.yaml`, `client/vercel.json` are ready | Needs her Neon / Render / Vercel accounts. Spec: automatic zero for this criterion and −25% on functional testing if it only runs on localhost |
| Automated CI/CD on push to main | partial | `.github/workflows/ci.yml` runs migrations + tests + client build on push/PR to main | Deploy itself relies on Render/Vercel git integration (auto-deploy on push), not an explicit deploy job in the workflow |
| Health-check endpoint | done | `GET /api/health` in `app.js` (checks the DB, returns 503 if down) | Render health check already points at it |
| README with live URLs, architecture diagram, test credentials | partial | `README.md` | Diagram and credentials are there; the Live URLs table still says "add after deployment" |

## 3. Milestone deliverables

| Milestone | Status | Where |
|---|---|---|
| M1: SRS, ERD, OpenAPI spec, wireframes | done | `docs/SRS.md`, `docs/ERD.md`, `docs/openapi.yaml` (+ live Swagger UI at `/api/docs`), `docs/WIREFRAMES.md` |
| M2: repo, migrations, seeders, RBAC endpoints, core routes, staging backend deploy | partial | all present except the staging deployment |
| M3: full frontend + advanced workflows + preliminary deploy | partial | all present except the preliminary deployment |
| M4: hardened HTTPS deploy, test suite, final report, 20-minute defence | partial | test suite done; deployment missing; report PDF is stale (see below); the walkthrough video is 1 min 39 s, not a 20-minute defence |

## 5. Submission package

| Item | Status | Note |
|---|---|---|
| Git repository link, instructor added as collaborator | partial | repo exists (private); instructor not added yet; the latest branch `feature/staff-seed` is still unpushed |
| Live production HTTPS URL | **missing** | nothing deployed |
| Demo credentials for Admin, Staff, User | done locally | in `README.md`; the hosted build must use a separate seed with fictional staff and non-documented passwords |
| Final PDF architectural report | partial | `docs/VoiceBox-Technical-Report.pdf` exists but is out of date: it still says "Capstone", says four roles (now five, with the TA role), and is only 2 pages |

## What the walkthrough video did not show

- Registration + email verification / account activation.
- The notification bell and the real-time WebSocket push.
- Admin actually creating a course or an account (the panel was shown, the actions were not).
- Pagination and filtering being used (dean inbox filters, lecturer feedback filters).
- The mobile 375px layout.
- Evidence attachment upload to Cloudinary, and the EXIF-stripping step.
- Loading and error states, and the 404 page.
- The dashboards in Arabic (they were shown in English).
- The anonymity reasoning itself: hashed tracking codes, day-only timestamps, the 5-response minimum for showing results.
