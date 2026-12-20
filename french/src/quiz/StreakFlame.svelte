<script lang="ts">
  let { length, earnedToday, badge = false }: {
    length: number; earnedToday: boolean; badge?: boolean;
  } = $props();

  const status = $derived(`${length}-day streak, ${earnedToday ? 'today’s goal met' : 'today’s goal pending'}`);
</script>

{#if length > 2}
  <span class:badge class:earnedToday title={status}>
    <svg aria-hidden="true" viewBox="0 0 24 28">
      <path d="M11 1C13 7 5 10 7 15Q4 14 4 10C-3 21 6 27 12 27S29 20 18 7Q19 12 16 13C19 7 14 3 11 1Z" />
      <path class="inner" d="M12 25C7 25 6 20 10 17Q10 20 11 20Q14 17 13 13C20 21 16 25 12 25Z" />
    </svg>
    {#if badge}
      <span aria-hidden="true">{length}</span><span class="sr-only">{status}</span>
    {/if}
  </span>
{/if}

<style>
  span { display: inline-flex; align-items: center; }
  svg { width: .95em; height: 1.12em; overflow: visible; fill: #919995; stroke: #535f59; stroke-width: 1.55; stroke-linejoin: round; }
  .inner { fill: #e0e3df; stroke: none; }
  .earnedToday svg { fill: #ff7624; stroke: #a14012; }
  .earnedToday .inner { fill: #ffdb63; stroke: none; }
  .badge {
    position: absolute;
    z-index: 1;
    top: -.27rem;
    left: -.27rem;
    gap: .14rem;
    border: 1px solid #8f9892;
    border-radius: 1rem;
    padding: .14rem .36rem .14rem .24rem;
    background: #f4f5f3;
    color: #4e5953;
    box-shadow: 0 1.5px #62310e28;
    font-size: clamp(.71rem, 1.7vw, .89rem);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .badge.earnedToday { background: #fffaf0; color: #883610; border-color: #c27543; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
