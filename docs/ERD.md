# VoiceBox — Entity Relationship Diagram (M1)

12 tables. The anonymity model is the core design decision: **no endpoint in the
system returns the student behind a `feedback` or `complaints` row.**

Two tables carry a student reference and are never exposed: `feedback_submissions`
(records only that a student rated a course, for duplicate prevention) and
`complaint_owners` (records who filed a complaint, so the student can be notified of
a reply and can list their own complaints). Migration 002 stores the feedback and
submission timestamps as day-only dates, so the two tables cannot be matched to each
other by time either.

Migration 003 adds `email_verifications` (token hash, expiry, used_at) for activation
emails; `schema_migrations` is the runner's bookkeeping table.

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
    complaints ||--o| complaint_owners : "notifies (student, hidden)"
    users ||--o{ notifications : "receives"
    users ||--o{ issue_summaries : "summarized (lecturer)"

    users {
        int id PK
        text name
        text email UK
        text password_hash
        text role "student | lecturer | dean | admin"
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
    }
    complaint_responses {
        int id PK
        int complaint_id FK
        int dean_id FK
        text message
        text new_status
    }
    complaint_owners {
        int complaint_id PK, FK
        int student_id FK "notifications only, never exposed"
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
- `notifications(user_id) WHERE read_at IS NULL` (partial) — unread badge
- `feedback_submissions UNIQUE(student_id, lecturer_id, course_id, semester)` — duplicate prevention
- `email_verifications(token_hash)` and `email_verifications(user_id)` — activation links
