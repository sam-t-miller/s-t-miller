<script lang="ts">
  import { submitQuizAnswer } from './quiz-submission';
  import { untrack } from 'svelte';
  import './quiz-button.css';
  import HomeLink from '../shared/HomeLink.svelte';
  import { createQuizProgress } from './progress-storage';
  import { countryFinderQuestionIds, countryNames, createCountryQuiz, finderId, type CountryFinderQuestion } from './country-regions';
  import { drawQuizRound } from './recent-round';
  import { loadCountryAtlas } from './maps/country-map';
  import { drawRegion, mapHeight, mapWidth, tapPadding } from './maps/region-map';
  import type { MapDraft } from './daily-session';

  interface CountryFinderStep {
    question: CountryFinderQuestion;
    counter: string;
    nextLabel: string;
    onAttempt: (target: string, correct: boolean) => void;
    onAnswer: (correct: boolean) => void;
    onNext: (correct: boolean) => void;
    draft?: MapDraft;
    onDailyTap?: (target: string, correct: boolean, draft: MapDraft) => void;
  }

  let { quizStep }: { quizStep?: CountryFinderStep } = $props();

  const colors = [
    '#f2cf79', '#c6a7d4', '#f59985', '#a7c5fc', '#ffc9a2',
    '#e994b8', '#d6df91', '#bfaa97', '#f9b64d', '#f5e6ba',
  ];
  const progress = createQuizProgress();
  function createRound() {
    return drawQuizRound('country-finder', recent => createCountryQuiz(Math.random, progress.read(), recent),
      countryFinderQuestionIds);
  }
  let quiz = $state.raw(untrack(() => quizStep ? [] : createRound()));
  let atlasPromise = $state(loadCountryAtlas());
  let index = $state(0);
  const question = $derived(quizStep?.question ?? quiz[index]);
  const region = $derived(question?.region);
  const targets = $derived(question?.targets ?? []);
  let found = $state<string[]>(untrack(() => [...(quizStep?.draft?.found ?? [])]));
  let miss = $state<MapDraft['miss']>(untrack(() => quizStep?.draft?.miss ?? null));
  let finished = $derived(miss !== null || found.length === targets.length);
  let gameComplete = $state(false);
  let score = $state(0);

  function restart() {
    quiz = createRound();
    index = 0;
    score = 0;
    gameComplete = false;
    found = [];
    miss = null;
  }

  function continueGame() {
    if (quizStep) {
      quizStep.onNext(miss === null);
      return;
    }
    if (index === quiz.length - 1) {
      gameComplete = true;
      return;
    }
    index++;
    found = [];
    miss = null;
  }

  function guess(code: string | null, x: number, y: number) {
    if (finished) return;
    const target = targets[found.length];
    const correct = code === target;
    if (quizStep?.onDailyTap) {
      if (correct) found.push(code);
      else miss = { code, x, y };
      quizStep.onDailyTap(target, correct, { found: [...found], miss: miss && { ...miss } });
      return;
    }
    if (quizStep) quizStep.onAttempt(target, correct);
    else {
      progress.record(finderId(target), correct);
    }
    if (!correct) {
      miss = { code, x, y };
      quizStep?.onAnswer(false);
      return;
    }
    found.push(code);
    if (found.length === targets.length) {
      if (quizStep) quizStep.onAnswer(true);
      else {
        score++;
        submitQuizAnswer('direct', ['country-finder', true]);
      }
    }
  }

  function handleMapTap(event: MouseEvent, code: string | null, target?: { code: string; d: string; area: number }) {
    if (finished || !target) return;
    const svg = (event.currentTarget as SVGElement).ownerSVGElement!;
    const matrix = svg.getScreenCTM()!;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const padding = tapPadding(target.area, matrix.a);
    // Only test the requested country's outline. Its padded area wins any
    // overlap, without hiding neighbors or intercepting their keyboard input.
    if (code !== target.code && padding > 0) {
      const context = document.createElement('canvas').getContext('2d')!;
      context.lineWidth = 2 * padding;
      context.lineJoin = 'round';
      if (context.isPointInStroke(new Path2D(target.d), point.x, point.y)) code = target.code;
    }
    guess(code, point.x, point.y);
  }

  function handleKeyboardTap(event: KeyboardEvent, code: string | null, [x, y]: [number, number]) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    guess(code, x, y);
  }
</script>

