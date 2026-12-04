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
- **Email verification:** implemented and switched on by a single environment variable (`RESEND_API_KEY`, `BREVO_API_KEY` or `SMTP_HOST`). The public demo runs without a mail provider, which is why the UI says verification is optional and hides the resend button there; the API exposes only a `mailEnabled` boolean, never a key.
- **Identity scan on anonymous text.** A student can undo anonymity by typing an ID, email or
  phone number into a comment. `server/src/utils/identityScan.js` rejects those patterns
  (9-digit university ID including Arabic-Indic digits and `692 400 001` grouping, emails, Egyptian
  mobiles and `+` international numbers) with the stable error code `IDENTITY_IN_TEXT`, before
  anything is stored, and the response never echoes the text. A phrase that introduces a name
  ("my name is", "أنا اسمي") is accepted but returns `warnings: ["NAME_PHRASE"]`, and the form shows
  a live hint while the student types. It applies to anonymous complaints and to feedback
  comments; a complaint filed in the student's own name is not scanned. It is plain pattern
  matching, not ML. Limits: a name with no introducing phrase, a number spelled out in words or an
  obfuscated email ("name at gmail dot com") is not caught, so the UI still tells students not to
  write identifying details. Tests: `server/tests/identityScan.test.js`, `client/src/test/identityHint.test.js`.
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
4. **Machine learning on complaint text (sentiment + urgency).** Every complaint is scored at
   submit time from its subject and body only, and the dean's inbox shows the urgency label,
   filters on it and sorts by it. Sentiment is still computed and stored on the complaint row,
   but it was removed from the dean's view on purpose (see "Why sentiment is hidden" below).

   - **Sentiment** is a TF-IDF + softmax classifier trained offline on 4,883 public polarity
     rows: 2,840 negative and 2,043 positive, from Arabic tweets (ASTD) and English review
     sentences (SST-2). Vocabulary: 12,245 unigram and bigram terms. On a held-out test set of
     489 rows the accuracy is **0.7485**; per class, negative precision 0.739 / recall 0.855 /
     F1 0.793 and positive precision 0.766 / recall 0.612 / F1 0.681. The confusion matrix is in
     `ml/sentiment_metrics.md`.
   - **Urgency** is a three-class model (low / medium / high) trained on a hand-written bilingual
     seed set of 113 complaint sentences labelled against a published rubric. 5-fold
     cross-validation gives **accuracy 0.5752** (low F1 0.615, medium 0.438, high 0.636); it is
     weaker than the sentiment model because the seed set is small, and it is paired with a
     published rule overlay that forces "high" on explicit harassment, threat, assault, bribery
     or safety terms and raises an ignored or repeated problem to at least "medium". Metrics:
     `ml/urgency_metrics.md`.
   - **Where it runs.** Training is Python, standard library only (`ml/build_*.py`), and produces
     two JSON artifacts (778 KB and 112 KB) under `server/ml/models/`. The API re-implements the
     same tokeniser and vectoriser in JavaScript (`server/src/ml/scorer.js`), so scoring is a
     dot product per term: no Python runtime, no GPU and no network call on Vercel Hobby.
   - **Anonymity.** The scorer receives only `subject` and `body`. It never reads a name, an
     email or a university ID, its output is written onto the complaint row, and an anonymous
     complaint has no reporter column to join the result back to. A test asserts that the
     scorer's output keys and values contain no identity field (`server/tests/ml.test.js`).
   - **Limits.** Public training text is tweets and reviews, not university complaints, so the
     sentiment accuracy on complaint text is lower than the held-out 0.7485 (and complaints are
     almost always negative, so the label says little there). The urgency seed set is written by
     the author, and free text that names its author is still free text. The labeling sheet
     (`ml/labeling-sheet.csv`, 100 real sentences) is empty: nobody has labeled it yet, and
     growing the urgency seed set from it is future work and the cheapest way to raise the
     urgency numbers.
   - **Why sentiment is hidden from the dean.** The model was trained on tweets and movie
     reviews, and nearly every complaint is negative, so the label adds almost no information.
     It was also wrong on the cases that matter most: it labelled a harassment complaint and a
     complaint about taking money for grades as positive. A wrong "positive" next to a serious
     complaint is worse than no label, so the column, the filter and the line in the detail
     panel are gone. The model, the scoring and the database columns stay, as a documented
     experiment; its metrics and confusion matrix (`ml/sentiment_metrics.md`: negative 235
     correct / 40 wrong, positive 131 correct / 83 wrong on 489 held-out rows) are unchanged.
   - **Sentiment on lecturer feedback comments (migration 007).** The sentiment idea moved to
     where it is useful: the free-text comment on lecturer feedback. At submit time the comment
     text alone (no stars, student or course) gets a `positive` or `negative` label, stored in
     `feedback.comment_sentiment` the same way urgency is stored on complaints, and existing rows
     were labelled by `server/src/backfill-feedback-sentiment.js`. The scorer
     (`server/src/ml/feedbackSentiment.js`) first checks a small English and Arabic word list
     with negation ("مش واضح", "not clear"); if that is not decisive it uses the TF-IDF model
     above, but only when it is at least 70% confident. The reason for the word list is that the
     model alone mislabelled plain cases such as "boring and unreadable" as positive. Comments
     under 3 words or 10 letters, empty comments and mixed comments get no label. A comment is
     treated as mixed when it has both positive and negative words around a contrast word
     ("but", "بس", "لكن"); the first version guessed a side and mislabelled such comments.
     The label appears only in the lecturer's received-feedback view, and only when the
     five-response gate is open; below five the API returns no rows at all. Students and the dean
     get 403 on that endpoint. Tests: `server/tests/feedbackSentiment.test.js`.
     **Limits:** the model was trained on tweets and movie reviews, not teaching feedback; sarcasm,
     mixed opinions and dialect words outside the list are missed; a missing label means "not
     sure", not "neutral"; and it has not been measured on real student comments, so there is no
     accuracy figure for it.
   - **Rule overlay.** Its signals match whole words (Arabic prefixes such as و ب ل ال are
     allowed), not fragments, so "سريع" (fast) is not read as "سري" (secret). It also covers
     bribery phrased without the word "bribe", such as "فلوس مقابل درجات" or "money for grades".

