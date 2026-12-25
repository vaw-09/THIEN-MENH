import 'dotenv/config';
import Database from 'better-sqlite3';
import { randomBytes, createCipheriv } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { chmodSync, mkdirSync, writeFileSync, readdirSync, unlinkSync, statSync } from 'node:fs';
import { dirname, resolve, join, sep } from 'node:path';

process.umask(0o077);
const dbFile = resolve(process.env.DB_FILE || './data/thien-menh.sqlite');
const backupDir = resolve(process.env.BACKUP_DIR || './backups');
const keyHex = process.env.BACKUP_ENCRYPTION_KEY || '';
const publicDir = resolve(process.cwd(), 'public');
for (const [label, path] of [['DB_FILE', dbFile], ['BACKUP_DIR', backupDir]]) {
  if (path === publicDir || path.startsWith(publicDir + sep)) throw new Error(label + ' must be outside public/.');
}
if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) throw new Error('BACKUP_ENCRYPTION_KEY must be exactly 64 hex characters (32 random bytes).');
mkdirSync(backupDir, { recursive: true, mode: 0o700 });
chmodSync(backupDir, 0o700);
mkdirSync(dirname(dbFile), { recursive: true, mode: 0o700 });
const db = new Database(dbFile, { readonly: true, fileMustExist: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const tempDb = join(backupDir, '.' + stamp + '.sqlite.tmp');
try { await db.backup(tempDb); chmodSync(tempDb, 0o600); } finally { db.close(); }
const snapshot = new Database(tempDb, { readonly: true, fileMustExist: true });
const check = snapshot.pragma('integrity_check', { simple: true });
snapshot.close();
if (check !== 'ok') { unlinkSync(tempDb); throw new Error('SQLite integrity check failed: ' + check); }
const plain = gzipSync(await (await import('node:fs/promises')).readFile(tempDb), { level: 9 });
const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
const tag = cipher.getAuthTag();
const output = Buffer.concat([Buffer.from('TMBK1'), iv, tag, encrypted]);
const outFile = join(backupDir, 'thien-menh-' + stamp + '.tmbackup');
writeFileSync(outFile, output, { mode: 0o600, flag: 'wx' });
chmodSync(outFile, 0o600);
unlinkSync(tempDb);
const retentionDays = Math.max(1, Number(process.env.BACKUP_RETENTION_DAYS || 14));
const cutoff = Date.now() - retentionDays * 86_400_000;
for (const name of readdirSync(backupDir)) {
  if (!name.endsWith('.tmbackup')) continue;
  const path = join(backupDir, name);
  if (statSync(path).mtimeMs < cutoff) unlinkSync(path);
}
console.log('Encrypted backup created: ' + outFile);
