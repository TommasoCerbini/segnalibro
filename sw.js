// VERSION e FILES sono scritti da "npm run release": non modificarli a mano.
const VERSION = 'e4e0d0d7f5';
const FILES = ["./","./index.html","./manifest.webmanifest","./css/app.css","./js/app.js","./js/config.js","./js/dates.js","./js/db.js","./js/format.js","./js/game.js","./js/logic.js","./js/mascot.js","./js/push.js","./js/reminder.js","./js/ui.js","./js/views.js","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png"];
// Copia "classica" della logica, generata da "npm run release": serve al testo della notifica.
// Il file resta uno script classico: le versioni già installate non saprebbero caricare un modulo.
try { importScripts('./sw-lib.js'); } catch { /* resta il testo generico */ }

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

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let title = 'Segnalibro', body = 'Apri l’app e segna le pagine di oggi';
    try {
      const { load, parseState, reminderText, todayISO } = self.segnalibro;
      const saved = await load('state');
      if (saved) body = reminderText(parseState(saved), todayISO());
    } catch { /* testo generico */ }
    await self.registration.showNotification(title, { body, tag: 'oggi', lang: 'it', icon: './icons/icon-192.png' });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [win] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (win) { await win.focus(); win.postMessage('OPEN_TODAY'); } else await self.clients.openWindow('./');
  })());
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return hit ?? fetch(request);
  })());
});
