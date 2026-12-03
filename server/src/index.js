const http = require('http');
const jwt = require('jsonwebtoken');
const { WebSocketServer } = require('ws');
const config = require('./config');
const logger = require('./logger');
const db = require('./db');
const { createApp } = require('./create-app');
const { addClient, removeClient } = require('./ws');
const { startJobs } = require('./jobs');

// Vercel's Express preset imports this file and uses the default export as the
// request handler. Nothing may listen or start timers at import time there.
const onVercel = Boolean(process.env.VERCEL);

function build() {
  const app = createApp();

  // The notification socket needs a real listening server, so it is skipped on
  // Vercel; the client falls back to polling /notifications there.
  if (onVercel) return { app, server: null };

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (socket, req) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const payload = jwt.verify(url.searchParams.get('token'), config.jwtAccessSecret);
      addClient(payload.sub, socket);
      socket.on('close', () => removeClient(payload.sub, socket));
      socket.send(JSON.stringify({ type: 'connected' }));
    } catch {
      socket.close(4401, 'unauthorized');
    }
  });
  return { app, server };
}

let built;
try {
  built = build();
} catch (err) {
  // A load-time failure must still answer in JSON so it can be diagnosed from
  // outside (curl /api/health) instead of only in the hosting dashboard.
  logger.error({ err }, 'API failed to initialise');
  const reason = err && err.message ? err.message : 'unknown initialisation error';
  built = {
    app: (req, res) => res.status(500).json({ status: 'error', stage: 'init', error: reason }),
    server: null,
  };
}

const { app, server } = built;

if (!onVercel && config.env !== 'test') startJobs();

if (!onVercel && server && require.main === module) {
  server.listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, 'VoiceBox API listening');
  });
}

async function shutdown() {
  await db.pool.end();
  if (server) server.close(() => process.exit(0));
  else process.exit(0);
}
if (!onVercel) {
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

// Vercel: default export is the Express app (CommonJS, so module.exports).
module.exports = app;
