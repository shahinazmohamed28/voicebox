const express = require('express');
const bcrypt = require('bcryptjs');
const { body, query } = require('express-validator');
const db = require('../db');
const config = require('../config');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

// --- Courses ---
router.post(
  '/courses',
  [body('code').trim().isLength({ min: 2, max: 20 }), body('name').trim().isLength({ min: 2, max: 120 }), body('semester').isString().notEmpty()],
  validate,
  async (req, res, next) => {
    try {
      const { code, name, semester } = req.body;
      const result = await db.query(
        'INSERT INTO courses (code, name, semester) VALUES ($1,$2,$3) RETURNING *',
        [code.toUpperCase(), name, semester]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      if (err.code === '23505') return next(new ApiError(409, 'DUPLICATE', 'Course code already exists'));
      next(err);
    }
  }
);

router.delete('/courses/:id', async (req, res, next) => {
  try {
    await db.query('DELETE FROM courses WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/courses/:id/lecturers',
  [body('lecturerId').isInt()],
  validate,
  async (req, res, next) => {
    try {
      const staff = await db.query(
        "SELECT role FROM users WHERE id = $1 AND role IN ('lecturer','ta')",
        [req.body.lecturerId]
      );
      if (staff.rowCount === 0) throw new ApiError(422, 'NOT_STAFF', 'User is not a lecturer or teaching assistant');
      await db.query(
        `INSERT INTO course_lecturers (course_id, lecturer_id, staff_role) VALUES ($1,$2,$3)
         ON CONFLICT (course_id, lecturer_id) DO UPDATE SET staff_role = EXCLUDED.staff_role`,
        [req.params.id, req.body.lecturerId, staff.rows[0].role === 'ta' ? 'ta' : 'lecturer']
      );
      res.status(201).json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// --- Users: admins manage accounts but can never see who wrote what ---
router.get(
  '/users',
  [query('role').optional().isIn(['student', 'lecturer', 'ta', 'dean', 'admin'])],
  validate,
  async (req, res, next) => {
    try {
      const params = [];
      let where = '';
      if (req.query.role) {
        params.push(req.query.role);
        where = 'WHERE role = $1';
      }
      const result = await db.query(
        `SELECT id, name, email, role, created_at FROM users ${where} ORDER BY created_at DESC LIMIT 200`,
        params
      );
      res.json({ data: result.rows });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/users',
  [
    body('name').trim().isLength({ min: 2, max: 80 }),
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 8 }),
    body('role').isIn(['student', 'lecturer', 'ta', 'dean', 'admin']),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, email, password, role } = req.body;
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
      const result = await db.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING id, name, email, role',
        [name, email, passwordHash, role]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      if (err.code === '23505') return next(new ApiError(409, 'EMAIL_TAKEN', 'Email already registered'));
      next(err);
    }
  }
);

router.delete('/users/:id', async (req, res, next) => {
  try {
    if (Number(req.params.id) === req.user.id) throw new ApiError(422, 'SELF_DELETE', 'You cannot delete your own account');
    await db.query('DELETE FROM users WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Moderation: remove abusive feedback comments (content only, no author exists) ---
router.delete('/feedback/:id', async (req, res, next) => {
  try {
    const result = await db.query('DELETE FROM feedback WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rowCount === 0) throw new ApiError(404, 'NOT_FOUND', 'Feedback not found');
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
