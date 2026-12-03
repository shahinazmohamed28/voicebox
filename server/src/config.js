require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

// Production must be configured, never guessed: a hard-coded fallback would let
// a deployment sign real tokens with a secret that is public in the repository.
const REQUIRED_IN_PRODUCTION = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'CLIENT_URL'];
if (isProduction) {
  const missing = REQUIRED_IN_PRODUCTION.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Refusing to start in production without: ${missing.join(', ')}`);
  }
}

const config = {
  env,
  isProduction,
  port: Number(process.env.PORT || 4000),
  databaseUrl:
    process.env.NODE_ENV === 'test'
      ? process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
      : process.env.DATABASE_URL,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
  accessTokenTtl: '15m',
  refreshTokenTtlDays: 30,
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'VoiceBox <no-reply@voicebox.dev>',
  },
  cloudinaryUrl: process.env.CLOUDINARY_URL || '',
  dailyFeedbackCap: 10, // max feedback submissions per student per day
  // A lecturer sees no averages and no comments until this many responses exist,
  // so a single student can never be identified by their own submission.
  minFeedbackResponses: 5,
  staleComplaintDays: 7,
  // Shared secret for /api/v1/internal/cron/* so a URL-triggered scheduler
  // (Vercel Cron) cannot be called by anyone else.
  cronSecret: process.env.CRON_SECRET || '',
};

module.exports = config;
