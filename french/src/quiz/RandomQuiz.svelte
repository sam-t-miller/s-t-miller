<script lang="ts">
  import { submitQuizAnswer, type GradedAnswer, type RankingResult } from './quiz-submission';
  import { recordRecentAnswer } from './answer-history';
  import { onMount, tick, untrack } from 'svelte';
  import './quiz-button.css';
  import HomeLink from '../shared/HomeLink.svelte';
  import CountryGuesser from './CountryGuesser.svelte';
  import HistoryQuiz from './history/HistoryQuiz.svelte';
  import { logger } from '../shared/logger';
  import { gradeQuestion } from './grade';
  import { finderId } from './country-regions';
  import { createQuizProgress } from './progress-storage';
  import PresidentialTermPrompt from './history/PresidentialTermPrompt.svelte';
  import PresidentPrompt from './history/PresidentPrompt.svelte';
  import PresidentialTermPicker from './history/PresidentialTermPicker.svelte';
  import type { PresidentialTermRange } from './history/president-questions';
  import { historyId } from './history/questions';
  import CountryMap from './maps/CountryMap.svelte';
  import NewZealandMap from './new-zealand/NewZealandMap.svelte';
  import PlaceTypePrompt from './new-zealand/PlaceTypePrompt.svelte';
  import PopulationGame from './population/PopulationGame.svelte';
  import { populationHistoryMode } from './population/round';
  import TimelineQuiz from './history/TimelineQuiz.svelte';
  import { gradeMaoriAnswer, maoriAnswerOptions, readMaoriProgress } from './maori-course';
  import landscape from './landscape.svg';
  import { chooseDailyQuizQuestions, chooseRandomQuizQuestions, dailyLength, randomQuestionIds, type RandomQuizQuestion } from './random-questions';
  import { drawQuizRound, orderingHistorySize } from './recent-round';
  import { readFlags, toggleFlag } from './flag-storage';
  import RevisionFlagButton from './RevisionFlagButton.svelte';

  let { groupId, daily = false, practiceOnly = false }: { groupId?: string; daily?: boolean; practiceOnly?: boolean } = $props();

  const progress = createQuizProgress();
  let flagged = $state(readFlags());
  function createRound() {
    const maoriPasses = readMaoriProgress()?.passed;
    if (daily) return chooseDailyQuizQuestions(new Date(), maoriPasses);
    const mode = practiceOnly ? 'revision-random' : `random.${groupId ?? 'all'}`;
    return drawQuizRound(populationHistoryMode, recentCountries =>
      drawQuizRound(mode, recent =>
        chooseRandomQuizQuestions(10, groupId, Math.random, practiceOnly ? {} : progress.read(),
          practiceOnly ? new Set(flagged) : undefined, maoriPasses, new Set([...recent, ...recentCountries])),
      randomQuestionIds),
    item => item.kind === 'population' ? randomQuestionIds(item) : [], orderingHistorySize);
  }
  const initialQuestions = untrack(createRound);
  let questions = $state.raw(initialQuestions);
  let phase = $state<'first' | 'offer' | 'retry' | 'finished'>(initialQuestions.length ? 'first' : 'finished');
  let missed = $state.raw<RandomQuizQuestion[]>([]);
  let recovered = $state(0);
  const playing = $derived(phase === 'first' || phase === 'retry');
  const round = $derived(phase === 'retry' ? missed : questions);
  let current = $state(0);
  let question = $derived(round[current]);
  let score = $state(0);
  const showTermPrompt = $derived(playing && question?.kind === 'typed' && question.question.presidentMode === 'years');
  const counter = $derived(`${phase === 'retry' ? 'Retry' : 'Question'} ${current + 1} of ${round.length}`);
  const nextLabel = $derived(current < round.length - 1 ? 'Next question' :
    daily && phase === 'first' ? 'Finish first pass' : 'See your score');
  let response = $state('');
  let termSelection = $state<PresidentialTermRange>();
  let result = $state<'correct' | 'incorrect' | 'revealed' | undefined>();
  let attempted = false;
  let activityRecorded = false;

  const source = $derived(daily ? 'daily' : 'random');

  function recordActivity(answer: GradedAnswer) {
    if (phase !== 'first' || activityRecorded) return;
    activityRecorded = true;
    submitQuizAnswer(source, answer, daily && current + 1 === dailyLength);
  }

  function recordOrderingAnswer(result: RankingResult) {
    if (question.kind === 'population') {
      recordActivity(['population', result]);
    } else if (question.kind === 'timeline') {
      recordActivity(['timeline', result]);
    }
  }

  function completeCountryQuestion() {
    // Each target is graded separately. This also records a completed Daily
    // first pass when its final question is Country Finder.
    recordActivity(['country-finder', false]);
  }
  let input = $state<HTMLInputElement>();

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
    activityRecorded = false;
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
    if (next.kind === 'history' || next.kind === 'country-finder' || (next.kind === 'typed' && next.question.presidentMode === 'years')) {
      document.getElementById('prompt')?.focus();
    }
    else input?.focus();
  }

  function submitTypedAnswer(event: SubmitEvent) {
    event.preventDefault();
    if (question.kind !== 'typed') return;
    if (result) {
      void advance();
      return;
    }
    if (!termSelection && !response.trim()) {
      result = 'revealed';
      recordActivity([question.question.category.id, false]);
      if (!attempted && phase !== 'retry') {
        attempted = true;
        progress.record(question.question.id, false);
      }
      return;
    }

    const correct = gradeQuestion(question.question, termSelection ?? response);
    result = correct ? 'correct' : 'incorrect';
    recordActivity([question.question.category.id, correct]);
    if (!attempted && phase !== 'retry') {
      attempted = true;
      progress.record(question.question.id, correct);
    }
    logger.info('quiz', 'graded', { questionId: question.question.id, correct });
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
    if (phase === 'first') recordRecentAnswer(randomQuestionIds(question)[0], result === 'correct');
    recordActivity(['maori', result === 'correct']);
  }

  function selectPresidentialTerm(term: number) {
    if (question.kind !== 'typed' || !question.question.termRange || result) return;
    termSelection = [term, term];
    const correct = gradeQuestion(question.question, termSelection);
    result = correct ? 'correct' : 'incorrect';
    recordActivity([question.question.category.id, correct]);
    if (!attempted && phase !== 'retry') {
      attempted = true;
      progress.record(question.question.id, correct);
    }
    logger.info('quiz', 'graded', { questionId: question.question.id, correct });
  }

  function recordHistoryAnswer({ year, guess, correct }: { year: number; guess: number | undefined; correct: boolean }) {
    recordActivity(['headlines', correct]);
    const questionId = historyId(year);
    if (phase !== 'retry') recordRecentAnswer(questionId, correct);
    if (phase !== 'retry') progress.record(questionId, correct);
    if (guess !== undefined) logger.info('quiz', 'graded', { questionId, correct });
  }

  function recordCountryAttempt(target: string, correct: boolean) {
    if (phase !== 'first') return;
    recordRecentAnswer(finderId(target), correct);
    progress.record(finderId(target), correct);
    submitQuizAnswer(source, ['country-finder', correct]);
  }

  function answerText() {
    return question.kind === 'typed' ? question.question.answer.accepted[0] : '';
  }
