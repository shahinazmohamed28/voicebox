// In-process notification hub: routes publish, the WebSocket server pushes.
const clients = new Map(); // userId -> Set<WebSocket>

function addClient(userId, socket) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId).add(socket);
}

function removeClient(userId, socket) {
  const set = clients.get(userId);
  if (!set) return;
  set.delete(socket);
  if (set.size === 0) clients.delete(userId);
}

/** Push a JSON payload to every live socket of one user. */
function pushToUser(userId, payload) {
  const set = clients.get(userId);
  if (!set) return;
  const data = JSON.stringify(payload);
  for (const socket of set) {
    if (socket.readyState === 1) socket.send(data);
  }
}

module.exports = { addClient, removeClient, pushToUser };