<svelte:head>
  {#if !quizStep}
    <title>Find the Countries · Quizzes</title>
    <meta name="theme-color" content="#fbf7ee" />
  {/if}
</svelte:head>

{#if !region}
  <main class="country-finder-game">
    <section class="intro">
      <h1>All countries mastered!</h1>
      <p>You found every country five times in a row.</p>
      <a href="/quiz/">Choose another quiz</a>
    </section>
  </main>
{:else}
<main class="country-finder-game">
  <header>
    <HomeLink />
    <span class="region" aria-live="polite">{region.name}</span>
    {#if quizStep}
      <span class="counter">{quizStep.counter}</span>
    {:else}
      <div class="score" aria-label="Question {index + 1} of {quiz.length}">{index + 1}<small> / {quiz.length}</small></div>
    {/if}
  </header>
  <section class="intro">
    <h1 id="prompt" tabindex="-1">{gameComplete ? 'All done!' : 'Country finder'}</h1>
    <p class="prompt" aria-live="polite">
      {#if gameComplete}
        You finished {quiz.length} {quiz.length === 1 ? 'region' : 'regions'}.
      {:else if miss}
        {miss.code ? `That’s ${countryNames[miss.code]}.` : 'Not quite.'} You needed {countryNames[targets[found.length]]}.
      {:else if finished}
        Lovely work! You found them all.
      {:else}
        Find these countries in order, with {targets.length} {targets.length === 1 ? 'tap' : 'taps'}.
      {/if}
    </p>
  </section>
  {#await atlasPromise}
    <div class="map loading" role="status">Unfolding the map…</div>
  {:then atlas}
    {@const map = drawRegion(atlas, region)}
    {@const target = map.choices.find(country => country.code === targets[found.length])}
    <div class="map">
      <svg viewBox="0 0 {mapWidth} {mapHeight}">
        <defs>
          <pattern id="sea-lines" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M0 30 Q8 27 16 30 T32 30" fill="none" stroke="#ffffff" stroke-opacity=".24" stroke-width="2" />
          </pattern>
        </defs>
        <rect width={mapWidth} height={mapHeight} fill="#84b8d0" role="button" aria-disabled={finished} tabindex={finished ? -1 : 0} aria-label="Ocean, an incorrect answer" onclick={event => handleMapTap(event, null, target)} onkeydown={event => handleKeyboardTap(event, null, [mapWidth / 2, mapHeight / 2])} />
        <rect width={mapWidth} height={mapHeight} fill="url(#sea-lines)" pointer-events="none" />
        <path d={map.land} fill="#e2dac7" stroke="#766b5c" stroke-width="2" pointer-events="none" />
        {#each map.choices as country, i (country.code)}
          {@const code = country.code}
          {@const done = found.includes(code)}
          <g
            class="country"
            fill={miss && targets[found.length] === code ? '#d85d55' : done ? '#63ae80' : colors[i % colors.length]}
            data-country={code}
            role="button"
            aria-disabled={finished}
            tabindex={finished ? -1 : 0}
            aria-label="{countryNames[code]}{done ? ', found' : ''}"
            onclick={event => handleMapTap(event, code, target)}
            onkeydown={event => handleKeyboardTap(event, code, country.center)}
          >
            <path d={country.d} />
          </g>
        {/each}
        {#if miss && target}
          <g class="answer-mark" transform="translate({target.answerCircle.center[0]} {target.answerCircle.center[1]})" aria-label="Correct country: {countryNames[target.code]}">
            <circle r={target.answerCircle.radius} />
            <circle r={target.answerCircle.radius} class="ring" />
          </g>
        {/if}
        {#if miss}
          <g class="miss-mark" transform="translate({miss.x} {miss.y})" aria-label="Wrong tap"><circle r="17" /><path d="M-8 -8 L8 8 M8 -8 L-8 8" /></g>
        {/if}
      </svg>
      <span class="north" aria-hidden="true">N ↑</span>
    </div>
  {:catch}
    <button class="retry" onclick={() => atlasPromise = loadCountryAtlas()}>Map didn’t load. Try again</button>
  {/await}

  {#if !gameComplete}
    <section class="answer" aria-label="Countries to find">
      <div class="chips">
        {#each targets as code (code)}
          <span class:done={found.includes(code)} class="chip">{#if found.includes(code)}✓{:else}○{/if} {countryNames[code]}</span>
        {/each}
      </div>
      {#if finished}
        <button class="quiz-button quiz-submit" onclick={continueGame}>
          {quizStep?.nextLabel ?? (index + 1 < quiz.length ? 'Next question' : 'See your score')}
        </button>
      {:else}
        {@const remaining = targets.length - found.length}
        <p aria-live="polite">{remaining} {remaining === 1 ? 'tap' : 'taps'} left</p>
      {/if}
    </section>
  {:else}
    <section class="answer" aria-live="polite">
      <p>{score} / {quiz.length} {quiz.length === 1 ? 'question' : 'questions'} correct</p>
      <button class="quiz-button" onclick={restart}>Play again</button>
    </section>
  {/if}
  <footer><a href="/quiz/">Back to quizzes</a><span>Take your time · the map is made for tapping</span></footer>
</main>
{/if}

<style>
  .country-finder-game, .country-finder-game * { box-sizing: border-box; }
  :global(body:has(.country-finder-game)) { margin: 0; min-height: 100vh; color: #30271e; background: #fbf7ee; background-image: radial-gradient(#9a82641c .7px, transparent .7px); background-size: 5px 5px; font-family: Georgia, 'Times New Roman', serif; }
  .country-finder-game { width: min(100% - 1.5rem, 52rem); min-height: 100svh; margin: auto; padding: 1rem 0 1.5rem; display: flex; flex-direction: column; }
  header { display:flex; justify-content:space-between; align-items:center; min-height:3.5rem; }
  header :global(.home-link) { color:inherit; }
  .region { width:60%; text-align:center; text-wrap:balance; color:#8b6243; font:700 .95rem system-ui,sans-serif; }
  .score { border:2px solid #30271e; border-radius:50%; width:3.2rem; height:3.2rem; display:flex; align-items:baseline; justify-content:center; padding-top:.8rem; gap:.15rem; font-size:1.05rem; box-shadow:3px 4px #30271e2b; }
  .score small { font-size:.8rem; }
  .counter { flex: none; font: 700 .8rem system-ui, sans-serif; }
  .intro { text-align:center; padding:.5rem 0 .8rem; }
  h1 { margin:0; font-size:clamp(2rem,7vw,3.3rem); letter-spacing:-.04em; }
  .prompt { margin:.45rem 0 0; font-size:clamp(1rem,3vw,1.25rem); }
  .map { position:relative; width:100%; border:5px solid #30271e; border-radius:1.35rem; overflow:hidden; background:#84b8d0; box-shadow:5px 7px #30271e35; touch-action:manipulation; }
  svg { display:block; width:100%; height:auto; }
  .country { stroke:#30271e; stroke-width:2.5; stroke-linejoin:round; cursor:pointer; transition:fill .15s,filter .15s; }
  .country[aria-disabled="true"] { cursor:default; }
  .country[aria-disabled="false"]:hover, .country:focus-visible { filter:brightness(1.1); stroke-width:4; }
  .answer-mark { pointer-events:none; }
  .answer-mark circle { fill:none; stroke:#fff8e8; stroke-width:8; vector-effect:non-scaling-stroke; }
  .answer-mark .ring { stroke:#ce3028; stroke-width:4; }
  .miss-mark { pointer-events:none; }
  .miss-mark circle { fill:#fff8e8; stroke:#30271e; stroke-width:3; }
  .miss-mark path { fill:none; stroke:#ce5449; stroke-width:5; stroke-linecap:round; }
  .north { pointer-events:none; position:absolute; right:.4rem; top:.4rem; padding:.25rem .4rem; background:#fff8e8d9; border-radius:1rem; font:bold .85rem system-ui; }
  .answer { text-align:center; padding:.8rem .25rem .3rem; }
  .chips { display:flex; justify-content:center; flex-wrap:wrap; gap:.55rem; }
  .chip { min-height:3rem; padding:.55rem 1rem; border:2px solid #30271e; border-radius:999px; background:#fffdf5; font-size:clamp(1rem,3vw,1.3rem); box-shadow:2px 3px #30271e20; }
  .chip.done { background:#63ae80; }
  .answer p { min-height:1.6rem; margin:.65rem 0 0; font-size:1.05rem; }
  .quiz-button { max-width: 29rem; margin-inline: auto; }
  footer { margin-top:auto; padding-top:.8rem; display:flex; justify-content:space-between; gap:1rem; font: .8rem system-ui,sans-serif; color:#766b5c; }
  footer a { color:inherit; }
  .retry { margin:3rem auto; padding:1rem; }
  @media (max-width:520px) { .country-finder-game { width:calc(100% - 1rem); padding-top:.4rem; } .map { border-width:4px; border-radius:1rem; } footer span { text-align:right; } }
</style>
