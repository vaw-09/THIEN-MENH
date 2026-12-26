import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const build = resolve(root, 'scripts/build-neocities-site.mjs');

function runBuild(env, required = true) {
  const output = mkdtempSync(join(tmpdir(), 'tm-neocities-site-'));
  const args = required ? [build, '--require-public-config'] : [build];
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, TM_NEOCITIES_OUTPUT_DIR: output, ...env }
  });
  return { output, result };
}

test('Neocities production bundle targets the supplied free subdomain and a separate HTTPS API', () => {
  const { output, result } = runBuild({
    TM_WEBSITE_ORIGIN: 'https://cotatcabeta.neocities.org',
    TM_PUBLIC_API_ORIGIN: 'https://game.example.net'
  });
  try {
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const config = readFileSync(join(output, 'runtime/config.js'), 'utf8');
    assert.match(config, /"apiBaseUrl":"https:\/\/game\.example\.net"/);
    assert.match(config, /"simulationUrl":"wss:\/\/game\.example\.net\/ws"/);
    assert.match(config, /"websiteOrigin":"https:\/\/cotatcabeta\.neocities\.org"/);
    assert.ok(existsSync(join(output, 'index.html')));
    assert.ok(existsSync(join(output, 'game-v7/manifest.json')));
    assert.ok(existsSync(join(output, 'bridge.html')));
    assert.ok(existsSync(join(output, 'bridge.js')));
    assert.match(readFileSync(join(output, 'index.html'), 'utf8'), /src="\/runtime\/config\.js"/);
    assert.equal(existsSync(join(output, '.env')), false);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test('Neocities site can be packaged before a public game API endpoint exists', () => {
  const { output, result } = runBuild({
    TM_WEBSITE_ORIGIN: 'https://cotatcabeta.neocities.org',
    TM_PUBLIC_API_ORIGIN: ''
  });
  try {
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const config = readFileSync(join(output, 'runtime/config.js'), 'utf8');
    assert.match(config, /"apiBaseUrl":""/);
    assert.match(config, /"simulationUrl":""/);
    assert.match(config, /"websiteOrigin":"https:\/\/cotatcabeta\.neocities\.org"/);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test('Neocities production build rejects HTTP and same-origin API configuration', () => {
  const invalid = [
    {
      TM_WEBSITE_ORIGIN: 'http://cotatcabeta.neocities.org',
      TM_PUBLIC_API_ORIGIN: 'https://game.example.net'
    },
    {
      TM_WEBSITE_ORIGIN: 'https://cotatcabeta.neocities.org',
      TM_PUBLIC_API_ORIGIN: 'https://cotatcabeta.neocities.org'
    }
  ];
  for (const env of invalid) {
    const { output, result } = runBuild(env);
    try {
      assert.notEqual(result.status, 0);
    } finally {
      rmSync(output, { recursive: true, force: true });
    }
  }
});

test('cross-origin frontend clients use bearer auth and omit third-party cookies', () => {
  const portal = readFileSync(resolve(root, 'public/portal.js'), 'utf8');
  const combat = readFileSync(resolve(root, 'public/combat-client.js'), 'utf8');
  const mmo = readFileSync(resolve(root, 'public/runtime/mmo-client.js'), 'utf8');
  const bridge = readFileSync(resolve(root, 'public/bridge.js'), 'utf8');
  const server = readFileSync(resolve(root, 'server.js'), 'utf8');
  const simulation = readFileSync(resolve(root, 'simulation-server.js'), 'utf8');
  assert.ok(portal.includes("const apiCredentials=CROSS_ORIGIN_API?'omit':'same-origin'"));
  assert.match(portal, /Authorization='Bearer '\+state\.accessToken/);
  assert.match(portal, /code_challenge:challenge/);
  assert.match(portal, /\/api\/auth\/bridge\/exchange/);
  assert.ok(combat.includes("const apiCredentials=API_BASE&&new URL(API_BASE).origin!==location.origin?'omit':'same-origin'"));
  assert.match(combat, /headers\.Authorization='Bearer '\+bearer/);
  assert.match(mmo, /tm-token\.'\+token/);
  assert.match(bridge, /credentials:'same-origin'/);
  assert.match(server, /SameSite=Lax/);
  assert.match(server, /AUTH_BRIDGE_CODE_TTL/);
  assert.match(server, /bridgeOrigins\.has\(redirect\.origin\)/);
  assert.match(server, /bridgeOrigins\.has\(origin\)/);
  assert.match(server, /timingSafeEqual/);
  assert.match(simulation, /sec-websocket-protocol/);
  assert.match(simulation, /accessTokenStillValid/);
});

test('Termux online mode allowlists Neocities and the independent public API', () => {
  const online = readFileSync(resolve(root, 'scripts/termux-configure-online.sh'), 'utf8');
  const doctor = readFileSync(resolve(root, 'scripts/termux-doctor.sh'), 'utf8');
  const tunnel = readFileSync(resolve(root, 'scripts/termux-tunnel.sh'), 'utf8');
  assert.match(online, /set_env CORS_ORIGINS "\$SITE_ORIGIN,https:\/\/\$PUBLIC_HOST"/);
  assert.match(online, /set_env AUTH_BRIDGE_REDIRECT_ORIGINS "\$SITE_ORIGIN"/);
  assert.match(online, /TERMUX_SITE_ORIGIN=\$SITE_ORIGIN/);
  assert.match(doctor, /Neocities and public API HTTPS origins are allowlisted/);
  assert.match(tunnel, /termux-wake-lock/);
  assert.match(tunnel, /backoff=2/);
  assert.match(tunnel, /ServerAliveInterval=15/);
});

test('Neocities deployer protects the target site and supports default free subdomains', () => {
  const deploy = readFileSync(resolve(root, 'scripts/neocities-deploy.mjs'), 'utf8');
  assert.match(deploy, /NEOCITIES_API_KEY/);
  assert.match(deploy, /Authorization.*Bearer/);
  assert.match(deploy, /upload_hash/);
  assert.match(deploy, /no remote files were deleted/i);
  assert.match(deploy, /NEOCITIES_EXPECTED_SITE/);
  assert.match(deploy, /defaultSiteHost/);
  assert.match(deploy, /info\.domain/);
  assert.match(deploy, /Custom domains require Neocities Supporter/);
  assert.doesNotMatch(deploy, /NEOCITIES_REQUIRE_SUPPORTER/);
  assert.match(deploy, /10 \* 60 \* 1000/);
  assert.doesNotMatch(deploy, /apiKey\s*=\s*['"][^'"]{12,}/);
});
