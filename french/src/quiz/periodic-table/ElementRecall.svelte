<script lang="ts">
  import type { Feedback } from '../daily-session';
  import RevisionFlagButton from '../RevisionFlagButton.svelte';
  import { elementLocation, periodicElements, type ElementRecall } from './elements';

  let { recall, counter, flagged, onToggleFlag, response, onResponse, result, nextLabel, onsubmit,
    input = $bindable() }: {
    recall: ElementRecall;
    counter: string;
    flagged: boolean;
    onToggleFlag: () => void;
    response: string;
    onResponse: (value: string) => void;
    result: Feedback | undefined;
    nextLabel: string;
    onsubmit: (event: SubmitEvent) => void;
    input?: HTMLInputElement;
  } = $props();

  const { element, direction } = $derived(recall);
  const naming = $derived(direction === 'symbol-to-name');
  let inputHint = $state<'empty' | 'case'>();

  function check(event: SubmitEvent) {
    const guess = response.trim();
    if (!result && !guess) {
      event.preventDefault();
      inputHint = 'empty';
      input?.focus();
      return;
    }
    if (!result && !naming && guess !== element.symbol && guess.toLowerCase() === element.symbol.toLowerCase()) {
      event.preventDefault();
      inputHint = 'case';
      input?.focus({ preventScroll: true });
      input?.select();
      return;
    }
    onsubmit(event);
  }
</script>

