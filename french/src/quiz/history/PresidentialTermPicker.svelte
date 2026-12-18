<script lang="ts">
  import { tick } from 'svelte';
  import { presidentialTerms, type PresidentialTermRange } from './president-questions';
  import whiteHouseInk from './white-house-ink.png';

  let {
    selection = $bindable(),
    revealedRange,
  }: {
    selection: PresidentialTermRange | undefined;
    revealedRange?: PresidentialTermRange;
  } = $props();

  const termsPerPage = 6;
  const lastPage = Math.ceil(presidentialTerms.length / termsPerPage) - 1;
  const headingId = $props.id();
  let page = $state(0);
  let first = $state<number>();
  let heading = $state<HTMLHeadingElement>();
  const pageStart = $derived(page * termsPerPage);
  const pageEnd = $derived(Math.min(pageStart + termsPerPage, presidentialTerms.length));
  const years = $derived(`${presidentialTerms[pageStart].startYear}–${presidentialTerms[pageEnd - 1].endYear ?? 'present'}`);
  const choices = $derived(first === undefined
    ? presidentialTerms.slice(pageStart, pageEnd)
    : presidentialTerms.slice(first, first + termsPerPage),
  );
  const correctTerms = $derived(revealedRange && presidentialTerms.slice(revealedRange[0], revealedRange[1] + 1));

  async function pick(term: number) {
    if (first !== undefined) {
      selection = [first, term];
      return;
    }
    first = term;
    await tick();
    heading?.focus();
  }

  async function changeFirst() {
    first = undefined;
    selection = undefined;
    await tick();
    heading?.focus();
  }
</script>

