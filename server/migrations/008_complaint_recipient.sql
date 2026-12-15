-- 008: a complaint can be addressed to the dean or to one member of staff.
--
-- Until now every complaint went to the dean's inbox. A student can now send it
-- to a specific doctor (lecturer or TA) instead; that doctor sees it in their own
-- dashboard and can reply, and the student follows it with the same tracking code.
--
-- The default is 'dean', so every complaint filed before this migration stays a
-- dean complaint: the column is added with a default and the backfill below only
-- makes that explicit. Nothing about the anonymity model changes - the recipient
-- is a member of staff, never the student.

ALTER TABLE complaints ADD COLUMN IF NOT EXISTS recipient_type TEXT NOT NULL DEFAULT 'dean';
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS recipient_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- Every complaint filed so far was addressed to the dean.
UPDATE complaints SET recipient_type = 'dean', recipient_id = NULL
WHERE recipient_type IS DISTINCT FROM 'dean';

ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_recipient_check;
ALTER TABLE complaints ADD CONSTRAINT complaints_recipient_check
  CHECK (
    (recipient_type = 'dean' AND recipient_id IS NULL)
    OR (recipient_type = 'lecturer' AND recipient_id IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS idx_complaints_recipient
  ON complaints(recipient_id, created_at) WHERE recipient_id IS NOT NULL;

COMMENT ON COLUMN complaints.recipient_type IS 'dean = the dean''s inbox; lecturer = one member of staff (lecturer or TA).';
COMMENT ON COLUMN complaints.recipient_id IS 'The member of staff the complaint was addressed to. NULL when it goes to the dean.';

-- A reply now comes from either the dean or the doctor the complaint was sent to.
COMMENT ON COLUMN complaint_responses.dean_id IS
  'The member of staff who wrote the reply: the dean, or the lecturer/TA the complaint was addressed to.';
