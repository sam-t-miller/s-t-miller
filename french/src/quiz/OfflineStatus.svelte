<script lang="ts">
  import { onMount } from 'svelte';

  let online = $state(true);
  let ready = $state(false);
  let supported = $state(true);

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
    const updateNetwork = () => { online = navigator.onLine; };
    const updateReady = () => {
      ready = navigator.serviceWorker.controller !== null;
    };
    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);
    navigator.serviceWorker.addEventListener('controllerchange', updateReady);
    updateReady();
    return () => {
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
      navigator.serviceWorker.removeEventListener('controllerchange', updateReady);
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
