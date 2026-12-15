const cron = require('node-cron');
const nodemailer = require('nodemailer');
const db = require('./db');
const config = require('./config');
const logger = require('./logger');
const { summarizeComments } = require('./utils/issues');
const { pushToUser } = require('./ws');

function mailer() {
  if (!config.smtp.host) return null;
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
}

async function sendMail(to, subject, text) {
  const transport = mailer();
  if (!transport) {
    logger.info({ to, subject }, 'email skipped (no provider configured)');
    return;
  }
  await transport.sendMail({ from: config.smtp.from, to, subject, text });
}

/** Weekly: compute "most-mentioned issues" per lecturer from comment keywords. */
async function computeIssueSummaries() {
  const lecturers = await db.query("SELECT id FROM users WHERE role = 'lecturer'");
  for (const { id } of lecturers.rows) {
    const comments = await db.query(
      `SELECT semester, array_agg(comment) AS comments FROM feedback
       WHERE lecturer_id = $1 AND comment IS NOT NULL GROUP BY semester`,
      [id]
    );
    for (const row of comments.rows) {
      const counts = summarizeComments(row.comments);
      for (const [keyword, mentions] of Object.entries(counts)) {
        await db.query(
          `INSERT INTO issue_summaries (lecturer_id, semester, keyword, mentions)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (lecturer_id, semester, keyword)
           DO UPDATE SET mentions = EXCLUDED.mentions, computed_at = now()`,
          [id, row.semester, keyword, mentions]
        );
      }
    }
  }
  logger.info('issue summaries updated');
}

/** Weekly digest email to each lecturer with their current averages. */
async function sendWeeklyDigests() {
  const rows = await db.query(
    `SELECT u.email, u.name, round(avg(f.overall_stars), 2) AS overall, count(*)::int AS n
     FROM users u LEFT JOIN feedback f ON f.lecturer_id = u.id
     WHERE u.role = 'lecturer' GROUP BY u.id
     HAVING count(f.id) >= $1`,
    [config.minFeedbackResponses]
  );
  for (const row of rows.rows) {
    await sendMail(
      row.email,
      'VoiceBox weekly feedback summary',
      `Hello ${row.name},\n\nYou have ${row.n} anonymous feedback submissions with an average overall rating of ${row.overall ?? 'n/a'}.\nOpen your VoiceBox dashboard for category details.\n`
    );
  }
  logger.info('weekly digests done');
}

/** Daily: escalate complaints pending longer than the configured window. */
async function escalateStaleComplaints() {
  const result = await db.query(
    // Only complaints addressed to the dean escalate: the dean cannot see a
    // complaint that was sent to a doctor, so flagging it would announce work
    // they can never open. Doctor complaints stay with that doctor.
    `UPDATE complaints SET escalated = true, updated_at = now()
     WHERE status = 'new' AND created_at < now() - interval '1 day' * $1 AND escalated = false
       AND recipient_type = 'dean'
     RETURNING id`,
    [config.staleComplaintDays]
  );
  if (result.rowCount > 0) {
    const deans = await db.query("SELECT id FROM users WHERE role = 'dean'");
    for (const dean of deans.rows) {
      await db.query(
        `INSERT INTO notifications (user_id, type, payload) VALUES ($1, 'complaints_escalated', $2)`,
        [dean.id, JSON.stringify({ count: result.rowCount })]
      );
      pushToUser(dean.id, { type: 'complaints_escalated', count: result.rowCount });
    }
  }
  if (result.rowCount > 0) logger.info({ count: result.rowCount }, 'escalated stale complaints');
}

/** Start all background jobs. Skipped under NODE_ENV=test. */
function startJobs() {
  cron.schedule('0 18 * * 0', async () => { // Sundays 18:00
    await computeIssueSummaries();
    await sendWeeklyDigests();
  });
  cron.schedule('0 9 * * *', escalateStaleComplaints); // daily 09:00
  logger.info('scheduler started');
}

module.exports = { startJobs, computeIssueSummaries, escalateStaleComplaints, sendWeeklyDigests };
