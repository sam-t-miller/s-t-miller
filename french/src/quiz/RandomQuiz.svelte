<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import './quiz-button.css';
  import HomeLink from '../shared/HomeLink.svelte';
  import BalloonYearPicker from './history/BalloonYearPicker.svelte';
  import { initialHistoryYear } from './history/questions';
  import { logger } from '../shared/logger';
  import { gradeQuestion, gradeTypedAnswer } from './grade';
  import { countryNames, finderId } from './country-regions';
  import { createQuizProgress } from './progress-storage';
  import PresidentialTermPrompt from './history/PresidentialTermPrompt.svelte';
  import PresidentPrompt from './history/PresidentPrompt.svelte';
  import PresidentialTermPicker from './history/PresidentialTermPicker.svelte';
  import type { PresidentialTermRange } from './history/president-questions';
  import { historyId } from './history/questions';
  import { loadCountryAtlas } from './maps/country-map';
  import { drawRegion, mapHeight, mapWidth, tapPadding } from './maps/region-map';
  import CountryMap from './maps/CountryMap.svelte';
  import NewZealandMap from './new-zealand/NewZealandMap.svelte';
  import PlaceTypePrompt from './new-zealand/PlaceTypePrompt.svelte';
  import PopulationGame from './population/PopulationGame.svelte';
  import TimelineQuiz from './history/TimelineQuiz.svelte';
  import { gradeMaoriAnswer, maoriAnswerOptions, readMaoriProgress } from './maori-course';
  import landscape from './landscape.svg';
  import { chooseDailyQuizQuestions, chooseRandomQuizQuestions, type RandomQuizQuestion } from './random-questions';
  import { readFlags, toggleFlag } from './flag-storage';
  import RevisionFlagButton from './RevisionFlagButton.svelte';

  let { groupId, daily = false, practiceOnly = false }: { groupId?: string; daily?: boolean; practiceOnly?: boolean } = $props();

  const colors = [
    '#f2cf79', '#c6a7d4', '#f59985', '#a7c5fc', '#ffc9a2',
    '#e994b8', '#d6df91', '#bfaa97', '#f9b64d', '#f5e6ba',
  ];
  const progress = createQuizProgress();
  let flagged = $state(readFlags());
  function createRound() {
    const maoriPasses = readMaoriProgress()?.passed;
    if (daily) return chooseDailyQuizQuestions(new Date(), maoriPasses);
    return chooseRandomQuizQuestions(10, groupId, Math.random, practiceOnly ? {} : progress.read(),
      practiceOnly ? new Set(flagged) : undefined, maoriPasses);
  }
  const initialQuestions = untrack(createRound);
  let questions = $state.raw(initialQuestions);
  let phase = $state<'first' | 'offer' | 'retry' | 'finished'>(initialQuestions.length ? 'first' : 'finished');
  let missed = $state.raw<RandomQuizQuestion[]>([]);
  let recovered = $state(0);
  const playing = $derived(phase === 'first' || phase === 'retry');
  const round = $derived(phase === 'retry' ? missed : questions);
  let atlasPromise = $state(loadCountryAtlas());
  let current = $state(0);
  let question = $derived(round[current]);
  let score = $state(0);
  const showTermPrompt = $derived(playing && question?.kind === 'typed' && question.question.termRange);
  const counter = $derived(`${phase === 'retry' ? 'Retry' : 'Question'} ${current + 1} of ${round.length}`);
  const nextLabel = $derived(current < round.length - 1 ? 'Next question' :
    daily && phase === 'first' ? 'Finish first pass' : 'See your score');
  let response = $state('');
  let termSelection = $state<PresidentialTermRange>();
  let result = $state<'correct' | 'incorrect' | 'revealed' | undefined>();
  let attempted = false;
  let input = $state<HTMLInputElement>();
  let found = $state<string[]>([]);
  let year = $state(initialHistoryYear);
  let balloon = $state<HTMLDivElement>();
  let nextHistory = $state<HTMLButtonElement>();
  let miss = $state<{ code: string | null; x: number; y: number } | null>(null);

  onMount(() => { if (daily) void focusDailyPrompt(); });

  function restart() {
    questions = createRound();
    current = 0;
    score = 0;
    missed = [];
    recovered = 0;
    phase = questions.length ? 'first' : 'finished';
    resetAnswer();
    if (daily) void focusDailyPrompt();
  }

  function resetAnswer() {
    response = '';
    termSelection = undefined;
    result = undefined;
    attempted = false;
    found = [];
    year = initialHistoryYear;
    miss = null;
  }

  async function focusDailyPrompt() {
    await tick();
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('#prompt, #ordering-title, #results-heading')?.focus({ preventScroll: true });
  }

  function beginRetry() {
    phase = 'retry';
    current = 0;
    resetAnswer();
    void focusDailyPrompt();
  }

  function showResults() {
    phase = 'finished';
    if (daily) void focusDailyPrompt();
  }

  async function advance(correct = result === 'correct') {
    if (!playing) return;
    if (phase === 'retry') {
      if (correct) recovered++;
    } else if (correct) {
      score++;
    } else if (daily) {
      missed = [...missed, question];
    }

    if (current === round.length - 1) {
      if (daily && phase === 'first' && missed.length) {
        phase = 'offer';
        void focusDailyPrompt();
      } else showResults();
      return;
    }
    current++;
    resetAnswer();
    if (daily) {
      await focusDailyPrompt();
      return;
    }
    await tick();
    const next = round[current];
    if (next.kind === 'typed' && next.question.termRange) document.getElementById('prompt')?.focus();
    else input?.focus();
  }

  function submitTypedAnswer(event: SubmitEvent) {
    event.preventDefault();
    if (question.kind !== 'typed' && question.kind !== 'history') return;
    if (result) {
      void advance();
      return;
    }
    if (!termSelection && !response.trim()) {
      result = 'revealed';
      if (!attempted && phase !== 'retry') {
        attempted = true;
        progress.record(question.kind === 'history' ? historyId(question.year) : question.question.id, false);
      }
      return;
    }

    const correct = question.kind === 'history'
      ? gradeTypedAnswer({ kind: 'typed', accepted: [String(question.year)] }, response)
      : gradeQuestion(question.question, termSelection ?? response);
    result = correct ? 'correct' : 'incorrect';
    if (!attempted && phase !== 'retry') {
      attempted = true;
      progress.record(question.kind === 'history' ? historyId(question.year) : question.question.id, correct);
    }
    logger.info('quiz', 'graded', {
      questionId: question.kind === 'history' ? `history-${question.year}` : question.question.id,
      correct,
    });
  }

  function submitMaoriAnswer(event: SubmitEvent) {
    event.preventDefault();
    if (question.kind !== 'maori') return;
    if (result) {
      void advance();
      return;
    }
    result = !response.trim() ? 'revealed'
      : gradeMaoriAnswer(question.word, question.direction, response) ? 'correct' : 'incorrect';
  }

  function selectPresidentialTerm(term: number) {
    if (question.kind !== 'typed' || !question.question.termRange || result) return;
    termSelection = [term, term];
    const correct = gradeQuestion(question.question, termSelection);
    result = correct ? 'correct' : 'incorrect';
    if (!attempted && phase !== 'retry') {
      attempted = true;
      progress.record(question.question.id, correct);
    }
    logger.info('quiz', 'graded', { questionId: question.question.id, correct });
  }

  async function submitHistoryAnswer(event: SubmitEvent) {
    const wasRevealed = Boolean(result);
    if (!wasRevealed) {
      response = event.submitter?.getAttribute('value') === 'reveal' ? '' : String(year);
    }
    submitTypedAnswer(event);
    await tick();
    if (wasRevealed) balloon?.focus();
    else nextHistory?.focus();
  }

  function guessCountry(code: string | null, x: number, y: number) {
    if (question.kind !== 'country-finder' || result) return;
    const targetCode = question.targets[found.length];
    if (!targetCode) return;
    if (code !== targetCode) {
      if (phase !== 'retry') progress.record(finderId(targetCode), false);
      miss = { code, x, y };
      result = 'incorrect';
      return;
    }
    if (phase !== 'retry') progress.record(finderId(code), true);
    found = [...found, code];
    if (found.length === question.targets.length) result = 'correct';
  }

  function handleMapTap(
    event: MouseEvent,
    code: string | null,
    target?: { code: string; d: string; area: number },
  ) {
    if (question.kind !== 'country-finder' || result || !target) return;
    const svg = (event.currentTarget as SVGElement).ownerSVGElement!;
    const matrix = svg.getScreenCTM()!;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const padding = tapPadding(target.area, matrix.a);
    if (code !== target.code && padding > 0) {
      const context = document.createElement('canvas').getContext('2d')!;
      context.lineWidth = 2 * padding;
      context.lineJoin = 'round';
      if (context.isPointInStroke(new Path2D(target.d), point.x, point.y)) code = target.code;
    }
    guessCountry(code, point.x, point.y);
  }

  function handleKeyboardTap(event: KeyboardEvent, code: string | null, [x, y]: [number, number]) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    guessCountry(code, x, y);
  }

  function answerText() {
    if (question.kind === 'history') return String(question.year);
    return question.kind === 'typed' ? question.question.answer.accepted[0] : '';
  }
