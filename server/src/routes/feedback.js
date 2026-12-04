const express = require('express');
const { body, query } = require('express-validator');
const db = require('../db');
const config = require('../config');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, requireRole } = require('../middleware/auth');
const { findProfanity } = require('../utils/profanity');
const { sanitizeText } = require('../utils/sanitize');
const { findIdentifier, hasNameIntro } = require('../utils/identityScan');
const { scoreFeedbackComment } = require('../ml/feedbackSentiment');

const router = express.Router();
router.use(authenticate);

const starFields = ['overallStars', 'speedStars', 'clarityStars', 'interactionStars', 'organizationStars'];

// Postgres unique-violation code: the duplicate check and the insert are two
// statements, so a double submit can still race past the check.
const UNIQUE_VIOLATION = '23505';

// Lecturers see aggregates and comments only once this many responses exist.
// Below it, one student's answer would be the whole "average".
const MIN_RESPONSES = config.minFeedbackResponses;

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
      const { courseId, lecturerId, semester } = req.body;
      // Stored as plain text: markup and control characters never reach the database.
      const comment = sanitizeText(req.body.comment, { maxLength: 2000 });
      const profanity = findProfanity(comment);
      if (profanity) throw new ApiError(422, 'PROFANITY', 'Your comment contains inappropriate language');
      // Feedback is always anonymous: reject an ID, email or phone number in the comment,
      // and warn (but accept) when the comment introduces a name.
      if (findIdentifier(comment)) {
        throw new ApiError(422, 'IDENTITY_IN_TEXT', 'Anonymous text must not contain an ID number, email or phone number');
      }
      const warnings = hasNameIntro(comment) ? ['NAME_PHRASE'] : [];

      const teaches = await db.query(
        'SELECT 1 FROM course_lecturers WHERE course_id = $1 AND lecturer_id = $2',
        [courseId, lecturerId]
      );
      if (teaches.rowCount === 0) throw new ApiError(422, 'NOT_ASSIGNED', 'This lecturer does not teach this course');

      // Daily abuse cap: counted on submissions, never stored with the feedback itself
      const today = await db.query(
        `SELECT count(*)::int AS n FROM feedback_submissions
         WHERE student_id = $1 AND created_at >= CURRENT_DATE`,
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
        // Label comes from the comment text alone; null when there is nothing to label.
        const label = scoreFeedbackComment(comment);
        const starValues = [courseId, lecturerId, semester, req.body.overallStars, req.body.speedStars,
          req.body.clarityStars, req.body.interactionStars, req.body.organizationStars, comment];
        // A savepoint keeps the transaction usable if migration 007 has not run yet (42703).
        await client.query('SAVEPOINT with_label');
        try {
          await client.query(
            `INSERT INTO feedback (course_id, lecturer_id, semester, overall_stars, speed_stars,
               clarity_stars, interaction_stars, organization_stars, comment,
               comment_sentiment, comment_sentiment_score)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [...starValues, label ? label.sentiment : null, label ? label.score : null]
          );
        } catch (err) {
          if (err.code !== '42703') throw err;
          await client.query('ROLLBACK TO SAVEPOINT with_label');
          await client.query(
            `INSERT INTO feedback (course_id, lecturer_id, semester, overall_stars, speed_stars,
               clarity_stars, interaction_stars, organization_stars, comment)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            starValues
          );
        }
        await client.query(
          'INSERT INTO feedback_submissions (student_id, lecturer_id, course_id, semester) VALUES ($1,$2,$3,$4)',
          [req.user.id, lecturerId, courseId, semester]
        );
      });
      res.status(201).json({ ok: true, warnings });
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION) {
        return next(new ApiError(409, 'DUPLICATE', 'You already submitted feedback for this course and lecturer'));
      }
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
// Locked until the filtered set holds MIN_RESPONSES rows.
router.get(
  '/received',
  requireRole('lecturer', 'ta'),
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
      const totalResponses = total.rows[0].n;
      if (totalResponses < MIN_RESPONSES) {
        return res.json({
          data: [],
          page,
          limit,
          total: totalResponses,
          locked: true,
          minResponses: MIN_RESPONSES,
        });
      }
      params.push(limit, (page - 1) * limit);
      const result = await db.query(
        `SELECT f.id, f.course_id, c.code AS course_code, c.name AS course_name, f.semester,
                f.overall_stars, f.speed_stars, f.clarity_stars, f.interaction_stars,
                f.organization_stars, f.comment, f.comment_sentiment, f.created_at
         FROM feedback f JOIN courses c ON c.id = f.course_id
         ${where} ORDER BY f.created_at DESC, f.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      res.json({
        data: result.rows,
        page,
        limit,
        total: totalResponses,
        locked: false,
        minResponses: MIN_RESPONSES,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Lecturer dashboard aggregates: per-category averages + semester comparison.
// Locked below MIN_RESPONSES so no single response can be read back.
router.get('/stats', requireRole('lecturer', 'ta'), async (req, res, next) => {
  try {
    const counted = await db.query(
      'SELECT count(*)::int AS n FROM feedback WHERE course_id IN (SELECT course_id FROM course_lecturers WHERE lecturer_id = $1)',
      [req.user.id]
    );
    const responses = counted.rows[0].n;
    if (responses < MIN_RESPONSES) {
      return res.json({ locked: true, minResponses: MIN_RESPONSES, responses });
    }
    const byCategory = await db.query(
      `SELECT round(avg(overall_stars), 2) AS overall, round(avg(speed_stars), 2) AS speed,
              round(avg(clarity_stars), 2) AS clarity, round(avg(interaction_stars), 2) AS interaction,
              round(avg(organization_stars), 2) AS organization, count(*)::int AS responses
       FROM feedback WHERE course_id IN (SELECT course_id FROM course_lecturers WHERE lecturer_id = $1)`,
      [req.user.id]
    );
    const bySemester = await db.query(
      `SELECT semester, round(avg(overall_stars), 2) AS overall, count(*)::int AS responses
       FROM feedback WHERE course_id IN (SELECT course_id FROM course_lecturers WHERE lecturer_id = $1) GROUP BY semester ORDER BY semester`,
      [req.user.id]
    );
    const byCourse = await db.query(
      `SELECT c.code, c.name, round(avg(f.overall_stars), 2) AS overall, count(*)::int AS responses
       FROM feedback f JOIN courses c ON c.id = f.course_id
       WHERE f.course_id IN (SELECT course_id FROM course_lecturers WHERE lecturer_id = $1) GROUP BY c.id ORDER BY c.code`,
      [req.user.id]
    );
    const summaries = await db.query(
      `SELECT keyword, sum(mentions)::int AS mentions FROM issue_summaries
       WHERE lecturer_id IN (SELECT lecturer_id FROM course_lecturers WHERE course_id IN (SELECT course_id FROM course_lecturers WHERE lecturer_id = $1)) GROUP BY keyword ORDER BY mentions DESC LIMIT 6`,
      [req.user.id]
    );
    res.json({
      locked: false,
      minResponses: MIN_RESPONSES,
      responses,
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
