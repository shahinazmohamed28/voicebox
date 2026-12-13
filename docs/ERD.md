# VoiceBox — Entity Relationship Diagram (M1)

11 tables. The anonymity model is the core design decision: **a `feedback` row never
carries a student reference, and a complaint carries one only when the student
deliberately files it in their name.**

`feedback_submissions` records only that a student rated a course (duplicate
prevention) and is never joined to `feedback`; migration 002 stores both timestamps as
day-only dates, so the two tables cannot be matched to each other by time either.

Complaints have two kinds since migration 005. `complaints.is_anonymous` defaults to
true and `complaints.reporter_id` stays NULL on those rows; the database enforces it
with `complaints_identity_check` (`CHECK (NOT is_anonymous OR reporter_id IS NULL)`),
so an anonymous complaint physically cannot carry a reporter. The same migration
dropped `complaint_owners`: anonymous complaints are followed by tracking code only,
named complaints from the student's own account. Students carry a 9-digit
`users.university_id`, unique when set, which the dean sees only on a named complaint.

Migration 003 adds `email_verifications` (token hash, expiry, used_at) for activation
emails; `schema_migrations` is the runner's bookkeeping table. The diagram below draws the
ten tables that carry relationships.

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ course_lecturers : "teaches (lecturer)"
    courses ||--o{ course_lecturers : "taught by"
    courses ||--o{ feedback : "receives"
    users ||--o{ feedback : "rated (lecturer)"
    users ||--o{ feedback_submissions : "submitted (student, dedupe only)"
    courses ||--o{ complaints : "about (optional)"
    users ||--o{ complaints : "about lecturer (optional)"
    complaints ||--o{ complaint_responses : "answered by dean"
    users ||--o{ complaints : "filed by (named complaints only)"
    users ||--o{ notifications : "receives"
    users ||--o{ issue_summaries : "summarized (lecturer)"

    users {
        int id PK
        text name
        text email UK
        text password_hash
        text role "student | lecturer | ta | dean | admin"
        text university_id "9 digits, UNIQUE when set (partial index)"
        timestamptz created_at
    }
    refresh_tokens {
        int id PK
        int user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at "rotation: old token revoked on use"
    }
    courses {
        int id PK
        text code UK
        text name
        text semester
    }
    course_lecturers {
        int id PK
        int course_id FK
        int lecturer_id FK
    }
    feedback {
        int id PK
        int course_id FK
        int lecturer_id FK
        text semester
        smallint overall_stars "1-5, CHECK constraint"
        smallint speed_stars
        smallint clarity_stars
        smallint interaction_stars
        smallint organization_stars
        text comment "NO student column: anonymous by design"
        text comment_sentiment "positive/negative from the comment text only, NULL = no label (migration 007)"
    }
    feedback_submissions {
        int id PK
        int student_id FK "dedupe only, NEVER joined to feedback"
        int lecturer_id FK
        int course_id FK
        text semester
    }
    complaints {
        int id PK
        text tracking_code_hash UK "SHA-256; plaintext code shown once"
        text category
        text subject
        text body
        text attachment_url
        text status "new | under_review | resolved"
        boolean escalated
        boolean is_anonymous "default true; CHECK: true => reporter_id NULL"
        int reporter_id FK "set only when filed in the student's name"
    }
    complaint_responses {
        int id PK
        int complaint_id FK
        int dean_id FK
        text message
        text new_status
    }
    notifications {
        int id PK
        int user_id FK
        text type
        jsonb payload
        timestamptz read_at
    }
    issue_summaries {
        int id PK
        int lecturer_id FK
        text semester
        text keyword
        int mentions "computed weekly by background job"
    }
```

## Relationships

- **One-to-many:** users→refresh_tokens, courses→feedback, users(lecturer)→feedback,
  complaints→complaint_responses, users→notifications.
- **Many-to-many:** courses↔lecturers via `course_lecturers`.
- **Integrity:** all FKs enforced; `ON DELETE CASCADE` where children are meaningless
  without parents, `ON DELETE SET NULL` on complaints' optional course/lecturer so history
  survives account cleanup.

## Indexes (beyond PKs)

- `feedback(lecturer_id, course_id)` and `feedback(semester)` — dashboard queries
- `complaints(status, created_at)` and `complaints(lecturer_id)` — dean inbox and analytics
- `complaints.tracking_code_hash UNIQUE` — constant-time tracking lookups
- `complaints(reporter_id) WHERE reporter_id IS NOT NULL` (partial) — a student's own named complaints
- `users(university_id) UNIQUE WHERE university_id IS NOT NULL` (partial) — one account per university ID
- `notifications(user_id) WHERE read_at IS NULL` (partial) — unread badge
- `feedback_submissions UNIQUE(student_id, lecturer_id, course_id, semester)` — duplicate prevention
- `email_verifications(token_hash)` and `email_verifications(user_id)` — activation links
