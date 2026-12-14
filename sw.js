/* Temper — service worker.
   A small helper the browser runs in the background. It:
   1. keeps a copy of every app file on the phone, so the app opens in airplane mode;
   2. receives things shared from other apps (Instagram, Chrome, Gallery) and hands them to Quick Add.

   IMPORTANT: whenever you change any app file, raise VERSION by one (v2, v3, …)
   so phones pick up the new files. */

const VERSION = 'temper-v1';
const SHARE_CACHE = 'temper-share';

const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/db.js',
  './js/images.js',
  './js/ui.js',
  './js/home.js',
  './js/add.js',
  './js/library.js',
  './js/rescue.js',
  './js/setup.js',
  './js/whys.js',
  './js/settings.js',
  './js/backup.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// On this computer (localhost) always try fresh files first, so edits show up while building.
const DEV = self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1';

// 1. Installing: save a copy of every app file.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

// 2. Activating: throw away copies from older versions.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== VERSION && k !== SHARE_CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// 3. Every request the app makes passes through here.
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // Something was shared into the app.
  if (request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Opening the app (any address inside it) always gets index.html.
  const lookup = request.mode === 'navigate' ? './index.html' : request;
  event.respondWith(DEV ? networkFirst(request, lookup) : cacheFirst(request, lookup));
});

async function cacheFirst(request, lookup) {
  const cached = await caches.match(lookup, { ignoreSearch: true });
  return cached || fetch(request);
}

async function networkFirst(request, lookup) {
  try {
    const fresh = await fetch(request);
    if (fresh.ok && request.mode !== 'navigate') {
      const cache = await caches.open(VERSION);
      cache.put(request, fresh.clone());
    }
    return fresh;
  } catch (err) {
    return caches.match(lookup, { ignoreSearch: true });
  }
}

// Keeps the shared text/link/picture for a moment, then opens Quick Add.
async function receiveShare(request) {
  const form = await request.formData();
  const cache = await caches.open(SHARE_CACHE);
  const details = {
    title: form.get('title') || '',
    text: form.get('text') || '',
    url: form.get('url') || '',
  };
  await cache.put('shared-details', new Response(JSON.stringify(details)));
  const image = form.get('image');
  if (image && image.size) {
    await cache.put('shared-image', new Response(image, { headers: { 'Content-Type': image.type } }));
  } else {
    await cache.delete('shared-image');
  }
  return Response.redirect(new URL('./#/share', self.registration.scope).href, 303);
}
