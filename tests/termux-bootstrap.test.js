import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const helper = resolve(root, 'scripts/termux-ensure-backup-key.mjs');

function run(envFile, backupDir) {
  return spawnSync(process.execPath, [helper], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, TM_ENV_FILE: envFile, TM_BACKUP_DIR: backupDir }
  });
}

test('Termux bootstrap creates a private random backup key when missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tm-backup-key-'));
  try {
    const envFile = join(dir, '.env');
    const backupDir = join(dir, 'backups');
    mkdirSync(backupDir, { recursive: true });
    writeFileSync(envFile, 'NODE_ENV=development\nBACKUP_ENCRYPTION_KEY=REPLACE_WITH_64_HEX_CHARACTERS\n', { mode: 0o600 });
    const result = run(envFile, backupDir);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const content = readFileSync(envFile, 'utf8');
    const key = content.match(/^BACKUP_ENCRYPTION_KEY=([a-f0-9]{64})$/m)?.[1];
    assert.ok(key, 'a 32-byte hex key must be generated');
    assert.equal(statSync(envFile).mode & 0o777, 0o600, '.env must remain owner-only');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Termux bootstrap preserves a valid existing backup key', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tm-backup-key-'));
  try {
    const envFile = join(dir, '.env');
    const backupDir = join(dir, 'backups');
    mkdirSync(backupDir, { recursive: true });
    const key = 'ab'.repeat(32);
    writeFileSync(envFile, 'BACKUP_ENCRYPTION_KEY=' + key + '\n', { mode: 0o600 });
    const result = run(envFile, backupDir);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(readFileSync(envFile, 'utf8'), new RegExp('^BACKUP_ENCRYPTION_KEY=' + key + '$', 'm'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Termux bootstrap refuses to rotate an invalid key when encrypted backups exist', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tm-backup-key-'));
  try {
    const envFile = join(dir, '.env');
    const backupDir = join(dir, 'backups');
    mkdirSync(backupDir, { recursive: true });
    const original = 'BACKUP_ENCRYPTION_KEY=REPLACE_WITH_64_HEX_CHARACTERS\n';
    writeFileSync(envFile, original, { mode: 0o600 });
    writeFileSync(join(backupDir, 'old.tmbackup'), 'encrypted-data');
    const result = run(envFile, backupDir);
    assert.notEqual(result.status, 0, 'unsafe key rotation must fail closed');
    assert.match(result.stderr, /Refusing to rotate/i);
    assert.equal(readFileSync(envFile, 'utf8'), original);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
