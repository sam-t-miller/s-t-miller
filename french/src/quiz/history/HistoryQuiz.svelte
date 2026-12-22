<script lang="ts">
  import { submitQuizAnswer } from '../quiz-submission';
  import { tick, untrack } from 'svelte';
  import HomeLink from '../../shared/HomeLink.svelte';
  import { createQuizProgress } from '../progress-storage';
  import { drawQuizRound } from '../recent-round';
  import BalloonYearPicker from './BalloonYearPicker.svelte';
  import { chooseHistoryQuestions, historyId, initialHistoryYear, type HistoryQuestion } from './questions';
  import paper from './paper.svg';
  import type { HistoryDraft } from '../daily-session';

  interface HistoryQuizStep {
    question: HistoryQuestion;
    counter: string;
    nextLabel: string;
    draft?: HistoryDraft;
    onDraft?: (year: number) => void;
    onAnswer: (answer: { year: number; guess: number | undefined; correct: boolean }) => void;
    onNext: (correct: boolean) => void;
  }

  let { quizStep }: { quizStep?: HistoryQuizStep } = $props();

  const progress = createQuizProgress();
  function createRound() {
    return drawQuizRound('headlines', recent => chooseHistoryQuestions(Math.random, progress.read(), recent),
      question => [historyId(question.year)]);
  }
  let questions = $state.raw(untrack(() => quizStep ? [] : createRound()));
  let current = $state(0);
  let question = $derived(quizStep?.question ?? questions[current]);
  let counter = $derived(quizStep?.counter ?? (question ? `Question ${current + 1} of ${questions.length}` : 'Final edition'));
  let nextLabel = $derived(quizStep?.nextLabel ?? (current === questions.length - 1 ? 'See your score' : 'Next question'));
  let score = $state(0);
  let guess = $state<number | undefined>(untrack(() => quizStep?.draft?.revealed ? quizStep.draft.year : undefined));
  let year = $state(untrack(() => quizStep?.draft?.year ?? initialHistoryYear));
  let revealed = $state(untrack(() => quizStep?.draft?.revealed ?? false));
  let surface = $state<HTMLDivElement>();
  let next = $state<HTMLButtonElement>();
  let replay = $state<HTMLButtonElement>();

  let viewportHeight = $state<number>();
  let viewportTop = $state(0);

  $effect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const syncViewport = () => {
      if (viewport.scale !== 1) return;
      viewportHeight = viewport.height;
      viewportTop = viewport.offsetTop;
    };

    syncViewport();
    viewport.addEventListener('resize', syncViewport);
    viewport.addEventListener('scroll', syncViewport);
    return () => {
      viewport.removeEventListener('resize', syncViewport);
      viewport.removeEventListener('scroll', syncViewport);
    };
  });

  async function reveal() {
    if (revealed) return;
    guess = year;
    const correct = guess === question.year;
    revealed = true;
    if (quizStep) {
      quizStep.onAnswer({ year: question.year, guess, correct });
    } else {
      progress.record(historyId(question.year), correct);
      if (correct) score++;
      submitQuizAnswer('direct', ['headlines', correct]);
    }
    await tick();
    next?.focus();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    void reveal();
  }

  async function advance() {
    if (quizStep) {
      quizStep.onNext(guess === question.year);
      return;
    }
    current++;
    revealed = false;
    guess = undefined;
    year = initialHistoryYear;
    await tick();
    if (question) surface?.focus();
    else replay?.focus();
  }

  async function restart() {
    questions = createRound();
    score = 0;
    current = 0;
    await tick();
    surface?.focus();
  }
</script>

