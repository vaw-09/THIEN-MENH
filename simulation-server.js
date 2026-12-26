import 'dotenv/config';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import Database from 'better-sqlite3';
import { WebSocketServer, WebSocket } from 'ws';
import { SimulationWorld } from './src/simulation-core.js';

const PORT = Math.max(1, Math.min(65535, Number.parseInt(process.env.SIM_PORT || '8790', 10) || 8790));
const PROD = process.env.NODE_ENV === 'production';
const HOST = process.env.SIM_HOST || (PROD ? '0.0.0.0' : '127.0.0.1');
const DB_PATH = resolve(process.env.DB_FILE || './data/thien-menh.sqlite');
const COOKIE = PROD ? '__Host-tm_session' : 'tm_session';
const ORIGINS = new Set((process.env.CORS_ORIGINS || (PROD ? '' : 'http://localhost:8787,http://127.0.0.1:8787')).split(',').map(x => x.trim()).filter(Boolean));
const MAX_CONNECTIONS = Math.max(1, Math.min(5000, Number.parseInt(process.env.SIM_MAX_CONNECTIONS || '100', 10) || 1000));
const TICK_HZ = Math.max(5, Math.min(30, Number.parseInt(process.env.SIM_TICK_HZ || '20', 10) || 20));
const SNAPSHOT_EVERY = Math.max(1, Math.round(TICK_HZ / 10));
const MAX_MESSAGES_PER_SECOND = 40; // 20 Hz movement plus ping and occasional action messages.
const world = new SimulationWorld({ maxPlayers: MAX_CONNECTIONS });
const sockets = new Map();
const activeCharacters = new Set();
const db = new Database(DB_PATH, { readonly: true, fileMustExist: true, timeout: 5000 });
db.pragma('busy_timeout=5000');
const findSession = db.prepare(
  'SELECT s.user_id AS userId, s.expires_at AS expiresAt, u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL'
);
const findCharacter = db.prepare(
  'SELECT id, user_id AS userId, name, data_json AS dataJson FROM characters WHERE id=? AND user_id=?'
);
const sessionStillValid = db.prepare('SELECT 1 FROM sessions s JOIN characters c ON c.user_id=s.user_id WHERE s.token_hash=? AND s.user_id=? AND s.revoked_at IS NULL AND s.expires_at>? AND c.id=?');
const findAccessSession = db.prepare('SELECT a.id AS accessTokenId,s.user_id AS userId,s.id AS sessionId,s.token_hash AS sessionTokenHash,u.username,s.expires_at AS sessionExpiresAt FROM api_access_tokens a JOIN sessions s ON s.id=a.session_id JOIN users u ON u.id=a.user_id WHERE a.token_hash=? AND a.revoked_at IS NULL AND a.expires_at>? AND s.revoked_at IS NULL AND s.expires_at>?');
const accessTokenStillValid = db.prepare('SELECT 1 FROM api_access_tokens a JOIN sessions s ON s.id=a.session_id WHERE a.id=? AND a.session_id=? AND a.revoked_at IS NULL AND a.expires_at>? AND s.revoked_at IS NULL AND s.expires_at>?');
const hash = value => createHash('sha256').update(value).digest('hex');

function cookies(header) {
  const result = Object.create(null);
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    try { result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim()); }
    catch { /* Ignore malformed cookie fields. */ }
  }
  return result;
}

function send(socket, value) {
  if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 256 * 1024) {
    socket.send(JSON.stringify(value));
  } else if (socket.readyState === WebSocket.OPEN) {
    socket.close(1013, 'Client is too slow');
  }
}

function rejectUpgrade(socket, status, message) {
  socket.write('HTTP/1.1 ' + status + '\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ' + Buffer.byteLength(message) + '\r\n\r\n' + message);
  socket.destroy();
}

