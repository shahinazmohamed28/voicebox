const express = require('express');
const multer = require('multer');
const { body } = require('express-validator');
const db = require('../db');
const config = require('../config');
const { validate } = require('../middleware/errors');
const { ApiError, authenticate, requireRole } = require('../middleware/auth');
const { findProfanity } = require('../utils/profanity');
const { generateTrackingCode, hashTrackingCode } = require('../utils/tokens');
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
 * Submit an anonymous complaint to the dean.
 * The complaint stores only the HASH of a random tracking code. The plaintext
 * code is shown to the student exactly once; complaint_owners links the
 * complaint to the student for notifications only and is never exposed.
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
  ],
  validate,
  async (req, res, next) => {
    try {
      const { category, subject, body: text, courseId, lecturerId } = req.body;
      const bad = findProfanity(subject) || findProfanity(text);
      if (bad) throw new ApiError(422, 'PROFANITY', 'Your complaint contains inappropriate language');

      const attachmentUrl = req.file ? await uploadEvidence(req.file.buffer, req.file.mimetype) : null;

      const code = generateTrackingCode();
      const created = await db.withTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO complaints (tracking_code_hash, category, subject, body, course_id, lecturer_id, attachment_url)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
          [hashTrackingCode(code), category, subject, text, courseId || null, lecturerId || null, attachmentUrl]
        );
        await client.query('INSERT INTO complaint_owners (complaint_id, student_id) VALUES ($1,$2)', [
          result.rows[0].id, req.user.id,
        ]);
        return result.rows[0];
      });
      res.status(201).json({ id: created.id, trackingCode: code });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Public status check by tracking code. No login needed - knowing the code is
 * the proof of ownership. Returns status and dean replies, never identities.
 */
router.get('/track/:code', async (req, res, next) => {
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

// The student's own complaints list (via the private owners table).
router.get('/mine', authenticate, requireRole('student'), async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT c.id, c.category, c.subject, c.status, c.created_at
       FROM complaints c JOIN complaint_owners o ON o.complaint_id = c.id
       WHERE o.student_id = $1 ORDER BY c.created_at DESC`,
      [req.user.id]
    );
    res.json({ data: result.rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports.pushToUser = pushToUser;
