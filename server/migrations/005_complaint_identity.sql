-- 005: a complaint can be anonymous (the default) or filed in the student's name.
--
-- The identity rule is enforced by the database, not by the API: an anonymous
-- complaint physically cannot carry a reporter. complaint_owners is dropped
-- because it linked anonymous complaints back to their author, which is exactly
-- what this change stops doing. Anonymous complaints are followed by tracking
-- code only; named complaints are followed from the student's own account.

ALTER TABLE complaints ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- Every complaint filed so far was anonymous.
UPDATE complaints SET is_anonymous = true, reporter_id = NULL WHERE is_anonymous IS DISTINCT FROM true;

ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_identity_check;
ALTER TABLE complaints ADD CONSTRAINT complaints_identity_check
  CHECK (NOT is_anonymous OR reporter_id IS NULL);

CREATE INDEX IF NOT EXISTS idx_complaints_reporter ON complaints(reporter_id) WHERE reporter_id IS NOT NULL;

-- University ID: shown to the dean only for a named complaint.
ALTER TABLE users ADD COLUMN IF NOT EXISTS university_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_university_id
  ON users(university_id) WHERE university_id IS NOT NULL;

COMMENT ON COLUMN complaints.is_anonymous IS 'true = no identity stored anywhere. Enforced by complaints_identity_check.';
COMMENT ON COLUMN complaints.reporter_id IS 'Set only when the student chose to file in their name.';

DROP TABLE IF EXISTS complaint_owners;