function authenticate(req, characterId) {
  const now = Date.now();
  // Browser WebSocket APIs cannot set Authorization headers. Use a short-lived
  // bearer token in Sec-WebSocket-Protocol, not the URL where proxies log it.
  const protocols = String(req.headers['sec-websocket-protocol'] || '').split(',').map(x => x.trim()).filter(Boolean);
  const bearerProtocol = protocols.find(x => x.startsWith('tm-token.'));
  if (bearerProtocol) {
    const accessToken = bearerProtocol.slice('tm-token.'.length);
    if (!/^[A-Za-z0-9_-]{64}$/.test(accessToken)) return null;
    const session = findAccessSession.get(hash(accessToken), now, now);
    if (!session || session.sessionExpiresAt <= now) return null;
    const character = findCharacter.get(characterId, session.userId);
    if (!character) return null;
    return {
      userId: session.userId, username: session.username,
      characterId: character.id, characterName: character.name,
      sessionTokenHash: session.sessionTokenHash, accessTokenId: session.accessTokenId, sessionId: session.sessionId
    };
  }
  const token = cookies(req.headers.cookie)[COOKIE];
  if (!token || token.length > 256) return null;
  const session = findSession.get(hash(token));
  if (!session || session.expiresAt <= now) return null;
  const character = findCharacter.get(characterId, session.userId);
  if (!character) return null;
  return { userId: session.userId, username: session.username, characterId: character.id, characterName: character.name, sessionTokenHash: hash(token) };
}

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://' + (req.headers.host || 'localhost'));
  if (req.method === 'GET' && url.pathname === '/healthz') {
    const payload = JSON.stringify({ ok: true, service: 'thien-menh-simulation', tickHz: TICK_HZ, connections: world.size, maxConnections: MAX_CONNECTIONS });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(payload) });
    return res.end(payload);
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end('Not found');
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false, clientTracking: false });

server.on('upgrade', (req, socket, head) => {
  let url;
  try { url = new URL(req.url || '/', 'http://' + (req.headers.host || 'localhost')); }
  catch { return rejectUpgrade(socket, 400, 'Bad request'); }
  if (url.pathname !== '/ws') return rejectUpgrade(socket, 404, 'Not found');
  const origin = req.headers.origin;
  if ((PROD && !origin) || (origin && !ORIGINS.has(origin))) return rejectUpgrade(socket, 403, 'Origin denied');
  const characterId = url.searchParams.get('characterId') || '';
  if (!/^[0-9a-f-]{36}$/i.test(characterId)) return rejectUpgrade(socket, 400, 'Invalid character');
  if (world.size >= MAX_CONNECTIONS) return rejectUpgrade(socket, 503, 'Simulation full');
  const identity = authenticate(req, characterId);
  if (!identity) return rejectUpgrade(socket, 401, 'Authentication required');
  if (activeCharacters.has(identity.characterId)) return rejectUpgrade(socket, 409, 'Character already connected');
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req, identity));
});

