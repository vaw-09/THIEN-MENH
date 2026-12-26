import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const build = resolve(root, 'scripts/build-neocities-site.mjs');

test('Neocities build copies static files and generates separate HTTPS API/WSS endpoints', () => {
  const output = mkdtempSync(join(tmpdir(), 'tm-neocities-site-'));
  try {
    const result = spawnSync(process.execPath, [build], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        TM_NEOCITIES_OUTPUT_DIR: output,
        TM_WEBSITE_ORIGIN: 'https://example.org',
        TM_PUBLIC_API_ORIGIN: 'https://game.example.org'
      }
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const config = readFileSync(join(output, 'runtime/config.js'), 'utf8');
    assert.match(config, /"apiBaseUrl":"https:\/\/game\.example\.org"/);
    assert.match(config, /"simulationUrl":"wss:\/\/game\.example\.org\/ws"/);
    assert.match(config, /"websiteOrigin":"https:\/\/example\.org"/);
    assert.ok(existsSync(join(output, 'index.html')));
    assert.ok(existsSync(join(output, 'game-v7/manifest.json')));
    assert.match(readFileSync(join(output, 'index.html'), 'utf8'), /src="\/runtime\/config\.js"/);
    assert.equal(existsSync(join(output, '.env')), false);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test('Neocities production build rejects a cross-site API hostname because session cookies would be third-party', () => {
  const output = mkdtempSync(join(tmpdir(), 'tm-neocities-cross-site-'));
  try {
    const result = spawnSync(process.execPath, [build, '--require-public-config'], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        TM_NEOCITIES_OUTPUT_DIR: output,
        TM_WEBSITE_ORIGIN: 'https://example.org',
        TM_PUBLIC_API_ORIGIN: 'https://game.example.net'
      }
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /same-site/);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test('Neocities production build rejects HTTP and incomplete endpoint configuration', () => {
  const output = mkdtempSync(join(tmpdir(), 'tm-neocities-invalid-'));
  try {
    const result = spawnSync(process.execPath, [build, '--require-public-config'], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        TM_NEOCITIES_OUTPUT_DIR: output,
        TM_WEBSITE_ORIGIN: 'http://example.org',
        TM_PUBLIC_API_ORIGIN: 'https://game.example.org'
      }
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /HTTPS origin/);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test('cross-origin frontend clients include API cookies and use the generated configuration', () => {
  const portal = readFileSync(resolve(root, 'public/portal.js'), 'utf8');
  const combat = readFileSync(resolve(root, 'public/combat-client.js'), 'utf8');
  const mmo = readFileSync(resolve(root, 'public/runtime/mmo-client.js'), 'utf8');
  assert.match(portal, /apiUrl\(path\)/);
  assert.match(portal, /apiCredentials=API_BASE\?'include':'same-origin'/);
  assert.match(combat, /apiUrl\(path\)/);
  assert.match(combat, /apiCredentials=API_BASE\?'include':'same-origin'/);
  assert.match(mmo, /THIEN_MENH_CONFIG\?\.simulationUrl/);

  const online = readFileSync(resolve(root, 'scripts/termux-configure-online.sh'), 'utf8');
  const doctor = readFileSync(resolve(root, 'scripts/termux-doctor.sh'), 'utf8');
  const tunnel = readFileSync(resolve(root, 'scripts/termux-tunnel.sh'), 'utf8');
  assert.match(online, /set_env CORS_ORIGINS "\$SITE_ORIGIN"/);
  assert.match(online, /TERMUX_SITE_ORIGIN=\$SITE_ORIGIN/);
  assert.match(doctor, /Neocities HTTPS origin matches production CORS/);
  assert.match(tunnel, /termux-wake-lock/);
  assert.match(tunnel, /backoff=2/);
  assert.match(tunnel, /ServerAliveInterval=15/);
});

test('Neocities deployer uses bearer secrets, changed-file hashes and never prunes remote files', () => {
  const deploy = readFileSync(resolve(root, 'scripts/neocities-deploy.mjs'), 'utf8');
  assert.match(deploy, /NEOCITIES_API_KEY/);
  assert.match(deploy, /Authorization.*Bearer/);
  assert.match(deploy, /upload_hash/);
  assert.match(deploy, /no remote files were deleted/i);
  assert.match(deploy, /NEOCITIES_REQUIRE_SUPPORTER/);
  assert.match(deploy, /NEOCITIES_EXPECTED_SITE/);
  assert.match(deploy, /info\.domain/);
  assert.match(deploy, /TM_WEBSITE_ORIGIN/);
  assert.match(deploy, /10 \* 60 \* 1000/);
  assert.doesNotMatch(deploy, /apiKey\s*=\s*['"][^'"]{12,}/);
});
