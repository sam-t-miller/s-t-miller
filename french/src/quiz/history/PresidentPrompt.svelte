<script lang="ts">
  import type { Question } from '../questions';
  import whiteHouse from '../patches/presidents.svg';

  let { question }: { question: Question } = $props();
</script>

<div id="prompt">
  {#if question.presidentMode === 'name'}
    <img src={whiteHouse} alt="" />
    <h1>Who was the US president?</h1>
    <p class="dates">{question.clues[0].text}</p>
    <p>Use the full name for shared surnames. Include W or HW for Bush.</p>
  {:else}
    <h1>{question.clues[0].text}</h1>
    <ul>
      {#each question.clues.slice(1) as clue (clue.id)}
        <li>{clue.text}</li>
      {/each}
    </ul>
    <p>Which years was this president in office?
      {#if question.answer.accepted[0].endsWith('present')}Use “present” as the end year.{/if}</p>
  {/if}
</div>

<style>
  #prompt { margin: .8rem 0 1rem; line-height: 1.4; }
  img { display: block; width: 6rem; margin: auto; }
  h1 { margin: 0; font: 500 clamp(1.65rem, 6vw, 2.3rem)/1.1 Georgia, serif; letter-spacing: -.03em; text-wrap: balance; }
  p { margin: 0; font-size: .92rem; }
  .dates { margin: 1rem 0; font: 600 clamp(1rem, 4vw, 1.35rem)/1.4 system-ui, sans-serif; color: #385971; }
  ul { margin: 1rem 0; padding: 0 0 0 1.2rem; }
  li + li { margin-top: .45rem; }
  li::marker { color: #ad583b; }
  @media (max-height: 600px) {
    img { display: none; }
    #prompt { font-size: .9rem; margin-block: .5rem; }
    ul, .dates { margin-block: .6rem; }
  }
</style>
