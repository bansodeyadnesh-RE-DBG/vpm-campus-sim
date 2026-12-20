const CACHE_PREFIX = 'vpm-campus-assets-';
const ACTIVE_CACHE_FALLBACK = 'vpm-campus-assets-latest';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Claim clients immediately so subsequent fetches hit Cache Storage
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'PRUNE_OLD_CACHES' && typeof data.keepCacheName === 'string') {
    event.waitUntil(
      (async () => {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((n) => n.startsWith(CACHE_PREFIX) && n !== data.keepCacheName)
            .map((n) => caches.delete(n))
        );
      })()
    );
    return;
  }
  if (data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      (async () => {
        const names = await caches.keys();
        await Promise.all(
          names.filter((n) => n.startsWith(CACHE_PREFIX)).map((n) => caches.delete(n))
        );
      })()
    );
  }
});

async function findInCampusCaches(request) {
  const names = await caches.keys();
  for (const name of names) {
    if (!name.startsWith(CACHE_PREFIX)) continue;
    const cache = await caches.open(name);
    const match = await cache.match(request, { ignoreSearch: false });
    if (match) return match;
  }
  return null;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept WebSockets, health checks, service worker itself, or manifest freshness checks
  if (
    url.pathname === '/ws' ||
    url.pathname === '/health' ||
    url.pathname === '/sw.js' ||
    url.pathname === '/asset-manifest.json'
  ) {
    return;
  }

  const isHtmlNavigation =
    request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html');

  if (isHtmlNavigation) {
    // Network-first for HTML so new builds are discovered, with offline cache fallback
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const names = await caches.keys();
            const targetName = names.find((n) => n.startsWith(CACHE_PREFIX)) || ACTIVE_CACHE_FALLBACK;
            const cache = await caches.open(targetName);
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          const cached = await findInCampusCaches(request);
          if (cached) return cached;
          const indexFallback = await findInCampusCaches(new Request('/index.html'));
          if (indexFallback) return indexFallback;
          return new Response('Offline — open online once to download campus assets.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })()
    );
    return;
  }

  // Cache-first for immutable hashed bundles, GeoJSON map, icons, and manifest
  const isCacheFirstAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/campus.geojson' ||
    url.pathname === '/favicon.svg' ||
    url.pathname === '/icons.svg' ||
    url.pathname === '/manifest.json';

  if (isCacheFirstAsset) {
    event.respondWith(
      (async () => {
        const cached = await findInCampusCaches(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const names = await caches.keys();
            const targetName = names.find((n) => n.startsWith(CACHE_PREFIX)) || ACTIVE_CACHE_FALLBACK;
            const cache = await caches.open(targetName);
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch {
          return new Response('', { status: 504 });
        }
      })()
    );
  }
});
