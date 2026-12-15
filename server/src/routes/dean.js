const express = require('express');
const { body, query } = require('express-validator');
const db = require('../db');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, requireRole } = require('../middleware/auth');
const { pushToUser } = require('../ws');

const router = express.Router();
router.use(authenticate, requireRole('dean'));

// The dean's inbox is only the complaints addressed to the dean. A complaint a
// student sent to a doctor belongs to that doctor's dashboard.
const RECIPIENT_FILTER = " AND c.recipient_type = 'dean'";

// Inbox: paginated, filter by status/category. Student identity is returned
// only for a complaint the student chose to file in their name; an anonymous
// complaint has no identity fields to return.
router.get(
  '/complaints',
  [
    query('status').optional().isIn(['new', 'under_review', 'resolved']),
    query('category').optional().isIn(['inappropriate_conduct', 'grading_unfairness', 'discrimination', 'other']),
    query('urgency').optional().isIn(['low', 'medium', 'high']),
    query('sentiment').optional().isIn(['negative', 'positive', 'unknown']),
    query('sort').optional().isIn(['urgency', 'recent']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 10);
      const params = [];
      let where = `WHERE 1=1${RECIPIENT_FILTER}`;
      if (req.query.status) {
        params.push(req.query.status);
        where += ` AND c.status = $${params.length}`;
      }
      if (req.query.category) {
        params.push(req.query.category);
        where += ` AND c.category = $${params.length}`;
      }
      if (req.query.urgency) {
        params.push(req.query.urgency);
        where += ` AND c.urgency = $${params.length}`;
      }
      if (req.query.sentiment) {
        params.push(req.query.sentiment);
        where += ` AND c.sentiment = $${params.length}`;
      }
      // Urgency sort is a CASE ladder so "high" comes before "medium" before "low"
      // without a lookup table; ties fall back to recency.
      const order = req.query.sort === 'recent'
        ? 'ORDER BY c.created_at DESC'
        : `ORDER BY c.escalated DESC,
             CASE c.urgency WHEN 'high' THEN 0 WHEN 'medium' THEN 1 WHEN 'low' THEN 2 ELSE 3 END,
             c.created_at DESC`;
      const total = await db.query(`SELECT count(*)::int AS n FROM complaints c ${where}`, params);
      params.push(limit, (page - 1) * limit);
      const select = (withScoring, filter = where) => `
         SELECT c.id, c.category, c.subject, c.body, c.status, c.escalated, c.attachment_url,
                c.is_anonymous, c.created_at, c.updated_at,
                ${withScoring ? 'c.sentiment, c.sentiment_score, c.urgency, c.urgency_score,' : ''}
                co.code AS course_code, u.name AS lecturer_name,
                s.name AS reporter_name, s.email AS reporter_email, s.university_id AS reporter_university_id
         FROM complaints c
         LEFT JOIN courses co ON co.id = c.course_id
         LEFT JOIN users u ON u.id = c.lecturer_id
         LEFT JOIN users s ON s.id = c.reporter_id AND c.is_anonymous = false
         ${filter} ${withScoring ? order : 'ORDER BY c.escalated DESC, c.created_at DESC'}
         LIMIT $${params.length - 1} OFFSET $${params.length}`;
      let result;
      const runInbox = (withScoring, withRecipient) => {
        const filter = withRecipient ? where : where.split(RECIPIENT_FILTER).join('');
        return db.query(select(withScoring, filter), params);
      };
      try {
        result = await runInbox(true, true);
      } catch (err) {
        // 42703 = undefined column: a migration has not run on this database yet
        // (006 scoring, 008 recipient). The inbox must still open.
        if (!err || err.code !== '42703') throw err;
        try {
          result = await runInbox(true, false);
        } catch (err2) {
          if (!err2 || err2.code !== '42703') throw err2;
          result = await runInbox(false, false);
        }
      }
      res.json({ data: result.rows, page, limit, total: total.rows[0].n });
    } catch (err) {
      next(err);
    }
  }
);

// Dean reply: stores the response, updates status, notifies the student live.
router.post(
  '/complaints/:id/respond',
  [
    body('message').trim().isLength({ min: 2, max: 4000 }),
    body('newStatus').isIn(['under_review', 'resolved']),
  ],
  validate,
  async (req, res, next) => {
    try {
      const complaintId = Number(req.params.id);
      const { message, newStatus } = req.body;
      const owner = await db.withTransaction(async (client) => {
        const upd = await client.query(
          `UPDATE complaints SET status = $1, updated_at = now(), escalated = false
           WHERE id = $2 AND recipient_type = 'dean' RETURNING id`,
          [newStatus, complaintId]
        );
        if (upd.rowCount === 0) throw new ApiError(404, 'NOT_FOUND', 'Complaint not found');
        await client.query(
          'INSERT INTO complaint_responses (complaint_id, dean_id, message, new_status) VALUES ($1,$2,$3,$4)',
          [complaintId, req.user.id, message, newStatus]
        );
        const ownerRow = await client.query(
          'SELECT reporter_id FROM complaints WHERE id = $1 AND is_anonymous = false',
          [complaintId]
        );
        return ownerRow.rows[0];
      });
      if (owner && owner.reporter_id) {
        const notif = await db.query(
          `INSERT INTO notifications (user_id, type, payload) VALUES ($1, 'complaint_reply', $2) RETURNING id, created_at`,
          [owner.reporter_id, JSON.stringify({ complaintId, status: newStatus })]
        );
        pushToUser(owner.reporter_id, {
          type: 'complaint_reply',
          complaintId,
          status: newStatus,
          notificationId: notif.rows[0].id,
        });
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Dean analytics: categories, most-complained lecturers, trend over time.
// Counts cover the complaints addressed to the dean, which is what the inbox shows.
router.get('/stats', async (req, res, next) => {
  try {
    const byCategory = await db.query(
      "SELECT category, count(*)::int AS n FROM complaints WHERE recipient_type = 'dean' GROUP BY category ORDER BY n DESC"
    );
    const byLecturer = await db.query(
      `SELECT u.name, count(*)::int AS n FROM complaints c JOIN users u ON u.id = c.lecturer_id
       WHERE c.recipient_type = 'dean'
       GROUP BY u.name ORDER BY n DESC LIMIT 5`
    );
    const overTime = await db.query(
      `SELECT to_char(date_trunc('week', created_at), 'YYYY-MM-DD') AS week, count(*)::int AS n
       FROM complaints WHERE recipient_type = 'dean' GROUP BY 1 ORDER BY 1`
    );
    const byStatus = await db.query(
      "SELECT status, count(*)::int AS n FROM complaints WHERE recipient_type = 'dean' GROUP BY status"
    );
    res.json({ byCategory: byCategory.rows, byLecturer: byLecturer.rows, overTime: overTime.rows, byStatus: byStatus.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
