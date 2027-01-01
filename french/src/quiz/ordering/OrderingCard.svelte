<script lang="ts">
  interface Props {
    label?: string;
    flag?: string;
    rank: number | null;
    edge?: string;
    answer?: { value: string; rank: number };
    selected: boolean;
    target: boolean;
    position?: { left: number; top: number; width: number; height: number };
    disabled: boolean;
    onclick: (event: MouseEvent) => void;
    opensDetails?: boolean;
    onpointerdown?: (event: PointerEvent) => void;
    onpointermove?: (event: PointerEvent) => void;
    onpointerup?: (event: PointerEvent) => void;
    onpointercancel?: (event: PointerEvent) => void;
    onlostpointercapture?: (event: PointerEvent) => void;
  }

  let {
    label, flag, rank, edge, answer, selected, target, position, disabled, opensDetails,
    onclick, onpointerdown, onpointermove, onpointerup, onpointercancel, onlostpointercapture,
  }: Props = $props();

  const correct = $derived(answer?.rank === rank);
</script>

{#snippet face()}
  {#if flag}<span class="flag" aria-hidden="true">{flag}</span>{/if}
  <span class="name">{label}{#if opensDetails}
      <svg class="info" aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6">
        <circle cx="10" cy="10" r="8.5" />
        <path d="M10 9v5M10 5.5v2" />
      </svg>
    {/if}</span>
{/snippet}

<button
  type="button"
  class="card"
  class:empty={!label}
  class:correct={answer && correct}
  class:incorrect={answer && !correct}
  class:target
  class:held={position}
  data-rank={rank}
  aria-pressed={label && !answer ? selected : undefined}
  aria-haspopup={opensDetails ? 'dialog' : undefined}
  {disabled}
  {onclick}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  {onpointercancel}
  {onlostpointercapture}
>
  {#if rank !== null}
    <span class="index"><span class="ordering-sr-only">Position </span>{rank}</span>
  {/if}
  {#if label}
    {@render face()}
    {#if answer}
      <span class="reveal">
        <span class="value" class:population={flag}>{answer.value}</span>
        {#if !correct}
          <span class="answer-rank">Goes at #{answer.rank}</span>
        {/if}
      </span>
      <span class="mark" aria-hidden="true">{correct ? '✓' : '×'}</span>
      {#if correct}<span class="ordering-sr-only">Correct position</span>{/if}
    {/if}
  {:else if edge}
    <span class="edge">{edge}</span>
  {/if}
</button>

{#if position}
  <div
    class="card lifted"
      style:--card-x={position.left + 'px'}
    style:--card-y={position.top + 'px'}
    style:width={position.width + 'px'}
    style:height={position.height + 'px'}
    aria-hidden="true"
  >
    {@render face()}
  </div>
{/if}

<style>
  .card {
    display: flex;
    align-items: center;
    gap: .625rem;
    width: 100%;
    min-width: 0;
    min-height: 3.375rem;
    box-sizing: border-box;
    padding: .3rem .8rem;
    border: 1px solid var(--ordering-line);
    border-radius: 12px 15px 13px 14px;
    background: var(--ordering-paper);
    box-shadow: 0 2px 0 #68452614;
    color: var(--ordering-text);
    text-align: left;
    font: 750 .9375rem/1.2 var(--ordering-font);
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    transition: transform 140ms var(--ordering-ease-out);
  }
  .card:disabled { opacity: 1; cursor: default; }
  .card:active:enabled:not(:focus-visible) { transform: scale(.985); }
  .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .card[aria-haspopup] { cursor: pointer; touch-action: manipulation; }
  .info { display: inline-block; width: 1em; vertical-align: -.12em; margin-inline-start: .18em; }
  .flag { flex: none; font: 1.3rem/1 "Apple Color Emoji", "Segoe UI Emoji", sans-serif; }
  .index {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.625rem;
    height: 1.625rem;
    border-radius: 51% 47% 50% 46%;
    background: var(--ordering-soft);
    color: var(--ordering-ink);
    font: 400 1.125rem/1 var(--ordering-hand);
  }
  .edge { font-size: .8125rem; font-weight: 650; }
  .empty {
    border-style: dashed;
    border-color: color-mix(in srgb, var(--ordering-ink) 36%, var(--ordering-soft));
    background: #ffffff45;
    box-shadow: none;
    color: var(--ordering-ink);
    touch-action: auto;
  }
  .empty:enabled { cursor: pointer; }
  .empty .index { background: var(--ordering-paper); }
  .card[aria-pressed="true"], .card.target {
    border-color: var(--ordering-aim);
    background: var(--ordering-soft);
    outline: 2px solid var(--ordering-aim);
  }
  .empty.target {
    border-color: var(--ordering-aim);
    background: var(--ordering-soft);
    outline: 2px solid var(--ordering-aim);
  }
  .card:focus-visible { outline: 2px solid var(--ordering-aim); outline-offset: 2px; }
  .held { opacity: .36; }
  .card.lifted {
    position: fixed;
    inset: 0 auto auto 0;
    z-index: 10;
    min-height: 0;
    border-color: var(--ordering-aim);
    background: var(--ordering-paper);
    box-shadow: 0 8px 18px #44312431, 0 2px 4px #44312422;
    transform: translate3d(var(--card-x), var(--card-y), 0) rotate(-1.25deg);
    pointer-events: none;
    transition: none;
  }

  .correct { border-color: #9eb9a2; background: #e4f0df; color: #23503b; }
  .incorrect { border-color: #d8ad9a; background: #f8e9e0; color: #743824; }
  .correct .index, .incorrect .index { color: inherit; background: #ffffff82; }
  .reveal { display: grid; flex: none; justify-items: end; gap: .125rem; }
  .value { font: 800 .875rem/1.1 var(--ordering-font); white-space: nowrap; }
  .answer-rank { font: 400 .8125rem/1 var(--ordering-hand); }
  .mark { width: .9rem; flex: none; text-align: center; font-size: 1.125rem; line-height: 1; }

  @media (hover: hover) and (pointer: fine) {
    .card:enabled:hover { border-color: var(--ordering-aim); }
  }
  @media (max-width: 42rem) {
    .card { min-height: 2.75rem; gap: .4375rem; font-size: .875rem; }
    .value { font-size: .75rem; }
    .flag { font-size: 1.125rem; }
  }
  @media (max-width: 42rem) and (max-height: 40rem),
    (min-width: 35rem) and (max-height: 32rem) and (orientation: landscape) {
    .card { min-height: 1.875rem; padding: .125rem .5rem; }
    .index { width: 1.25rem; height: 1.25rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .card { transition: none; }
    .card.lifted { transform: translate3d(var(--card-x), var(--card-y), 0); }
    .card:active:enabled:not(:focus-visible) { transform: none; }
  }
</style>
