const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { body, cookie } = require('express-validator');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const config = require('../config');
const logger = require('../logger');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, loadValidRefreshToken, signAccessToken } = require('../middleware/auth');
const { generateRefreshToken, hashToken } = require('../utils/tokens');
const { sendEmail, activeProvider } = require('../utils/mailer');

// A boolean only, never the key: lets the UI hide mail features on a demo with no provider.
const mailEnabled = () => activeProvider() !== 'console';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skip: () => config.env === 'test',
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

const VERIFICATION_TTL_HOURS = 24;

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

/** Create a single-use activation token and email the link. Returns the link for the dev fallback. */
async function sendVerificationEmail(user) {
  const raw = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + VERIFICATION_TTL_HOURS * 60 * 60 * 1000);
  await db.query(
    'INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [user.id, hashToken(raw), expires]
  );
  const link = `${config.clientUrl}/verify-email?token=${encodeURIComponent(raw)}`;
  const result = await sendEmail({
    to: user.email,
    subject: 'Activate your VoiceBox account',
    text:
      `Hello ${user.name},\n\n` +
      `Confirm your email address to finish setting up VoiceBox:\n${link}\n\n` +
      `The link works once and expires in ${VERIFICATION_TTL_HOURS} hours.\n` +
      `If you did not create this account, ignore this message.\n`,
    html:
      `<p>Hello ${user.name},</p>` +
      `<p>Confirm your email address to finish setting up VoiceBox:</p>` +
      `<p><a href="${link}">Activate my account</a></p>` +
      `<p>The link works once and expires in ${VERIFICATION_TTL_HOURS} hours.</p>` +
      `<p>If you did not create this account, ignore this message.</p>`,
  });
  return { link, ...result };
}

/** The link is only echoed back outside production, so a demo works without a provider. */
function devLink(payload) {
  return config.env === 'production' ? undefined : payload;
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
    body('role')
      .optional()
      .isIn(['student'])
      .withMessage('Only students can self-register. Lecturer, dean and admin accounts are created by an administrator.'),
    body('universityId')
      .trim()
      .isLength({ min: 9, max: 9 }).withMessage('University ID must be 9 digits')
      .isNumeric().withMessage('University ID must be 9 digits'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, email, password, universityId } = req.body;
      const role = 'student'; // staff accounts are provisioned by an administrator (POST /api/v1/admin/users)
      const exists = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
      if (exists.rowCount > 0) throw new ApiError(409, 'EMAIL_TAKEN', 'This email is already registered');
      const idTaken = await db.query('SELECT 1 FROM users WHERE university_id = $1', [universityId]);
      if (idTaken.rowCount > 0) throw new ApiError(409, 'UNIVERSITY_ID_TAKEN', 'This university ID is already registered');
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
      const result = await db.query(
        'INSERT INTO users (name, email, password_hash, role, university_id) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role, university_id, email_verified',
        [name, email, passwordHash, role, universityId]
      );
      const user = result.rows[0];
      await issueRefreshToken(res, user.id);

      let verification = { delivered: false };
      try {
        verification = await sendVerificationEmail(user);
      } catch (err) {
        logger.error({ err, userId: user.id }, 'activation email could not be created');
      }

      res.status(201).json({
        user,
        accessToken: signAccessToken(user),
        emailVerificationSent: Boolean(verification.delivered),
        mailEnabled: mailEnabled(),
        devVerifyUrl: devLink(verification.link),
      });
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
        user: { id: user.id, name: user.name, email: user.email, role: user.role, email_verified: user.email_verified },
        accessToken: signAccessToken(user),
        mailEnabled: mailEnabled(),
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

// Deliberately unauthenticated: an expired access token must still be able to
// clear the refresh cookie and revoke the stored token, otherwise a stale
// session cannot be closed from the browser.
router.post('/logout', async (req, res, next) => {
  try {
    const raw = req.cookies[REFRESH_COOKIE];
    if (raw) await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1', [hashToken(raw)]);
    const { maxAge, ...clearOptions } = cookieOptions; // clearCookie sets its own expiry
    res.clearCookie(REFRESH_COOKIE, clearOptions);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Consume an activation link. Single use, 24 hours, hashed at rest.
router.post(
  '/verify-email',
  authLimiter,
  [body('token').isString().notEmpty().withMessage('A token is required')],
  validate,
  async (req, res, next) => {
    try {
      const row = await db.query(
        `SELECT id, user_id FROM email_verifications
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
        [hashToken(req.body.token)]
      );
      if (row.rowCount === 0) {
        throw new ApiError(400, 'VERIFY_INVALID', 'This activation link is invalid or has expired');
      }
      await db.withTransaction(async (client) => {
        await client.query('UPDATE email_verifications SET used_at = now() WHERE id = $1', [row.rows[0].id]);
        await client.query('UPDATE users SET email_verified = true WHERE id = $1', [row.rows[0].user_id]);
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Ask for a fresh activation link (the old ones stay valid until they expire).
router.post('/resend-verification', authLimiter, authenticate, async (req, res, next) => {
  try {
    if (req.user.email_verified) return res.json({ ok: true, alreadyVerified: true });
    const verification = await sendVerificationEmail(req.user);
    res.json({
      ok: true,
      alreadyVerified: false,
      sent: Boolean(verification.delivered),
      mailEnabled: mailEnabled(),
      devVerifyUrl: devLink(verification.link),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user, mailEnabled: mailEnabled() });
});

module.exports = router;
