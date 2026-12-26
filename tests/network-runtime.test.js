import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import Database from 'better-sqlite3';
import WebSocket from 'ws';
import { readFileSync } from 'node:fs';

const root = resolve(new URL('..', import.meta.url).pathname);

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitForHealth(url, child, getOutput) {
  for (let i = 0; i < 100; i++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(500) });
      if (response.ok) return response.json();
    } catch {}
    if (child.exitCode !== null || child.signalCode !== null) break;
    await sleep(100);
  }
  throw new Error('Simulation server did not become healthy. ' + getOutput());
}

function waitForPacket(packets, predicate, timeoutMs = 4000) {
  const existing = packets.find(predicate);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const index = waiters.indexOf(waiter);
      if (index >= 0) waiters.splice(index, 1);
      reject(new Error('Timed out waiting for simulation packet.'));
    }, timeoutMs);
    const waiter = packet => {
      if (!predicate(packet)) return;
      clearTimeout(timer);
      const index = waiters.indexOf(waiter);
      if (index >= 0) waiters.splice(index, 1);
      resolve(packet);
    };
    waiters.push(waiter);
  });
}
const waiters = [];

test('Termux startup diagnostics validate LAN bind and show service logs', () => {
  const runner = readFileSync(resolve(root, 'scripts/termux-run-once.sh'), 'utf8');
  const doctor = readFileSync(resolve(root, 'scripts/termux-doctor.sh'), 'utf8');
  assert.match(runner, /networkInterfaces\(\)/);
  assert.match(runner, /node server\.js >> logs\/api\.log/);
  assert.match(runner, /node simulation-server\.js >> logs\/simulation\.log/);
  assert.match(runner, /show_log_tail/);
  assert.match(doctor, /LAN IPv4 is currently assigned to this phone/);
  assert.match(doctor, /API port is valid/);
});

