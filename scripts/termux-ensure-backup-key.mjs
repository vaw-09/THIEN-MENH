import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(process.env.TM_ENV_FILE || '.env');
const backupDir = resolve(process.env.TM_BACKUP_DIR || 'backups');
if (!existsSync(envFile)) throw new Error('Private .env is missing. Run scripts/termux-install.sh first.');

let content = readFileSync(envFile, 'utf8');
const match = content.match(/^BACKUP_ENCRYPTION_KEY=(.*)$/m);
const current = match?.[1]?.trim() || '';
if (/^[a-f0-9]{64}$/i.test(current)) {
  chmodSync(envFile, 0o600);
  console.log('Existing backup encryption key is valid; preserved.');
} else {
  const backups = existsSync(backupDir)
    ? readdirSync(backupDir).filter(name => name.endsWith('.tmbackup'))
    : [];
  if (backups.length) {
    throw new Error('BACKUP_ENCRYPTION_KEY is missing/invalid while encrypted backups exist. Refusing to rotate it; restore the original key from your private backup record before continuing.');
  }
  const key = randomBytes(32).toString('hex');
  if (match) content = content.replace(/^BACKUP_ENCRYPTION_KEY=.*$/m, 'BACKUP_ENCRYPTION_KEY=' + key);
  else content = content.replace(/\s*$/, '') + '\nBACKUP_ENCRYPTION_KEY=' + key + '\n';
  writeFileSync(envFile, content, { mode: 0o600 });
  chmodSync(envFile, 0o600);
  console.log('Generated a new 256-bit backup key in private .env.');
}
