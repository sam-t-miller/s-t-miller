const { base, cachePrefix, version, manifestDigest } = OFFLINE_RELEASE;
const cacheName = cachePrefix + version;
const indexPath = base + 'index.html';
const manifestPath = base + 'offline-manifest.json';

async function matchesDigest(response, expected) {
  if (!response?.ok) return false;
  const hash = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('') === expected;
}

async function download(path, expected) {
  const url = new URL(path, self.location.origin);
  url.searchParams.set('v', version);
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) url.searchParams.set('retry', Date.now().toString());
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (new URL(response.url).origin !== self.location.origin || !await matchesDigest(response.clone(), expected)) {
        throw new Error(`Files for this release are unavailable: ${path}`);
      }
      // Pages redirects index.html to the directory URL. A redirected response
      // cannot be returned for a navigation with redirect mode manual.
      return response.redirected
        ? new Response(response.body, { headers: response.headers, status: response.status, statusText: response.statusText })
        : response;
    } catch (error) {
      if (attempt) throw error;
    }
  }
}

async function readManifest(cache) {
  const cached = await cache.match(manifestPath);
  const response = await matchesDigest(cached?.clone(), manifestDigest)
    ? cached
    : await download(manifestPath, manifestDigest);
  return { response, manifest: await response.clone().json() };
}

async function verifyAndRepair() {
  const cache = await caches.open(cacheName);
  const { response, manifest } = await readManifest(cache);
  const replacements = [];
  // Keep the number of simultaneous downloads bounded for the quiz artwork.
  for (let offset = 0; offset < manifest.files.length; offset += 16) {
    const results = await Promise.all(manifest.files.slice(offset, offset + 16).map(async path => {
      const expected = manifest.integrity[path];
      if (await matchesDigest(await cache.match(path), expected)) return;
      return [path, await download(path, expected)];
    }));
    replacements.push(...results.filter(Boolean));
  }
  // Publish only verified replacements after all downloads succeed. An
  // interrupted write can leave work for the next retry, but every replacement
  // improves the cache and existing valid entries are kept.
  for (const [path, asset] of replacements) await cache.put(path, asset);
  await cache.put(manifestPath, response);
  return replacements.length > 0;
}

let ongoingVerification;
function ensureVerified() {
  ongoingVerification ??= verifyAndRepair().finally(() => { ongoingVerification = undefined; });
  return ongoingVerification;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const existing = await caches.has(cacheName);
    try {
      await ensureVerified();
    } catch (error) {
      if (!existing) await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const older = (await caches.keys()).filter(name => name.startsWith(cachePrefix) && name !== cacheName);
    // Keep one previous build for open pages that still import its hashed chunks.
    await Promise.all(older.slice(0, -1).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'offline-version') {
    event.ports[0]?.postMessage(version);
  }
  if (event.data?.type === 'verify-offline-version' && event.data.version === version && event.ports[0]) {
    event.waitUntil(ensureVerified().then(
      repaired => event.ports[0].postMessage({ verified: true, repaired }),
      error => {
        console.warn('Offline verification failed', error);
        event.ports[0].postMessage({ verified: false });
      },
    ));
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
