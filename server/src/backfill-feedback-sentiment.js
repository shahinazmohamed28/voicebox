/**
 * One-off backfill: label feedback comments written before migration 007.
 *
 * Reads only feedback.comment. Safe to run twice: rows that already have a label are
 * skipped, and rows the scorer leaves unlabelled simply stay NULL.
 *   node src/backfill-feedback-sentiment.js          (only unlabelled rows)
 *   node src/backfill-feedback-sentiment.js --all    (re-score every comment after a scorer change;
 *                                                     a comment that no longer qualifies goes back to NULL)
 */
const db = require('./db');
const logger = require('./logger');
const { scoreFeedbackComment } = require('./ml/feedbackSentiment');

async function main() {
  const all = process.argv.includes('--all');
  const pending = await db.query(
    `SELECT id, comment, comment_sentiment FROM feedback
     WHERE comment IS NOT NULL AND comment <> '' ${all ? '' : 'AND comment_sentiment IS NULL'} ORDER BY id`
  );
  let labelled = 0;
  for (const row of pending.rows) {
    const scored = scoreFeedbackComment(row.comment);
    const next = scored ? scored.sentiment : null;
    if (next === row.comment_sentiment) {
      if (next) labelled += 1;
      continue;
    }
    await db.query('UPDATE feedback SET comment_sentiment=$1, comment_sentiment_score=$2 WHERE id=$3', [
      next, scored ? scored.score : null, row.id,
    ]);
    if (next) labelled += 1;
  }
  logger.info({ scanned: pending.rowCount, labelled }, 'feedback sentiment backfill finished');
  await db.pool.end();
}

main().catch((err) => {
  logger.error({ err }, 'feedback sentiment backfill failed');
  process.exit(1);
});
