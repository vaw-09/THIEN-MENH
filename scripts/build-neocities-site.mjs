#!/usr/bin/env node
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'public');
const output = resolve(process.env.TM_NEOCITIES_OUTPUT_DIR || join(root, 'dist/neocities'));
const requirePublic = process.argv.includes('--require-public-config');

function fail(message) {
  process.stderr.write(message + '\n');
  process.exit(1);
}

function exactHttpsOrigin(raw, label) {
  if (!raw) return '';
  let url;
  try { url = new URL(raw); } catch { fail(label + ' must be an absolute HTTPS origin.'); }
  if (url.protocol !== 'https:' || url.username || url.password ||
      (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
    fail(label + ' must be a clean HTTPS origin without credentials, path, query or fragment.');
  }
  return url.origin;
}

const websiteOrigin = exactHttpsOrigin(process.env.TM_WEBSITE_ORIGIN || '', 'TM_WEBSITE_ORIGIN');
const apiOrigin = exactHttpsOrigin(process.env.TM_PUBLIC_API_ORIGIN || '', 'TM_PUBLIC_API_ORIGIN');
if (Boolean(websiteOrigin) !== Boolean(apiOrigin)) {
  fail('Set both TM_WEBSITE_ORIGIN and TM_PUBLIC_API_ORIGIN, or leave both empty for a same-origin preview.');
}
if (requirePublic && (!websiteOrigin || !apiOrigin)) {
  fail('Neocities production deploy requires TM_WEBSITE_ORIGIN and TM_PUBLIC_API_ORIGIN repository variables.');
}
if (websiteOrigin && apiOrigin) {
  const websiteHost = new URL(websiteOrigin).hostname;
  const apiHost = new URL(apiOrigin).hostname;
  if (apiHost === websiteHost || !apiHost.endsWith('.' + websiteHost)) {
    fail('The game API must use a dedicated subdomain of the Neocities website domain (for example https://game.domain.tld under https://domain.tld) so session cookies remain same-site.');
  }
}
if (!existsSync(join(source, 'index.html')) || !existsSync(join(source, 'portal.js'))) {
  fail('public/ is missing the THIÊN MỆNH portal entry files.');
}
if (output === source || output.startsWith(source + sep)) fail('Output directory must not be inside public/.');

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

let count = 0;
function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const src = join(from, entry.name);
    const dest = join(to, entry.name);
    const stat = lstatSync(src);
    if (stat.isSymbolicLink()) fail('Symlinks are not allowed in the Neocities publish tree: ' + relative(source, src));
    if (stat.isDirectory()) copyTree(src, dest);
    else if (stat.isFile()) {
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(src, dest);
      count++;
    } else fail('Unsupported filesystem entry in public/: ' + relative(source, src));
  }
}
copyTree(source, output);

const simulationUrl = apiOrigin ? apiOrigin.replace(/^https:/, 'wss:') + '/ws' : '';
const config = Object.freeze({
  apiBaseUrl: apiOrigin,
  simulationUrl,
  websiteOrigin
});
const runtimeDir = join(output, 'runtime');
mkdirSync(runtimeDir, { recursive: true });
writeFileSync(
  join(runtimeDir, 'config.js'),
  '// Generated at build time. Do not place credentials or tokens here.\nwindow.THIEN_MENH_CONFIG = Object.freeze(' +
    JSON.stringify(config) + ');\n',
  { mode: 0o644 }
);

const html = await (await import('node:fs/promises')).readFile(join(output, 'index.html'), 'utf8');
if (!html.includes('src="/runtime/config.js"')) fail('index.html must load /runtime/config.js before portal scripts.');
if (apiOrigin && !simulationUrl.startsWith('wss://')) fail('Configured public WebSocket URL must use WSS.');
process.stdout.write(
  'Neocities static bundle ready: ' + count + ' public files; website=' +
  (websiteOrigin || '(same-origin preview)') + '; API=' +
  (apiOrigin || '(same-origin)') + '; output=' + output + '\n'
);
