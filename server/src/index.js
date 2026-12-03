const config = require('./config');
const logger = require('./logger');
const db = require('./db');
const { createServer } = require('./server');
const { startJobs } = require('./jobs');

const { server } = createServer();

// Cron jobs run inside the process only when we own a long-lived process.
// On Vercel they are triggered by Vercel Cron hitting /api/v1/internal/cron/...
if (config.env !== 'test' && !process.env.VERCEL) startJobs();

if (require.main === module) {
  server.listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, 'VoiceBox API listening');
  });
}

async function shutdown() {
  await db.pool.end();
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = { server };
