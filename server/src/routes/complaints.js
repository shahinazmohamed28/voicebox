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
    // Who receives the complaint: the dean (the default) or one member of staff.
    body('recipient').optional().isIn(['dean', 'lecturer']),
    body('recipientId').optional({ nullable: true }).isInt(),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { category, courseId, lecturerId } = req.body;

      // Recipient: the dean's inbox, or one doctor's dashboard. A doctor must be
      // a member of staff (lecturer or TA), and when the complaint names a course
      // they must actually be assigned to it - the API never trusts the form.
      const recipient = { type: req.body.recipient === 'lecturer' ? 'lecturer' : 'dean', id: null };
      if (recipient.type === 'lecturer') {
        const id = Number(req.body.recipientId);
        if (!Number.isInteger(id) || id <= 0) {
          throw new ApiError(422, 'VALIDATION_FAILED', 'Choose the doctor this complaint is for');
        }
        const staff = await db.query("SELECT id FROM users WHERE id = $1 AND role IN ('lecturer','ta')", [id]);
        if (staff.rowCount === 0) {
          throw new ApiError(422, 'INVALID_RECIPIENT', 'That account cannot receive complaints');
        }
        if (courseId) {
          const assigned = await db.query(
            'SELECT 1 FROM course_lecturers WHERE course_id = $1 AND lecturer_id = $2',
            [courseId, id]
          );
          if (assigned.rowCount === 0) {
            throw new ApiError(422, 'INVALID_RECIPIENT', 'That doctor is not assigned to the chosen course');
          }
        }
        recipient.id = id;
      }
      // A complaint sent to a doctor is about that doctor unless the student says otherwise.
      const aboutId = recipient.type === 'lecturer' && !lecturerId ? recipient.id : lecturerId || null;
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
      const baseCols = ['tracking_code_hash', 'category', 'subject', 'body', 'course_id', 'lecturer_id',
        'attachment_url', 'is_anonymous', 'reporter_id'];
      const baseValues = [hashTrackingCode(code), category, subject, text, courseId || null, aboutId, attachmentUrl,
        anonymous, anonymous ? null : req.user.id];
      const scoredCols = ['sentiment', 'sentiment_score', 'urgency', 'urgency_score'];
      const scoredValues = [scoring.sentiment, scoring.sentimentScore, scoring.urgency, scoring.urgencyScore];
      const recipientCols = ['recipient_type', 'recipient_id'];
      const recipientValues = [recipient.type, recipient.id];

      // 42703 = undefined column: a database that has not run migration 006
      // (scoring) or 008 (recipient) yet. Filing a complaint must not fail
      // because of that, so the insert falls back to the narrower shapes.
      const variants = [
        { cols: [...baseCols, ...scoredCols, ...recipientCols], values: [...baseValues, ...scoredValues, ...recipientValues], scored: true },
        { cols: [...baseCols, ...recipientCols], values: [...baseValues, ...recipientValues], scored: false },
        { cols: [...baseCols, ...scoredCols], values: [...baseValues, ...scoredValues], scored: true },
        { cols: baseCols, values: baseValues, scored: false },
      ];
      let created;
      let lastErr;
      for (const variant of variants) {
        const cols = [...variant.cols];
        const placeholders = variant.values.map((_, i) => `$${i + 1}`);
        if (variant.scored) {
          cols.push('scored_at');
          placeholders.push('now()');
        }
        try {
          created = await db.query(
            `INSERT INTO complaints (${cols.join(', ')}) VALUES (${placeholders.join(',')}) RETURNING id`,
            variant.values
          );
          break;
        } catch (err) {
          lastErr = err;
          if (!err || err.code !== '42703') throw err;
        }
      }
      if (!created) throw lastErr;
      res.status(201).json({
        id: created.rows[0].id,
        trackingCode: code,
        anonymous,
        recipient: { type: recipient.type, id: recipient.id },
        warnings,
      });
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
    // The recipient is shown so the student knows where their complaint went.
    // It is a member of staff, never a student, so it says nothing about them.
    const codeHash = hashTrackingCode(req.params.code);
    let result;
    try {
      result = await db.query(
        `SELECT c.id, c.category, c.subject, c.status, c.created_at, c.updated_at,
                c.recipient_type, u.name AS recipient_name
         FROM complaints c
         LEFT JOIN users u ON u.id = c.recipient_id
         WHERE c.tracking_code_hash = $1`,
        [codeHash]
      );
    } catch (err) {
      // 42703 = undefined column: migration 008 has not run on this database yet.
      if (!err || err.code !== '42703') throw err;
      result = await db.query(
        `SELECT c.id, c.category, c.subject, c.status, c.created_at, c.updated_at
         FROM complaints c WHERE c.tracking_code_hash = $1`,
        [codeHash]
      );
    }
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
