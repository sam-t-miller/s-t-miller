<script lang="ts">
  let { flagged, onclick }: { flagged: boolean; onclick: () => void } = $props();
</script>

<button class="revision-flag" type="button" aria-pressed={flagged}
  aria-label={flagged ? 'Remove revision flag' : 'Flag for revision'} {onclick}>
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <path class="pole" d="M11.2 23.8c.2-5.6-.1-11.2.1-17" />
    <path class="cloth" class:marked={flagged} d="M11.7 7.1c4.5-2.2 8.6 2.2 13 .1l-.3 8c-4.1 2.2-8.4-2-12.9.5z" />
  </svg>
</button>

<style>
  .revision-flag {
    position: absolute;
    z-index: 3;
    top: .45rem;
    right: .7rem;
    display: grid;
    place-items: center;
    width: 3.25rem;
    height: 3.25rem;
    padding: .65rem;
    border: 3px solid #28251e;
    border-radius: 48% 52% 49% 51% / 51% 48% 52% 49%;
    background: #f8f3e7;
    box-shadow: 4px 5px 0 #28251e30, inset 0 0 0 2px #fffaf0;
    color: #28251e;
    cursor: pointer;
    transform: rotate(-3deg);
  }
  .revision-flag::after {
    position: absolute;
    inset: 3px -2px -2px 3px;
    border: 1px solid #28251e;
    border-radius: 51% 49% 53% 47% / 48% 52% 49% 51%;
    content: '';
    pointer-events: none;
  }
  svg { width: 100%; height: 100%; overflow: visible; }
  .pole, .cloth { fill: none; stroke: #28251e; stroke-linecap: round; stroke-linejoin: round; stroke-width: 2.1; }
  .cloth { fill: #eee8d9; }
  .cloth.marked { fill: #e85e55; }
  .revision-flag:hover { transform: rotate(1deg) translateY(-1px); }
  .revision-flag:focus-visible { outline: 3px solid #27776b; outline-offset: 4px; }
  @media (prefers-reduced-motion: no-preference) { .revision-flag { transition: transform 130ms ease; } }
</style>
