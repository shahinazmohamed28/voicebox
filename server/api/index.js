// Vercel entry point. Vercel loads this module and routes requests to the
// exported server; WebSocket upgrades to /ws are handled by the same server.
const { createServer } = require('../src/server');

const { server } = createServer();

module.exports = server;