wss.on('connection', (socket, req, identity) => {
  const connectionId = randomUUID();
  const now = Date.now();
  try { world.addPlayer(connectionId, identity, now); }
  catch { socket.close(1013, 'Simulation full'); return; }
  activeCharacters.add(identity.characterId);
  const state = { connectionId, identity, messageWindowAt: now, messageCount: 0, invalidMessages: 0, alive: true };
  sockets.set(connectionId, { socket, state });
  socket.on('pong', () => { state.alive = true; });
  socket.on('message', raw => {
    const current = Date.now();
    if (current - state.messageWindowAt >= 1000) { state.messageWindowAt = current; state.messageCount = 0; }
    state.messageCount += 1;
    if (state.messageCount > MAX_MESSAGES_PER_SECOND) {
      state.invalidMessages += 1;
      send(socket, { type: 'error', code: 'rate_limited' });
      if (state.invalidMessages >= 3) socket.close(1008, 'Message rate exceeded');
      return;
    }
    let packet;
    try { packet = JSON.parse(raw.toString('utf8')); }
    catch { packet = null; }
    if (!packet || typeof packet !== 'object' || Array.isArray(packet)) {
      state.invalidMessages += 1;
      if (state.invalidMessages >= 5) socket.close(1008, 'Invalid protocol');
      return;
    }
    if (packet.type === 'move' && Object.keys(packet).length === 5 && typeof packet.sprint === 'boolean') {
      const result = world.applyMove(connectionId, packet);
      if (!result.ok) {
        state.invalidMessages += 1;
        send(socket, { type: 'error', code: result.reason });
        if (state.invalidMessages >= 5) socket.close(1008, 'Invalid movement');
      }
      return;
    }
    if (packet.type === 'teleport' && Object.keys(packet).length === 2 && typeof packet.regionId === 'string') {
      const result = world.teleport(connectionId, packet.regionId);
      if (!result.ok) send(socket, { type: 'error', code: result.reason });
      else send(socket, { type: 'teleport_ack', regionId: result.regionId });
      return;
    }
    if (packet.type === 'combat_emote' && Object.keys(packet).length === 2 && typeof packet.action === 'string') {
      const result = world.publishCombatEmote(connectionId, packet.action, current);
      if (!result.ok) {
        send(socket, { type: 'error', code: result.reason });
        return;
      }
      const source = world.players.get(connectionId);
      const radiusSquared = world.aoiRadius * world.aoiRadius;
      for (const [targetId, entry] of sockets) {
        if (targetId === connectionId) continue;
        const target = world.players.get(targetId);
        if (!target) continue;
        const dx = target.x - source.x, dz = target.z - source.z;
        if (dx * dx + dz * dz > radiusSquared) continue;
        send(entry.socket, {
          type: 'combat_emote',
          characterId: result.characterId,
          action: result.action,
          serverTime: current
        });
      }
      return;
    }
    if (packet.type === 'ping' && Object.keys(packet).length === 2 && Number.isFinite(packet.clientTime)) {
      send(socket, { type: 'pong', clientTime: packet.clientTime, serverTime: Date.now() });
      return;
    }
    state.invalidMessages += 1;
    if (state.invalidMessages >= 5) socket.close(1008, 'Invalid protocol');
  });
  const cleanup = () => { world.removePlayer(connectionId); sockets.delete(connectionId); activeCharacters.delete(identity.characterId); };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
  send(socket, { type: 'welcome', tickHz: TICK_HZ, tick: 0, player: { characterId: identity.characterId, name: identity.characterName } });
});

let stopped = false;
let heartbeat;
let tickTimer = null;
const tickIntervalMs = 1000 / TICK_HZ;
let nextTickAt = performance.now() + tickIntervalMs;

// Deadline-based scheduling reduces cumulative setInterval drift on Android
// when the device briefly pauses JavaScript for GC or thermal throttling.
function runSimulationTick() {
  if (stopped) return;
  world.tick(Date.now());
  if (world.tickNumber % SNAPSHOT_EVERY === 0) {
    for (const [connectionId, entry] of sockets) {
      if (entry.socket.bufferedAmount > 256 * 1024) {
        entry.socket.close(1013, 'Client is too slow');
        continue;
      }
      send(entry.socket, { type: 'snapshot', ...world.snapshotFor(connectionId) });
    }
  }
  const now = performance.now();
  nextTickAt += tickIntervalMs;
  if (nextTickAt < now - tickIntervalMs * 2) nextTickAt = now + tickIntervalMs;
  tickTimer = setTimeout(runSimulationTick, Math.max(0, nextTickAt - performance.now()));
}
tickTimer = setTimeout(runSimulationTick, tickIntervalMs);

heartbeat = setInterval(() => {
  for (const entry of sockets.values()) {
    if (entry.socket.readyState !== WebSocket.OPEN) continue;
    const heartbeatNow = Date.now();
    const sessionValid = sessionStillValid.get(entry.identity.sessionTokenHash, entry.identity.userId, heartbeatNow, entry.identity.characterId);
    const accessValid = !entry.identity.accessTokenId || accessTokenStillValid.get(entry.identity.accessTokenId, entry.identity.sessionId || null, heartbeatNow, heartbeatNow);
    if (!sessionValid || !accessValid) {
      entry.socket.close(1008, 'Session revoked or expired');
      continue;
    }
    if (!entry.state.alive) entry.socket.terminate();
    else { entry.state.alive = false; entry.socket.ping(); }
  }
}, 25000);

function shutdown() {
  if (stopped) return;
  stopped = true;
  if (tickTimer !== null) clearTimeout(tickTimer);
  clearInterval(heartbeat);
  for (const entry of sockets.values()) entry.socket.close(1001, 'Server shutting down');
  wss.close();
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
server.listen(PORT, HOST, () => {
  console.log('THIEN-MENH simulation listening on ' + HOST + ':' + PORT + ' at ' + TICK_HZ + ' Hz');
});