</script>

<svelte:head>
  <title>{daily ? 'Daily quiz' : 'Random quiz'} · Quizzes</title>
  <meta name="theme-color" content="#f6f5ef" />
</svelte:head>

{#if playing && (question.kind === 'population' || question.kind === 'timeline')}
  {#key question}
    {#if question.kind === 'population'}
      <PopulationGame countries={question.countries} quizStep={{ counter, nextLabel, onNext: advance }} />
    {:else}
      <TimelineQuiz events={question.events} quizStep={{ counter, nextLabel, onNext: advance }} />
    {/if}
  {/key}
{:else}
<main class="random-round">
  {#if !showTermPrompt}
    <header>
      <a class="back" href="/quiz/">← Quizzes</a>
      <HomeLink />
      {#if playing}
        <div class="question-meta">
          <span class="counter">{counter}</span>
          {#if question.kind === 'typed'}
            <RevisionFlagButton flagged={flagged.includes(question.question.id)} onclick={() => flagged = toggleFlag(question.question.id)} />
          {/if}
        </div>
      {/if}
    </header>
  {/if}

  {#if phase === 'offer'}
    <section class="results" aria-labelledby="results-heading">
      <h1 id="results-heading" tabindex="-1">First pass: {score} out of {questions.length}</h1>
      <p>Try the {missed.length} {missed.length === 1 ? 'question' : 'questions'} you missed.</p>
      <button class="quiz-button" type="button" onclick={beginRetry}>Retry missed questions</button>
      <button class="quiz-button secondary" type="button" onclick={showResults}>Skip retries</button>
    </section>
  {:else if phase === 'finished'}
    <section class="results" aria-labelledby="results-heading">
      {#if daily}
        <h1 id="results-heading" tabindex="-1">Daily quiz complete</h1>
        <dl class="daily-scores">
          <div><dt>First pass</dt><dd>{score} out of {questions.length}</dd></div>
          <div><dt>With retries</dt><dd>{score + recovered} out of {questions.length}</dd></div>
        </dl>
      {:else if questions.length}
        <h1 id="results-heading">Your score: {score} out of {questions.length}</h1>
      {:else}
        <h1 id="results-heading">All questions mastered!</h1>
        <p>You have mastered every question in this random pool.</p>
      {/if}
      <button class="quiz-button" type="button" onclick={restart}>Play again</button>
    </section>
  {:else if question.kind === 'country-finder'}
    <section class="country-question" aria-labelledby="prompt">
      <p class="progress">Geography · Country finder</p>
      <h1 id="prompt" tabindex="-1">Find the countries</h1>
      <p class="intro" aria-live="polite">
        {#if result === 'incorrect'}
          {miss?.code ? `That’s ${countryNames[miss.code]}.` : 'Not quite.'} You needed {countryNames[question.targets[found.length]]}.
        {:else if result === 'correct'}
          Lovely work! You found them all.
        {:else}
          Find these countries in order, with {question.targets.length} {question.targets.length === 1 ? 'tap' : 'taps'} in {question.region.name}.
        {/if}
      </p>
      {#await atlasPromise}
        <div class="map loading" role="status">Unfolding the map…</div>
      {:then atlas}
        {@const map = drawRegion(atlas, question.region)}
        {@const target = map.choices.find(country => country.code === question.targets[found.length])}
        <div class="map">
          <svg viewBox="0 0 {mapWidth} {mapHeight}">
            <defs>
              <pattern id="sea-lines" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M0 30 Q8 27 16 30 T32 30" fill="none" stroke="#ffffff" stroke-opacity=".24" stroke-width="2" />
              </pattern>
            </defs>
            <rect width={mapWidth} height={mapHeight} fill="#84b8d0" role="button" aria-disabled={Boolean(result)} tabindex={result ? -1 : 0} aria-label="Ocean, an incorrect answer" onclick={event => handleMapTap(event, null, target)} onkeydown={event => handleKeyboardTap(event, null, [mapWidth / 2, mapHeight / 2])} />
            <rect width={mapWidth} height={mapHeight} fill="url(#sea-lines)" pointer-events="none" />
            <path d={map.land} fill="#e2dac7" stroke="#766b5c" stroke-width="2" pointer-events="none" />
            {#each map.choices as country, i (country.code)}
              {@const code = country.code}
              {@const done = found.includes(code)}
              <g
                class="country"
                fill={miss && question.targets[found.length] === code ? '#d85d55' : done ? '#63ae80' : colors[i % colors.length]}
                data-country={code}
                role="button"
                aria-disabled={Boolean(result)}
                tabindex={result ? -1 : 0}
                aria-label="{countryNames[code]}{done ? ', found' : ''}"
                onclick={event => handleMapTap(event, code, target)}
                onkeydown={event => handleKeyboardTap(event, code, country.center)}
              >
                <path d={country.d} />
              </g>
            {/each}
            {#if miss}
              <g class="miss-mark" transform="translate({miss.x} {miss.y})" aria-label="Wrong tap"><circle r="17" /><path d="M-8 -8 L8 8 M8 -8 L-8 8" /></g>
            {/if}
          </svg>
          <span class="north" aria-hidden="true">N ↑</span>
        </div>
      {:catch}
        <button class="retry" type="button" onclick={() => atlasPromise = loadCountryAtlas()}>Map didn’t load. Try again</button>
      {/await}
      <div class="chips" aria-label="Countries to find">
        {#each question.targets as code (code)}
          <span class:done={found.includes(code)} class="chip">{#if found.includes(code)}✓{:else}○{/if} {countryNames[code]}</span>
        {/each}
      </div>
      {#if result}
        <button class="quiz-button" type="button" onclick={() => void advance()}>{nextLabel}</button>
      {:else}
        <p class="taps-left">{question.targets.length - found.length} {question.targets.length - found.length === 1 ? 'tap' : 'taps'} left</p>
      {/if}
    </section>
  {:else if question.kind === 'history'}
    <section class="history-question" aria-labelledby="prompt">
      <p class="progress">History · Headlines</p>
      <h1 id="prompt" tabindex="-1">What year was it?</h1>
      <ol class="headlines" aria-label="Headlines from the same year">
          {#each question.clues as clue, index (clue.title)}
          <li>
            <button class="headline" type="button" popovertarget={`summary-${index}`}>
              <span aria-hidden="true">{index + 1}</span>{clue.title}
            </button>
            <div popover="auto" id={`summary-${index}`}>{clue.summary}</div>
          </li>
        {/each}
      </ol>
      <form onsubmit={submitHistoryAnswer}>
        {#if !result}
          <BalloonYearPicker bind:year bind:surface={balloon} />
        {/if}
        <p role="status" id="feedback">
          {#if result === 'correct'}Spot on! It was <strong>{question.year}</strong>.
          {:else if result === 'incorrect'}It was <strong>{question.year}</strong>. Your guess of {response} was {Math.abs(Number(response) - question.year)} {Math.abs(Number(response) - question.year) === 1 ? 'year' : 'years'} off.
          {:else if result === 'revealed'}It was <strong>{question.year}</strong>.{/if}
        </p>
        {#if result}
          <button class="quiz-button quiz-submit" type="submit" bind:this={nextHistory}>
            {nextLabel}
          </button>
        {:else}
          <div class="year-actions">
            <button class="quiz-button" type="submit" value="reveal">Reveal year</button>
            <button class="quiz-button" type="submit">Check year</button>
          </div>
        {/if}
      </form>
    </section>
  {:else if question.kind === 'maori'}
    {@const { word, direction } = question}
    {@const toMaori = direction === 'en-mi'}
    <section class="typed-question" aria-labelledby="prompt">
      <p class="progress">Languages · Māori</p>
      <h1 id="prompt" tabindex="-1">
        Translate into {toMaori ? 'Māori' : 'English'}
        <span lang={toMaori ? 'en' : 'mi'}>{toMaori ? word.english : word.maori}</span>
      </h1>
      {#if word.context}<p id="translation-context">{word.context}</p>{/if}
      <form onsubmit={submitMaoriAnswer}>
        <label for="answer">Your answer</label>
        <input id="answer" bind:this={input} bind:value={response} readonly={Boolean(result)} aria-invalid={result === 'incorrect'} aria-describedby={word.context ? 'prompt translation-context feedback' : 'prompt feedback'} autocomplete="off" spellcheck="false" />
        {#if toMaori && !result}
          <div class="macrons" aria-label="Insert a macron vowel">
            {#each ['ā', 'ē', 'ī', 'ō', 'ū'] as vowel (vowel)}
              <button type="button" onclick={() => { response += vowel; input?.focus(); }}>{vowel}</button>
            {/each}
          </div>
        {/if}
        <p role="status" id="feedback" class:incorrect={result === 'incorrect'}>
          {#if result}
            {result === 'correct' ? 'Correct!' : result === 'incorrect' ? 'Not quite.' : ''}
            The answer is <strong lang={toMaori ? 'mi' : 'en'}>{maoriAnswerOptions(word, direction)[0]}</strong>.
          {/if}
        </p>
        <button class="quiz-button quiz-submit" type="submit">{result ? nextLabel : 'Check answer'}</button>
      </form>
    </section>
  {:else if question.kind === 'typed'}
    <section class="typed-question" aria-labelledby="prompt">
      {#if showTermPrompt}
        {#key question.question.id}
          <PresidentialTermPrompt question={question.question} {counter}
            flagged={flagged.includes(question.question.id)} onToggleFlag={() => flagged = toggleFlag(question.question.id)} />
        {/key}
      {:else}
        <p class="progress">{question.question.category.metacategory.name} · {question.question.category.name}</p>
        {#if question.question.presidentMode === 'name'}
          <PresidentPrompt question={question.question} />
        {:else}
          <div class="visual-clue">
            {#if question.question.nzLocation}
              <NewZealandMap location={question.question.nzLocation} />
            {:else if question.question.mapCode}
              <CountryMap code={question.question.mapCode} />
            {:else if question.question.flagCode}
              <img class="flag" src={`https://flagcdn.com/w640/${question.question.flagCode}.png`} alt="Country flag" />
            {:else}
              <img src={landscape} alt="" />
            {/if}
          </div>
          <h1 id="prompt" tabindex="-1">
            {#if question.question.nzPlaceType && question.question.nzPlaceIcon}
              <PlaceTypePrompt type={question.question.nzPlaceType} icon={question.question.nzPlaceIcon} />
            {:else}
              {#each question.question.clues as clue (clue.id)}<span>{clue.text}</span>{/each}
            {/if}
          </h1>
        {/if}
      {/if}
      <form onsubmit={submitTypedAnswer} class:term-form={question.question.termRange}>
        {#if question.question.termRange}
          {#key question.question.id}
            <PresidentialTermPicker bind:selection={termSelection} revealedRange={result ? question.question.termRange : undefined} onChoose={selectPresidentialTerm} onNext={() => advance()} lastQuestion={current === round.length - 1} nextButtonLabel={nextLabel} />
          {/key}
        {:else}
          <label for="answer">Your answer</label>
          <input id="answer" bind:this={input} bind:value={response} oninput={() => { if (!daily) result = undefined; }} readonly={daily ? Boolean(result) : result === 'correct'} aria-describedby="prompt feedback" aria-invalid={result === 'incorrect'} autocomplete="off" spellcheck="false" placeholder="Type your answer" />
          <p role="status" id="feedback" class:incorrect={result === 'incorrect'}>
            {#if result === 'correct'}Correct! The answer is {answerText()}.
            {:else if result === 'incorrect'}Not quite. The correct answer is {answerText()}.
            {:else if result === 'revealed'}The answer is {answerText()}.{/if}
          </p>
          <button class="quiz-button quiz-submit" type="submit">
            {#if result}
              {nextLabel}
            {:else}
              Check answer
            {/if}
          </button>
        {/if}
      </form>
    </section>
  {/if}
</main>
{/if}

<style>
  :global(body) { margin: 0; min-height: 100vh; color: #173c33; background: #f6f5ef; font-family: system-ui, sans-serif; }
  .random-round { width: min(100% - 2rem, 46rem); margin: auto; padding: 1rem 0 2rem; }
  header { display:flex; align-items:center; justify-content:space-between; gap:1rem; min-height:3rem; margin-bottom:1rem; }
  header .back { color:inherit; text-decoration:none; }
  .counter { font-size:.85rem; font-weight:600; color:#536c60; }
  .daily-scores { display:grid; grid-template-columns:repeat(2, 1fr); gap:1rem; }
  .daily-scores div { padding:1rem; border-radius:.7rem; background:#edf6ed; }
  .daily-scores dd { margin:.4rem 0 0; font-size:1.15rem; font-weight:700; }
  .results .secondary { background:#edf6ed; color:#173c33; }
  .results .secondary:hover { background:#dcecdf; }
  .macrons { display:flex; flex-wrap:wrap; gap:.4rem; margin-top:.5rem; }
  .macrons button { padding:.4rem .7rem; color:inherit; font:inherit; border:1px solid #869c92; border-radius:.4rem; background:#fffefa; }
  section { overflow:hidden; border-radius:1.2rem; padding:clamp(1.25rem,5vw,2.25rem); background:#fffefa; box-shadow:0 1px 3px #173c3312,0 16px 40px #173c330d; }
  .progress { margin:0 0 1rem; font-size:.74rem; font-weight:700; color:#536c60; text-transform:uppercase; letter-spacing:.13em; }
  h1 { margin:.5rem 0 1.5rem; font:500 clamp(2rem,7vw,2.75rem)/1.1 Georgia,serif; letter-spacing:-.035em; text-wrap:balance; }
  h1 span { display:block; }
  .visual-clue { overflow:hidden; border-radius:.8rem; background:#f2f2ee; }
  .visual-clue > img { display:block; width:100%; }
  .flag { box-sizing:border-box; height:14rem; padding:1.5rem; object-fit:contain; }
  form { margin-top:1.5rem; }
  .typed-question:has(.term-form) { background: transparent; box-shadow: none; padding-top: 0; }
  .question-meta { display: flex; align-items: center; gap: .35rem; }
  .term-form { margin-top: .8rem; }
  .term-form .quiz-submit { background: #202e48; }
  .term-form .quiz-submit:hover { background: #344865; }
  label { display:block; margin-bottom:.5rem; font-size:.9rem; font-weight:600; }
  input { box-sizing:border-box; width:100%; border:1px solid #869c92; border-radius:.7rem; padding:.95rem 1rem; color:inherit; font:inherit; }
  input[aria-invalid="true"] { border-color:#a24225; }
  input:read-only { background:#edf6ed; }
  #feedback { min-height:1.3rem; margin:.8rem 0 0; font-size:.93rem; font-weight:500; }
  #feedback.incorrect { color:#a24225; }
  .intro { margin:.2rem 0 1rem; text-align:center; }
  .map { position:relative; width:100%; border:5px solid #30271e; border-radius:1.1rem; overflow:hidden; background:#84b8d0; box-shadow:5px 7px #30271e35; touch-action:manipulation; }
  .map svg { display:block; width:100%; height:auto; }
  .country { stroke:#30271e; stroke-width:2.5; stroke-linejoin:round; cursor:pointer; transition:fill .15s,filter .15s; }
  .country[aria-disabled="true"] { cursor:default; }
  .country[aria-disabled="false"]:hover, .country:focus-visible { filter:brightness(1.1); stroke-width:4; }
  .miss-mark { pointer-events:none; }
  .miss-mark circle { fill:#fff8e8; stroke:#30271e; stroke-width:3; }
  .miss-mark path { fill:none; stroke:#ce5449; stroke-width:5; stroke-linecap:round; }
  .north { pointer-events:none; position:absolute; right:.4rem; top:.4rem; padding:.25rem .4rem; border-radius:1rem; background:#fff8e8d9; font:bold .85rem system-ui; }
  .chips { display:flex; justify-content:center; flex-wrap:wrap; gap:.55rem; margin-top:1rem; }
  .chip { min-height:2.5rem; padding:.55rem 1rem; border:2px solid #30271e; border-radius:999px; background:#fffdf5; font-size:1rem; box-shadow:2px 3px #30271e20; }
  .chip.done { background:#63ae80; }
  .taps-left { min-height:1.4rem; margin:.65rem 0 0; text-align:center; }
  .year-actions { display:flex; flex-wrap:wrap; gap:.55rem; justify-content:center; }
  .headlines { display:grid; gap:.8rem; padding:0; list-style:none; }
  .headlines li { position:relative; font:1.1rem/1.4 Georgia,serif; }
  .headline { display:flex; align-items:flex-start; gap:.7rem; width:100%; border:0; padding:0; color:inherit; background:transparent; text-align:left; font:inherit; cursor:pointer; }
  .headline span { display:grid; flex:none; width:1.65rem; height:1.65rem; place-items:center; border-radius:50%; color:#fffefa; background:#765d35; font:600 .8rem system-ui,sans-serif; }
  .headlines [popover] { max-width:min(24rem,calc(100vw - 3rem)); padding:.85rem 1rem; border:1px solid #b9aa8d; border-radius:.7rem; color:#30271e; background:#fffdf5; box-shadow:0 8px 24px #30271e22; font:1rem/1.45 Georgia,serif; }
  .retry { display:block; margin:2rem auto; padding:.8rem 1rem; }
  @media (max-width:520px) {
    .random-round { width:calc(100% - 1rem); padding-top:.5rem; }
    .map { border-width:4px; border-radius:.9rem; }
    .random-round:has(.term-form) { position:fixed; inset:0; z-index:2; display:flex; flex-direction:column; width:100%; padding:env(safe-area-inset-top) 0 0; background:transparent; }
    .random-round:has(.term-form) > section { flex:1; min-height:0; padding:0; border-radius:0; }
    .typed-question :global(.term-prompt) { height:calc(100% - 64svh); container-type:size; }
    .term-form { position:fixed; z-index:3; inset:auto 0 0; height:64dvh; height:64svh; margin:0; padding:0; background:transparent; }
    .term-form :global(.ballot) { display:flex; flex-direction:column; height:100%; box-sizing:border-box; }
    .term-form :global(.dial) { --wheel-limit:64dvh; min-height:0; }
  }
</style>
