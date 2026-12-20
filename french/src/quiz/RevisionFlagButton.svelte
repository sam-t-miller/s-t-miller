<script lang="ts">
  import RevisionFlagIcon from './RevisionFlagIcon.svelte';

  let { flagged, onclick }: { flagged: boolean; onclick: () => void } = $props();
</script>

<button class="revision-flag" type="button" aria-pressed={flagged}
  aria-label={flagged ? 'Remove revision flag' : 'Flag for revision'}
  onpointerdown={event => {
    if (event.pointerType !== 'mouse' && document.activeElement instanceof HTMLInputElement) {
      event.preventDefault();
    }
  }}
  {onclick}>
  <RevisionFlagIcon filled={flagged} />
</button>

<style>
  .revision-flag {
    appearance: none;
    -webkit-tap-highlight-color: transparent;
    display: grid;
    place-items: center;
    flex: none;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    margin-block: -.375rem;
    margin-inline-end: -.5rem;
    border: 0;
    border-radius: .55rem;
    background: transparent;
    color: #536c60;
    cursor: pointer;
  }
  .revision-flag[aria-pressed='true'] { color: #773b2d; }
  .revision-flag:focus-visible { outline: 2px solid #27776b; outline-offset: -3px; }
  @media (hover: hover) and (pointer: fine) {
    .revision-flag:hover { background: #f1eee3; color: #173c33; }
    .revision-flag[aria-pressed='true']:hover { color: #773b2d; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .revision-flag { transition: transform 120ms cubic-bezier(.23, 1, .32, 1); }
    .revision-flag:active { transform: scale(.95); }
  }
</style>
