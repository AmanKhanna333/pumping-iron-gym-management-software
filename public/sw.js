/*
 * Pumping Iron Gym website: opens without internet and can be installed as an app.
 * Pages: fresh from the internet when there is one, the last copy when there isn't.
 * Files in /_astro/ have their version in the name, so a saved copy is always right.
 * The staff app (/app/) has its own helper, and receipts (/r/) are never kept on the phone.
 */
const PAGES = 'site-pages-v1';
const ASSETS = 'site-assets-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => Promise.all(['/', '/hi/', '/404.html'].map((u) => c.add(u).catch(() => undefined)))),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('site-') && key !== PAGES && key !== ASSETS) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

async function freshFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return (await cache.match(request)) || (await cache.match('/')) || Response.error();
  }
}

async function savedFirst(request) {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/app/') || url.pathname.startsWith('/r/')) return;
  if (request.mode === 'navigate') event.respondWith(freshFirst(request));
  else if (url.pathname.startsWith('/_astro/')) event.respondWith(savedFirst(request));
});
