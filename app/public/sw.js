/*
 * GymDesk: lets the app open without internet.
 * Pages: fresh from the internet when there is one, the last copy when there isn't.
 * Files in assets/ have their version in the name, so a saved copy is always right.
 * The gym's data never goes through here: it comes from the API and is kept by the app itself.
 */
const SHELL = 'desk-shell-v1';
const ASSETS = 'desk-assets-v1';
const BASE = new URL('./', self.location).pathname; // "/app/"

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.add(BASE))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('desk-') && key !== SHELL && key !== ASSETS) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

async function freshFirst(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(BASE, response.clone());
    return response;
  } catch {
    return (await cache.match(BASE)) || Response.error();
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
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  if (request.mode === 'navigate') event.respondWith(freshFirst(request));
  else if (url.pathname.startsWith(`${BASE}assets/`)) event.respondWith(savedFirst(request));
});

// Alerts from the server (for example "3 plans end tomorrow"). Only a count is shown: no names, no amounts.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'GymDesk', {
      body: data.body || '',
      icon: `${BASE}icon-192.png`,
      badge: `${BASE}icon-192.png`,
      tag: data.kind === 'update' ? 'update' : 'renewals',
      data: { url: data.url || '#/renewals', kind: data.kind || '' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const isUpdate = event.notification.data?.kind === 'update';
  // An update notice opens the app on a fresh page (the new version); anything else opens the screen it names.
  const target = isUpdate ? `${BASE}?u=${Date.now()}` : BASE + (event.notification.data?.url || '#/renewals');
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of open) {
        if (new URL(c.url).pathname.startsWith(BASE)) {
          await c.focus();
          c.navigate?.(target).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
