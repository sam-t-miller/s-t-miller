<script lang="ts">
  import type { NewZealandPlaceIcon } from '../questions';

  let { type, icon }: { type: string; icon: NewZealandPlaceIcon } = $props();
</script>

Which <strong class="place-type">{type}</strong> is marked?
<svg class="place-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if icon === 'town'}
    <path d="M3 20h18M5 20v-8h6v8m2 0V5h6v15M7 15h2m6-6h2m-2 4h2m-2 4h2" />
    <path d="M15 5V3h2v2" />
  {:else if icon === 'mountain'}
    <path d="m2 20 7.3-13 4.1 7.1 2.1-3.6L22 20H2Z" />
    <path d="m7.3 10.4 2 1.2 1.3-.8m2.5 3.3 1.5-.9 1.6 1" />
  {:else if icon === 'park'}
    <path d="M12 21v-6m-5 6h10M12 3 7 11h3l-3 4h10l-3-4h3L12 3Z" />
  {:else}
    <path d="M3 9c2.2 0 2.2-2 4.5-2S9.7 9 12 9s2.2-2 4.5-2S18.7 9 21 9M3 14c2.2 0 2.2-2 4.5-2s2.2 2 4.5 2 2.2-2 4.5-2 2.2 2 4.5 2M3 19c2.2 0 2.2-2 4.5-2s2.2 2 4.5 2 2.2-2 4.5-2 2.2 2 4.5 2" />
  {/if}
</svg>

<style>
  .place-type { font-weight: 800; text-decoration: underline; text-decoration-thickness: .08em; text-underline-offset: .12em; }
  .place-icon { display: inline-block; width: 1em; height: 1em; margin-left: .28em; vertical-align: -.1em; stroke-width: 1.8; }
</style>
