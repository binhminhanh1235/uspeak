const CACHE_NAME = 'uspeak-shell-v3';
const PRECACHE_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/music/music.json', '/music/exodus.mp3'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(PRECACHE_ASSETS.map((asset) => cache.add(asset))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // API & MCP: network-first, return 503 JSON when offline (never index.html)
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/mcp')) {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(JSON.stringify({ error: 'offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          })
      )
    );
    return;
  }

  // Navigations & dev/HMR assets: network-first, fallback to /index.html only for navigations
  if (
    req.mode === 'navigate' ||
    url.hostname === 'localhost' ||
    url.hostname === '127.0.0.1'
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && req.mode === 'navigate') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((c) => {
            if (c) return c;
            if (req.mode === 'navigate') return caches.match('/index.html');
            return Response.error();
          })
        )
    );
    return;
  }

  // Cache-first for immutable hashed static assets (never fall back to index.html)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.ok && url.origin === self.location.origin) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || Response.error()));
    })
  );
});