<section class="ballot" aria-labelledby={headingId}>
  <header>
    <h2 id={headingId} bind:this={heading} tabindex="-1">
      {correctTerms ? 'Correct terms' : first === undefined ? 'First term' : 'Last term'}
    </h2>
    <img class="ink" src={whiteHouseInk} alt="" width="76" height="38" />
  </header>

  {#if correctTerms}
    <ul class="tickets correct" aria-label="Correct terms">
      {#each correctTerms as term (term.index)}
        <li>{term.label}</li>
      {/each}
    </ul>
    {#if selection && (selection[0] !== revealedRange?.[0] || selection[1] !== revealedRange?.[1])}
      <p class="choice-summary">Your picks: {presidentialTerms[selection[0]].label}
        {#if selection[0] !== selection[1]} and {presidentialTerms[selection[1]].label}{/if}
      </p>
    {/if}
  {:else}
    {#if first === undefined}
      <div class="browse">
        <button class="page-button" type="button" aria-label="Earlier years" disabled={page === 0} onclick={() => page--}>←</button>
        <div class="year-window">
          <span>{years}</span>
          <input type="range" min="0" max={lastPage} step="1" bind:value={page} aria-label="Browse years" aria-valuetext={years} />
        </div>
        <button class="page-button" type="button" aria-label="Later years" disabled={page === lastPage} onclick={() => page++}>→</button>
      </div>
    {:else}
      <div class="first-choice">
        <p><span aria-hidden="true">★</span> First term <strong>{presidentialTerms[first].label}</strong></p>
        <button class="change-button" type="button" onclick={changeFirst}>Change</button>
      </div>
    {/if}
    <div class="tickets" role="group" aria-label={first === undefined ? 'First term options' : 'Last term options'}>
      {#each choices as term (term.index)}
        {@const selected = selection?.[1] === term.index}
        {@const sameTerm = first === term.index}
        <button
          type="button"
          class:selected
          aria-pressed={selected}
          onclick={() => pick(term.index)}
        >
          <span>{term.label}</span>
          {#if sameTerm}<small>Same term</small>{/if}
        </button>
      {/each}
    </div>
  {/if}
</section>

<style>
  .ballot {
    --ink: #202e48;
    --paper: #fff9e9;
    --line: #95816e;
    --stamp: #933e33;
    padding: .6rem .65rem .7rem;
    border: 1.5px solid var(--ink);
    border-radius: 7px 2px 8px 3px / 3px 8px 3px 7px;
    background: radial-gradient(ellipse at top left, #fffcf4 23%, #f7ebd2);
    box-shadow: 2px 3px 0 #202e4828;
    color: var(--ink);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 2rem;
    gap: .35rem;
    padding-bottom: .28rem;
    border-bottom: 3px double var(--stamp);
  }
  h2 { margin: 0; font: 600 clamp(1.15rem, 5vw, 1.5rem)/1.05 Georgia, serif; }
  h2:focus { outline: none; }
  .ink {
    display: block;
    width: clamp(3.6rem, 17vw, 4.75rem);
    height: auto;
    flex: none;
    rotate: -5deg;
  }
  .browse, .first-choice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .45rem;
    margin: .35rem 0 .45rem;
  }
  .year-window {
    flex: 1;
    min-width: 0;
    display: grid;
    justify-items: center;
    color: var(--ink);
    font: 700 .85rem/1 Georgia, serif;
    font-variant-numeric: lining-nums tabular-nums;
  }
  input[type='range'] {
    display: block;
    width: 100%;
    min-width: 0;
    height: 1.4rem;
    margin: 0;
    appearance: none;
    background: transparent;
    cursor: ew-resize;
  }
  input::-webkit-slider-runnable-track {
    height: .32rem;
    border-radius: 45% 42% 47% 36% / 55% 46% 49% 51%;
    background: var(--ink);
  }
  input::-moz-range-track {
    height: .32rem;
    border-radius: 45% 42% 47% 36% / 55% 46% 49% 51%;
    background: var(--ink);
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: 1.05rem;
    height: 1.05rem;
    margin-top: -.365rem;
    border: 1px solid var(--stamp);
    border-radius: 45% 52% 44% 48%;
    background: var(--stamp);
    box-shadow: inset 0 0 0 2px #fff3d7;
  }
  input::-moz-range-thumb {
    box-sizing: border-box;
    width: 1.05rem;
    height: 1.05rem;
    border: 1px solid var(--stamp);
    border-radius: 45% 52% 44% 48%;
    background: var(--stamp);
    box-shadow: inset 0 0 0 2px #fff3d7;
  }
  .page-button, .change-button {
    display: grid;
    place-items: center;
    min-width: 2.25rem;
    min-height: 2.25rem;
    padding: .15rem .4rem;
    border: 1px solid var(--line);
    border-radius: 45% 52% 40% 50% / 53% 43% 48% 42%;
    background: var(--paper);
    color: var(--ink);
    font: 600 1.05rem/1 Georgia, serif;
    cursor: pointer;
  }
  .page-button:disabled { opacity: .46; cursor: default; }
  .change-button { font: 700 .75rem system-ui, sans-serif; }
  .first-choice p, .choice-summary { margin: 0; font: 500 .83rem/1.3 system-ui, sans-serif; }
  .first-choice p span { color: var(--stamp); }
  .choice-summary { margin-top: .55rem; }
  .tickets {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: .35rem .45rem;
  }
  .tickets button, .correct li {
    display: grid;
    align-content: center;
    justify-items: center;
    min-width: 0;
    min-height: 2.75rem;
    box-sizing: border-box;
    padding: .16rem .21rem;
    border: 1px solid var(--line);
    border-radius: 4px 9px 3px 7px / 7px 4px 8px 3px;
    background: var(--paper);
    box-shadow: 1px 2px 0 #7d624b40;
    color: var(--ink);
    font: 700 clamp(.86rem, 4vw, 1.07rem)/1.05 Georgia, serif;
    font-variant-numeric: lining-nums tabular-nums;
    text-align: center;
    cursor: pointer;
  }
  .tickets button:nth-child(even) { border-radius: 8px 3px 9px 4px / 4px 7px 3px 8px; }
  .tickets button:hover, .page-button:enabled:hover, .change-button:hover { background: #f6e5ba; }
  .tickets button.selected, .tickets button.selected:hover {
    border-color: var(--stamp);
    outline: 1px solid var(--stamp);
    outline-offset: -3px;
    background: #f3ddd0;
    color: #6d2a20;
  }
  .tickets small {
    margin-top: .17rem;
    color: #6d2a20;
    font: 650 .63rem/1 system-ui, sans-serif;
  }
  ul.correct { margin: .55rem 0 0; padding: 0; list-style: none; }
  .correct li { border-color: #35634f; background: #e8f0e3; color: #244d3c; cursor: default; }
  button:focus-visible, input:focus-visible { outline: 2px solid #234f70; outline-offset: 2px; }
  .tickets button.selected:focus-visible { box-shadow: 0 0 0 2px #234f70; }
  @media (min-width: 32rem) {
    .tickets { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
</style>
