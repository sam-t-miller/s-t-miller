<script module lang="ts">
  import type { RankingResult } from '../quiz-submission';
  import type { OrderingDraft } from '../daily-session';
  export interface OrderingQuizStep {
    counter: string;
    nextLabel: string;
    recordAnswers?: boolean;
    draft?: OrderingDraft;
    onDraft?: (draft: OrderingDraft) => void;
    onAnswer: (result: RankingResult, ranks?: (number | null)[]) => void;
    onNext: (correct: boolean) => void;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import HomeLink from '../../shared/HomeLink.svelte';
  import newspaper from '../history/paper.svg';
  import populationPatch from '../patches/population.svg';

  interface Props {
    theme: 'timeline' | 'population';
    title: string;
    orderTitle: string;
    orderLabel: string;
    choicesTitle: string;
    count: number;
    total: number;
    hasChoices: boolean;
    complete: boolean;
    action: string;
    onAction: (event: MouseEvent) => void;
    announcement: string;
    ranks: Snippet;
    choices: Snippet;
    counter?: string;
    source?: Snippet;
  }

  let {
    theme, title, orderTitle, orderLabel, choicesTitle, count, total, hasChoices,
    complete, action, onAction, announcement, ranks, choices, counter, source,
  }: Props = $props();

  const population = $derived(theme === 'population');
</script>

<div class="ordering-screen" class:population-theme={population}>
  <main>
    <header class="navigation">
      <a class="back" href="/quiz/">
        <span aria-hidden="true">←</span> Quizzes
      </a>
      {#if counter}
        <span class="counter">{counter}</span>
      {/if}
      <HomeLink />
    </header>

    <section class="masthead" aria-labelledby="ordering-title">
      <img src={population ? populationPatch : newspaper} alt="" />
      <h1 id="ordering-title" tabindex="-1"><span>{title}</span></h1>
      <div class="progress">
        <span class="meter" aria-hidden="true">
          {#each Array(total) as _, index}
            <span class:filled={index < count}></span>
          {/each}
        </span>
        <strong>{count}/{total} {complete ? 'correct' : 'placed'}</strong>
      </div>
    </section>

    <div class="board" class:solo={!hasChoices}>
      <section class="panel">
        <h2>{complete ? 'Results' : orderTitle}</h2>
        <div class="stack" role="group" aria-label={orderLabel}>
          {@render ranks()}
        </div>
      </section>
      {#if hasChoices}
        <section class="panel choices">
          <h2>{choicesTitle}</h2>
          <div class="stack" role="group" aria-label={choicesTitle}>
            {@render choices()}
          </div>
        </section>
      {/if}
    </div>

    <footer>
      {#if source}
        <div class="source">{@render source()}</div>
      {/if}
      <button class="action" type="button" disabled={hasChoices} onclick={onAction}>{action}</button>
    </footer>
    <span class="ordering-sr-only" role="status">{announcement}</span>
  </main>
</div>

<style>
  @font-face {
    font-family: 'Patrick Hand';
    src: url('./fonts/patrick-hand-latin.woff2') format('woff2');
    font-display: swap;
  }
  @font-face {
    font-family: Nunito;
    src: url('./fonts/nunito-latin.woff2') format('woff2');
    font-weight: 500 800;
    font-display: swap;
  }

  :global(body:has(.ordering-screen)) { margin: 0; }

  :global(.ordering-sr-only) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .ordering-screen {
    --ordering-font: Nunito, ui-rounded, 'Avenir Next', system-ui, sans-serif;
    --ordering-hand: 'Patrick Hand', 'Bradley Hand', var(--ordering-font);
    --ordering-ink: #654432;
    --ordering-deep: #503521;
    --ordering-soft: #f3e7d4;
    --ordering-line: #c9b59b;
    --ordering-pencil: #bb7454;
    --ordering-aim: #8d4f36;
    --ordering-paper: #fffaf0;
    --ordering-canvas: #fbf4e8;
    --ordering-text: #443529;
    --ordering-ease-out: cubic-bezier(.23, 1, .32, 1);
    --green: var(--ordering-ink);
    box-sizing: border-box;
    min-height: 100dvh;
    padding: 1rem max(1rem, env(safe-area-inset-right)) max(2rem, env(safe-area-inset-bottom))
      max(1rem, env(safe-area-inset-left));
    color: var(--ordering-text);
    background: radial-gradient(circle, #936b461b .65px, transparent .8px) 2px 3px / 7px 7px,
      var(--ordering-canvas);
    font: 650 1rem/1.4 var(--ordering-font);
  }
  .population-theme {
    --ordering-ink: #3e5b44;
    --ordering-deep: #304a38;
    --ordering-soft: #e9eddd;
    --ordering-line: #aebda3;
    --ordering-pencil: #8a9e73;
    --ordering-aim: #4e704f;
    --ordering-paper: #fffdf2;
    --ordering-canvas: #f6f5e7;
    --ordering-text: #374b38;
  }

  main { width: min(100%, 51rem); margin: auto; }
  .navigation {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: .5rem;
    color: var(--ordering-ink);
  }
  .navigation :global(a[aria-label="Home"]) { border-radius: 13px 10px 12px 11px; }
  .back {
    display: inline-flex;
    align-items: center;
    gap: .45rem;
    min-height: 44px;
    padding-inline: .8rem;
    color: inherit;
    border: 1px solid var(--ordering-line);
    border-radius: 13px 10px 12px 11px;
    text-decoration: none;
    font-size: .875rem;
    font-weight: 750;
  }
  .counter { font-size: .875rem; font-weight: 750; }

  .masthead {
    position: relative;
    padding: 1.25rem .75rem 1.125rem;
    color: var(--ordering-ink);
  }
  .masthead img {
    position: absolute;
    inset: 0 .75rem auto auto;
    width: 7.5rem;
  }
  h1 {
    max-width: calc(100% - 8rem);
    margin: 0;
    font: 400 clamp(2.6rem, 7vw, 4rem)/.98 var(--ordering-hand);
    letter-spacing: -.028em;
  }
  h1 span {
    position: relative;
    display: inline-block;
    isolation: isolate;
  }
  h1 span::after {
    position: absolute;
    inset: auto 1% -.26em -1%;
    height: .22em;
    z-index: -1;
    border-top: .075em solid var(--ordering-pencil);
    border-radius: 56% 45% 0 0 / 58% 33% 0 0;
    rotate: -1.25deg;
    content: '';
  }
  .progress {
    display: flex;
    align-items: center;
    gap: .625rem;
    margin-top: 1.125rem;
    font-size: .875rem;
  }
  .progress strong { font-weight: 750; }
  .meter { display: flex; gap: .3rem; }
  .meter span {
    width: .55rem;
    height: .55rem;
    border: 1px solid var(--ordering-aim);
    border-radius: 53% 46% 50% 43%;
  }
  .meter .filled { background: var(--ordering-aim); }

  .board {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }
  .board.solo { grid-template-columns: minmax(0, 1fr); max-width: 36rem; margin-inline: auto; }
  .panel {
    padding: .875rem;
    border: 1px solid var(--ordering-line);
    border-radius: 17px 21px 16px 19px / 15px 18px 19px 15px;
    background: var(--ordering-soft);
  }
  .choices {
    border-color: transparent;
    background: #fffdf584;
  }
  h2 {
    margin: 0 0 .5rem .125rem;
    color: var(--ordering-ink);
    font: 400 1.5rem/1 var(--ordering-hand);
  }
  .stack { display: grid; align-content: start; gap: .375rem; }

  footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: .75rem;
    margin-top: 1rem;
  }
  .solo + footer { max-width: 36rem; margin-inline: auto; }
  .source {
    margin-right: auto;
    color: var(--ordering-ink);
    font-size: .8125rem;
    text-underline-offset: 3px;
  }
  .source :global(a) { color: inherit; }

  .action {
    min-width: 11rem;
    min-height: 44px;
    padding: .5rem 1rem;
    border: 1px solid transparent;
    border-radius: 12px 16px 11px 14px / 10px 12px 11px 10px;
    color: #fffdf6;
    background: var(--ordering-ink);
    box-shadow: 0 2px 0 #66492629;
    font: 750 .9375rem/1.2 var(--ordering-font);
    cursor: pointer;
    transition: transform 140ms var(--ordering-ease-out);
  }
  .action:disabled {
    border-color: var(--ordering-line);
    color: var(--ordering-ink);
    background: var(--ordering-soft);
    box-shadow: none;
    cursor: default;
  }
  .action:enabled:active:not(:focus-visible) { transform: scale(.98); }
  .back:focus-visible, .action:focus-visible, .source :global(a:focus-visible) {
    outline: 2px solid var(--ordering-aim);
    outline-offset: 3px;
  }
  @media (hover: hover) and (pointer: fine) {
    .back:hover { background: var(--ordering-soft); }
    .action:enabled:hover { background: var(--ordering-deep); }
  }

  @media (max-width: 42rem) {
    .ordering-screen {
      padding: .5rem max(.625rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom))
        max(.625rem, env(safe-area-inset-left));
    }
    .masthead { padding: .75rem .5rem; }
    .masthead img { inset: .125rem .25rem auto auto; width: 5rem; }
    h1 { max-width: calc(100% - 4rem); font-size: clamp(2rem, 7.7vw, 3rem); }
    .progress { margin-top: .875rem; font-size: .8125rem; }
    .board { grid-template-columns: minmax(0, 1fr); gap: .5rem; }
    .panel { padding: .5rem; border-radius: 12px 14px 11px 14px; }
    h2 { margin-bottom: .3125rem; font-size: 1.25rem; }
    .stack { gap: .25rem; }
    footer { margin-top: .625rem; }
    .action { min-width: 9.25rem; }
  }

  @media (max-width: 42rem) and (max-height: 40rem),
    (min-width: 35rem) and (max-height: 32rem) and (orientation: landscape) {
    .ordering-screen { padding-block: .125rem max(.5rem, env(safe-area-inset-bottom)); }
    .masthead { padding: .4375rem .5rem; }
    .masthead img { width: 4rem; }
    h1 { font-size: 1.875rem; }
    .progress { margin-top: .625rem; font-size: .75rem; }
    .board { gap: .375rem; }
    .panel { padding: .25rem .4375rem; }
    h2 { margin-bottom: .1875rem; font-size: 1.125rem; }
    .stack { gap: .1875rem; }
    footer { margin-top: .375rem; }
  }

  @media (min-width: 35rem) and (max-height: 32rem) and (orientation: landscape) {
    .board:not(.solo) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  @media (prefers-reduced-motion: reduce) {
    .action { transition: none; }
    .action:enabled:active:not(:focus-visible) { transform: none; }
  }
</style>
