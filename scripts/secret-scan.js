import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const tracked = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
if (tracked.status !== 0) { console.error('Secret scan requires a Git checkout.'); process.exit(2); }
const paths = tracked.stdout.split('\0').filter(Boolean);
const forbiddenPath = /(^|\/)(?:\.env(?:\.(?!example$)[^/]*)?|.*\.(?:sqlite|sqlite-wal|sqlite-shm|tmbackup)|id_rsa|id_ed25519)$/i;
const rules = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ['Stripe live secret', /\bsk_live_[A-Za-z0-9]{20,}\b/],
  ['Google client secret', /\bGOCSPX-[A-Za-z0-9_-]{20,}\b/],
  ['JWT bearer token', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/]
];
const findings = [];
for (const path of paths) {
  if (forbiddenPath.test(path)) { findings.push(path + ': forbidden secret/database/backup file path is tracked'); continue; }
  if (!/\.(?:js|mjs|cjs|json|md|yml|yaml|html|css|txt|sh|toml|example)$/i.test(extname(path) ? path : path + '.')) continue;
  let content;
  try { content = readFileSync(path, 'utf8'); } catch { continue; }
  for (const [label, regex] of rules) if (regex.test(content)) findings.push(path + ': possible ' + label);
}
if (findings.length) {
  console.error('Potential secrets found. Remove the data, rotate exposed credentials, and inspect Git history:');
  for (const finding of findings) console.error(' - ' + finding);
  process.exit(1);
}
console.log('Secret scan passed (' + paths.length + ' tracked paths checked).');
