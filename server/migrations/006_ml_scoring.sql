-- 006: sentiment and urgency scored from the complaint text.
--
-- Both columns describe the text only. They are computed at submit time from the
-- subject and body, never from any identifier, and an anonymous complaint has no
-- reporter column to join them back to. Values come from the models in
-- server/ml/models, trained offline (see ml/ and docs/TECHNICAL_REPORT.md).

ALTER TABLE complaints ADD COLUMN IF NOT EXISTS sentiment TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS sentiment_score REAL;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS urgency TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS urgency_score REAL;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS scored_at TIMESTAMPTZ;

ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_sentiment_check;
ALTER TABLE complaints ADD CONSTRAINT complaints_sentiment_check
  CHECK (sentiment IS NULL OR sentiment IN ('negative', 'positive', 'unknown'));

ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_urgency_check;
ALTER TABLE complaints ADD CONSTRAINT complaints_urgency_check
  CHECK (urgency IS NULL OR urgency IN ('low', 'medium', 'high'));

-- The dean inbox sorts by urgency first, then by recency.
CREATE INDEX IF NOT EXISTS idx_complaints_urgency ON complaints(urgency, created_at DESC);

COMMENT ON COLUMN complaints.sentiment IS 'Text-only polarity label from ml/models/sentiment.json; NULL until scored.';
COMMENT ON COLUMN complaints.urgency IS 'Text-only urgency label (low/medium/high) from the urgency model plus the risk overlay.';
