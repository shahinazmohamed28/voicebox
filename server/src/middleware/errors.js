const { validationResult } = require('express-validator');
const { ApiError } = require('./auth');

/** Collects express-validator results into a single 422 error. */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(
      new ApiError(422, 'VALIDATION_FAILED', errors.array()[0].msg)
    );
  }
  next();
}

/** Centralized error handler: one consistent error shape for the whole API. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message = err.status ? err.message : 'Something went wrong';
  if (status >= 500) console.error(err);
  res.status(status).json({ error: { code, message } });
}

function notFound(req, res, next) {
  next(new ApiError(404, 'NOT_FOUND', 'Route not found'));
}

module.exports = { validate, errorHandler, notFound };
