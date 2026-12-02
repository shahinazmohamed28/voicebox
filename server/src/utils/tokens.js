const crypto = require('crypto');

/** Generate a human-friendly tracking code like VB-7K2P9X4Q. */
function generateTrackingCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous 0/O/1/I
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += alphabet[crypto.randomInt(alphabet.length)];
  }
  return `VB-${code}`;
}

/** Only the SHA-256 hash is stored, so even the DB cannot reveal the code. */
function hashTrackingCode(code) {
  return crypto.createHash('sha256').update(String(code).trim().toUpperCase()).digest('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

module.exports = { generateTrackingCode, hashTrackingCode, hashToken, generateRefreshToken };
