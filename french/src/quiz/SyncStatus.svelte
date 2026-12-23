<script lang="ts">
  import { onMount } from 'svelte';
  import { getLastSyncAt, getSyncStatus, isSyncEnrolled, startQuizSync, subscribeToQuizProgress, syncQuizProgress } from './sync/store';
  import { finishQuizSyncConnection } from './sync/connect';

  let status = $state(getSyncStatus());
  let enrolled = $state(isSyncEnrolled());
  let lastSync = $state(getLastSyncAt());
  let busy = $state(false);
  let connectionFailed = $state(false);

  onMount(() => {
    startQuizSync();
    const unsubscribe = subscribeToQuizProgress(() => {
      status = getSyncStatus();
      enrolled = isSyncEnrolled();
      lastSync = getLastSyncAt();
    });
    const mode = new URLSearchParams(location.search).get('connect');
    if (mode === 'import' || mode === 'restore') {
      history.replaceState(history.state, '', location.pathname);
      busy = true;
      void finishQuizSyncConnection(mode === 'import').then(success => {
        connectionFailed = !success;
      }).catch(() => {
        connectionFailed = true;
      }).finally(() => { busy = false; });
    }
    return unsubscribe;
  });

  function label() {
    if (busy) return 'Checking sign-in…';
    if (connectionFailed) return 'Sign-in could not be verified. Try again.';
    if (status === 'syncing') return 'Syncing quiz progress';
    if (status === 'synced') return 'Quiz progress synced';
    if (status === 'offline') return 'Offline · quiz progress saved for sync';
    if (status === 'sign-in') return 'Sign in again to sync';
    if (status === 'failed') return 'Quiz sync failed';
    return 'Quiz progress stays on this device';
  }
</script>

<section class="sync" aria-label="Quiz progress sync">
  <p role="status">{label()}{#if lastSync && enrolled}<small> Last synced {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(lastSync)}</small>{/if}</p>
  {#if !enrolled}
    <p>Sign in with the owner account to sync progress between devices.</p>
    <div>
      <a href="/kanban/api/quiz-progress/connect?mode=import">Sign in and sync this browser</a>
      <a href="/kanban/api/quiz-progress/connect?mode=restore">Sign in and restore saved progress</a>
    </div>
  {:else}
    <div>
      {#if status === 'sign-in'}<a href="/kanban/api/quiz-progress/connect?mode=restore">Sign in again</a>{/if}
      <button type="button" disabled={busy || status === 'syncing'} onclick={() => void syncQuizProgress()}>Retry sync</button>
    </div>
  {/if}
</section>

<style>
  .sync { margin: 1rem 0; padding: .85rem 1rem; border: 1px solid #d7e0d6; border-radius: .8rem; background: #fffefa; color: #28574b; }
  p { margin: .15rem 0 .5rem; }
  small { display: block; margin-top: .2rem; color: #587267; }
  div { display: flex; flex-wrap: wrap; gap: .65rem 1rem; align-items: center; }
  a { color: #1d6250; font-weight: 650; }
  button { border: 0; padding: 0; background: transparent; color: #1d6250; font: inherit; font-weight: 650; cursor: pointer; }
  button:disabled { opacity: .55; cursor: wait; }
</style>
