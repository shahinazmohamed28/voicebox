require('dotenv').config();

const config = {
  env: process.env.NODE_ENV || 'development',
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
  staleComplaintDays: 7,
};

module.exports = config;
