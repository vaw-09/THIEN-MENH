import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const manifest = JSON.parse(readFileSync(resolve(root, 'public/game-v7/manifest.json'), 'utf8'));
if (manifest.release !== 'V7' || manifest.format !== 'gzip+base64' || !Number.isInteger(manifest.parts) || manifest.parts < 1 || manifest.parts > 16) throw new Error('Invalid V7 source manifest.');
const encoded = Array.from({ length: manifest.parts }, (_, index) => readFileSync(resolve(root, 'public/game-v7/part-' + String(index).padStart(2, '0') + '.gz.b64'), 'utf8').trim()).join('');
if (encoded.length !== manifest.base64_chars) throw new Error('V7 base64 length mismatch.');
const compressed = Buffer.from(encoded, 'base64');
if (compressed.length !== manifest.compressed_bytes) throw new Error('V7 compressed byte count mismatch.');
const bytes = gunzipSync(compressed);
if (bytes.length !== manifest.source_bytes) throw new Error('V7 source byte count mismatch.');
if (createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) throw new Error('V7 source SHA-256 mismatch.');
const assembled = bytes.toString('utf8');
if (!Buffer.from(assembled, 'utf8').equals(bytes)) throw new Error('V7 source is not valid UTF-8.');
try {
  const canonical = readFileSync(resolve(root, 'src/game-v7.html'), 'utf8');
  if (canonical !== assembled) throw new Error('Deployed source does not match src/game-v7.html.');
} catch (error) { if (error.code !== 'ENOENT') throw error; }
const loader = readFileSync(resolve(root, 'public/index.html'), 'utf8');
const portal = readFileSync(resolve(root, 'public/portal.js'), 'utf8');
for (const token of ['<canvas id="sky"','/runtime/v7-patcher.js','/portal.js','data-mode="login"','data-mode="register"','id="lobby-view"']) if (!loader.includes(token)) throw new Error('Login/lobby HTML missing required UI element: '+token);
for (const token of ["'/game-v7/'","manifest.json","DecompressionStream('gzip')","m.sha256","/combat-client.js","/runtime/quality.js","/runtime/world-stream.js","/runtime/renderer-bridge.js","/runtime/mmo-client.js","THIEN_MENH_SELECTED_CHARACTER_ID","/api/auth/login","/api/auth/register","/api/auth/logout","/api/characters","/api/game/state","credentials:'same-origin'"]) if (!portal.includes(token)) throw new Error('Portal missing required secure game-flow feature: '+token);
if (!existsSync(resolve(root,'public/combat-client.js'))) throw new Error('Combat transport bridge is missing.');
const bridge = readFileSync(resolve(root,'public/combat-client.js'),'utf8');
for (const token of ["THIEN_MENH_COMBAT","/api/auth/csrf","X-CSRF-Token","startEncounter","claimLoot"]) if (!bridge.includes(token)) throw new Error('Combat bridge missing required API feature: '+token);
if (bridge.includes('localStorage.setItem') || bridge.includes('damage:')) throw new Error('Combat bridge must not persist credentials or accept client-authored damage.');
const scripts = [...assembled.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let checked = 0;
for (let index = 0; index < scripts.length; index++) {
  const [, attributes, body] = scripts[index];
  if (/\btype\s*=\s*["']?importmap\b/i.test(attributes)) continue;
  const isModule = /\btype\s*=\s*["']module["']/i.test(attributes);
  const path = join(tmpdir(), 'tm-v7-script-' + process.pid + '-' + index + '.' + (isModule ? 'mjs' : 'js'));
  writeFileSync(path, body, { flag: 'wx' });
  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  unlinkSync(path);
  if (result.status !== 0) throw new Error('Inline script ' + index + ' failed syntax check:\n' + (result.stderr || result.stdout));
  checked++;
}

for (const asset of ['public/combat-client.js','public/sw.js','public/runtime/quality.js','public/runtime/world-stream.js','public/runtime/renderer-bridge.js','public/runtime/mmo-client.js','public/runtime/v7-patcher.js']) {
  const path = resolve(root, asset);
  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(asset+' failed syntax check:\\n'+(result.stderr||result.stdout));
}
if (!/<script\b[^>]*src=["']\/portal\.js["']/i.test(loader)) throw new Error('Login portal script is not linked.');
const portalPath = resolve(root, 'public/portal.js');
const portalCheck = spawnSync(process.execPath, ['--check', portalPath], {encoding:'utf8'});
if (portalCheck.status !== 0) throw new Error('Portal script syntax failed:\n'+(portalCheck.stderr||portalCheck.stdout));
const sw = readFileSync(resolve(root,'public/sw.js'),'utf8');
if (!sw.includes("url.pathname.startsWith('/api/')")) throw new Error('Service worker must never cache API traffic.');
console.log('V7 source verified: '+manifest.parts+' chunks, '+bytes.length+' bytes, '+checked+' inline scripts; canvas login portal, authenticated lobby and combat bridge verified.');
