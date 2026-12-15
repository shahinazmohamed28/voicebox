const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const pinoHttp = require('pino-http');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const swaggerUi = require('swagger-ui-express');
const config = require('./config');
const db = require('./db');
const logger = require('./logger');
const { errorHandler, notFound } = require('./middleware/errors');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(pinoHttp({ logger, autoLogging: config.env !== 'test' }));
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
      skip: () => config.env === 'test',
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  // Health check used by the hosting platform and the uptime pinger: it has to
  // prove the database is reachable, not just that the process is alive.
  app.get('/api/health', async (req, res) => {
    const started = Date.now();
    try {
      await db.query('SELECT 1');
      res.json({
        status: 'ok',
        db: 'up',
        dbLatencyMs: Date.now() - started,
        uptime: process.uptime(),
        time: new Date().toISOString(),
      });
    } catch (err) {
      // Name the failing dependency so a broken deploy is diagnosable from curl.
      res.status(503).json({
        status: 'error',
        db: 'down',
        dependency: 'postgres',
        error: err && err.code ? `${err.code}: ${err.message}` : String(err && err.message),
        time: new Date().toISOString(),
      });
    }
  });

  // Diagnostic endpoint: proves the function runs and says which production
  // variables exist (booleans only, never values) when the app cannot boot.
  app.get('/api/diag', (req, res) => {
    res.json({
      ok: true,
      where: 'diag',
      node: process.version,
      onVercel: Boolean(process.env.VERCEL),
      nodeEnv: process.env.NODE_ENV || null,
      env: {
        DATABASE_URL: Boolean(process.env.DATABASE_URL),
        JWT_ACCESS_SECRET: Boolean(process.env.JWT_ACCESS_SECRET),
        JWT_REFRESH_SECRET: Boolean(process.env.JWT_REFRESH_SECRET),
        CLIENT_URL: Boolean(process.env.CLIENT_URL),
        CRON_SECRET: Boolean(process.env.CRON_SECRET),
      },
      framework: app.locals.framework || null,
      ml: (() => {
        try {
          const { loadModels } = require('./ml/scorer');
          const models = loadModels();
          return {
            sentiment: Boolean(models.sentiment),
            urgency: Boolean(models.urgency),
            sentimentTerms: models.sentiment ? Object.keys(models.sentiment.idf).length : 0,
            urgencyTerms: models.urgency ? Object.keys(models.urgency.idf).length : 0,
          };
        } catch (err) {
          return { error: err.message };
        }
      })(),
      time: new Date().toISOString(),
    });
  });

  // Interactive API reference, generated from docs/openapi.yaml.
  // The canonical spec lives in the repository's docs/ folder, but a host that
  // deploys only the server/ directory (Vercel) never ships that folder, so a
  // copy is kept at server/docs/openapi.yaml and checked in CI (`npm run sync-openapi`).
  const specCandidates = [
    path.join(__dirname, '..', '..', 'docs', 'openapi.yaml'),
    path.join(__dirname, '..', 'docs', 'openapi.yaml'),
  ];
  let openapiSpec = null;
  try {
    const specPath = specCandidates.find((candidate) => fs.existsSync(candidate));
    if (!specPath) throw new Error(`openapi.yaml not found in: ${specCandidates.join(', ')}`);
    openapiSpec = yaml.load(fs.readFileSync(specPath, 'utf8'));
    logger.info({ specPath }, 'API docs enabled at /api/docs');
  } catch (err) {
    logger.warn({ err }, 'openapi.yaml not readable: /api/docs is disabled');
  }
  if (openapiSpec) {
    app.get('/api/docs.json', (req, res) => res.json(openapiSpec));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec, { customSiteTitle: 'VoiceBox API reference' }));
  }

  app.use('/api/v1/auth', require('./routes/auth'));
  app.use('/api/v1/catalog', require('./routes/catalog'));
  app.use('/api/v1/feedback', require('./routes/feedback'));
  app.use('/api/v1/complaints', require('./routes/complaints'));
  app.use('/api/v1/dean', require('./routes/dean'));
  app.use('/api/v1/staff', require('./routes/staff'));
  app.use('/api/v1/admin', require('./routes/admin'));
  app.use('/api/v1/notifications', require('./routes/notifications'));
  app.use('/api/v1/internal', require('./routes/internal'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
