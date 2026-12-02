const express = require('express');
const bcrypt = require('bcryptjs');
const { body, cookie } = require('express-validator');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const config = require('../config');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, loadValidRefreshToken, signAccessToken } = require('../middleware/auth');
const { generateRefreshToken, hashToken } = require('../utils/tokens');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' } },
});

const REFRESH_COOKIE = 'vb_refresh';
const cookieOptions = {
  httpOnly: true,
  sameSite: config.env === 'production' ? 'none' : 'lax',
  secure: config.env === 'production',
  maxAge: config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  path: '/api/v1/auth',
};

async function issueRefreshToken(res, userId) {
  const raw = generateRefreshToken();
  const expires = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  const result = await db.query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3) RETURNING id',
    [userId, hashToken(raw), expires]
  );
  res.cookie(REFRESH_COOKIE, raw, cookieOptions);
  return result.rows[0].id;
}

router.post(
  '/register',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2-80 characters'),
    body('email').isEmail().normalizeEmail().withMessage('A valid email is required'),
    body('password')
      .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
      .matches(/[a-zA-Z]/).matches(/[0-9]/).withMessage('Password must contain letters and numbers'),
    body('role').optional().isIn(['student', 'lecturer']).withMessage('Only student or lecturer self-registration is allowed'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, email, password } = req.body;
      const role = req.body.role || 'student'; // dean/admin are created by admins only
      const exists = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
      if (exists.rowCount > 0) throw new ApiError(409, 'EMAIL_TAKEN', 'This email is already registered');
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
      const result = await db.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
        [name, email, passwordHash, role]
      );
      const user = result.rows[0];
      await issueRefreshToken(res, user.id);
      res.status(201).json({ user, accessToken: signAccessToken(user) });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/login',
  authLimiter,
  [body('email').isEmail().normalizeEmail(), body('password').isString().notEmpty()],
  validate,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
      const user = result.rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        throw new ApiError(401, 'BAD_CREDENTIALS', 'Wrong email or password');
      }
      await issueRefreshToken(res, user.id);
      res.json({
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
        accessToken: signAccessToken(user),
      });
    } catch (err) {
      next(err);
    }
  }
);

// Refresh token rotation: every use revokes the old token and issues a new one.
router.post(
  '/refresh',
  [cookie(REFRESH_COOKIE).isString().notEmpty()],
  validate,
  async (req, res, next) => {
    try {
      const raw = req.cookies[REFRESH_COOKIE];
      const stored = await loadValidRefreshToken(raw);
      if (!stored) throw new ApiError(401, 'REFRESH_INVALID', 'Refresh token is invalid or expired');
      const newId = await issueRefreshToken(res, stored.user_id);
      await db.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $1 WHERE id = $2', [newId, stored.id]);
      res.json({ accessToken: signAccessToken({ id: stored.user_id, role: stored.role }) });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const raw = req.cookies[REFRESH_COOKIE];
    if (raw) await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1', [hashToken(raw)]);
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
