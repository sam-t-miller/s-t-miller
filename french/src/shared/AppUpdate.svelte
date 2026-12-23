<script lang="ts">
  import { onMount } from 'svelte';
  import { activateOfflineApp, monitorDeployment, prepareOfflineApp, readDeployment } from '../../home/deployment-update.js';

  let { safeToReload = false, showControls = true }: { safeToReload?: boolean; showControls?: boolean } = $props();
  let monitor: ReturnType<typeof monitorDeployment> | undefined;
  let ready = $state(false);
  let busy = $state(false);
  let status = $state('');
  let pending = $state<{ version: string; manual: boolean }>();
  let navigating = $state(false);

  $effect(() => {
    if (!pending || !safeToReload || navigating) return;
    const { version, manual } = pending;
    const url = new URL(location.href);
    if (url.searchParams.get('v') === version) {
      // The previous automatic navigation already targeted this version.
      // A manual retry is allowed after refreshing the release files.
      if (!manual) return;
      url.searchParams.set('retry', Date.now().toString());
    }
    url.searchParams.set('v', version);
    url.searchParams.set('updated', '1');
    navigating = true;
    location.replace(url);
  });

  onMount(() => {
    if (!import.meta.env.PROD || !navigator.serviceWorker) return;
    const scope = import.meta.env.BASE_URL;
    const runningVersion = document.documentElement.dataset.offlineVersion;
    const url = new URL(location.href);
    if (url.searchParams.get('v') === runningVersion && url.searchParams.get('updated') === '1') {
      status = 'Updated';
      url.searchParams.delete('updated');
      url.searchParams.delete('retry');
      history.replaceState(history.state, '', url);
    }
    const workerURL = scope + 'sw.js';
    const registration = navigator.serviceWorker.getRegistration(scope).then(existing => {
      if (existing && new URL(existing.scope).pathname === scope) return existing;
      return navigator.serviceWorker.register(workerURL, { scope, updateViaCache: 'none' });
    }).catch(error => {
      console.warn('Offline support could not start', error);
    });
    ready = true;

    monitor = monitorDeployment(async (manual: boolean, signal: AbortSignal) => {
      await registration;
      const { offlineApps } = await readDeployment(signal);
      const version = offlineApps[scope];
      const app = await prepareOfflineApp(scope, version, signal, manual);
      if (!app) throw new Error('The offline app is unavailable');
      await activateOfflineApp(app, signal);
      if (runningVersion !== version || (manual && app.repaired)) {
        pending = { version, manual };
        status = '';
      } else {
        pending = undefined;
        if (manual) status = 'Up to date';
      }
    });
    return () => monitor?.stop();
  });

  async function refresh() {
    if (busy || !monitor) return;
    if (!navigator.onLine) {
      status = 'You’re offline';
      return;
    }

    busy = true;
    status = 'Checking app files…';
    try {
      await monitor.refresh();
    } catch (error) {
      console.warn('App refresh failed', error);
      status = navigator.onLine ? 'Couldn’t refresh. Try again.' : 'You’re offline';
    } finally {
      busy = false;
    }
  }
</script>

{#if ready && showControls}
  <footer class="app-update">
    <button type="button" onclick={refresh} aria-disabled={busy}>Refresh app</button>
    <span aria-live="polite" aria-atomic="true">
      {#if navigating}Applying update…
      {:else if busy || status}{status}
      {:else if pending}Update ready. Reopen this page when you’re finished.
      {/if}
    </span>
  </footer>
{/if}

<style>
  .app-update {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: center;
    gap: 0.5rem 0.75rem;
    padding: 0.75rem 1rem;
    font-size: 0.875rem;
  }

  button {
    border: 0;
    padding: 0.25rem;
    background: transparent;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  button[aria-disabled="true"] {
    cursor: wait;
  }
</style>
