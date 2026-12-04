/**
 * One-off backfill: score complaints that were filed before the models existed.
 *
 * Safe to run more than once - it only touches rows with a NULL sentiment, and
 * it reads nothing but the subject and body. Run it after `npm run migrate`:
 *   node src/backfill-scoring.js
 */
const db = require('./db');
const logger = require('./logger');
const { scoreComplaint } = require('./ml/scorer');

async function main() {
  const pending = await db.query(
    "SELECT id, subject, body FROM complaints WHERE sentiment IS NULL ORDER BY id"
  );
  let updated = 0;
  for (const row of pending.rows) {
    const scored = scoreComplaint({ subject: row.subject, body: row.body });
    await db.query(
      `UPDATE complaints SET sentiment=$1, sentiment_score=$2, urgency=$3, urgency_score=$4, scored_at=now()
       WHERE id=$5`,
      [scored.sentiment, scored.sentimentScore, scored.urgency, scored.urgencyScore, row.id]
    );
    updated += 1;
  }
  logger.info({ scanned: pending.rowCount, updated }, 'complaint scoring backfill finished');
  await db.pool.end();
}

main().catch((err) => {
  logger.error({ err }, 'complaint scoring backfill failed');
  process.exit(1);
});
