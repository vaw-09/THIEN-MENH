import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const serverUrl = (process.env.TM_ANDROID_SERVER_URL || '').trim();
const config = {
  appId: 'vn.thienmenh.game',
  appName: 'THIÊN MỆNH',
  webDir: 'dist/android-web',
  android: { allowMixedContent: false },
  server: { androidScheme: 'https', cleartext: false }
};
if (serverUrl) {
  const url = new URL(serverUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('TM_ANDROID_SERVER_URL must be a clean HTTPS URL without credentials, query or fragment.');
  }
  config.server.url = url.toString().replace(/\/$/, '');
  config.server.allowNavigation = [url.hostname];
  config.server.cleartext = false;
}
writeFileSync('capacitor.config.json', JSON.stringify(config, null, 2) + '\n');
const buildInfoPath = 'dist/android-web/build-info.json';
if (existsSync(buildInfoPath)) {
  const buildInfo = JSON.parse(readFileSync(buildInfoPath, 'utf8'));
  buildInfo.server_mode = serverUrl ? 'remote-origin' : 'bundled-offline-shell';
  buildInfo.server_origin = serverUrl ? new URL(serverUrl).origin : null;
  buildInfo.backend_embedded = false;
  writeFileSync(buildInfoPath, JSON.stringify(buildInfo, null, 2) + '\n');
}
console.log('Capacitor config written; mode=' + (serverUrl ? 'remote-origin' : 'bundled-offline-shell'));
