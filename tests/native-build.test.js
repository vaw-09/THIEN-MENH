import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = process.cwd();
const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

test('native dependency install scripts are explicitly denied and locally compiled', () => {
  assert.equal(packageJson.allowScripts['argon2@0.45.3'], false);
  assert.equal(packageJson.allowScripts['better-sqlite3@13.2.0'], false);
  assert.equal(packageJson.devDependencies['node-gyp'], '13.2.0');
  assert.equal(packageJson.engines.node, '>=24.15.0');
});

test('Termux native builder creates bounded, explicit node-gyp plans for each addon', () => {
  const builder = resolve(root, 'scripts/termux-build-native.mjs');
  const prefix = resolve(root, '.test-termux-prefix');
  const result = spawnSync(process.execPath, [builder, '--dry-run', '--termux'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, PREFIX: prefix, PYTHON: 'python3' }
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /better-sqlite3/);
  assert.match(result.stdout, /argon2/);
  assert.match(result.stdout, /--nodedir=/);
  assert.match(result.stdout, /--python=python3/);
  assert.match(result.stdout, /--jobs=2/);
  assert.match(result.stdout, /GYP_DEFINES=.*force_build=1/);
  assert.match(result.stdout, /GYP_DEFINES=.*napi_build_version=8/);
  assert.doesNotMatch(result.stdout, /--force_build=1|--napi_build_version=8/);
  assert.doesNotMatch(result.stdout, /--build-from-source/);
});

test('Termux installer no longer passes removed npm config flags or environment variables', () => {
  const installer = readFileSync(resolve(root, 'scripts/termux-install.sh'), 'utf8');
  assert.match(installer, /npm install --include=dev --no-audit --no-fund/);
  assert.match(installer, /pkg install -y git python clang llvm lld make/);
  assert.doesNotMatch(installer, /binutils-is-llvm/);
  assert.match(installer, /command -v llvm-ar/);
  assert.match(installer, /node scripts\/termux-build-native\.mjs/);
  assert.doesNotMatch(installer, /npm install --build-from-source/);
  assert.match(installer, /unset npm_config_build_from_source npm_config_nodedir npm_config_python/);
  assert.doesNotMatch(installer, /export\s+npm_config_(build_from_source|nodedir|python)/);
  assert.doesNotMatch(installer, /npm install[^\n]*--build-from-source/);
});

test('security integration test is pinned to loopback and cleans up failed startup', () => {
  const securityTest = readFileSync(resolve(root, 'tests/security.test.js'), 'utf8');
  assert.match(securityTest, /NODE_ENV:'test', HOST:'127\\.0\\.0\\.1'/);
  assert.match(securityTest, /try \\{\\s*await waitReady\\(\\);\\s*\\} catch \\(error\\) \\{\\s*await stopChild\\(\\);/);
  assert.match(securityTest, /child\\.kill\\('SIGKILL'\\)/);
});
