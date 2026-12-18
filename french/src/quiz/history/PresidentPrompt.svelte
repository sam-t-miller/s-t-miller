<script lang="ts">
  import type { Question } from '../questions';
  import whiteHouse from '../patches/presidents.svg';

  let { question }: { question: Question } = $props();
</script>

<div id="prompt" tabindex="-1">
  {#if question.presidentMode === 'name'}
    <img src={whiteHouse} alt="" />
    <h1>Who was the US president?</h1>
    <p class="dates">{question.clues[0].text}</p>
    <p>Use the full name for shared surnames. Include W or HW for Bush.</p>
  {:else}
    <h1 class="president-name">{question.clues[0].text}</h1>
    <ul aria-label="Clues">
      {#each question.clues.slice(1) as clue (clue.id)}
        <li>{clue.text}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  #prompt { margin: .8rem 0 1rem; line-height: 1.4; }
  img { display: block; width: 6rem; margin: auto; }
  h1 { margin: 0; font: 500 clamp(1.65rem, 6vw, 2.3rem)/1.1 Georgia, serif; letter-spacing: -.03em; text-wrap: balance; }
  p { margin: 0; font-size: .92rem; }
  .dates { margin: 1rem 0; font: 600 clamp(1rem, 4vw, 1.35rem)/1.4 system-ui, sans-serif; color: #385971; }
  .president-name { text-wrap: pretty; }
  ul { margin: .5rem 0 0; padding-inline-start: 1.1rem; font-size: .875rem; line-height: 1.28; }
  li + li { margin-top: .2rem; }
  li::marker { color: #ad583b; }
  @media (max-height: 600px) {
    img { display: none; }
    #prompt { font-size: .9rem; margin-block: .5rem; }
    .president-name { font-size: clamp(1.32rem, 5vw, 1.75rem); }
    ul { margin-top: .3rem; font-size: .8rem; line-height: 1.2; }
    li + li { margin-top: .12rem; }
    .dates { margin-block: .6rem; }
  }
</style>
