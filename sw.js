// Lets the page open with no signal, and finishes sending after the page is closed.
importScripts('store.js');
const CACHE = 'farm-page';
const FILES = ['./', 'app.js', 'store.js', 'style.css', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Opens from the phone at once, then fetches any newer version for next time.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const have = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    });
    if (!have) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    return have;
  })());
});

self.addEventListener('sync', e => {
  if (e.tag !== 'send') return;
  e.waitUntil(Sender.run().then(async left => {
    for (const c of await self.clients.matchAll()) c.postMessage('changed');
    if (left) throw new Error('Still waiting');   // tells the phone to try again later
  }));
});
