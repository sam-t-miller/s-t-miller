<script lang="ts">
  import { tick } from 'svelte';
  import { presidentialTerms, type PresidentialTermRange } from './president-questions';

  let {
    selection = $bindable(),
    revealedRange,
  }: {
    selection: PresidentialTermRange | undefined;
    revealedRange?: PresidentialTermRange;
  } = $props();

  const boundaries = [1789, 1800, 1825, 1850, 1875, 1900, 1925, 1950, 1975, 2000];
  const periods = boundaries.map((start, index) => {
    const nextStart = boundaries[index + 1];
    const end = nextStart ? nextStart - 1 : undefined;
    const terms = presidentialTerms.filter(term =>
      term.startYear <= (end ?? Infinity) && (term.endYear ?? Infinity) >= start,
    );
    return { start, end, terms };
  });

  function periodLabel({ start, end }: (typeof periods)[number]) {
    return `${start}–${end ?? 'present'}`;
  }

  const headingId = $props.id();
  let period = $state<(typeof periods)[number]>();
  let firstPick = $state<number>();
  let heading = $state<HTMLHeadingElement>();
  const first = $derived(selection?.[0] ?? firstPick);
  const last = $derived(selection?.[1]);
  const correctTerms = $derived(revealedRange && presidentialTerms.slice(revealedRange[0], revealedRange[1] + 1));

  async function changePeriod(next?: (typeof periods)[number]) {
    period = next;
    await tick();
    heading?.focus();
  }

  function pick(term: number) {
    if (first === undefined || selection) {
      firstPick = term;
      selection = undefined;
      return;
    }
    selection = [Math.min(first, term), Math.max(first, term)];
  }

  function clear() {
    firstPick = undefined;
    selection = undefined;
    heading?.focus();
  }
</script>

<section class="picker" aria-labelledby={headingId}>
  {#if correctTerms}
    <h2 id={headingId}>Correct terms</h2>
    <ul class="term-grid correct" aria-label="Correct terms">
      {#each correctTerms as term (term.index)}
        <li>{term.label}</li>
      {/each}
    </ul>
  {:else if period}
    <header>
      <h2 id={headingId} bind:this={heading} tabindex="-1">{periodLabel(period)}</h2>
      <button class="text-button" type="button" onclick={() => changePeriod()}>← All periods</button>
    </header>
    <p class="instructions" aria-live="polite">
      {#if selection}
        Range selected. Pick another block to start a new range.
      {:else if first !== undefined}
        Pick the last term. For one term, pick the same block again.
      {:else}
        Pick the first term, then the last.
      {/if}
    </p>
    <div class="term-grid" role="group" aria-label="Presidential terms">
      {#each period.terms as term (term.index)}
        {@const selected = first !== undefined && term.index >= first && term.index <= (last ?? first)}
        <button
          type="button"
          class:selected
          aria-pressed={selected}
          onclick={() => pick(term.index)}
        >
          {term.label}
        </button>
      {/each}
    </div>
  {:else}
    <h2 id={headingId} bind:this={heading} tabindex="-1">Choose a period</h2>
    <div class="period-grid" role="group" aria-label="Periods">
      {#each periods as item (item.start)}
        <button type="button" onclick={() => changePeriod(item)}>
          {periodLabel(item)} <span aria-hidden="true">›</span>
        </button>
      {/each}
    </div>
  {/if}

  {#if first !== undefined}
    <div class="pins">
      <div class="pin-dates" aria-live="polite">
        <span><small>{revealedRange ? 'Your first term' : 'First term'}</small>{presidentialTerms[first].label}</span>
        {#if last !== undefined}
          <span><small>{revealedRange ? 'Your last term' : 'Last term'}</small>{presidentialTerms[last].label}</span>
        {/if}
      </div>
      {#if !revealedRange}
        <button class="text-button" type="button" onclick={clear}>Clear</button>
      {/if}
    </div>
  {/if}
</section>

<style>
  .picker {
    margin-top: .8rem;
    padding: .8rem;
    border: 1px solid #c6d1cd;
    border-top: 3px solid #335c70;
    border-radius: .65rem;
    background: #f5f5ed;
    color: #183b4b;
  }
  header { display: flex; align-items: center; justify-content: space-between; gap: .35rem; }
  h2 { margin: 0 0 .55rem; font: 600 1.22rem/1.15 Georgia, serif; }
  header h2 { margin: 0; font-variant-numeric: lining-nums tabular-nums; }
  h2:focus { outline: none; }
  .instructions { margin: .4rem 0 .6rem; color: #3d575d; font-size: .82rem; line-height: 1.35; }
  .period-grid, .term-grid { display: grid; gap: .35rem; }
  .period-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.4rem), 1fr)); }
  .term-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 6rem), 1fr)); }
  .period-grid button, .term-grid button, .correct li {
    box-sizing: border-box;
    min-width: 0;
    min-height: 2.75rem;
    padding: .4rem .48rem;
    border: 1px solid #8da3ad;
    border-radius: .35rem;
    background: #fefdf8;
    color: inherit;
    font: 600 .86rem/1.2 system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
  }
  button { cursor: pointer; }
  .period-grid button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .2rem;
    border-color: #acbec5;
    background: #e7eff1;
    font: 600 .95rem/1.2 Georgia, serif;
    font-variant-numeric: lining-nums tabular-nums;
    text-align: left;
  }
  .period-grid button span { font-size: 1.2rem; line-height: .8; }
  .period-grid button:hover { background: #d5e4e9; border-color: #335c70; }
  .term-grid button:hover { background: #e7eef0; border-color: #335c70; }
  .term-grid button {
    border-left: 3px solid #8da3ad;
    text-align: left;
  }
  .term-grid button.selected, .term-grid button.selected:hover {
    border-color: #335c70;
    background: #dceaf0;
    box-shadow: inset 0 0 0 1px #335c70;
  }
  ul.correct { margin: 0; padding: 0; list-style: none; }
  .correct li {
    display: grid;
    place-items: center;
    border-color: #286352;
    background: #e2efe7;
    color: #174e3e;
  }
  .pins {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: .45rem;
    margin-top: .65rem;
    padding-top: .52rem;
    border-top: 1px solid #c6d1cd;
  }
  .pin-dates { display: flex; flex-wrap: wrap; gap: .35rem .9rem; }
  .pin-dates span { padding-left: .4rem; border-left: 2px solid #a04b32; font-size: .85rem; font-weight: 650; }
  .pin-dates small { display: block; font-size: .7rem; font-weight: 600; }
  .text-button {
    min-height: 2rem;
    padding: .25rem .35rem;
    border: 0;
    background: transparent;
    color: #244f62;
    font: 650 .8rem system-ui, sans-serif;
    white-space: nowrap;
  }
  .text-button:hover { text-decoration: underline; }
  button:focus-visible { outline: 2px solid #173c33; outline-offset: 1px; }
</style>
