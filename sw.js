/* Service worker: caches the app shell for offline use. */
const CACHE = 'kavira-v1';
const SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/widget.css',
  '/app.js',
  '/data.js',
  '/engine.js',
  '/assets/kavira-veyl.jpg',
  '/manifest.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (event) {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      const fetchPromise = fetch(event.request).then(function (res) {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(event.request, clone); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || fetchPromise;
    })
  );
});
