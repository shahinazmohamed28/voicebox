const config = require('./config');
const logger = require('./logger');
const db = require('./db');
const { createServer } = require('./server');
const { startJobs } = require('./jobs');

const { app, server } = createServer();

// On Vercel the platform imports this file and calls the exported Express app,
// so nothing may listen or start timers at import time there.
const onVercel = Boolean(process.env.VERCEL);

if (!onVercel && config.env !== 'test') startJobs();

if (!onVercel && require.main === module) {
  server.listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, 'VoiceBox API listening');
  });
}

async function shutdown() {
  await db.pool.end();
  server.close(() => process.exit(0));
}
if (!onVercel) {
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

// Vercel's Express preset uses the default export as the request handler.
module.exports = app;
