const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { hashToken } = require('../utils/tokens');

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Require a valid Bearer access token; attaches req.user = {id, role, name}. */
async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', 'Missing access token');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtAccessSecret);
    } catch {
      throw new ApiError(401, 'TOKEN_INVALID', 'Access token is invalid or expired');
    }
    const result = await db.query('SELECT id, name, email, role, email_verified FROM users WHERE id = $1', [payload.sub]);
    if (result.rowCount === 0) throw new ApiError(401, 'TOKEN_INVALID', 'User no longer exists');
    req.user = result.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

/** Backend-enforced RBAC: role checks never rely on the frontend hiding pages. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'You do not have permission for this action'));
    }
    next();
  };
}

/** Verify an opaque refresh token: valid, unrevoked, unexpired. */
async function loadValidRefreshToken(rawToken) {
  const result = await db.query(
    `SELECT rt.*, u.role FROM refresh_tokens rt
     JOIN users u ON u.id = rt.user_id
     WHERE rt.token_hash = $1 AND rt.revoked_at IS NULL AND rt.expires_at > now()`,
    [hashToken(rawToken)]
  );
  return result.rows[0] || null;
}

function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtAccessSecret, {
    expiresIn: config.accessTokenTtl,
  });
}

module.exports = { ApiError, authenticate, requireRole, loadValidRefreshToken, signAccessToken };
