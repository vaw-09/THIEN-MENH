import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const root = process.cwd();
const dir = root + '/public/game-v7/';
const manifest = JSON.parse(readFileSync(dir + 'manifest.json', 'utf8'));
if (manifest.release !== 'V7' || manifest.format !== 'gzip+base64' ||
    !Number.isInteger(manifest.parts) || manifest.parts < 1 || manifest.parts > 16) {
  throw new Error('Invalid V7 source manifest.');
}
const encoded = Array.from({ length: manifest.parts }, (_, i) =>
  readFileSync(dir + 'part-' + String(i).padStart(2, '0') + '.gz.b64', 'utf8').trim()
).join('');
if (encoded.length !== manifest.base64_chars) throw new Error('V7 base64 length mismatch.');
const compressed = Buffer.from(encoded, 'base64');
if (compressed.length !== manifest.compressed_bytes) throw new Error('V7 compressed size mismatch.');
const html = gunzipSync(compressed);
if (html.length !== manifest.source_bytes) throw new Error('V7 source size mismatch.');
const sha = createHash('sha256').update(html).digest('hex');
if (sha !== manifest.sha256) throw new Error('V7 SHA-256 mismatch.');
mkdirSync(root + '/dist', { recursive: true });
writeFileSync(root + '/dist/game-v7.html', html);
writeFileSync(root + '/dist/game-v7.sha256', sha + '  game-v7.html\n');
console.log('Exported V7 source: ' + html.length + ' bytes; sha256=' + sha);
