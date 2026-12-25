import 'dotenv/config';
import Database from 'better-sqlite3';
import { createDecipheriv } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { chmodSync, readFileSync, writeFileSync, copyFileSync, renameSync, existsSync, unlinkSync, mkdirSync } from 'node:fs';
import { dirname, resolve, basename, sep } from 'node:path';

process.umask(0o077);
const source = process.argv[2];
if (!source) throw new Error('Usage: npm run restore -- ./backups/your-backup.tmbackup (stop the server first)');
const backupPath = resolve(source);
const dbFile = resolve(process.env.DB_FILE || './data/thien-menh.sqlite');
const keyHex = process.env.BACKUP_ENCRYPTION_KEY || '';
const publicDir = resolve(process.cwd(), 'public');
if (dbFile === publicDir || dbFile.startsWith(publicDir + sep)) throw new Error('DB_FILE must be outside public/.');
if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) throw new Error('BACKUP_ENCRYPTION_KEY must be exactly 64 hex characters.');
const envelope = readFileSync(backupPath);
if (envelope.length < 33 || envelope.subarray(0, 5).toString() !== 'TMBK1') throw new Error('Invalid or unsupported backup file.');
const iv = envelope.subarray(5, 17), tag = envelope.subarray(17, 33), ciphertext = envelope.subarray(33);
const decipher = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
decipher.setAuthTag(tag);
const plainGzip = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
const sqliteBytes = gunzipSync(plainGzip);
mkdirSync(dirname(dbFile), { recursive: true, mode: 0o700 });
const tempFile = dbFile + '.restore-' + process.pid + '.tmp';
writeFileSync(tempFile, sqliteBytes, { mode: 0o600, flag: 'wx' });
const checkDb = new Database(tempFile, { readonly: true, fileMustExist: true });
const check = checkDb.pragma('integrity_check', { simple: true });
checkDb.close();
if (check !== 'ok') { unlinkSync(tempFile); throw new Error('Restore integrity check failed: ' + check); }
if (existsSync(dbFile)) {
  const safetyCopy = dbFile + '.pre-restore-' + new Date().toISOString().replace(/[:.]/g, '-');
  copyFileSync(dbFile, safetyCopy);
  chmodSync(safetyCopy, 0o600);
  console.log('Current database safety copy: ' + safetyCopy);
}
renameSync(tempFile, dbFile);
chmodSync(dbFile, 0o600);
console.log('Restored ' + basename(backupPath) + ' successfully. Start the server and verify /api/health.');
