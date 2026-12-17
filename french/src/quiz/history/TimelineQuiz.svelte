<script lang="ts">
  import { tick } from 'svelte';
  import HomeLink from '../../shared/HomeLink.svelte';
  import '../quiz-button.css';
  import { chooseTimelineEvents, type TimelineEvent } from './timeline';

  interface RankedEvent extends TimelineEvent {
    correctRank: number;
    rank: number | null;
  }

  function createRound(): RankedEvent[] {
    const events = chooseTimelineEvents();
    const chronological = [...events].sort((a, b) => a.year - b.year);
    return events.map(event => ({
      ...event,
      correctRank: chronological.findIndex(candidate => candidate.year === event.year) + 1,
      rank: null,
    }));
  }

  let round = $state.raw(createRound());
  const remaining = $derived(round.filter(event => event.rank === null));
  let score = $state<number | null>(null);
  const complete = $derived(score !== null);
  let selected = $state<number>();
  let message = $state('');
  let drag = $state<{ year: number; x: number; y: number; rank?: number }>();
  let pointer: { id: number; x: number; y: number; year?: number } | undefined;

  function place(year: number, rank: number) {
    if (complete) return;
    const source = round.find(event => event.year === year);
    if (!source || !Number.isInteger(rank) || rank < 1 || rank > round.length) return;
    round = round.map(event => {
      if (event === source) return { ...event, rank };
      if (event.rank === rank) return { ...event, rank: source.rank };
      return event;
    });
    selected = undefined;
    message = `${source.title} placed at position ${rank}.`;
  }

  function submit() {
    cancelDrag();
    score = round.filter(event => event.rank === event.correctRank).length;
  }

  function restart() {
    round = createRound();
    score = null;
    message = 'New round';
  }

  async function activate(event: RankedEvent | undefined, rank: number | null, keyboard = false) {
    if (event && selected === event.year) selected = undefined;
    else if (selected !== undefined && rank !== null) place(selected, rank);
    else if (event) {
      selected = event.year;
      if (keyboard && rank === null) {
        await tick();
        document.querySelector<HTMLButtonElement>('[data-rank].empty')?.focus();
      }
    }
  }

  function startDrag(event: PointerEvent, item?: RankedEvent) {
    if (complete || !event.isPrimary || event.button !== 0 || pointer) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, year: item?.year };
  }

  function targetRank(x: number, y: number) {
    const slot = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-rank]');
    return slot ? Number(slot.dataset.rank) : undefined;
  }

  function moveDrag(event: PointerEvent) {
    if (pointer?.id !== event.pointerId || pointer.year === undefined) return;
    const { clientX: x, clientY: y } = event;
    if (!drag && Math.hypot(x - pointer.x, y - pointer.y) < 6) return;
    selected = undefined;
    drag = { year: pointer.year, x, y, rank: targetRank(x, y) };
  }

  function cancelDrag() {
    pointer = undefined;
    drag = undefined;
    selected = undefined;
  }

  function drop(event: PointerEvent, item: RankedEvent | undefined, rank: number | null) {
    if (pointer?.id !== event.pointerId) return;
    if (drag) {
      const target = targetRank(event.clientX, event.clientY);
      if (target) place(drag.year, target);
    } else {
      // A browser may suppress the synthetic click after a touch. Handle taps
      // here and reserve click for keyboard and assistive technology.
      activate(item, rank);
    }
    pointer = undefined;
    drag = undefined;
  }
</script>

<svelte:window onkeydown={event => { if (event.key === 'Escape') cancelDrag(); }} />

