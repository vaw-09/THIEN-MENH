'use strict';
// Migration marker: thien-menh-static-v12-auto-update. Older cached runtime files are deleted on activate.
const CACHE='thien-menh-static-v14-cross-origin-auth';
const SHELL=['/','/index.html','/manifest.webmanifest','/icon.svg','/bridge.html','/bridge.js','/runtime/config.js','/combat-client.js','/portal.js','/runtime/quality.js','/runtime/world-stream.js','/runtime/renderer-bridge.js','/runtime/mmo-client.js','/runtime/content-hud.js','/data/world-content-v1.json','/runtime/v7-patcher.js','/runtime/update-notice.js','/world/manifest.json','/game-v7/manifest.json'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(SHELL);await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('thien-menh-static-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(url.pathname.startsWith('/game-v7/')){
   event.respondWith((async()=>{const cache=await caches.open(CACHE),cached=await cache.match(req);if(cached)return cached;const response=await fetch(req);if(response.ok)await cache.put(req,response.clone());return response})());return;
 }
 if(SHELL.includes(url.pathname)){
   event.respondWith((async()=>{const cache=await caches.open(CACHE),cached=await cache.match(req);const network=fetch(req).then(r=>{if(r.ok)cache.put(req,r.clone());return r});return cached||network})());
 }
});