<section class="element-recall" aria-labelledby="prompt">
  <div class="question-meta">
    <p>{counter}</p>
    <RevisionFlagButton {flagged} onclick={onToggleFlag} />
  </div>

  <div class="hero">
    <div class="prompt-copy">
      <p>{naming ? 'Name this element' : 'Write its symbol'}</p>
      <h1 id="prompt" tabindex="-1">{naming ? element.symbol : element.name}</h1>
    </div>
    <div id="element-location" class="periodic-table" role="img"
      aria-label={`Unlabelled periodic table highlighting ${elementLocation(element)}`}>
      {#each periodicElements as cell (cell.atomicNumber)}
        <span class:highlighted={cell.atomicNumber === element.atomicNumber} style:grid-row={cell.row} style:grid-column={cell.column}></span>
      {/each}
      <span class="series-link" style:grid-row="6" style:grid-column="3"></span>
      <span class="series-link" style:grid-row="7" style:grid-column="3"></span>
    </div>
  </div>

  <form onsubmit={check}>
    <label for="answer">{naming ? 'Element name' : 'Chemical symbol'}</label>
    <div class="answer-row">
      <input id="answer" bind:this={input} value={response}
        oninput={event => { inputHint = undefined; onResponse(event.currentTarget.value); }}
        readonly={Boolean(result)}
        aria-describedby="prompt element-location feedback" aria-invalid={Boolean(inputHint) || result === 'incorrect'}
        autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
      <button class="quiz-button quiz-submit" type="submit">{result ? nextLabel : 'Check answer'}</button>
    </div>
    <p id="feedback" role="status" class:incorrect={Boolean(inputHint) || result === 'incorrect'}>
      {#if inputHint === 'empty'}
        Enter an answer to check it.
      {:else if inputHint === 'case'}
        You have the right letters. Capitalise the first letter{element.symbol.length > 1 ? ' and use lowercase for the second' : ''}.
      {:else if result}
        {result === 'correct' ? 'Correct.' : result === 'incorrect' ? 'Not quite.' : 'Answer:'}
        <strong>{element.name} · {element.symbol}</strong>
      {/if}
    </p>
  </form>
</section>

<style>
  .element-recall {
    display: flex;
    flex-direction: column;
    gap: clamp(.9rem, 3vw, 1.55rem);
    padding: clamp(1rem, 4vw, 2.3rem);
    border: 1px solid #d5dfd4;
    border-radius: 1.35rem;
    background: #fffefa;
    box-shadow: 0 1px 3px #173c3312, 0 16px 40px #173c330d;
  }
  .question-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: .5rem;
  }
  .question-meta p {
    margin: 0;
    color: #536c60;
    font-size: .85rem;
    font-weight: 650;
  }
  .hero {
    position: relative;
    isolation: isolate;
    flex: 1;
    display: grid;
    align-items: center;
    min-height: clamp(12.5rem, 36vw, 18rem);
    padding: clamp(1.15rem, 4vw, 2.25rem);
    overflow: hidden;
    border: 1px solid #e0e9dd;
    border-radius: 1rem;
    background: #edf3e9;
  }
  .prompt-copy { max-width: 65%; }
  .prompt-copy p {
    margin: 0 0 .45rem;
    color: #476354;
    font-size: .92rem;
    font-weight: 600;
  }
  h1 {
    margin: 0;
    font: 600 clamp(2rem, 5.7vw, 3.65rem)/1.05 Georgia, serif;
    letter-spacing: -.045em;
    overflow-wrap: anywhere;
  }
  .periodic-table {
    position: absolute;
    inset: 50% clamp(1rem, 3vw, 1.9rem) auto auto;
    z-index: -1;
    display: grid;
    grid-template: repeat(7, minmax(0, 1fr)) .42fr repeat(2, minmax(0, 1fr)) / repeat(18, minmax(0, 1fr));
    gap: clamp(1px, .35vw, 4px);
    width: min(59%, 19rem);
    aspect-ratio: 2;
    transform: translateY(-50%);
  }
  .periodic-table span {
    border-radius: 16%;
    background: #c6d8c7;
  }
  .periodic-table .series-link { background: #dbe5d7; }
  .periodic-table .highlighted {
    z-index: 1;
    outline: 1px solid #235944;
    outline-offset: 1px;
    background: #235944;
  }
  label {
    display: block;
    margin-bottom: .5rem;
    font-size: .9rem;
    font-weight: 650;
  }
  .answer-row {
    display: flex;
    align-items: stretch;
    flex-wrap: wrap;
    gap: .6rem;
  }
  input {
    box-sizing: border-box;
    flex: 1 1 7rem;
    min-width: 0;
    min-height: 2.75rem;
    padding: .75rem .8rem;
    border: 1px solid #869c92;
    border-radius: .7rem;
    color: inherit;
    background: #fffefa;
    font: inherit;
    font-size: 1rem;
  }
  input:read-only { background: #edf3e9; }
  input[aria-invalid='true'] { border-color: #a24225; }
  :is(input, h1):focus-visible { outline: 2px solid #27776b; outline-offset: 2px; }
  .answer-row button { width: auto; min-width: 8.5rem; margin: 0; padding-inline: .8rem; }
  #feedback {
    min-height: 2.8em;
    margin: .7rem 0 0;
    color: #345c4a;
    font-size: .92rem;
    line-height: 1.4;
  }
  #feedback.incorrect { color: #923f24; }
  @media (max-width: 34rem) {
    .hero {
      grid-template-rows: auto 1fr;
      align-content: start;
      min-height: clamp(13rem, 39svh, 20rem);
    }
    .prompt-copy { max-width: 100%; align-self: start; }
    .periodic-table {
      position: relative;
      inset: auto;
      align-self: center;
      justify-self: end;
      width: min(91%, 17rem);
      transform: none;
    }
  }
  @container (height < 34rem) {
    .element-recall { gap: .7rem; }
    .hero { min-height: 8rem; max-height: 10rem; padding-block: .75rem; grid-template-rows: auto; }
    .prompt-copy { max-width: 63%; align-self: center; }
    .periodic-table { position: absolute; inset: 50% .7rem auto auto; width: min(53%, 11rem); transform: translateY(-50%); }
    h1 { font-size: clamp(1.45rem, 5.7vw, 2.25rem); }
    #feedback { margin-top: .45rem; }
  }
</style>
