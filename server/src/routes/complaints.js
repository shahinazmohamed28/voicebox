const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const db = require('../db');
const config = require('../config');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, requireRole } = require('../middleware/auth');
const { findProfanity } = require('../utils/profanity');
const { sanitizeText } = require('../utils/sanitize');
const { stripImageMetadata } = require('../utils/imageMeta');
const { generateTrackingCode, hashTrackingCode } = require('../utils/tokens');
const { scoreComplaint } = require('../ml/scorer');
const { findIdentifier, hasNameIntro } = require('../utils/identityScan');
const { pushToUser } = require('../ws');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.mimetype);
    cb(ok ? null : new ApiError(422, 'BAD_FILE', 'Only PNG/JPEG/WebP images or PDFs are allowed'), ok);
  },
});

// A tracking code is the only thing protecting a complaint thread, so guesses
// are rate limited per IP instead of being answered as fast as they arrive.
const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skip: () => config.env === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many tracking attempts, try again later' } },
});

async function uploadEvidence(buffer, mimetype) {
  if (!config.cloudinaryUrl) return null; // feature degrades gracefully
  const cloudinary = require('cloudinary').v2; // lazy: only when configured
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'voicebox-evidence', resource_type: 'auto' },
      (err, result) => (err ? reject(err) : resolve(result.secure_url))
    );
    stream.end(buffer);
  });
}

/**
 * Submit a complaint to the dean, either anonymously (the default) or in the
 * student's name.
 *
 * The complaint stores only the HASH of a random tracking code. The plaintext
 * code is shown to the student exactly once. An anonymous complaint stores no
 * student reference at all: the database CHECK constraint rejects one. A named
 * complaint stores reporter_id, and that is the only place an identity exists.
 */
router.post(
  '/',
  authenticate,
  requireRole('student'),
  upload.single('evidence'),
  [
    body('category').isIn(['inappropriate_conduct', 'grading_unfairness', 'discrimination', 'other']),
    body('subject').trim().isLength({ min: 4, max: 140 }),
    body('body').trim().isLength({ min: 10, max: 4000 }),
    body('courseId').optional({ nullable: true }).isInt(),
    body('lecturerId').optional({ nullable: true }).isInt(),
    body('anonymous').optional().isBoolean().toBoolean(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { category, courseId, lecturerId } = req.body;
      // Default is anonymous: a client that forgets the flag cannot leak an identity.
      const anonymous = req.body.anonymous !== false;
      // Stored as plain text: markup and control characters never reach the database.
      const subject = sanitizeText(req.body.subject, { maxLength: 140, keepNewlines: false });
      const text = sanitizeText(req.body.body, { maxLength: 4000 });
      if (!subject || !text) throw new ApiError(422, 'VALIDATION_FAILED', 'Subject and message are required');
      const bad = findProfanity(subject) || findProfanity(text);
      if (bad) throw new ApiError(422, 'PROFANITY', 'Your complaint contains inappropriate language');

      // Anonymous complaints only: an ID, email or phone number in the text would undo the
      // anonymity, so it is rejected. A name phrase is accepted with a warning. A complaint
      // filed in the student's own name is not scanned.
      let warnings = [];
      if (anonymous) {
        const joined = `${subject}\n${text}`;
        if (findIdentifier(joined)) {
          throw new ApiError(422, 'IDENTITY_IN_TEXT', 'Anonymous text must not contain an ID number, email or phone number');
        }
        if (hasNameIntro(joined)) warnings = ['NAME_PHRASE'];
      }

      // Strip EXIF/GPS before the bytes leave the server.
      const evidence = req.file
        ? { buffer: stripImageMetadata(req.file.buffer, req.file.mimetype), mimetype: req.file.mimetype }
        : null;
      const attachmentUrl = evidence ? await uploadEvidence(evidence.buffer, evidence.mimetype) : null;

      // Sentiment and urgency come from the text alone (server/src/ml/scorer.js):
      // no identifier is read, and the result is stored on the complaint row.
      const scoring = scoreComplaint({ subject, body: text });
      const code = generateTrackingCode();
      const values = [
        hashTrackingCode(code), category, subject, text, courseId || null, lecturerId || null, attachmentUrl,
        anonymous, anonymous ? null : req.user.id,
        scoring.sentiment, scoring.sentimentScore, scoring.urgency, scoring.urgencyScore,
      ];
      let created;
      try {
        created = await db.query(
          `INSERT INTO complaints (tracking_code_hash, category, subject, body, course_id, lecturer_id,
                                   attachment_url, is_anonymous, reporter_id,
                                   sentiment, sentiment_score, urgency, urgency_score, scored_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now()) RETURNING id`,
          values
        );
      } catch (err) {
        // 42703 = undefined column: the scoring migration has not run on this
        // database yet. Filing a complaint must not fail because of that.
        if (err && err.code === '42703') {
          created = await db.query(
            `INSERT INTO complaints (tracking_code_hash, category, subject, body, course_id, lecturer_id,
                                     attachment_url, is_anonymous, reporter_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
            values.slice(0, 9)
          );
        } else {
          throw err;
        }
      }
      res.status(201).json({ id: created.rows[0].id, trackingCode: code, anonymous, warnings });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Public status check by tracking code. No login needed - knowing the code is
 * the proof of ownership. Returns status and dean replies, never identities.
 */
router.get('/track/:code', trackLimiter, async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT c.id, c.category, c.subject, c.status, c.created_at, c.updated_at
       FROM complaints c WHERE c.tracking_code_hash = $1`,
      [hashTrackingCode(req.params.code)]
    );
    const complaint = result.rows[0];
    if (!complaint) throw new ApiError(404, 'NOT_FOUND', 'No complaint with this tracking code');
    const responses = await db.query(
      `SELECT message, new_status, created_at FROM complaint_responses
       WHERE complaint_id = $1 ORDER BY created_at`,
      [complaint.id]
    );
    res.json({ complaint, responses: responses.rows });
  } catch (err) {
    next(err);
  }
});

// The student's own named complaints. Anonymous complaints are not listed here:
// they are followed with the tracking code, which is the only thing that links
// them to anybody.
router.get('/mine', authenticate, requireRole('student'), async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT c.id, c.category, c.subject, c.status, c.created_at, c.is_anonymous
       FROM complaints c
       WHERE c.reporter_id = $1 ORDER BY c.created_at DESC`,
      [req.user.id]
    );
    res.json({ data: result.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports.pushToUser = pushToUser;
