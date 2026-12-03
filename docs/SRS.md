# VoiceBox — Software Requirements Specification (M1)

## 1. Problem statement

University students often face teaching problems (fast pacing, unclear explanations, low
interaction) and sometimes serious issues (unfair grading, inappropriate conduct,
discrimination), but they stay silent out of fear of consequences. VoiceBox gives them a
safe, structured channel: feedback goes **only** to the lecturer concerned, complaints go
**only** to the dean, and the student's identity is never attached to what they write.

## 2. Actors & roles

| Role | Capabilities |
|---|---|
| Student | Register/login, submit anonymous feedback (stars per category + optional comment), file anonymous complaints, follow complaint status via a random tracking code, receive live notifications when the dean replies |
| Lecturer / TA | Login, see only their own feedback: category averages, per-course table, semester-over-semester trend, auto keyword summary, all comments (paginated, filterable) |
| Dean | Login, see complaints inbox (filter by status/category, paginated), reply to complaints and set status, see analytics (by category, per week, most-complained lecturers) |
| Admin | Manage courses, lecturer accounts and assignments, delete accounts and abusive feedback. Can never see who wrote anything |

## 3. Functional requirements

1. **Auth & RBAC.** Registration (student/lecturer self-service; dean/admin created by admins), login, JWT access tokens (15 min) + rotating refresh tokens in HTTP-only cookies. Four roles enforced by backend middleware on every route.
2. **Feedback module.** Student picks course + lecturer, rates 5 categories (1–5 stars), optional comment. One submission per (student, course, lecturer, semester). Daily cap of 10 submissions. Profanity filter rejects abusive text.
3. **Complaints module.** Student files a complaint (category, subject, body, optional course/lecturer, optional evidence upload). System returns a random tracking code shown once. Anyone holding the code can view status and dean replies.
4. **Anonymity model.** `feedback` rows carry no student reference at all; `feedback_submissions` records only that a submission happened (duplicate prevention) and is never joined to feedback. A complaint is anonymous by default: `complaints.is_anonymous` (default true) with `complaints.reporter_id` set only when the student chooses to file in their name, and the database enforces the rule through the `complaints_identity_check` constraint (`NOT is_anonymous OR reporter_id IS NULL`), so an anonymous complaint physically cannot carry a reporter. Anonymous complaints are followed by tracking code only (stored as SHA-256 hashes, plaintext shown once); named complaints are listed from the student's own account. Students carry a 9-digit `users.university_id` with a unique partial index, shown to the dean only on a named complaint. `complaint_owners` no longer exists; migration 005 dropped it.
5. **Lecturer dashboard.** Aggregated metrics (avg per category, per course), semester comparison line chart, most-mentioned issues (weekly background job), comment feed with pagination and filters.
6. **Dean dashboard.** Inbox with pagination/filters, reply workflow with status transitions (new → under_review → resolved), analytics (category pie, weekly trend, top lecturers), automatic escalation of complaints idle for 7+ days.
7. **Admin module.** CRUD for courses, account creation, lecturer↔course assignment, feedback moderation.
8. **Notifications.** Real-time WebSocket push + persisted inbox when the dean replies or complaints escalate.
9. **Background jobs.** Weekly: keyword summary computation + email digest to lecturers. Daily: stale-complaint escalation.

## 4. Non-functional requirements

- **Security:** bcrypt hashing, parameterized queries only, helmet, strict CORS, rate limiting (global + stricter on auth), input validation, no secrets in git, evidence uploads via Cloudinary signed API.
- **Performance:** indexes on hot columns (`feedback(lecturer_id, course_id)`, `complaints(status)`, tracking hash unique index, partial index on unread notifications), server-side pagination.
- **Responsiveness & accessibility:** layouts at 1440/768/375px, keyboard-navigable controls, visible focus rings, WCAG AA contrast.
- **Reliability:** centralized error shape `{error:{code,message}}`, proper HTTP status codes, `/api/health` health check, CI pipeline running 26 backend + 5 frontend tests on every push.

## 5. Tech stack

React 18 + Vite + React Router + Recharts · Node.js + Express · PostgreSQL (migrations + seed) ·
JWT + bcrypt · WebSockets (ws) · node-cron + nodemailer · Cloudinary (optional) · Jest/Supertest + Vitest ·
GitHub Actions · Render (API) + Vercel (SPA) + Neon (DB).

## 6. Out of scope (this semester)

Multi-university tenancy, SSO/LDAP, mobile native apps, Arabic UI localization.
