/**
 * Vercel serverless entrypoint for the whole API.
 *
 * Vercel's Express zero-config only accepts an entry file that imports express
 * itself, so this file requires it and then re-exports the app built in
 * src/index.js. Importing it starts nothing: listen(), the WebSocket server and
 * the cron jobs are all skipped when VERCEL is set.
 */
const express = require('express');
const expressVersion = require('express/package.json').version;
const app = require('../src/index');

app.locals.framework = `express ${expressVersion}`;
app.locals.expressPresent = typeof express === 'function';

module.exports = app;