<main class="headlines-quiz" style:--visible-height={viewportHeight ? `${viewportHeight}px` : undefined} style:--visible-top={`${viewportTop}px`}>
  <nav aria-label="Quiz navigation">
    <a href="/quiz/"><span aria-hidden="true">←</span> Quizzes</a>
    <HomeLink />
  </nav>
  <article>
    <header>
      <span>History / Headlines</span>
      <span>{counter}</span>
    </header>
    <div class="masthead">
      <img src={paper} alt="" />
      <h1 id="prompt" tabindex="-1">{question ? 'What year was it?' : 'That’s a wrap!'}</h1>
    </div>
    {#if question}
      <ol id="headlines" aria-label="Headlines from the same year">
        {#each question.clues as clue, index (clue.title)}
          <li>
            <button class="headline" popovertarget={`summary-${index}`}>
              <span aria-hidden="true">{index + 1}</span>
              {clue.title}
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6">
                <circle cx="10" cy="10" r="8.5" />
                <path d="M10 9v5M10 5.5v2" />
              </svg>
            </button>
            <div popover="auto" id={`summary-${index}`}>{clue.summary}</div>
          </li>
        {/each}
      </ol>
      <div class="answer">
        <p role="status" id="feedback">
          {#if revealed}
            {#if guess === undefined}
              It was <strong>{question.year}</strong>.
            {:else if guess === question.year}
              Spot on! It was <strong>{question.year}</strong>.
            {:else}
              {@const distance = Math.abs(guess - question.year)}
              It was <strong>{question.year}</strong>. Your guess of {guess} was {distance} {distance === 1 ? 'year' : 'years'} off.
            {/if}
          {/if}
        </p>
        {#if revealed}
          <button bind:this={next} onclick={advance} aria-describedby="feedback">
            {nextLabel} <span aria-hidden="true">→</span>
          </button>
        {:else}
          <form onsubmit={submit}>
            <BalloonYearPicker bind:year bind:surface onSelect={quizStep?.onDraft} />
            <div class="year-actions">
              <button type="submit">Check year</button>
            </div>
          </form>
        {/if}
      </div>
    {:else if !questions.length}
      <section>
        <h2>All years mastered!</h2>
        <p>You guessed every year correctly five times in a row.</p>
        <a href="/quiz/">Choose another quiz</a>
      </section>
    {:else}
      <section>
        <h2 aria-live="polite" id="result">You got {score} out of {questions.length}</h2>
        <button bind:this={replay} aria-describedby="result" onclick={restart}>Play again</button>
      </section>
    {/if}
  </article>
</main>

<style>
  :global(body:has(.headlines-quiz)) {
    margin: 0;
    background: radial-gradient(#b6a17242 .8px, transparent 1px) 0 0 / 18px 18px, #f7eddc;
    color: #253d38;
    font-family: system-ui, sans-serif;
  }
  main {
    width: min(100% - 2rem, 36rem);
    margin: auto;
    padding: clamp(.5rem, 4vh, 3rem) 0 2rem;
  }
  nav, header, .masthead, .headline {
    display: flex;
    align-items: center;
  }
  nav, header { justify-content: space-between; }
  nav { margin: 0 .25rem .75rem; }
  nav a { color: inherit; font-weight: 650; text-decoration: none; }
  nav a:hover { text-decoration: underline; }
  nav a span { margin-right: .3rem; font-size: 1.2rem; }
  article {
    padding: clamp(1rem, 5vw, 2rem);
    border: 2px solid;
    border-radius: 6px 10px 5px 12px / 10px 7px 12px 6px;
    background: #fffdf4;
    box-shadow: 4px 5px #ddba81, 5px 6px currentColor, 0 14px 36px #70522c18;
  }
  header {
    border-block: 1px solid;
    border-bottom: 4px double;
    padding: .55rem 0;
    font: bold clamp(.72rem, 3vw, .85rem) ui-monospace, monospace;
    text-transform: uppercase;
    letter-spacing: .055em;
  }
  .masthead { justify-content: center; gap: 3%; margin: 1.1rem 0; }
  img { width: 26%; transform: rotate(-3deg); }
  h1, h2 {
    margin: 0;
    font: bold clamp(1.9rem, 7vw, 2.75rem)/1.03 Georgia, serif;
    letter-spacing: -.04em;
    text-wrap: balance;
  }
  h1::after {
    content: '';
    display: block;
    margin: .15em 0 0;
    width: 65%;
    height: .1em;
    border-radius: 50%;
    background: #ea906a;
    transform: rotate(-2deg);
  }
  ol { margin: 0; padding: 0; border-block: 1px solid; list-style: none; anchor-name: --headlines; }
  .headline {
    width: 100%;
    color: inherit;
    background: transparent;
    border: 0;
    text-align: left;
    padding: .82em 0;
    gap: .8em;
    font: clamp(1.08rem, 4.5vw, 1.32rem)/1.25 Georgia, serif;
  }
  .headline svg { flex: none; width: 1em; margin-left: auto; color: #245e50; }
  .headline:hover, li:has(:popover-open) .headline { background: #fff1d4; }
  [popover] {
    box-sizing: border-box;
    width: min(100vw - 3rem, 29rem);
    padding: .8rem 1rem;
    border: 2px solid;
    border-radius: 8px;
    box-shadow: 2px 3px #253d38;
    background: #fff1d4;
    color: #253d38;
    font: 1rem/1.4 system-ui, sans-serif;
  }
  @supports (position-area: top) {
    [popover] {
      position-anchor: --headlines;
      position-area: top;
      position-try-fallbacks: flip-block;
      inset: auto;
      margin: .5rem 0;
    }
  }
  li + li { border-top: 1px dashed #bdb8a2; }
  li span {
    flex: none;
    display: grid;
    place-items: center;
    width: 1.55em;
    aspect-ratio: 1;
    border: 1.7px solid;
    border-radius: 46% 55% 48% 53%;
    background: #ffdfa0;
    font-size: .9em;
    font-weight: bold;
    transform: rotate(-6deg);
  }
  li:nth-child(2) span { transform: rotate(5deg); background: #f8c0aa; }
  li:last-child span { background: #bfe0cf; }
  section, .answer { text-align: center; margin-top: 1.4rem; }
  form { display: grid; gap: .6rem; }
  .year-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .6rem; }
  button:not(.headline) {
    border: 2px solid #253d38;
    border-radius: 10px 7px 11px 8px;
    font: inherit;
    min-height: 2.75rem;
    touch-action: manipulation;
  }
  button { cursor: pointer; }
  button:not(.headline) {
    padding: .65rem clamp(1rem, 5vw, 2.3rem);
    background: #245e50;
    color: white;
    font-weight: 650;
    box-shadow: 1px 3px #253d38;
  }
  @media (hover: hover) and (pointer: fine) {
    button:not(.headline):hover { background: #183f34; }
  }
  button:not(.headline):active { box-shadow: none; transform: translateY(2px); }
  :focus-visible { outline: 3px solid #ba512c; outline-offset: 3px; }
  p { margin: 0; font-size: 1.04rem; }
  strong { background: #ffe2a7; padding: 0 .2em; }
  p:not(:empty), h2 { margin-bottom: 1.1rem; }
  h2 { font-size: 1.7rem; }
  @media (max-height: 760px), (max-width: 380px) {
    main { padding-top: .2rem; }
    nav { margin-bottom: .25rem; }
    .masthead { margin: .5rem 0; }
    .masthead img { width: 3rem; }
    h1 { font-size: clamp(1.42rem, 6.4vw, 1.8rem); }
    .headline { padding-block: .5em; }
    .answer { margin-top: .65rem; }
    form { gap: .6rem; }
  }
  @media (max-width: 40rem), (pointer: coarse) {
    :global(html:has(.headlines-quiz)), :global(body:has(.headlines-quiz)) {
      overflow: hidden;
      overscroll-behavior: none;
    }
    main {
      position: fixed;
      inset: var(--visible-top) 0 auto;
      width: min(100% - 2rem, 36rem);
      height: var(--visible-height, 100dvh);
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      padding: .5rem 0 max(.5rem, env(safe-area-inset-bottom));
    }
    nav { flex: none; }
    article {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }
</style>
