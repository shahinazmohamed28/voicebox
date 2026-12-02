const express = require('express');
const { query } = require('express-validator');
const db = require('../db');
const { validate } = require('../middleware/errors');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// Courses with their lecturers, for the feedback/complaint forms.
router.get(
  '/courses',
  [query('semester').optional().isString(), query('search').optional().isString()],
  validate,
  async (req, res, next) => {
    try {
      const params = [];
      let where = 'WHERE 1=1';
      if (req.query.semester) {
        params.push(req.query.semester);
        where += ` AND c.semester = $${params.length}`;
      }
      if (req.query.search) {
        params.push(`%${req.query.search}%`);
        where += ` AND (c.name ILIKE $${params.length} OR c.code ILIKE $${params.length})`;
      }
      const result = await db.query(
        `SELECT c.id, c.code, c.name, c.semester,
                COALESCE(json_agg(json_build_object('id', u.id, 'name', u.name))
                         FILTER (WHERE u.id IS NOT NULL), '[]') AS lecturers
         FROM courses c
         LEFT JOIN course_lecturers cl ON cl.course_id = c.id
         LEFT JOIN users u ON u.id = cl.lecturer_id
         ${where}
         GROUP BY c.id ORDER BY c.code`,
        params
      );
      res.json({ data: result.rows });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/semesters', async (req, res, next) => {
  try {
    const result = await db.query('SELECT DISTINCT semester FROM courses ORDER BY semester DESC');
    res.json({ data: result.rows.map((r) => r.semester) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
