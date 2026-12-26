import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationWorld, normalizeDirection, regionAt } from '../src/simulation-core.js';

test('movement vectors are normalized and bounded', () => {
  assert.deepEqual(normalizeDirection(0, 0), { x: 0, z: 0 });
  const diagonal = normalizeDirection(1, 1);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 1) < 1e-9);
  assert.throws(() => normalizeDirection(1.01, 0), TypeError);
  assert.throws(() => normalizeDirection(Number.NaN, 0), TypeError);
});

test('simulation applies server tick movement, not client coordinates', () => {
  const world = new SimulationWorld({ speed: 5 });
  const player = world.addPlayer('a', { userId: 'u1', characterId: 'c1', name: 'Thiên Mệnh' }, 1000);
  world.tick(1000); // Establish the first server-tick timestamp before measuring elapsed movement.
  assert.equal(world.applyMove('a', { sequence: 1, x: 1, z: 0, sprint: false }, 1000).ok, true);
  world.tick(1100);
  assert.ok(Math.abs(player.x - 16.5) < 1e-9);
  assert.equal(player.z, 16);
  assert.equal(world.applyMove('a', { sequence: 2, x: 1, z: 0, sprint: true, position: { x: 9999, z: 9999 } }, 1100).ok, true);
  world.tick(1200);
  assert.ok(player.x > 17.0, 'sprint is resolved using the server-side speed multiplier');
  assert.ok(player.x < 18);
  assert.ok(player.x <= world.bounds.maxX);
});

test('replayed, backwards and oversized sequence jumps are rejected', () => {
  const world = new SimulationWorld();
  world.addPlayer('a', { userId: 'u1', characterId: 'c1' });
  assert.equal(world.applyMove('a', { sequence: 1, x: 0, z: 1, sprint: false }).ok, true);
  assert.deepEqual(world.applyMove('a', { sequence: 1, x: 0, z: 1 }), { ok: false, reason: 'sequence' });
  assert.equal(world.applyMove('a', { sequence: 100, x: 0, z: 1, sprint: false }).reason, 'sequence');
  assert.equal(world.applyMove('a', { sequence: 2, x: 3, z: 0, sprint: false }).reason, 'vector');
});

test('region mapping and area-of-interest snapshots are deterministic', () => {
  assert.equal(regionAt(16, 16).id, 'world_thanh_van');
  assert.equal(regionAt(16, 48).id, 'world_van_hai');
  assert.equal(regionAt(80, 48).id, 'world_huyen_thiet');
  assert.equal(regionAt(200, 200), null);
  const world = new SimulationWorld({ aoiRadius: 30 });
  world.addPlayer('a', { userId: 'u1', characterId: 'c1', x: 16, z: 16 });
  world.addPlayer('b', { userId: 'u2', characterId: 'c2', x: 18, z: 16 });
  world.addPlayer('c', { userId: 'u3', characterId: 'c3', x: 80, z: 50 });
  const snapshot = world.snapshotFor('a');
  assert.equal(snapshot.players.length, 2);
  assert.equal(snapshot.players.filter(p => p.self).length, 1);
  assert.equal(snapshot.players.find(p => p.characterId === 'c2').name, 'Tu sĩ');
  assert.equal(world.removePlayer('b'), true);
  assert.equal(world.size, 2);
});

test('idle movement expires and players remain inside server world bounds', () => {
  const world = new SimulationWorld({ speed: 50 });
  const player = world.addPlayer('a', { userId: 'u1', characterId: 'c1', x: 95, z: 63 }, 0);
  world.applyMove('a', { sequence: 1, x: 1, z: 1, sprint: false }, 0);
  world.tick(100);
  assert.ok(player.x <= 96 && player.z <= 64);
  world.tick(700);
  const x = player.x, z = player.z;
  world.tick(800);
  assert.equal(player.x, x);
  assert.equal(player.z, z);
});

test('MMO snapshots include server-derived facing and locomotion animation state', () => {
  const world = new SimulationWorld();
  world.addPlayer('a', { userId: 'u1', characterId: 'c1', x: 16, z: 16 }, 1000);
  world.addPlayer('b', { userId: 'u2', characterId: 'c2', x: 18, z: 16 }, 1000);
  let snapshot = world.snapshotFor('a');
  let remote = snapshot.players.find(player => player.characterId === 'c2');
  assert.equal(remote.animationState, 'idle');
  assert.equal(remote.rotationY, 0);
  assert.equal(remote.sprint, false);

  world.applyMove('b', { sequence: 1, x: 1, z: 0, sprint: false }, 1100);
  snapshot = world.snapshotFor('a');
  remote = snapshot.players.find(player => player.characterId === 'c2');
  assert.equal(remote.animationState, 'walk');
  assert.ok(Math.abs(remote.rotationY + Math.PI / 2) < 1e-4);

  world.applyMove('b', { sequence: 2, x: 0, z: -1, sprint: true }, 1200);
  snapshot = world.snapshotFor('a');
  remote = snapshot.players.find(player => player.characterId === 'c2');
  assert.equal(remote.animationState, 'run');
  assert.ok(Math.abs(remote.rotationY) < 1e-4);

  world.tick(1800);
  snapshot = world.snapshotFor('a');
  remote = snapshot.players.find(player => player.characterId === 'c2');
  assert.equal(remote.animationState, 'idle');
  assert.equal(remote.sprint, true);
});

test('server-authoritative region teleport uses approved destinations and cooldown', () => {
  const world = new SimulationWorld();
  world.addPlayer('a', { userId: 'u1', characterId: 'c1' }, 1000);
  assert.deepEqual(world.teleport('a', 'world_long_uyen', 1000), { ok: true, regionId: 'world_long_uyen' });
  const player = world.players.get('a');
  assert.equal(player.x, 80);
  assert.equal(player.z, 16);
  assert.equal(player.directionX, 0);
  assert.equal(player.directionZ, 0);
  assert.deepEqual(world.teleport('a', 'world_huyen_thiet', 2000), { ok: false, reason: 'cooldown' });
  assert.deepEqual(world.teleport('a', 'unknown', 8000), { ok: false, reason: 'region' });
  assert.deepEqual(world.teleport('a', 'world_huyen_thiet', 8000), { ok: true, regionId: 'world_huyen_thiet' });
  assert.equal(player.x, 80);
  assert.equal(player.z, 48);
  assert.deepEqual(world.teleport('a', 'world_linh_tuyen', 15000), { ok: true, regionId: 'world_linh_tuyen' });
  assert.equal(player.x, 8);
  assert.equal(player.z, 24);
  assert.equal(regionAt(player.x, player.z).id, 'world_thanh_van');
});

