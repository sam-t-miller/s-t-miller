<script lang="ts">
  import type { Question } from '../questions';
  import whiteHouse from '../patches/presidents.svg';

  let { question }: { question: Question } = $props();
  const cluesId = $props.id();
</script>

<div id="prompt" tabindex="-1">
  {#if question.presidentMode === 'name'}
    <img src={whiteHouse} alt="" />
    <h1>Who was the US president?</h1>
    <p class="dates">{question.clues[0].text}</p>
    <p>Use the full name for shared surnames. Include W or HW for Bush.</p>
  {:else}
    <div class="name-row">
      <h1>{question.clues[0].text}</h1>
      <button class="clue-button" type="button" popovertarget={cluesId}>Clues</button>
    </div>
    <div id={cluesId} class="clue-sheet" role="dialog" aria-labelledby={`${cluesId}-heading`} popover="auto">
      <h2 id={`${cluesId}-heading`}>Clues</h2>
      <ul>
        {#each question.clues.slice(1) as clue (clue.id)}
          <li>{clue.text}</li>
        {/each}
      </ul>
      <button class="clue-button" type="button" popovertarget={cluesId} popovertargetaction="hide">Close</button>
    </div>
  {/if}
</div>

<style>
  #prompt { margin: .8rem 0 1rem; line-height: 1.4; }
  img { display: block; width: 6rem; margin: auto; }
  h1 { margin: 0; font: 500 clamp(1.65rem, 6vw, 2.3rem)/1.1 Georgia, serif; letter-spacing: -.03em; text-wrap: balance; }
  p { margin: 0; font-size: .92rem; }
  .dates { margin: 1rem 0; font: 600 clamp(1rem, 4vw, 1.35rem)/1.4 system-ui, sans-serif; color: #385971; }
  .name-row { display: flex; align-items: center; justify-content: space-between; gap: .55rem; }
  .name-row h1 { text-wrap: pretty; }
  .clue-button {
    min-height: 2.35rem;
    padding: .25rem .65rem;
    border: 1px solid #8a7461;
    border-radius: 5px 9px 4px 7px / 7px 4px 8px 3px;
    background: #fff9e9;
    color: #202e48;
    font: 700 .8rem/1 system-ui, sans-serif;
    cursor: pointer;
  }
  .clue-button:hover { background: #f6e5ba; }
  .clue-button:focus-visible { outline: 2px solid #234f70; outline-offset: 2px; }
  .clue-sheet {
    box-sizing: border-box;
    width: min(25rem, 100% - 2rem);
    padding: 1.1rem;
    border: 1.5px solid #202e48;
    border-radius: 8px 3px 9px 4px;
    background: #fff9e9;
    color: #202e48;
    box-shadow: 4px 6px 0 #202e4840;
  }
  .clue-sheet::backdrop { background: #202e482e; }
  .clue-sheet h2 { margin: 0; font: 600 1.4rem/1.1 Georgia, serif; }
  ul { margin: .65rem 0 .9rem; padding: 0 0 0 1.2rem; }
  li + li { margin-top: .45rem; }
  li::marker { color: #ad583b; }
  @media (max-height: 600px) {
    img { display: none; }
    #prompt { font-size: .9rem; margin-block: .5rem; }
    .name-row h1 { font-size: clamp(1.32rem, 5vw, 1.75rem); }
    ul, .dates { margin-block: .6rem; }
  }
</style>
