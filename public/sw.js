const STATIC_CACHE = 'berrybell-static-v3';

const PRECACHE_PATHS = [
  'poster-empty-jar.webp',
  'fonts/RokhFaNum-Regular.woff2',
  'fonts/RokhFaNum-Light.woff2',
  'fonts/DoranFaNum-Regular.woff2',
  'fonts/DoranFaNum-Medium.woff2',
];

self.addEventListener('install', (event) => {
  const precacheUrls = PRECACHE_PATHS.map(
    (path) => new URL(path, self.registration.scope).href
  );
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(precacheUrls))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('berrybell-static-') && k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Skip cross-origin video/media requests (handled via CacheStorage + Blob URLs)
  if (url.origin !== self.location.origin) return;

  // Navigation requests: Network-first with cache fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Fonts, poster, and Vite hashed assets: Cache-first (subpath-safe for GitHub Pages)
  const isStaticAsset =
    url.pathname.includes('/fonts/') ||
    url.pathname.includes('/assets/') ||
    /\.(woff2?|css|js|svg|png|jpg|webp)$/.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
});