{#snippet block(event: RankedEvent | undefined, rank: number | null)}
  {@const right = complete && event?.correctRank === rank}
  <button
    type="button"
    class="block"
    class:empty={!event}
    class:correct={right}
    class:incorrect={complete && !right}
    class:target={drag && drag.rank === rank}
    class:held={drag && drag.year === event?.year}
    data-rank={rank}
    aria-pressed={event && !complete ? selected === event.year : undefined}
    disabled={complete || (!event && selected === undefined && !drag)}
    onclick={click => { if (click.detail === 0) activate(event, rank, true); }}
    onpointerdown={pointerEvent => startDrag(pointerEvent, event)}
    onpointermove={moveDrag}
    onpointerup={pointerEvent => drop(pointerEvent, event, rank)}
    onpointercancel={cancelDrag}
  >
    {#if rank !== null}
      <span class="rank"><span class="sr-only">Position </span>{rank}</span>
    {:else}
      <svg aria-hidden="true" width="14" height="20" viewBox="0 0 14 20" fill="currentColor">
        {#each [3, 10, 17] as y}
          <circle cx="3" cy={y} r="1.7"/><circle cx="10" cy={y} r="1.7"/>
        {/each}
      </svg>
    {/if}
    {#if event}
      <span class="title">{event.title}</span>
      {#if complete}
        <span class="year">{event.year}</span>
        <span class="mark" aria-hidden="true">{right ? '✓' : '×'}</span>
        <span class="sr-only">{right ? 'Correct position' : `Correct position ${event.correctRank}`}</span>
      {/if}
    {:else}
      <span class="hint">{rank === 1 ? 'Earliest' : rank === 5 ? 'Latest' : ''}</span>
    {/if}
  </button>
{/snippet}

<main>
  <header>
    <a href="/quiz/">← Quizzes</a>
    <HomeLink />
  </header>
  <section>
    <div class="heading">
      <h1>Order by year</h1>
      <strong>{complete ? `${score}/5 correct` : `${round.length - remaining.length}/5 placed`}</strong>
    </div>
    <p>
      {#if complete}
        Round complete. Here’s how you did.
      {:else if remaining.length}
        Drag or tap events into the timeline, earliest first.
      {:else}
        Swap events or submit your answer.
      {/if}
    </p>
    <div class="stack" role="group" aria-label="Timeline positions">
      {#each [1, 2, 3, 4, 5] as rank}
        {@render block(round.find(event => event.rank === rank), rank)}
      {/each}
    </div>
    <div class="divider">
      <h2>{complete ? 'Results' : remaining.length ? 'Events' : 'Your timeline'}</h2>
      <span>Five historical events</span>
    </div>
    <div class="stack">
      {#if remaining.length}
        <div class="stack" role="group" aria-label="Events">
          {#each remaining as event (event.year)}
            {@render block(event, null)}
          {/each}
        </div>
      {/if}
      {#if complete}
        <button type="button" class="quiz-button" onclick={restart}>Play again</button>
      {:else}
        <button type="button" class="quiz-button quiz-submit" disabled={remaining.length > 0} onclick={submit}>
          Reveal the years
        </button>
      {/if}
    </div>
    <span class="sr-only" role="status">
      {complete ? `Round complete. ${score} out of 5 in the correct position.` : message}
    </span>
  </section>
  {#if drag}
    <span class="ghost" style:left={drag.x + 'px'} style:top={drag.y + 'px'} aria-hidden="true">
      {round.find(event => event.year === drag?.year)?.title}
    </span>
  {/if}
</main>

<style>
  :global(body) {
    margin: 0;
    background: #f6f5ef;
    color: #173c33;
    font-family: system-ui, sans-serif;
  }
  main {
    width: min(100% - 1.5rem, 35rem);
    margin: auto;
    padding: clamp(.25rem, 2dvh, 1.5rem) 0 max(.5rem, env(safe-area-inset-bottom));
  }
  header, .heading, .divider {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .5rem;
  }
  header { margin: 0 .25rem 1dvh; }
  header a { color: inherit; font-weight: 600; text-decoration: none; }
  section {
    background: #fffefa;
    border-radius: 1.25rem;
    padding: clamp(.75rem, 2.5dvh, 1.5rem) clamp(.75rem, 4vw, 1.6rem);
    box-shadow: 0 1px 3px #173c3312, 0 16px 40px #173c330d;
  }
  h1 { margin: 0; font: 500 clamp(1.25rem, 6.4vw, 2.2rem)/1.1 Georgia, serif; letter-spacing: -.035em; }
  strong { white-space: nowrap; font-size: clamp(.7rem, 3vw, .875rem); }
  p { margin: .5rem 0 1rem; font-size: clamp(.75rem, 3.25vw, .95rem); color: #536c60; }
  .divider { margin: clamp(.75rem, 2.5dvh, 1.5rem) 0 .65rem; color: #536c60; }
  h2 { margin: 0; font-size: .77rem; text-transform: uppercase; letter-spacing: .1em; }
  .divider span { font-size: .75rem; }
  .stack { display: grid; gap: clamp(.3rem, 1dvh, .65rem); }
  .block {
    display: flex;
    align-items: center;
    gap: clamp(.35rem, 2vw, .8rem);
    min-height: clamp(2.75rem, 9dvh - 1.8rem, 4rem);
    padding: .25rem clamp(.45rem, 2.6vw, 1rem);
    border: 1px solid #cbab74;
    border-radius: .8rem;
    background: #fbeacb;
    box-shadow: 0 2px 0 #cbab74;
    color: #4b3820;
    text-align: left;
    font: 650 clamp(.8125rem, 3.5vw, 1rem)/1.15 system-ui, sans-serif;
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .block svg { flex: none; color: #957346; }
  .title { flex: 1; overflow-wrap: anywhere; }
  .year {
    flex: none;
    padding: .15rem .4rem;
    border-radius: .4rem;
    background: #ffffffa8;
    font: 750 clamp(.7rem, 3vw, .9rem) ui-monospace, monospace;
    font-variant-numeric: tabular-nums;
  }
  .rank, .mark {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.65rem;
    height: 1.65rem;
    border-radius: 50%;
    background: #ffffffa8;
    font-weight: 750;
  }
  .mark { background: transparent; width: 1rem; font-size: 1.3rem; }
  .empty {
    background: #f5f6f1;
    border: 1.5px dashed #aebfb4;
    box-shadow: none;
    color: #536c60;
    cursor: default;
    touch-action: auto;
  }
  .empty .rank { background: #e1e9e0; }
  .hint { font-size: .85em; font-weight: 500; }
  .correct { background: #d2eed6; border-color: #5a9968; color: #14552e; box-shadow: 0 2px 0 #5a9968; }
  .incorrect { background: #ffdcd6; border-color: #c27265; color: #872a23; box-shadow: 0 2px 0 #c27265; }
  .block:disabled { opacity: 1; cursor: default; }
  .empty:enabled { cursor: pointer; }
  .block:focus-visible, .block[aria-pressed=true], .target { outline: 3px solid #27776b; outline-offset: 1px; }
  .held { opacity: .5; }
  .ghost {
    position: fixed;
    translate: -50% calc(-100% - .75rem);
    pointer-events: none;
    background: #185445;
    color: white;
    font-weight: 600;
    padding: .75rem 1.25rem;
    border-radius: .7rem;
    box-shadow: 0 6px 18px #173c3333;
    max-width: min(75vw, 24rem);
  }
  .quiz-button { margin: 0; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @media (max-width: 26rem) {
    .block[data-rank] .year { margin-left: auto; }
    .year { font-size: .68rem; padding-inline: .3rem; }
  }
  @media (max-height: 48rem) {
    main { padding-top: .2rem; }
    header { margin-bottom: .25rem; }
    section { padding-block: .65rem; }
    .stack { gap: .3rem; }
    .divider { margin: .65rem 0 .4rem; }
    p { margin: .25rem 0 .6rem; }
    .block { min-height: clamp(2rem, 9dvh - 1.2rem, 2.9rem); }
  }
  @media (max-height: 39rem) {
    .quiz-button.quiz-submit { min-height: 2.2rem; padding-block: .4rem; font-size: .9rem; }
    .block { padding-block: .1rem; font-size: .8125rem; }
    .rank { width: 1.5rem; height: 1.5rem; }
  }
</style>
