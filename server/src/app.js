const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const { errorHandler, notFound } = require('./middleware/errors');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: config.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // global API rate limit (auth routes have a stricter one on top)
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 600,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.get('/api/health', async (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime(), time: new Date().toISOString() });
  });

  app.use('/api/v1/auth', require('./routes/auth'));
  app.use('/api/v1/catalog', require('./routes/catalog'));
  app.use('/api/v1/feedback', require('./routes/feedback'));
  app.use('/api/v1/complaints', require('./routes/complaints'));
  app.use('/api/v1/dean', require('./routes/dean'));
  app.use('/api/v1/admin', require('./routes/admin'));
  app.use('/api/v1/notifications', require('./routes/notifications'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
