// Cron endpoints for hosts that run scheduled work by calling a URL
// (Vercel Cron) instead of keeping node-cron alive inside the process.
// Protected by a shared secret: Vercel sends it as a Bearer token when the
// CRON_SECRET environment variable is set on the project.
const express = require('express');
const config = require('../config');
const logger = require('../logger');
const { ApiError } = require('../middleware/auth');
const { computeIssueSummaries, escalateStaleComplaints, sendWeeklyDigests } = require('../jobs');

const router = express.Router();

const JOBS = {
  digest: sendWeeklyDigests,
  escalate: escalateStaleComplaints,
  issues: computeIssueSummaries,
};

function authorize(req, res, next) {
  const expected = config.cronSecret;
  if (!expected) return next(new ApiError(503, 'CRON_DISABLED', 'CRON_SECRET is not configured'));
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (token !== expected) return next(new ApiError(401, 'UNAUTHORIZED', 'Bad cron secret'));
  return next();
}

router.all('/cron/:job', authorize, async (req, res, next) => {
  const job = JOBS[req.params.job];
  if (!job) return next(new ApiError(404, 'NOT_FOUND', 'Unknown job'));
  try {
    await job();
    logger.info({ job: req.params.job }, 'cron job ran');
    res.json({ ok: true, job: req.params.job });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