test('WebSocket reports RTT and accepts 20 Hz movement without rate-limit disconnect', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'tm-sim-network-'));
  const database = join(temp, 'players.sqlite');
  const db = new Database(database);
  db.exec([
    'CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT NOT NULL)',
    'CREATE TABLE sessions(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, revoked_at INTEGER)',
    'CREATE TABLE api_access_tokens(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, session_id TEXT NOT NULL, token_hash TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)',
    'CREATE TABLE characters(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, data_json TEXT NOT NULL)'
  ].join(';'));

  const userId = '00000000-0000-4000-8000-000000000001';
  const characterId = '00000000-0000-4000-8000-000000000002';
  const sessionId = '00000000-0000-4000-8000-000000000003';
  const token = randomBytes(32).toString('base64url');
  const sessionTokenHash = createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  db.prepare('INSERT INTO users(id,username) VALUES(?,?)').run(userId, 'latency_test');
  db.prepare('INSERT INTO sessions(id,user_id,token_hash,created_at,expires_at,last_seen_at,revoked_at) VALUES(?,?,?,?,?,?,NULL)').run(sessionId,userId,sessionTokenHash,now,now+60000,now);
  db.prepare('INSERT INTO characters(id,user_id,name,data_json) VALUES(?,?,?,?)').run(characterId, userId, 'Latency Test', '{}');

  const port = await freePort();
  const origin = 'http://127.0.0.1:8787';
  let output = '';
  const child = spawn(process.execPath, ['simulation-server.js'], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      SIM_HOST: '127.0.0.1',
      SIM_PORT: String(port),
      DB_FILE: database,
      CORS_ORIGINS: origin,
      SIM_TICK_HZ: '20',
      SIM_MAX_CONNECTIONS: '8'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', chunk => output += chunk.toString());
  child.stderr.on('data', chunk => output += chunk.toString());

  let socket, bearerSocket;
  t.after(async () => {
    if (socket && socket.readyState !== WebSocket.CLOSED) socket.terminate();
    if (bearerSocket && bearerSocket.readyState !== WebSocket.CLOSED) bearerSocket.terminate();
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    if (child.exitCode === null && child.signalCode === null) {
      await Promise.race([once(child, 'exit'), sleep(2500)]);
    }
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await Promise.race([once(child, 'exit'), sleep(500)]);
    }
    db.close();
    rmSync(temp, { recursive: true, force: true });
  });

  const health = await waitForHealth('http://127.0.0.1:' + port + '/healthz', child, () => output);
  assert.equal(health.tickHz, 20);
  socket = new WebSocket('ws://127.0.0.1:' + port + '/ws?characterId=' + characterId, {
    headers: { Origin: origin, Cookie: 'tm_session=' + token },
    handshakeTimeout: 5000
  });

  const packets = [];
  socket.on('message', raw => {
    try {
      const packet = JSON.parse(raw.toString());
      packets.push(packet);
      for (const waiter of [...waiters]) waiter(packet);
    } catch {}
  });
  await once(socket, 'open');
  const welcome = await waitForPacket(packets, packet => packet.type === 'welcome');
  assert.equal(welcome.player.characterId, characterId);

  for (let sequence = 1; sequence <= 20; sequence++) {
    socket.send(JSON.stringify({ type: 'move', sequence, x: 1, z: 0, sprint: false }));
  }
  const clientTime = 1760000000.25;
  socket.send(JSON.stringify({ type: 'ping', clientTime }));
  const pong = await waitForPacket(packets, packet => packet.type === 'pong' && packet.clientTime === clientTime);
  assert.equal(pong.clientTime, clientTime);
  assert.ok(Number.isFinite(pong.serverTime));
  await sleep(100);
  assert.equal(socket.readyState, WebSocket.OPEN);
  assert.equal(packets.some(packet => packet.type === 'error' && packet.code === 'rate_limited'), false);

  // A cross-origin Neocities client authenticates WSS with a short-lived bearer
  // in Sec-WebSocket-Protocol, never in the URL or a third-party cookie.
  await new Promise(resolve => { socket.once('close', resolve); socket.close(1000); });
  const accessToken = randomBytes(48).toString('base64url');
  const accessTokenId = '00000000-0000-4000-8000-000000000004';
  const accessTokenHash = createHash('sha256').update(accessToken).digest('hex');
  db.prepare('INSERT INTO api_access_tokens(id,user_id,session_id,token_hash,created_at,expires_at,revoked_at) VALUES(?,?,?,?,?,?,NULL)')
    .run(accessTokenId,userId,sessionId,accessTokenHash,Date.now(),Date.now()+60000);
  bearerSocket = new WebSocket('ws://127.0.0.1:' + port + '/ws?characterId=' + characterId, ['tm-auth.v1','tm-token.'+accessToken], {
    headers: { Origin: origin },
    handshakeTimeout: 5000
  });
  const bearerPackets = [];
  bearerSocket.on('message', raw => {
    try {
      const packet=JSON.parse(raw.toString());
      bearerPackets.push(packet);
      for (const waiter of [...waiters]) waiter(packet);
    } catch {}
  });
  await once(bearerSocket, 'open');
  assert.equal(bearerSocket.protocol, 'tm-auth.v1');
  const bearerWelcome = await waitForPacket(bearerPackets, packet => packet.type === 'welcome');
  assert.equal(bearerWelcome.player.characterId, characterId);

  const client = readFileSync(resolve(root, 'public/runtime/mmo-client.js'), 'utf8');
  const bridge = readFileSync(resolve(root, 'public/runtime/renderer-bridge.js'), 'utf8');
  const simulation = readFileSync(resolve(root, 'simulation-server.js'), 'utf8');
  assert.match(client, /type:'ping',clientTime:token/);
  assert.match(client, /getLatencyMs/);
  assert.match(client, /emit\('latency'/);
  assert.match(bridge, /now-state\.lastMoveAt>=50/);
  assert.match(simulation, /MAX_MESSAGES_PER_SECOND = 40/);
  assert.match(simulation, /nextTickAt \+= tickIntervalMs/);
  assert.match(simulation, /tm-token\./);
  assert.match(simulation, /accessTokenStillValid/);
});
