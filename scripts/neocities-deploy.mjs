#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';

const apiKey = process.env.NEOCITIES_API_KEY || '';
const root = resolve(process.argv[2] || 'dist/neocities');
const API = 'https://neocities.org/api';
const MAX_BATCH_BYTES = 90 * 1024 * 1024;
const HASH_BATCH_FILES = 100;

function fail(message) {
  process.stderr.write(message + '\n');
  process.exit(1);
}
if (!apiKey || apiKey.length < 12 || /[\r\n]/.test(apiKey)) {
  fail('NEOCITIES_API_KEY is missing or invalid. Add it as a GitHub Actions secret; never commit it.');
}

async function api(path, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', 'Bearer ' + apiKey);
  const response = await fetch(API + path, {
    ...init,
    headers,
    signal: AbortSignal.timeout(90000)
  });
  const body = await response.text();
  let data;
  try { data = JSON.parse(body); } catch { data = null; }
  if (!response.ok || !data || data.result !== 'success') {
    const detail = data?.message || data?.error_type || 'invalid API response';
    throw new Error('Neocities ' + path + ' failed (HTTP ' + response.status + '): ' + detail);
  }
  return data;
}

async function walk(directory) {
  const rows = [];
  for (const name of (await readdir(directory)).sort()) {
    if (name.startsWith('.')) continue;
    const fullPath = join(directory, name);
    const stat = await lstat(fullPath);
    if (stat.isSymbolicLink()) throw new Error('Symlink is not publishable: ' + fullPath);
    if (stat.isDirectory()) rows.push(...await walk(fullPath));
    else if (stat.isFile()) {
      const sitePath = relative(root, fullPath).split(sep).join('/');
      if (!sitePath || sitePath.startsWith('../') || sitePath.includes('\\')) {
        throw new Error('Unsafe site path: ' + sitePath);
      }
      if (stat.size > MAX_BATCH_BYTES) throw new Error('File exceeds safe 90 MiB upload batch limit: ' + sitePath);
      const bytes = await readFile(fullPath);
      const sha1 = createHash('sha1').update(bytes).digest('hex');
      rows.push({ sitePath, fullPath, size: bytes.length, sha1 });
    } else throw new Error('Unsupported entry in publish tree: ' + fullPath);
  }
  return rows;
}

try {
  const infoData = await api('/info');
  const info = infoData.info || {};
  if (!info.sitename) throw new Error('The API key did not identify a Neocities site.');
  const expected = process.env.NEOCITIES_EXPECTED_SITE || '';
  if (!expected) throw new Error('Set NEOCITIES_EXPECTED_SITE as a GitHub Actions variable to prevent publishing to an unintended Neocities site.');
  if (expected !== info.sitename) throw new Error('API key belongs to "' + info.sitename + '", not expected site "' + expected + '".');
  const websiteOrigin = process.env.TM_WEBSITE_ORIGIN || '';
  let websiteHost = '';
  try {
    const website = new URL(websiteOrigin);
    if (website.protocol !== 'https:' || website.username || website.password || website.pathname !== '/' || website.search || website.hash) throw new Error();
    websiteHost = website.hostname.toLowerCase();
  } catch {
    throw new Error('Set TM_WEBSITE_ORIGIN to the verified HTTPS custom domain configured on Neocities.');
  }
  const defaultSiteHost = info.sitename.toLowerCase() + '.neocities.org';
  const usingDefaultSubdomain = websiteHost === defaultSiteHost;
  if (!usingDefaultSubdomain) {
    if (String(info.domain || '').toLowerCase() !== websiteHost) {
      throw new Error('Neocities custom domain does not match TM_WEBSITE_ORIGIN. Configure and verify that custom domain in Neocities Settings first.');
    }
    if (info.supporter !== true) {
      throw new Error('Custom domains require Neocities Supporter. The default *.neocities.org subdomain does not.');
    }
  }
  process.stdout.write('Neocities target site: ' + info.sitename +
    ' · host ' + websiteHost + ' · default subdomain ' + (usingDefaultSubdomain ? 'yes' : 'no') + '\\n');

  const files = await walk(root);
  if (!files.length) throw new Error('Publish directory is empty.');
  const changed = [];
  for (let offset = 0; offset < files.length; offset += HASH_BATCH_FILES) {
    const batch = files.slice(offset, offset + HASH_BATCH_FILES);
    const form = new URLSearchParams();
    for (const file of batch) form.append(file.sitePath, file.sha1);
    const hashes = await api('/upload_hash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: form
    });
    for (const file of batch) {
      if (hashes.files?.[file.sitePath] !== true) changed.push(file);
    }
  }

  if (!changed.length) {
    process.stdout.write('Neocities is already up to date; no files uploaded.\n');
    process.exit(0);
  }

  // Neocities asks API clients to keep recurring updates at least ten minutes apart.
  const lastUpdated = Date.parse(info.last_updated || '');
  const ageMs = Date.now() - lastUpdated;
  if (Number.isFinite(lastUpdated) && ageMs >= 0 && ageMs < 10 * 60 * 1000) {
    const retryMinutes = Math.ceil((10 * 60 * 1000 - ageMs) / 60000);
    process.stdout.write('Publish deferred to respect Neocities update guidance. Retry in about ' + retryMinutes + ' minute(s).\n');
    process.exit(0);
  }

  let uploaded = 0;
  let batch = [];
  let bytes = 0;
  async function flush() {
    if (!batch.length) return;
    const form = new FormData();
    for (const file of batch) {
      const content = await readFile(file.fullPath);
      form.append(file.sitePath, new Blob([content]), basename(file.sitePath));
    }
    const result = await api('/upload', { method: 'POST', body: form });
    uploaded += batch.length;
    process.stdout.write('Uploaded batch: ' + batch.length + ' files (' + (bytes / 1048576).toFixed(1) + ' MiB)\n');
    batch = [];
    bytes = 0;
    return result;
  }
  for (const file of changed) {
    if (batch.length && bytes + file.size > MAX_BATCH_BYTES) await flush();
    batch.push(file);
    bytes += file.size;
  }
  await flush();
  process.stdout.write('Neocities publish complete: ' + uploaded + ' changed files uploaded; no remote files were deleted.\n');
} catch (error) {
  fail(error instanceof Error ? error.message : 'Neocities deployment failed.');
}
