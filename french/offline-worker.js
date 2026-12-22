const { base, cachePrefix, version } = OFFLINE_RELEASE;
const cacheName = cachePrefix + version;
const indexPath = base + 'index.html';
const manifestPath = base + 'offline-manifest.json';

function versionedURL(path) {
  const url = new URL(path, self.location.origin);
  url.searchParams.set('v', version);
  return url;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(versionedURL(manifestPath), { cache: 'no-store' });
    if (!response.ok) throw new Error('The offline file list is unavailable');
    const manifest = await response.clone().json();
    if (manifest.version !== version) throw new Error('The offline file list is from another build');

    const cache = await caches.open(cacheName);
    // A completed copy of this build can be reused on a rollback. The file list
    // is the final write, so an interrupted install will be filled in on retry.
    if (await cache.match(manifestPath)) return;

    try {
      const files = manifest.files.filter(path => path !== manifestPath);
      // Bound the parallel downloads so the quiz artwork does not exhaust connections.
      for (let offset = 0; offset < files.length; offset += 24) {
        const results = await Promise.allSettled(files.slice(offset, offset + 24).map(async path => {
          if (await cache.match(path)) return;
          const asset = await fetch(versionedURL(path), { cache: 'no-store' });
          if (!asset.ok || new URL(asset.url).origin !== self.location.origin) {
            throw new Error(`Offline download failed for ${path}`);
          }
          // Hosts can redirect index.html to the directory URL. A redirected
          // network response cannot be used for a navigation with redirect mode manual.
          await cache.put(path, asset.redirected
            ? new Response(asset.body, { headers: asset.headers, status: asset.status, statusText: asset.statusText })
            : asset);
        }));
        const failure = results.find(result => result.status === 'rejected');
        if (failure) throw failure.reason;
      }
      await cache.put(manifestPath, response);
    } catch (error) {
      console.warn('Offline install failed', error);
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const older = (await caches.keys()).filter(name => name.startsWith(cachePrefix) && name !== cacheName);
    // Keep one previous build for pages that still import one of its hashed chunks.
    await Promise.all(older.slice(0, -1).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'offline-version') {
    event.ports[0]?.postMessage(version);
  }
  if (event.data?.type === 'activate-offline-version' && event.data.version === version) {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(base)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const isNavigation = request.mode === 'navigate';
    const path = url.pathname === base ? indexPath : url.pathname;
    const cached = await cache.match(path);
    const useCached = !url.search || (isNavigation && url.searchParams.get('v') === version);
    if (cached && useCached) return cached;

    if (!url.search && url.pathname.startsWith(base + 'assets/')) {
      const older = (await caches.keys()).filter(name => name.startsWith(cachePrefix) && name !== cacheName).reverse();
      for (const name of older) {
        const asset = await caches.match(path, { cacheName: name });
        if (asset) return asset;
      }
    }

    try {
      return await fetch(request);
    } catch {
      if (isNavigation) return cached ?? await cache.match(indexPath) ?? Response.error();
      return Response.error();
    }
  })());
});
