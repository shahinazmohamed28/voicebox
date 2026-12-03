/**
 * API entrypoint.
 *
 * Locally this file starts the HTTP server. On Vercel the hosting preset
 * imports it and uses the exported Express app as the request handler, so
 * nothing may listen or start timers at import time there.
 *
 * Everything that can fail while loading (config validation, missing
 * dependencies, a bad database URL) sits inside try/catch: a broken deployment
 * must still answer in JSON so it can be diagnosed from outside with
 * `curl https://<deployment>/api/health` instead of only in a dashboard log.
 */
const onVercel = Boolean(process.env.VERCEL);

/** Turn a load-time error into the fields a curl should show. */
function describeInitError(err) {
  const message = err && err.message ? err.message : String(err);
  const missingEnv = /Refusing to start in production without: (.*)$/.exec(message);
  return {
    dependency: missingEnv ? 'env' : 'init',
    error: message,
    ...(missingEnv ? { missingEnv: missingEnv[1].split(/,\s*/) } : {}),
  };
}

function init() {
  // Vercel's Express preset only recognises an entrypoint that imports express
  // itself; importing it through create-app is not enough for its detector.
  const express = require('express');
  const expressVersion = require('express/package.json').version;
  const http = require('http');
  const jwt = require('jsonwebtoken');
  const { WebSocketServer } = require('ws');
  const config = require('./config');
  const logger = require('./logger');
  const db = require('./db');
  const { createApp } = require('./create-app');
  const { addClient, removeClient } = require('./ws');
  const { startJobs } = require('./jobs');

  const app = createApp();
  app.locals.framework = `express ${expressVersion}`;
  app.locals.expressPresent = typeof express === 'function';
  let server = null;

  // The notification socket needs a real listening server, so it is skipped on
  // Vercel; the client falls back to polling /notifications there.
  if (!onVercel) {
    server = http.createServer(app);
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
  }

  if (!onVercel && config.env !== 'test') startJobs();

  if (!onVercel && server && require.main === module) {
    server.listen(config.port, () => {
      logger.info({ port: config.port, env: config.env }, 'VoiceBox API listening');
    });
  }

  if (!onVercel) {
    const shutdown = async () => {
      await db.pool.end();
      if (server) server.close(() => process.exit(0));
      else process.exit(0);
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  }

  return app;
}

let app;
try {
  app = init();
} catch (err) {
  const detail = describeInitError(err);
  // No logger here: loading it needs the same config that just failed.
  console.error('VoiceBox API failed to initialise:', detail.error);
  // Plain Node handler: on Vercel the app is called with raw req/res, so it
  // cannot rely on Express helpers like res.status().json().
  const body = JSON.stringify({
    status: 'error',
    stage: 'init',
    ...detail,
  });
  app = (req, res) => {
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(body);
  };
}

// Vercel: the default export is the Express app (CommonJS, so module.exports).
module.exports = app;
