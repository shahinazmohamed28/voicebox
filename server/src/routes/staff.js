const express = require('express');
const { body, query } = require('express-validator');
const db = require('../db');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, requireRole } = require('../middleware/auth');
const { pushToUser } = require('../ws');

const router = express.Router();
// Lecturers and TAs share the dashboard, so they share this inbox.
router.use(authenticate, requireRole('lecturer', 'ta'));

/**
 * Complaints a student addressed to this member of staff.
 *
 * Same anonymity rules as the dean's inbox: a complaint filed in the student's
 * name carries their identity, an anonymous one has none to return. A doctor
 * only ever sees complaints addressed to them, never the dean's inbox and never
 * another doctor's complaints - the WHERE clause is the whole enforcement.
 */
router.get(
  '/complaints',
  [
    query('status').optional().isIn(['new', 'under_review', 'resolved']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 10);
      const params = [req.user.id];
      let where = "WHERE c.recipient_type = 'lecturer' AND c.recipient_id = $1";
      if (req.query.status) {
        params.push(req.query.status);
        where += ` AND c.status = $${params.length}`;
      }
      const total = await db.query(`SELECT count(*)::int AS n FROM complaints c ${where}`, params);
      params.push(limit, (page - 1) * limit);
      const result = await db.query(
        `SELECT c.id, c.category, c.subject, c.body, c.status, c.attachment_url,
                c.is_anonymous, c.created_at, c.updated_at,
                co.code AS course_code, co.name AS course_name,
                s.name AS reporter_name, s.email AS reporter_email,
                s.university_id AS reporter_university_id,
                COALESCE((
                  SELECT json_agg(json_build_object(
                           'id', r.id, 'message', r.message,
                           'new_status', r.new_status, 'created_at', r.created_at)
                         ORDER BY r.created_at)
                  FROM complaint_responses r WHERE r.complaint_id = c.id
                ), '[]'::json) AS responses
         FROM complaints c
         LEFT JOIN courses co ON co.id = c.course_id
         LEFT JOIN users s ON s.id = c.reporter_id AND c.is_anonymous = false
         ${where}
         ORDER BY c.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      res.json({ data: result.rows, page, limit, total: total.rows[0].n });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Reply to a complaint addressed to this member of staff: stores the reply,
 * moves the status, and notifies a named student. The student reads it on the
 * tracking page with the code they were given when they filed it.
 */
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
        // The recipient check is in the UPDATE itself: a complaint addressed to
        // someone else (or to the dean) simply matches no row.
        const upd = await client.query(
          `UPDATE complaints SET status = $1, updated_at = now(), escalated = false
           WHERE id = $2 AND recipient_type = 'lecturer' AND recipient_id = $3
           RETURNING id`,
          [newStatus, complaintId, req.user.id]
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

module.exports = router;
