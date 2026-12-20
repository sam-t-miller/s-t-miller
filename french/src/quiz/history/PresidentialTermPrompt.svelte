<script lang="ts">
  import RevisionFlagButton from '../RevisionFlagButton.svelte';
  import HomeLink from '../../shared/HomeLink.svelte';
  import type { Question } from '../questions';

  let { question, counter, flagged = false, onToggleFlag }: {
    question: Question;
    counter: string;
    flagged?: boolean;
    onToggleFlag?: () => void;
  } = $props();
  const [president, term] = $derived(question.clues[0].text.split(' · '));
</script>

<div class="term-prompt">
  <header>
    <a href="/quiz/" aria-label="History quiz home">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M14 5 7 12l7 7" />
      </svg>
      Presidents
    </a>
    <span>{counter}</span>
    {#if onToggleFlag}<RevisionFlagButton {flagged} onclick={onToggleFlag} />{/if}
    <HomeLink />
  </header>
  <div id="prompt" tabindex="-1">
    <div class="engraving" aria-hidden="true"><span></span></div>
    <h1 aria-label={question.clues[0].text}>
      {president}
      <span>{term}</span>
    </h1>
    <ul aria-label="Clues">
      {#each question.clues.slice(1) as clue (clue.id)}
        <li>{clue.text}</li>
      {/each}
    </ul>
  </div>
</div>

<style>
  :global(body:has(.term-prompt)) {
    background: repeating-linear-gradient(113deg, #7c563305 0 1px, transparent 1px 5px), #faf0d9;
  }
  .term-prompt {
    --accent: #8f312a;
    display: flex;
    flex-direction: column;
    height: 100%;
    box-sizing: border-box;
    overflow-y: auto;
    overscroll-behavior: contain;
    color: #202e48;
    font-family: Georgia, serif;
  }
  header, #prompt {
    max-width: 32rem;
    box-sizing: border-box;
    width: 100%;
    margin-inline: auto;
    padding-inline: clamp(.9rem, 4.6vw, 1.5rem);
  }
  header {
    display: flex;
    align-items: center;
    flex: none;
    gap: .75rem;
    padding-block: .5rem .25rem;
  }
  header span {
    margin-left: auto;
    font-size: .9rem;
    font-style: italic;
    font-variant-numeric: lining-nums tabular-nums;
  }
  header :global(a) {
    color: inherit;
    transition: transform 140ms cubic-bezier(.23,1,.32,1);
  }
  header a {
    display: flex;
    align-items: center;
    gap: .25rem;
    min-height: 44px;
    margin-left: -.45rem;
    font-weight: bold;
    text-decoration: none;
  }
  header svg { width: 1.1rem; }
  header :global(a:last-child) {
    border: 1px solid #92775a;
    border-radius: 48% 51% 49% 52%;
  }
  header :global(a:active) { transform: scale(.97); }
  @media (hover: hover) and (pointer: fine) {
    header :global(a:hover) { color: var(--accent); }
  }
  @media (prefers-reduced-motion: reduce) {
    header :global(a:active) { transform: none; }
  }
  #prompt {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: auto;
    outline: none;
  }
  #prompt:focus-visible h1 { outline: 2px solid currentColor; outline-offset: 3px; }
  /* Give the clues priority when space above the wheel is tight. */
  .engraving { flex: 1 1 3rem; min-height: 0; max-height: 4.5rem; overflow: hidden; }
  .engraving, h1 span {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent);
    gap: .9rem;
  }
  .engraving span {
    color: #202e48;
    height: min(100%, 3.6rem);
    width: 7.2rem;
    background: currentColor;
    mask: url('./white-house-ink.png') center / contain no-repeat;
  }
  .engraving::before, .engraving::after {
    content: '★  ★  ★';
    white-space: pre;
    font-size: .72rem;
    letter-spacing: .12em;
  }
  h1 {
    flex: none;
    margin: .45rem 0 1rem;
    text-align: center;
    font-size: clamp(1.55rem, 7vw, 2.25rem);
    line-height: 1.1;
    letter-spacing: -.035em;
    text-wrap: balance;
  }
  h1 span {
    margin-top: .55rem;
    font-size: .74rem;
    text-transform: uppercase;
    letter-spacing: .18em;
  }
  h1 span::before, h1 span::after {
    content: '';
    width: 3.5rem;
    border-top: 3px double #ac8055;
  }
  ul {
    flex: none;
    padding: 0 0 1.15rem 1.25rem;
    margin: 0;
    font-size: 1rem;
    line-height: 1.32;
  }
  li { padding-left: .2rem; text-wrap: pretty; }
  li + li { margin-top: .55rem; }
  li::marker { color: var(--accent); content: '★  '; font-size: .76em; }
  @container (height >= 25rem) {
    .engraving { max-height: 5.5rem; }
    h1 { margin-bottom: 1.35rem; }
    ul { font-size: 1.05rem; }
    li + li { margin-top: .75rem; }
  }
  @container (height < 23rem) {
    header { padding-block: .3rem 0; }
    h1 { margin-block: .3rem .7rem; }
    h1 span { margin-top: .4rem; }
    ul { font-size: .95rem; line-height: 1.25; padding-bottom: .9rem; }
    li + li { margin-top: .4rem; }
  }
  @container (height < 19rem) {
    h1 { font-size: 1.5rem; }
    ul { font-size: .9rem; }
  }
  @container (height < 17rem) {
    header, #prompt { padding-inline: .75rem; }
    .engraving { max-height: 2.5rem; }
    header span { font-size: .8rem; }
    h1 { font-size: 1.25rem; margin-block: .1rem .45rem; }
    h1 span { font-size: .65rem; margin-top: .22rem; }
    ul { font-size: .85rem; line-height: 1.18; padding-bottom: .3rem; }
    li + li { margin-top: .25rem; }
  }
  @container (height < 15rem) {
    .engraving { display: none; }
  }
</style>
