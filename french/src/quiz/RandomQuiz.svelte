<script lang="ts">
  import { submitQuizAnswer, type GradedAnswer, type RankingResult } from './quiz-submission';
  import { localDate } from './activity';
  import type { DailyActivity } from './activity-storage';
  import { decodeQuestion, gradeDailyStep, isLocked, missedIndices, nextDailyStep, scoreOf,
    type DailySession, type DailyStep, type Feedback, type MapDraft } from './daily-session';
  import { recordRecentAnswer } from './answer-history';
  import { isQuizOwner, recordQuizProgressChange, subscribeToQuizProgress } from './sync/store';
  import { readFlags as refreshFlags } from './flag-storage';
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
  import SentenceHints from './SentenceHints.svelte';
  import landscape from './landscape.svg';
  import { chooseRandomQuizQuestions, dailyLength, randomQuestionIds, type RandomQuizQuestion } from './random-questions';
  import { drawQuizRound, orderingHistorySize } from './recent-round';
  import { readFlags, toggleFlag } from './flag-storage';
  import RevisionFlagButton from './RevisionFlagButton.svelte';
  import ElementRecall from './periodic-table/ElementRecall.svelte';

  let { groupId, session, practiceOnly = false, commitDaily, replayDaily }: {
    groupId?: string;
    session?: DailySession;
    practiceOnly?: boolean;
    commitDaily?: (session: DailySession) => boolean;
    replayDaily?: () => void;
  } = $props();
  const daily = $derived(session !== undefined);

  const progress = createQuizProgress();
  let flagged = $state(readFlags());
  function createRound() {
    const maoriPasses = readMaoriProgress()?.passed;
    const mode = practiceOnly ? 'revision-random' : `random.${groupId ?? 'all'}`;
    return drawQuizRound(populationHistoryMode, recentCountries =>
      drawQuizRound(mode, recent =>
        chooseRandomQuizQuestions(10, groupId, Math.random, practiceOnly ? {} : progress.read(),
          practiceOnly ? new Set(flagged) : undefined, maoriPasses, new Set([...recent, ...recentCountries])),
      randomQuestionIds),
    item => item.kind === 'population' ? randomQuestionIds(item) : [], orderingHistorySize);
  }
  const initialQuestions = untrack(() => session ? [] : createRound());
  let randomQuestions = $state.raw(initialQuestions);
  let randomCurrent = $state(0);
  let randomFinished = $state(!initialQuestions.length);
  let randomScore = $state(0);
  const questions = $derived(session ? session.questions.map(item => decodeQuestion(item)!) : randomQuestions);
  const phase = $derived(session?.phase ?? (randomFinished ? 'finished' : 'first'));
  const missed = $derived(session ? missedIndices(session).map(index => questions[index]) : []);
  const score = $derived(session ? scoreOf(session.firstResults) : randomScore);
  const recovered = $derived(session ? scoreOf(session.retryResults) : 0);
  const playing = $derived(phase === 'first' || phase === 'retry');
  const round = $derived(phase === 'retry' ? missed : questions);
  const current = $derived(session?.current ?? randomCurrent);
  const question = $derived(round[current]);
  const showTermPrompt = $derived(playing && question?.kind === 'typed' && question.question.presidentMode === 'years');
  const elementRecall = $derived(playing && question?.kind === 'typed' && question.question.elementRecall);
  const counter = $derived(`${phase === 'retry' ? 'Retry' : 'Question'} ${current + 1} of ${round.length}`);
  const nextLabel = $derived(current < round.length - 1 ? 'Next question' :
    daily && phase === 'first' ? 'Finish first pass' : 'See your score');
  const step = $derived(session?.step);
  const typedStep = $derived(step?.kind === 'typed' || step?.kind === 'maori' ? step : undefined);
  let randomResponse = $state('');
  const response = $derived(session ? typedStep?.response ?? '' : randomResponse);
  let termSelection = $state<PresidentialTermRange>();
  const selection = $derived(session
    ? typedStep?.feedback && typedStep.term !== undefined ? [typedStep.term, typedStep.term] as PresidentialTermRange : undefined
    : termSelection);
  let randomResult = $state<Feedback>();
  const result = $derived(session ? typedStep?.feedback : randomResult);
  let attempted = false;
  let activityRecorded = false;
  let input = $state<HTMLInputElement>();

  function saveDraft(draft: DailyStep) {
    if (session && !isLocked(session)) commitDaily?.({ ...session, step: draft });
  }

  function setResponse(value: string) {
    if (session && (question.kind === 'typed' || question.kind === 'maori')) {
      saveDraft({ kind: question.kind, response: value });
    } else {
      randomResponse = value;
      if (question.kind === 'typed') randomResult = undefined;
    }
  }

  function saveTermDraft(term: number) {
    saveDraft({ kind: 'typed', response: '', term });
  }

  function activityEntry(quiz: DailyActivity['quiz'], credits: number, part: string): DailyActivity[] {
    if (!credits || !session || phase !== 'first') return [];
    return [{ id: `${session.attemptId}:${current}:${part}`, date: localDate(), quiz, credits, dailyComplete: false, at: Date.now() }];
  }

  function gradeDaily(draft: DailyStep, correct: boolean, quiz: DailyActivity['quiz'], credits: DailyActivity[]) {
    if (!session) return false;
    const effects = [...credits];
    if (phase === 'first' && current + 1 === dailyLength) {
      effects.push({
        id: `${session.attemptId}:${current}:complete`, date: session.day, quiz, credits: 0, dailyComplete: true, at: Date.now(),
      });
    }
    const graded = gradeDailyStep(session, draft, correct, effects);
    return graded !== session && commitDaily?.(graded) && phase === 'first';
  }

  function recordActivity(answer: GradedAnswer) {
    if (activityRecorded) return;
    activityRecorded = true;
    submitQuizAnswer('random', answer);
  }

  function recordOrderingAnswer(result: RankingResult, ranks?: (number | null)[]) {
    if (question.kind !== 'population' && question.kind !== 'timeline') return;
    const correct = result.correct === result.total;
    if (session && ranks) {
      const kind = question.kind;
      const first = gradeDaily({ kind, ranks, score: result.correct }, correct, kind,
        activityEntry(kind, Number(correct), 'grade'));
      if (first) {
        if (question.kind === 'population') {
          question.countries.forEach((country, index) =>
            recordRecentAnswer(country.code, ranks[index] === country.correctRank));
        } else {
          const sorted = [...question.events].sort((a, b) => a.year - b.year);
          question.events.forEach((event, index) =>
            recordRecentAnswer(String(event.year), ranks[index] === sorted.indexOf(event) + 1));
        }
      }
    } else if (!session) {
      recordActivity([question.kind, result]);
    }
  }

  function recordDailyTap(target: string, correct: boolean, draft: MapDraft) {
    if (!session || question.kind !== 'country-finder' || isLocked(session)) return;
    const last = !correct || draft.found.length === question.targets.length;
    const effects = correct && draft.found.length === question.targets.length
      ? activityEntry('country-finder', 1, 'grade') : [];
    const mapStep: DailyStep = { kind: 'country-finder', ...draft };
    const first = last ? gradeDaily(mapStep, correct, 'country-finder', effects)
      : commitDaily?.({ ...session, step: mapStep, pendingActivity: [...session.pendingActivity, ...effects] }) && phase === 'first';
    if (first) progress.record(finderId(target), correct);
  }

  onMount(() => {
    const unsubscribe = subscribeToQuizProgress(() => {
      if (isQuizOwner()) flagged = refreshFlags();
    });
    if (session) void focusDailyPrompt(true);
    return unsubscribe;
  });

  function restart() {
    if (session) return replayDaily?.();
    randomQuestions = createRound();
    randomCurrent = 0;
    randomScore = 0;
    randomFinished = !randomQuestions.length;
    resetAnswer();
  }

  function resetAnswer() {
    randomResponse = '';
    termSelection = undefined;
    randomResult = undefined;
    attempted = false;
    activityRecorded = false;
  }

  async function focusDailyPrompt(restored = false) {
    await tick();
    window.scrollTo(0, 0);
    const next = restored && session && playing && isLocked(session)
      ? [...document.querySelectorAll('button')].find(button => button.textContent?.trim().startsWith(nextLabel))
      : undefined;
    (next || document.querySelector<HTMLElement>('#prompt, #ordering-title, #results-heading'))?.focus({ preventScroll: true });
  }

  function beginRetry() {
    if (session?.phase === 'offer' && commitDaily?.({ ...session, phase: 'retry' })) void focusDailyPrompt();
  }

  function showResults() {
    if (session?.phase === 'offer' && commitDaily?.({ ...session, phase: 'finished' })) void focusDailyPrompt();
  }

  async function advance(correct = result === 'correct') {
    if (!playing) return;
    if (session) {
      const next = nextDailyStep(session);
      if (next !== session && commitDaily?.(next)) await focusDailyPrompt();
      return;
    }
    if (correct) randomScore++;
    if (current === round.length - 1) {
      randomFinished = true;
      return;
    }
    randomCurrent++;
    resetAnswer();
    await tick();
    const next = round[current];
    if (next.kind === 'history' || next.kind === 'country-finder' || (next.kind === 'typed' && next.question.presidentMode === 'years')) {
      document.getElementById('prompt')?.focus();
    } else input?.focus();
  }

  function gradeTyped(term?: number) {
    if (question.kind !== 'typed') return;
    const selected = term === undefined ? undefined : [term, term] as PresidentialTermRange;
    const blank = !selected && !response.trim();
    const correct = !blank && gradeQuestion(question.question, selected ?? response);
    const feedback = blank ? 'revealed' : correct ? 'correct' : 'incorrect';
    const quiz = question.question.category.id;
    if (session) {
      if (gradeDaily({ kind: 'typed', response, term, feedback }, correct, quiz, activityEntry(quiz, Number(correct), 'grade'))) {
        progress.record(question.question.id, correct);
      }
    } else {
      termSelection = selected;
      randomResult = feedback;
      recordActivity([quiz, correct]);
      if (!attempted) {
        attempted = true;
        progress.record(question.question.id, correct);
      }
    }
    if (!blank) logger.info('quiz', 'graded', { questionId: question.question.id, correct });
  }

  function submitTypedAnswer(event: SubmitEvent) {
    event.preventDefault();
    if (result) void advance();
    else gradeTyped();
  }

  function submitMaoriAnswer(event: SubmitEvent) {
    event.preventDefault();
    if (question.kind !== 'maori') return;
    if (result) {
      void advance();
      return;
    }
    const correct = !!response.trim() && gradeMaoriAnswer(question.word, question.direction, response);
    const feedback = !response.trim() ? 'revealed' : correct ? 'correct' : 'incorrect';
    if (session) {
      if (gradeDaily({ kind: 'maori', response, feedback }, correct, 'maori', activityEntry('maori', Number(correct), 'grade'))) {
        recordRecentAnswer(randomQuestionIds(question)[0], correct);
      }
    } else {
      randomResult = feedback;
      recordRecentAnswer(randomQuestionIds(question)[0], correct);
      recordActivity(['maori', correct]);
    }
  }

  function selectPresidentialTerm(term: number) {
    if (question.kind === 'typed' && question.question.termRange && !result) gradeTyped(term);
  }

  function recordHistoryAnswer({ year, guess, correct }: { year: number; guess: number | undefined; correct: boolean }) {
    if (session) {
      if (gradeDaily({ kind: 'history', year: guess ?? year, revealed: true }, correct, 'headlines',
        activityEntry('headlines', Number(correct), 'grade'))) progress.record(historyId(year), correct);
    } else {
      recordActivity(['headlines', correct]);
      progress.record(historyId(year), correct);
    }
    if (guess !== undefined) logger.info('quiz', 'graded', { questionId: historyId(year), correct });
  }

  function recordCountryAttempt(target: string, correct: boolean) {
    if (session) return;
    progress.record(finderId(target), correct);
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
  {#key `${phase}:${current}`}
    {#if question.kind === 'population'}
      <PopulationGame countries={question.countries} quizStep={{ counter, nextLabel, recordAnswers: !session, onAnswer: recordOrderingAnswer, onNext: advance,
        draft: step?.kind === question.kind ? step : undefined,
        onDraft: session ? draft => saveDraft({ kind: 'population', ...draft }) : undefined }} />
    {:else if question.kind === 'timeline'}
      <TimelineQuiz events={question.events} quizStep={{ counter, nextLabel, recordAnswers: !session, onAnswer: recordOrderingAnswer, onNext: advance,
        draft: step?.kind === question.kind ? step : undefined,
        onDraft: session ? draft => saveDraft({ kind: 'timeline', ...draft }) : undefined }} />
    {:else if question.kind === 'history'}
      <HistoryQuiz quizStep={{ question, counter, nextLabel, onAnswer: recordHistoryAnswer, onNext: advance,
        draft: step?.kind === 'history' ? step : undefined,
        onDraft: session ? year => saveDraft({ kind: 'history', year, revealed: false }) : undefined }} />
    {:else}
      <CountryGuesser quizStep={{ question, counter, nextLabel, onAttempt: recordCountryAttempt,
        onAnswer: correct => { if (correct) recordActivity(['country-finder', true]); }, onNext: advance,
        draft: step?.kind === 'country-finder' ? step : undefined, onDailyTap: session ? recordDailyTap : undefined }} />
    {/if}
  {/key}
{:else}
<main class="random-round" class:element-round={Boolean(elementRecall)}>
  {#if !showTermPrompt}
    <header>
      <a class="back" href="/quiz/">← Quizzes</a>
      <HomeLink />
      {#if playing && !elementRecall}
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
    {@const solution = maoriAnswerOptions(word, direction)[0]}
    <section class="typed-question" aria-labelledby="prompt">
      <p class="progress">Languages · Māori</p>
      <h1 id="prompt" tabindex="-1">
        Translate into {toMaori ? 'Māori' : 'English'}
        {#if !toMaori && word.sentenceHints}
          {#key question}
            <SentenceHints segments={word.sentenceHints} lang="mi" punctuation="." answerInput={input} />
          {/key}
        {:else}
          <span lang={toMaori ? 'en' : 'mi'}>{toMaori ? word.english : word.maori}</span>
        {/if}
      </h1>
      {#if !word.sentenceHints && word.context}<p id="translation-context">{word.context}</p>{/if}
      <form onsubmit={submitMaoriAnswer}>
        <label for="answer">Your answer</label>
        <input id="answer" bind:this={input} value={response} oninput={event => setResponse(event.currentTarget.value)} readonly={Boolean(result)} aria-invalid={result === 'incorrect'} aria-describedby={!word.sentenceHints && word.context ? 'prompt translation-context feedback' : 'prompt feedback'} autocomplete="off" autocorrect="off" spellcheck="false" />
        {#if toMaori && !result}
          <div class="macrons" aria-label="Insert a macron vowel">
            {#each ['ā', 'ē', 'ī', 'ō', 'ū'] as vowel (vowel)}
              <button type="button" onclick={() => { setResponse(response + vowel); input?.focus(); }}>{vowel}</button>
            {/each}
          </div>
        {/if}
        <p role="status" id="feedback" class:incorrect={result === 'incorrect'}>
          {#if result}
            {result === 'correct' ? 'Correct!' : result === 'incorrect' ? 'Not quite.' : ''}
            The answer is <strong lang={toMaori ? 'mi' : 'en'}>{solution}</strong>{solution.endsWith('.') ? '' : '.'}
          {/if}
        </p>
        <button class="quiz-button quiz-submit" type="submit">{result ? nextLabel : 'Check answer'}</button>
      </form>
    </section>
  {:else if question.kind === 'typed'}
    {#if elementRecall}
      {#key question.question.id}
        <ElementRecall recall={elementRecall} {counter} {response} onResponse={setResponse} {result}
          {nextLabel} onsubmit={submitTypedAnswer} bind:input
          flagged={flagged.includes(question.question.id)} onToggleFlag={() => flagged = toggleFlag(question.question.id)} />
      {/key}
    {:else}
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
            <PresidentialTermPicker selection={selection} initialPosition={typedStep?.term} onPosition={session ? saveTermDraft : undefined} revealedRange={result ? question.question.termRange : undefined} onChoose={selectPresidentialTerm} onNext={() => advance()} lastQuestion={current === round.length - 1} nextButtonLabel={nextLabel} />
          {/key}
        {:else}
          <label for="answer">Your answer</label>
          <input id="answer" bind:this={input} value={response} oninput={event => setResponse(event.currentTarget.value)} readonly={daily ? Boolean(result) : result === 'correct'} aria-describedby="prompt feedback" aria-invalid={result === 'incorrect'} autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Type your answer" />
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
  {/if}
</main>
{/if}

<style>
  :global(body) { margin: 0; min-height: 100vh; color: #173c33; background: #f6f5ef; font-family: system-ui, sans-serif; }
  .random-round { width: min(100% - 2rem, 46rem); margin: auto; padding: 1rem 0 2rem; }
  .random-round.element-round { width: min(100% - 1.5rem, 41rem); }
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
