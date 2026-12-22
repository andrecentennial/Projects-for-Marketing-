// Offline support: keep the app's own files cached so it opens without a connection.
// Bump VERSION when you change any file below.
const VERSION = 'studio-v2';
const FILES = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon.svg', '../shared/toolkit.css', '../shared/store.js', '../lib/projects.js', '../lib/platforms.js', '../lib/utm.js', '../lib/scripts.js', '../lib/calendar.js', '../lib/metrics.js', '../connectors/registry.js'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
// Network first (so edits show up), cache as the offline fallback.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
