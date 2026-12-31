// VERSION e FILES sono scritti da "npm run release": non modificarli a mano.
const VERSION = 'e6e3326af7';
const FILES = ["./","./index.html","./manifest.webmanifest","./css/app.css","./js/app.js","./js/dates.js","./js/db.js","./js/format.js","./js/logic.js","./js/ui.js","./js/views.js","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png"];
const PREFIX = 'segnalibro-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  // Tocca solo le cache di questa app. I dati stanno in IndexedDB e non vengono mai toccati.
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))));
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return hit ?? fetch(request);
  })());
});