</script>

<svelte:head>
  <title>{daily ? 'Daily quiz' : 'Random quiz'} · Quizzes</title>
  <meta name="theme-color" content="#f6f5ef" />
</svelte:head>

{#if playing && (question.kind === 'population' || question.kind === 'timeline' || question.kind === 'history' || question.kind === 'country-finder')}
  {#key question}
    {#if question.kind === 'population'}
      <PopulationGame countries={question.countries} quizStep={{ counter, nextLabel, recordAnswers: phase !== 'retry', onAnswer: recordOrderingAnswer, onNext: advance }} />
    {:else if question.kind === 'timeline'}
      <TimelineQuiz events={question.events} quizStep={{ counter, nextLabel, recordAnswers: phase !== 'retry', onAnswer: recordOrderingAnswer, onNext: advance }} />
    {:else if question.kind === 'history'}
      <HistoryQuiz quizStep={{ question, counter, nextLabel, onAnswer: recordHistoryAnswer, onNext: advance }} />
    {:else}
      <CountryGuesser quizStep={{ question, counter, nextLabel, onAttempt: recordCountryAttempt, onAnswer: completeCountryQuestion, onNext: advance }} />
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
              <img class="flag" src={`/quiz/flags/${question.question.flagCode}.png`} alt="Country flag" />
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
  @media (max-width:520px) {
    .random-round { width:calc(100% - 1rem); padding-top:.5rem; }
    .random-round:has(.term-form) { position:fixed; inset:0; z-index:2; display:flex; flex-direction:column; width:100%; padding:env(safe-area-inset-top) 0 0; background:transparent; }
    .random-round:has(.term-form) > section { flex:1; min-height:0; padding:0; border-radius:0; }
    .typed-question :global(.term-prompt) { height:calc(100% - 64svh); container-type:size; }
    .term-form { position:fixed; z-index:3; inset:auto 0 0; height:64dvh; height:64svh; margin:0; padding:0; background:transparent; }
    .term-form :global(.ballot) { display:flex; flex-direction:column; height:100%; box-sizing:border-box; }
    .term-form :global(.dial) { --wheel-limit:64dvh; min-height:0; }
  }
</style>
