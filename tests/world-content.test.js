import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const world = JSON.parse(readFileSync(new URL('../public/data/world-content-v1.json', import.meta.url), 'utf8'));
const regions = JSON.parse(readFileSync(new URL('../public/world/manifest.json', import.meta.url), 'utf8'));

test('world catalogue matches all six streamed region IDs', () => {
  assert.equal(world.regions.length, 6);
  assert.deepEqual(world.regions.map(x => x.id).sort(), regions.regions.map(x => x.id).sort());
  assert.equal(new Set(world.regions.map(x => x.id)).size, 6);
});

test('content catalogue has stable unique IDs for skills, pets, mounts and events', () => {
  for (const key of ['swordSkills', 'pets', 'mounts', 'events']) {
    assert.ok(world[key].length >= 3, key + ' should have multiple entries');
    assert.equal(new Set(world[key].map(x => x.id)).size, world[key].length, key + ' IDs must be unique');
  }
  assert.equal(world.contentStatus, 'design-catalogue-not-yet-server-authoritative');
  assert.ok(world.events.every(event => event.status === 'planned'));
});

test('private Termux tunnel settings are ignored by Git', () => {
  const ignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.match(ignore, /^\.termux-tunnel\.env$/m);
  assert.match(ignore, /^\.termux-lan\.env$/m);
});

test('Canvas HUD and Termux online scripts pass syntax checks', () => {
  const js = spawnSync(process.execPath, ['--check', 'public/runtime/content-hud.js'], { encoding: 'utf8' });
  assert.equal(js.status, 0, js.stderr);
  for (const file of ['scripts/termux-configure-online.sh', 'scripts/termux-tunnel.sh', 'scripts/termux-start.sh', 'scripts/termux-supervisor.sh', 'scripts/termux-run-once.sh', 'scripts/termux-auto-update.sh', 'scripts/termux-doctor.sh']) {
    const sh = spawnSync('bash', ['-n', file], { encoding: 'utf8' });
    assert.equal(sh.status, 0, file + ': ' + sh.stderr);
  }
});

test('Termux LAN mode pins both services and the browser to the private simulation endpoint', () => {
  const setup = readFileSync(new URL('../scripts/termux-configure-lan.sh', import.meta.url), 'utf8');
  const start = readFileSync(new URL('../scripts/termux-run-once.sh', import.meta.url), 'utf8');
  const client = readFileSync(new URL('../public/runtime/mmo-client.js', import.meta.url), 'utf8');
  assert.ok(setup.includes('192.168.1.13'));
  assert.ok(setup.includes('set_env HOST "$LAN_IP"'));
  assert.ok(setup.includes('set_env SIM_HOST "$LAN_IP"'));
  assert.ok(setup.includes('set_env CORS_ORIGINS "http://$LAN_IP:8787"'));
  assert.ok(start.includes('TERMUX_LAN_IP'));
  assert.ok(start.includes('API_HOST" != "$LAN_IP"'));
  assert.ok(client.includes("if(location.protocol==='https:')"));
  assert.ok(client.includes("return scheme+'//'+location.hostname+':8790/ws'"));
});

test('Termux LAN setup script passes Bash syntax validation', () => {
  const sh = spawnSync('bash', ['-n', 'scripts/termux-configure-lan.sh'], { encoding: 'utf8' });
  assert.equal(sh.status, 0, sh.stderr);
});
