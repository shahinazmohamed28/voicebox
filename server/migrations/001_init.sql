-- VoiceBox schema
-- Anonymity model: feedback and complaints carry NO student reference.
-- feedback_submissions only records that a student submitted feedback for a
-- (course, lecturer, semester) once, and is never joinable to a feedback row.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student','lecturer','dean','admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  replaced_by INTEGER REFERENCES refresh_tokens(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);

CREATE TABLE IF NOT EXISTS courses (
  id         SERIAL PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  semester   TEXT NOT NULL,           -- e.g. 'Fall 2026'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- many-to-many: a course can have several lecturers, a lecturer teaches many courses
CREATE TABLE IF NOT EXISTS course_lecturers (
  id          SERIAL PRIMARY KEY,
  course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lecturer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (course_id, lecturer_id)
);
CREATE INDEX IF NOT EXISTS idx_course_lecturers_lecturer ON course_lecturers(lecturer_id);

-- ANONYMOUS: no student_id, nothing that identifies the writer
CREATE TABLE IF NOT EXISTS feedback (
  id                 SERIAL PRIMARY KEY,
  course_id          INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lecturer_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester           TEXT NOT NULL,
  overall_stars      SMALLINT NOT NULL CHECK (overall_stars BETWEEN 1 AND 5),
  speed_stars        SMALLINT NOT NULL CHECK (speed_stars BETWEEN 1 AND 5),
  clarity_stars      SMALLINT NOT NULL CHECK (clarity_stars BETWEEN 1 AND 5),
  interaction_stars  SMALLINT NOT NULL CHECK (interaction_stars BETWEEN 1 AND 5),
  organization_stars SMALLINT NOT NULL CHECK (organization_stars BETWEEN 1 AND 5),
  comment            TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_feedback_lecturer ON feedback(lecturer_id, course_id);
CREATE INDEX IF NOT EXISTS idx_feedback_semester ON feedback(semester);

-- Duplicate prevention only. Deliberately NOT linked to feedback rows.
CREATE TABLE IF NOT EXISTS feedback_submissions (
  id          SERIAL PRIMARY KEY,
  student_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lecturer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  semester    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, lecturer_id, course_id, semester)
);
CREATE INDEX IF NOT EXISTS idx_feedback_submissions_student_day ON feedback_submissions(student_id, created_at);

-- ANONYMOUS: tracking code is stored only as a hash; no student_id
CREATE TABLE IF NOT EXISTS complaints (
  id                 SERIAL PRIMARY KEY,
  tracking_code_hash TEXT NOT NULL UNIQUE,
  category           TEXT NOT NULL CHECK (category IN ('inappropriate_conduct','grading_unfairness','discrimination','other')),
  subject            TEXT NOT NULL,
  body               TEXT NOT NULL,
  course_id          INTEGER REFERENCES courses(id) ON DELETE SET NULL,
  lecturer_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  attachment_url     TEXT,
  status             TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','under_review','resolved')),
  escalated          BOOLEAN NOT NULL DEFAULT false,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status, created_at);
CREATE INDEX IF NOT EXISTS idx_complaints_lecturer ON complaints(lecturer_id);

-- dean replies; the student reads them via the tracking code
CREATE TABLE IF NOT EXISTS complaint_responses (
  id           SERIAL PRIMARY KEY,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  dean_id      INTEGER NOT NULL REFERENCES users(id),
  message      TEXT NOT NULL,
  new_status   TEXT NOT NULL CHECK (new_status IN ('under_review','resolved')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_complaint_responses_complaint ON complaint_responses(complaint_id);

-- links a complaint to its author for notifications only; never exposed by any API
CREATE TABLE IF NOT EXISTS complaint_owners (
  complaint_id INTEGER PRIMARY KEY REFERENCES complaints(id) ON DELETE CASCADE,
  student_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  payload    JSONB NOT NULL DEFAULT '{}',
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id) WHERE read_at IS NULL;

-- computed weekly by the background job: most-mentioned issues per lecturer
CREATE TABLE IF NOT EXISTS issue_summaries (
  id          SERIAL PRIMARY KEY,
  lecturer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester    TEXT NOT NULL,
  keyword     TEXT NOT NULL,
  mentions    INTEGER NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (lecturer_id, semester, keyword)
);
