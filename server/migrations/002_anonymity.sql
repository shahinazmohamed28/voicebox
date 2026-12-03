-- 002: anonymity hardening.
--
-- feedback_submissions exists only to stop double voting. Its timestamps used
-- to be millisecond-precise, which let anyone with database access line a
-- submission up against a feedback row and read who wrote what. Both tables now
-- store the day only, so a row cannot be tied to a person by time.
--
-- The daily abuse cap moves from "the last 24 hours" to "today" to match the
-- coarser column.

ALTER TABLE feedback_submissions ALTER COLUMN created_at DROP DEFAULT;
ALTER TABLE feedback_submissions ALTER COLUMN created_at TYPE DATE USING created_at::date;
ALTER TABLE feedback_submissions ALTER COLUMN created_at SET DEFAULT CURRENT_DATE;

ALTER TABLE feedback ALTER COLUMN created_at DROP DEFAULT;
ALTER TABLE feedback ALTER COLUMN created_at TYPE DATE USING created_at::date;
ALTER TABLE feedback ALTER COLUMN created_at SET DEFAULT CURRENT_DATE;

COMMENT ON COLUMN feedback.created_at IS 'Day only. Time of day would let feedback rows be matched to submissions.';
COMMENT ON COLUMN feedback_submissions.created_at IS 'Day only, for the daily abuse cap. Never millisecond-precise.';
