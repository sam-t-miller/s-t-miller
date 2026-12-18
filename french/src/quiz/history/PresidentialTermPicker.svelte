<script lang="ts">
  import { presidentialTermCount, type PresidentialTermRange } from './president-questions';

  let {
    selection = $bindable(),
    revealedRange,
  }: {
    selection: PresidentialTermRange | undefined;
    revealedRange?: PresidentialTermRange;
  } = $props();

  const terms = Array.from({ length: presidentialTermCount }, (_, index) => index);
  const id = $props.id();
  let firstPick = $state<number>();
  let focusedTerm = $state(0);
  let grid: HTMLDivElement;

  function pick(term: number) {
    if (firstPick === undefined || selection) {
      firstPick = term;
      selection = undefined;
      return;
    }
    selection = [Math.min(firstPick, term), Math.max(firstPick, term)];
  }

  function navigate(event: KeyboardEvent, term: number) {
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const destinations: Record<string, number> = {
      ArrowLeft: term - 1, ArrowRight: term + 1,
      ArrowUp: term - columns, ArrowDown: term + columns,
      Home: 0, End: terms.length - 1,
    };
    const destination = destinations[event.key];
    if (typeof destination !== 'number') return;
    event.preventDefault();
    const target = Math.max(0, Math.min(terms.length - 1, destination));
    grid.querySelectorAll('button')[target]?.focus();
  }
</script>

<div class="picker">
  <p id={id} class="instructions">Pick the first and last blocks. For one term, pick the same block twice.</p>
  <div class="timeline-direction">Earliest to latest, row by row</div>
  <div class="terms" bind:this={grid} role="group" aria-label="Presidential terms" aria-describedby={id}>
    {#each terms as term (term)}
      {@const [first, last] = selection ?? [firstPick, undefined]}
      {@const selected = first !== undefined && term >= first && term <= (last ?? first)}
      {@const correct = revealedRange && term >= revealedRange[0] && term <= revealedRange[1]}
      <button
        type="button"
        class:selected
        class:correct
        class:revealed={revealedRange}
        disabled={Boolean(revealedRange)}
        tabindex={focusedTerm === term ? 0 : -1}
        aria-label="Term {term + 1}{correct ? ', part of the correct answer' : ''}"
        aria-pressed={selected}
        onfocus={() => focusedTerm = term}
        onclick={() => pick(term)}
        onkeydown={event => navigate(event, term)}
      >
        <span aria-hidden="true">{term === first && term === last ? '1–2' : term === first ? '1' : term === last ? '2' : ''}</span>
      </button>
    {/each}
  </div>
  <p class="selection-status" aria-live="polite">
    {#if revealedRange}
      <span class="answer-key" aria-hidden="true"></span> Correct terms
      {#if selection}
        <span class="guess-key" aria-hidden="true"></span> Your selection
      {/if}
    {:else if selection}
      {selection[1] - selection[0] + 1} {selection[0] === selection[1] ? 'term' : 'terms'} selected. Pick a block to start over.
    {:else if firstPick !== undefined}
      First block picked. Pick the last block.
    {/if}
  </p>
</div>

<style>
  .picker { margin-top: .75rem; }
  .timeline-direction {
    display: flex;
    align-items: center;
    gap: .5rem;
    margin-bottom: .4rem;
    color: #4b625b;
    font-size: .78rem;
    font-weight: 650;
  }
  .timeline-direction::after {
    content: '';
    flex: 1;
    border-top: 1px solid #a6b8b0;
  }
  .terms {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(1.75rem, 1fr));
    gap: .25rem;
  }
  button {
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 1.75rem;
    padding: 0;
    border: 1px solid #a6b8b0;
    border-radius: .3rem;
    background: #e9efeb;
    color: #173c33;
    font: 750 .7rem/1 system-ui, sans-serif;
    cursor: pointer;
    touch-action: manipulation;
  }
  button:enabled:hover { border-color: #316f60; background: #dbe9e1; }
  button.selected, button.selected:hover { border-color: #316f60; background: #b6d9cb; }
  button:focus-visible { z-index: 1; outline: 2px solid #173c33; outline-offset: 1px; }
  button.revealed { opacity: 1; cursor: default; }
  button.revealed.selected { border: 2px dashed #385971; background: #fffefa; }
  button.revealed.correct, .answer-key { background: #1e6050; color: white; }
  button.revealed.correct.selected { border-color: white; }
  .instructions, .selection-status {
    margin: 0 0 .4rem;
    color: #354f46;
    font-size: .82rem;
    line-height: 1.35;
  }
  .selection-status { margin: .55rem 0 0; }
  .selection-status:empty { margin: 0; }
  .answer-key, .guess-key {
    display: inline-block;
    width: .75rem;
    height: .75rem;
    box-sizing: border-box;
    border-radius: .15rem;
    vertical-align: -.06rem;
  }
  .guess-key { margin-left: .6rem; border: 2px dashed #385971; }
</style>