## 7. Testing

101 automated tests (88 backend, 13 frontend), all passing:

- **Backend (Jest + supertest, real PostgreSQL):** 88 integration tests covering auth flows,
  RBAC rejection, feedback submission rules, anonymity guarantees (responses never include
  student identifiers), complaint lifecycle, tracking-code privacy, admin operations.
- **Frontend (Vitest + Testing Library):** 13 component tests covering login validation, notification text and API error messages in Arabic and English,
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
- **What runs where.** Vercel functions are serverless and cannot keep a WebSocket open, so on
  the deployed site WebSocket is **not used**: the client polls the notifications endpoint every
  30 seconds, and the scheduled jobs run through the secret-protected `/internal` cron routes.
  Locally the same code runs a real `ws` server at `/ws` and node-cron. Moving to a host with
  long-lived connections is listed under future work.
- `CLIENT_URL` on the API project must equal the frontend origin, or CORS blocks the browser.
  Changing the client domain means updating that variable and redeploying the API.
- `/api/health` proves the database is reachable and returns
  `{"status":"ok","db":"up","dbLatencyMs":…}`; when the database is down it answers 503 with
  `{"status":"error","db":"down","dependency":"postgres","error":"…"}`, and a bad production
  configuration answers 500 with `{"stage":"init","dependency":"env","missingEnv":[…]}`.
- **CI/CD pipeline (two stages):** every push and pull request to `main` runs
  `.github/workflows/ci.yml` — a PostgreSQL service container, `npm run migrate && npm test`
  for the API (88 tests) and `npm test && npm run build` for the client (13 tests). Merging to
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

## Known limitations

- **Urgency model.** Trained on a hand-written seed of 113 bilingual complaint sentences;
  5-fold cross-validation accuracy is 0.575, so it is a triage aid, not a verdict. The rule
  overlay (explicit harassment, threat, bribery or safety words force "high") exists because the
  model alone is weak, and it matches words, so a complaint that avoids those words can still
  rank low.
- **Sentiment.** The models were trained on tweets and movie reviews, not university text;
  held-out accuracy 0.7485 does not carry over to complaints or teaching comments. It is hidden
  from the dean for that reason and used only as a lecturer-side label on feedback comments,
  where no label means "not sure".
- **Feedback comment labels** use a small word list plus the model at 70% confidence; sarcasm,
  mixed opinions and dialect words outside the list are missed, and it has no measured accuracy
  on real student comments.
- **Identity scan** catches IDs, emails and phones, not every way a student could identify
  themselves in free text (see section 5), so anonymity of the free text still depends partly on the writer.
- **Notifications** are polled every 30 seconds on the deployed site (no WebSocket on Vercel).
- **Named complaints** keep the student's identity with the dean after resolution (a declared
  rule); anonymising them after resolution is future work.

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
