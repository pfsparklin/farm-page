// Lets the page open with no signal, and finishes sending after the page is closed.
importScripts('store.js');
const CACHE = 'farm-c2ef24fc18';   // publish.sh fills this in, so every release is taken as a whole
const FILES = ['./', 'app.js', 'map.js', 'places.js', 'items.js', 'today.js', 'photos.js', 'names.js', 'store.js', 'style.css', 'fancy.css', 'leaflet.js', 'leaflet-rotate.js', 'leaflet.css', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// Opens from the phone at once. A new version downloads in the background; app.js shows it when nobody is in the middle of something.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/share')) {   // shared here from another app
    return e.respondWith(e.request.formData().then(async f => {
      await Store.set('shared', { files: f.getAll('photos').filter(x => x.size), text: ['title', 'text', 'url'].map(k => f.get(k)).filter(Boolean).join('\n') });
      return Response.redirect('./', 303);
    }));
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(have => have || fetch(e.request)));
});

self.addEventListener('sync', e => {
  if (e.tag !== 'send') return;
  e.waitUntil(Sender.run().then(async left => {
    for (const c of await self.clients.matchAll()) c.postMessage('changed');
    if (left) throw new Error('Still waiting');   // tells the phone to try again later
  }));
});
