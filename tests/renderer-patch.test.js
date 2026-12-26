import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const root = process.cwd();

test('V7 Three.js renderer patch exposes movement, animation, world streaming and server teleports', () => {
  const exported = resolve(root, 'dist/game-v7.html');
  if (!existsSync(exported)) {
    const result = spawnSync(process.execPath, ['scripts/export-v7-source.js'], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  }
  const source = readFileSync(exported, 'utf8');
  const patcher = readFileSync(resolve(root, 'public/runtime/v7-patcher.js'), 'utf8');
  const context = { window: {} };
  vm.runInNewContext(patcher, context);
  const patched = context.window.THIEN_MENH_PATCH_V7_SOURCE(source);
  for (const token of [
    'THIEN_MENH_RENDERER=',
    'tm:renderer-ready',
    'tm:creature-asset-ready',
    'tm:boss-asset-ready',
    'world_long_uyen',
    'window.THIEN_MENH_MMO.teleport',
    '/aaa-assets/models/hero_thien_menh.glb',
    '/aaa-assets/models/hero_nguyet_ly.glb',
    '/aaa-assets/models/boss_cuu_u_ma_long.glb',
    'THƯỢNG CỔ PHẾ THÀNH',
    'tmCombatStateUntil',\n    'SkeletonUtils.clone(player)',\n    'THREE.ACESFilmicToneMapping'
  ]) assert.ok(patched.includes(token), 'Patched renderer missing: ' + token);
  assert.equal(context.window.THIEN_MENH_PATCH_V7_SOURCE(patched), patched, 'patcher must be idempotent');

  const moduleMatch = patched.match(/<script\b[^>]*type=["']module["'][^>]*>([\s\S]*?)<\/script\s*>/i);
  assert.ok(moduleMatch, 'V7 Three.js module must remain present');
  const dir = mkdtempSync(join(tmpdir(), 'tm-v7-renderer-'));
  try {
    const file = join(dir, 'patched-v7.mjs');
    writeFileSync(file, moduleMatch[1]);
    const syntax = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(syntax.status, 0, syntax.stderr || syntax.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
