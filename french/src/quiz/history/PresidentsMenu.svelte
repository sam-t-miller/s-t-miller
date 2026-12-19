<script lang="ts">
  import HomeLink from '../../shared/HomeLink.svelte';
  import type { PresidentMode } from './president-questions';

  let { heading = $bindable(), onChoose }: {
    heading?: HTMLHeadingElement;
    onChoose: (mode: PresidentMode) => void;
  } = $props();
</script>

<div class="presidential-menu">
  <header>
    <a href="/quiz/" aria-label="History quiz home"><span aria-hidden="true">‹</span> History quizzes</a>
    <HomeLink />
  </header>
  <section aria-labelledby="presidents-heading">
    <div class="masthead">
      <div class="engraving" aria-hidden="true"><span></span></div>
      <h1 id="presidents-heading" bind:this={heading} tabindex="-1">US presidents</h1>
      <p>Choose a quiz</p>
    </div>
    <div class="modes">
      <button type="button" aria-labelledby="dates-mode" aria-describedby="dates-description" onclick={() => onChoose('name')}>
        <span class="specimen date-specimen" aria-hidden="true">
          <span class="date-slip"><span>4 MAR 1861</span><span>15 APR 1865</span></span>
        </span>
        <span class="mode-copy">
          <strong id="dates-mode">Dates to president</strong>
          <span id="dates-description">Name the president who served between two dates.</span>
        </span>
        <span class="arrow" aria-hidden="true">→</span>
      </button>
      <button type="button" aria-labelledby="years-mode" aria-describedby="years-description" onclick={() => onChoose('years')}>
        <span class="specimen wheel-specimen" aria-hidden="true">
          <span class="wheel-rim"><span>1789</span></span>
        </span>
        <span class="mode-copy">
          <strong id="years-mode">President to years</strong>
          <span id="years-description">Read the clues and spin the wheel to find the term.</span>
        </span>
        <span class="arrow" aria-hidden="true">→</span>
      </button>
    </div>
  </section>
</div>

<style>
  :global(body:has(.presidential-menu)) {
    background: repeating-linear-gradient(113deg, #7c563305 0 1px, transparent 1px 5px), #faf0d9;
  }
  .presidential-menu {
    --ink: #202e48;
    --red: #8f312a;
    --gold: #ad8960;
    --ease-out: cubic-bezier(.23, 1, .32, 1);
    color: var(--ink);
    font-family: Georgia, serif;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid #ad896075;
    padding-bottom: .6rem;
  }
  header a {
    display: flex;
    align-items: center;
    gap: .45rem;
    min-height: 44px;
    color: inherit;
    font-weight: bold;
    text-decoration: none;
  }
  header a span { font-size: 1.7rem; line-height: .8; }
  header :global(a:last-child) {
    border: 1px solid var(--gold);
    border-radius: 50%;
  }
  .masthead {
    text-align: center;
    margin: clamp(1.35rem, 5.5vw, 3rem) 0 clamp(1.25rem, 4vw, 2.3rem);
  }
  .engraving {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: clamp(.5rem, 4vw, 1.3rem);
  }
  .engraving span {
    width: clamp(8rem, 32vw, 13rem);
    aspect-ratio: 2.15;
    background: var(--ink);
    mask: url('./white-house-ink.png') center / contain no-repeat;
  }
  .engraving::before, .engraving::after {
    content: '★ ★ ★';
    color: var(--red);
    font-size: clamp(.5rem, 2vw, .75rem);
    letter-spacing: .16em;
    white-space: nowrap;
  }
  h1 {
    margin: .45rem 0 .6rem;
    font-size: clamp(2.55rem, 9vw, 4.1rem);
    font-weight: 500;
    line-height: .98;
    letter-spacing: -.06em;
    text-wrap: balance;
  }
  .masthead p {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: .8rem;
    margin: 0;
    color: var(--red);
    font: bold .7rem/1.5 system-ui, sans-serif;
    letter-spacing: .16em;
    text-transform: uppercase;
  }
  .masthead p::before, .masthead p::after {
    content: '';
    width: clamp(1.4rem, 8vw, 4rem);
    border-top: 3px double var(--gold);
  }
  .modes {
    display: grid;
    gap: .8rem;
  }
  button {
    display: grid;
    width: 100%;
    align-items: center;
    grid-template-columns: clamp(3.9rem, 16vw, 6.5rem) minmax(0, 1fr) auto;
    gap: clamp(.6rem, 3vw, 1.15rem);
    padding: .6rem clamp(.65rem, 3vw, 1rem) .6rem .6rem;
    border: 1px solid var(--gold);
    border-radius: .3rem;
    background: #fff7e4;
    color: var(--ink);
    box-shadow: 0 2px 0 #d9c19d;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: transform 140ms var(--ease-out);
  }
  .specimen {
    display: grid;
    min-height: clamp(3.7rem, 15vw, 5.1rem);
    place-items: center;
    overflow: hidden;
    border-radius: .12rem;
  }
  .date-specimen {
    background: repeating-linear-gradient(113deg, #fff4d519 0 1px, transparent 1px 5px), var(--red);
  }
  .date-slip {
    display: grid;
    padding: .27rem;
    border: 3px double #ae7f50;
    background: #fff0d0;
    color: var(--red);
    font: bold clamp(.45rem, 1.65vw, .66rem)/1.4 Georgia, serif;
    white-space: nowrap;
    transform: rotate(-7deg);
  }
  .date-slip span + span { border-top: 1px solid #ae7f5070; }
  .wheel-specimen {
    background: repeating-linear-gradient(113deg, #fff4d519 0 1px, transparent 1px 5px), var(--ink);
  }
  .wheel-rim {
    display: grid;
    width: 75%;
    aspect-ratio: 1;
    place-items: center;
    box-sizing: border-box;
    border: 3px double #dabb7e;
    border-radius: 50%;
    background: repeating-conic-gradient(from 7deg, #dabb7e 0deg 1.5deg, transparent 1.5deg 20deg);
    box-shadow: 0 0 0 3px var(--ink), 0 0 0 4px #dabb7e;
  }
  .wheel-rim span {
    display: grid;
    width: 72%;
    aspect-ratio: 1;
    place-items: center;
    border: 1px solid #dabb7e;
    border-radius: 50%;
    background: var(--ink);
    color: #fff0cf;
    font-size: clamp(.65rem, 2vw, 1rem);
    font-weight: bold;
  }
  .mode-copy { display: grid; gap: .28rem; }
  .mode-copy strong { font-size: clamp(1.03rem, 3.8vw, 1.4rem); line-height: 1.12; }
  .mode-copy span { font-size: clamp(.87rem, 2.7vw, 1rem); line-height: 1.28; }
  .arrow {
    display: grid;
    width: clamp(1.65rem, 6vw, 2.15rem);
    aspect-ratio: 1;
    place-items: center;
    border: 1px solid #ad89608c;
    border-radius: 50%;
    color: var(--red);
    font-size: 1.12rem;
  }
  :focus-visible { outline: 2px solid var(--red); outline-offset: 3px; }
  button:active { transform: scale(.98); }
  @media (hover: hover) and (pointer: fine) {
    button:hover { border-color: var(--red); background: #fffaf0; }
    button:hover .arrow { background: var(--red); color: #fff7e4; }
    header a:hover { color: var(--red); }
  }
  @media (prefers-reduced-motion: reduce) {
    button { transition: none; }
    button:active { transform: none; }
  }
</style>
