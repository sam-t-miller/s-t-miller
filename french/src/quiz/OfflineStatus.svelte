<script lang="ts">
  import { onMount } from 'svelte';

  let online = $state(true);
  let ready = $state(false);
  let supported = $state(true);

  async function findOfflineCache() {
    const cachedManifest = await caches.match('/quiz/offline-manifest.json');
    let manifestResponse = cachedManifest;
    if (navigator.onLine) {
      try {
        manifestResponse = await fetch('/quiz/offline-manifest.json', { cache: 'no-store' });
      } catch {
        manifestResponse ??= cachedManifest;
      }
    }
    if (!manifestResponse?.ok) return false;
    const manifest = await manifestResponse.json() as { version: string; files: string[] };
    const cache = await caches.open(`quiz-offline-${manifest.version}`);
    for (const file of manifest.files) {
      if (!await cache.match(file)) return false;
    }
    return true;
  }

  onMount(() => {
    supported = 'serviceWorker' in navigator && 'caches' in window;
    if (!supported) return;

    online = navigator.onLine;
    if (navigator.storage?.persist) {
      void navigator.storage.persisted().then(persisted => {
        if (persisted || localStorage.getItem('quiz.offline.persistence-requested.v1') !== null) return;
        localStorage.setItem('quiz.offline.persistence-requested.v1', '1');
        return navigator.storage.persist();
      }).catch(() => {});
    }
    let stopped = false;
    const updateNetwork = () => { online = navigator.onLine; };
    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);

    async function refresh() {
      ready = await findOfflineCache().catch(() => false);
      if (!stopped && !ready) window.setTimeout(refresh, 1600);
    }
    void refresh();
    return () => {
      stopped = true;
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
    };
  });

  const label = $derived(!supported ? 'Offline support unavailable'
    : ready ? online ? 'Available offline' : 'Offline'
    : 'Preparing offline quizzes');
</script>

<p class="offline-status" class:offline={!online} aria-live="polite">
  <span aria-hidden="true">{ready ? online ? '✓' : '↯' : '◌'}</span>
  {label}
</p>

<style>
  .offline-status {
    display: inline-flex;
    align-items: center;
    gap: .4rem;
    margin: .45rem 0 0;
    color: #536c60;
    font-size: .78rem;
  }
  .offline-status span { color: #28724f; font-weight: 800; }
  .offline-status.offline span { color: #8a5a29; }
</style>
