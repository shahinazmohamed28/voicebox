// Builds the HTTP server: the Express app plus the /ws notification socket.
// Used by src/index.js, both as a long-running process and as the Vercel entry.
const http = require('http');
const jwt = require('jsonwebtoken');
const { WebSocketServer } = require('ws');
const config = require('./config');
const { createApp } = require('./app');
const { addClient, removeClient } = require('./ws');

function createServer() {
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

  return { app, server, wss };
}

module.exports = { createServer };
