const http = require('http');
const jwt = require('jsonwebtoken');
const { WebSocketServer } = require('ws');
const config = require('./config');
const logger = require('./logger');
const db = require('./db');
const { createApp } = require('./app');
const { addClient, removeClient } = require('./ws');
const { startJobs } = require('./jobs');

const app = createApp();
const server = http.createServer(app);

// WebSocket endpoint: /ws?token=<access token>. Each socket joins its user's room.
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (socket, req) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');
    const payload = jwt.verify(token, config.jwtAccessSecret);
    const userId = payload.sub;
    addClient(userId, socket);
    socket.on('close', () => removeClient(userId, socket));
    socket.send(JSON.stringify({ type: 'connected' }));
  } catch {
    socket.close(4401, 'unauthorized');
  }
});

if (config.env !== 'test') startJobs();

server.listen(config.port, () => {
  logger.info({ port: config.port, env: config.env }, 'VoiceBox API listening');
});

async function shutdown() {
  await db.pool.end();
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
