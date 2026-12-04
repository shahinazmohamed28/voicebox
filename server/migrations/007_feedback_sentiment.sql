-- 007: sentiment label on lecturer-feedback comments.
--
-- Computed at submit time from the comment text alone (server/src/ml/feedbackSentiment.js):
-- no star rating, student or course is read. NULL means "no label": the comment was empty,
-- too short, mixed, or the scorer was not sure. Only the lecturer's received-feedback view
-- returns it, and only when the five-response gate is open.

ALTER TABLE feedback ADD COLUMN IF NOT EXISTS comment_sentiment TEXT;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS comment_sentiment_score REAL;

ALTER TABLE feedback DROP CONSTRAINT IF EXISTS feedback_comment_sentiment_check;
ALTER TABLE feedback ADD CONSTRAINT feedback_comment_sentiment_check
  CHECK (comment_sentiment IS NULL OR comment_sentiment IN ('positive', 'negative'));

COMMENT ON COLUMN feedback.comment_sentiment IS 'Text-only polarity of the comment (positive/negative); NULL = no label.';
