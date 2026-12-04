/**
 * One-off backfill: label feedback comments written before migration 007.
 *
 * Reads only feedback.comment. Safe to run twice: rows that already have a label are
 * skipped, and rows the scorer leaves unlabelled simply stay NULL.
 *   node src/backfill-feedback-sentiment.js
 */
const db = require('./db');
const logger = require('./logger');
const { scoreFeedbackComment } = require('./ml/feedbackSentiment');

async function main() {
  const pending = await db.query(
    "SELECT id, comment FROM feedback WHERE comment_sentiment IS NULL AND comment IS NOT NULL AND comment <> '' ORDER BY id"
  );
  let labelled = 0;
  for (const row of pending.rows) {
    const scored = scoreFeedbackComment(row.comment);
    if (!scored) continue;
    await db.query('UPDATE feedback SET comment_sentiment=$1, comment_sentiment_score=$2 WHERE id=$3', [
      scored.sentiment, scored.score, row.id,
    ]);
    labelled += 1;
  }
  logger.info({ scanned: pending.rowCount, labelled }, 'feedback sentiment backfill finished');
  await db.pool.end();
}

main().catch((err) => {
  logger.error({ err }, 'feedback sentiment backfill failed');
  process.exit(1);
});
