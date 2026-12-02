const express = require('express');
const { body, query } = require('express-validator');
const db = require('../db');
const config = require('../config');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, requireRole } = require('../middleware/auth');
const { findProfanity } = require('../utils/profanity');

const router = express.Router();
router.use(authenticate);

const starFields = ['overallStars', 'speedStars', 'clarityStars', 'interactionStars', 'organizationStars'];

/**
 * Submit anonymous feedback.
 * The feedback row stores no student reference. A separate feedback_submissions
 * row records only that this student already rated this lecturer/course/semester.
 */
router.post(
  '/',
  requireRole('student'),
  [
    body('courseId').isInt().withMessage('courseId is required'),
    body('lecturerId').isInt().withMessage('lecturerId is required'),
    body('semester').isString().notEmpty(),
    ...starFields.map((f) => body(f).isInt({ min: 1, max: 5 }).withMessage(`${f} must be 1-5`)),
    body('comment').optional({ nullable: true }).isString().isLength({ max: 2000 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { courseId, lecturerId, semester, comment } = req.body;
      const profanity = findProfanity(comment);
      if (profanity) throw new ApiError(422, 'PROFANITY', 'Your comment contains inappropriate language');

      const teaches = await db.query(
        'SELECT 1 FROM course_lecturers WHERE course_id = $1 AND lecturer_id = $2',
        [courseId, lecturerId]
      );
      if (teaches.rowCount === 0) throw new ApiError(422, 'NOT_ASSIGNED', 'This lecturer does not teach this course');

      // Daily abuse cap: counted on submissions, never stored with the feedback itself
      const today = await db.query(
        `SELECT count(*)::int AS n FROM feedback_submissions
         WHERE student_id = $1 AND created_at > now() - interval '1 day'`,
        [req.user.id]
      );
      if (today.rows[0].n >= config.dailyFeedbackCap) {
        throw new ApiError(429, 'DAILY_CAP', 'You reached the daily feedback limit');
      }

      await db.withTransaction(async (client) => {
        const dup = await client.query(
          'SELECT 1 FROM feedback_submissions WHERE student_id = $1 AND lecturer_id = $2 AND course_id = $3 AND semester = $4',
          [req.user.id, lecturerId, courseId, semester]
        );
        if (dup.rowCount > 0) throw new ApiError(409, 'DUPLICATE', 'You already submitted feedback for this course and lecturer');
        await client.query(
          `INSERT INTO feedback (course_id, lecturer_id, semester, overall_stars, speed_stars,
             clarity_stars, interaction_stars, organization_stars, comment)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [courseId, lecturerId, semester, req.body.overallStars, req.body.speedStars,
           req.body.clarityStars, req.body.interactionStars, req.body.organizationStars, comment || null]
        );
        await client.query(
          'INSERT INTO feedback_submissions (student_id, lecturer_id, course_id, semester) VALUES ($1,$2,$3,$4)',
          [req.user.id, lecturerId, courseId, semester]
        );
      });
      res.status(201).json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Which (course, lecturer, semester) pairs the student already rated - so the UI
// can disable them. Returns no feedback content.
router.get('/mine', requireRole('student'), async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT lecturer_id, course_id, semester FROM feedback_submissions WHERE student_id = $1',
      [req.user.id]
    );
    res.json({ data: result.rows });
  } catch (err) {
    next(err);
  }
});

// Lecturer view: own feedback only, paginated + filterable.
router.get(
  '/received',
  requireRole('lecturer'),
  [
    query('courseId').optional().isInt(),
    query('semester').optional().isString(),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  validate,
  async (req, res, next) => {
    try {
      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 10);
      const params = [req.user.id];
      let where = 'WHERE f.lecturer_id = $1';
      if (req.query.courseId) {
        params.push(req.query.courseId);
        where += ` AND f.course_id = $${params.length}`;
      }
      if (req.query.semester) {
        params.push(req.query.semester);
        where += ` AND f.semester = $${params.length}`;
      }
      const total = await db.query(`SELECT count(*)::int AS n FROM feedback f ${where}`, params);
      params.push(limit, (page - 1) * limit);
      const result = await db.query(
        `SELECT f.id, f.course_id, c.code AS course_code, c.name AS course_name, f.semester,
                f.overall_stars, f.speed_stars, f.clarity_stars, f.interaction_stars,
                f.organization_stars, f.comment, f.created_at
         FROM feedback f JOIN courses c ON c.id = f.course_id
         ${where} ORDER BY f.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      res.json({ data: result.rows, page, limit, total: total.rows[0].n });
    } catch (err) {
      next(err);
    }
  }
);

// Lecturer dashboard aggregates: per-category averages + semester comparison.
router.get('/stats', requireRole('lecturer'), async (req, res, next) => {
  try {
    const byCategory = await db.query(
      `SELECT round(avg(overall_stars), 2) AS overall, round(avg(speed_stars), 2) AS speed,
              round(avg(clarity_stars), 2) AS clarity, round(avg(interaction_stars), 2) AS interaction,
              round(avg(organization_stars), 2) AS organization, count(*)::int AS responses
       FROM feedback WHERE lecturer_id = $1`,
      [req.user.id]
    );
    const bySemester = await db.query(
      `SELECT semester, round(avg(overall_stars), 2) AS overall, count(*)::int AS responses
       FROM feedback WHERE lecturer_id = $1 GROUP BY semester ORDER BY semester`,
      [req.user.id]
    );
    const byCourse = await db.query(
      `SELECT c.code, c.name, round(avg(f.overall_stars), 2) AS overall, count(*)::int AS responses
       FROM feedback f JOIN courses c ON c.id = f.course_id
       WHERE f.lecturer_id = $1 GROUP BY c.id ORDER BY c.code`,
      [req.user.id]
    );
    const summaries = await db.query(
      `SELECT keyword, sum(mentions)::int AS mentions FROM issue_summaries
       WHERE lecturer_id = $1 GROUP BY keyword ORDER BY mentions DESC LIMIT 6`,
      [req.user.id]
    );
    res.json({
      byCategory: byCategory.rows[0],
      bySemester: bySemester.rows,
      byCourse: byCourse.rows,
      topIssues: summaries.rows,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
