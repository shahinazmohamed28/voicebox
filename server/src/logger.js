const pino = require('pino');
const config = require('./config');

/**
 * One logger for the whole API.
 * - pretty, human lines in development
 * - newline-delimited JSON in production, which hosting platforms index
 * - silent under NODE_ENV=test so test output stays readable
 */
/** Pretty output needs the optional pino-pretty package; fall back to JSON if it is absent. */
function prettyTransport() {
  if (config.env !== 'development') return undefined;
  try {
    require.resolve('pino-pretty');
    return { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } };
  } catch {
    return undefined;
  }
}

const logger = pino({
  level: process.env.LOG_LEVEL || (config.env === 'test' ? 'silent' : 'info'),
  base: { service: 'voicebox-api', env: config.env },
  transport: prettyTransport(),
});

module.exports = logger;
