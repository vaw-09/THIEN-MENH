import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const validator = resolve(root, 'scripts/validate-public-endpoint.mjs');

function validate(value) {
  return spawnSync(process.execPath, [validator, value], {
    cwd: root,
    encoding: 'utf8',
    timeout: 3000
  });
}

test('public VPS IPv4 endpoints are accepted', () => {
  for (const ip of ['8.8.8.8', '135.174.108.137']) {
    const result = validate(ip);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp('^PUBLIC_IPV4 ' + ip.replaceAll('.', '\\.')));
  }
});

test('private, CGNAT, link-local, benchmarking and documentation IPv4 ranges are rejected', () => {
  for (const ip of [
    '192.168.1.13',
    '192.168.1.2',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.254',
    '100.64.0.1',
    '100.127.255.254',
    '127.0.0.1',
    '169.254.1.1',
    '198.18.0.1',
    '198.51.100.10',
    '203.0.113.20',
    '224.0.0.1',
    '240.0.0.1'
  ]) {
    const result = validate(ip);
    assert.notEqual(result.status, 0, ip + ' must not be accepted as a public endpoint');
  }
});

test('fully qualified hostnames are accepted and local aliases are rejected', () => {
  for (const host of ['game.thienmenh.vn', 'play.game.example.net']) {
    const result = validate(host);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), 'PUBLIC_HOSTNAME ' + host);
  }
  for (const host of ['localhost', 'game.local', 'game.internal', 'game.test', 'https://game.example.net', '-bad.example.net']) {
    assert.notEqual(validate(host).status, 0, host + ' must not be accepted');
  }
});

test('online configurator validates public endpoint before changing production environment', () => {
  const script = readFileSync(resolve(root, 'scripts/termux-configure-online.sh'), 'utf8');
  const validation = script.indexOf('node scripts/validate-public-endpoint.mjs "$PUBLIC_HOST"');
  const envWrite = script.indexOf('set_env NODE_ENV production');
  assert.ok(validation >= 0 && envWrite > validation);
  assert.match(script, /set_env HOST 127\.0\.0\.1/);
  assert.match(script, /set_env SIM_HOST 127\.0\.0\.1/);
  assert.match(script, /rm -f \.termux-lan\.env/);
  assert.match(script, /PUBLIC_IPV4/);
});
