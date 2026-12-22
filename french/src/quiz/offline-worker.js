const CACHE_PREFIX = 'quiz-offline-';
const QUIZ_ROOT = '/quiz/';
const MANIFEST_URL = new URL('offline-manifest.json', self.location.origin + QUIZ_ROOT).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(MANIFEST_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Offline manifest request failed (${response.status})`);
    const manifest = await response.json();
    const cacheName = CACHE_PREFIX + manifest.version;
    await caches.delete(cacheName);
    const cache = await caches.open(cacheName);
    try {
      await cache.addAll(manifest.files);
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const quizCaches = (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX));
    for (const oldCache of quizCaches.slice(0, -2)) await caches.delete(oldCache);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(QUIZ_ROOT)) return;

  event.respondWith((async () => {
    const names = (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX)).reverse();
    for (const name of names) {
      const cached = await (await caches.open(name)).match(request);
      if (cached) return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(names[0] ?? CACHE_PREFIX + 'runtime');
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      if (request.mode === 'navigate') {
        for (const name of names) {
          const fallback = await (await caches.open(name)).match(QUIZ_ROOT + 'index.html');
          if (fallback) return fallback;
        }
      }
      return Response.error();
    }
  })());
});
