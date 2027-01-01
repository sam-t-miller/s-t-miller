<script lang="ts">
  import AppUpdate from '../shared/AppUpdate.svelte';
  import { submitQuizAnswer } from './quiz-submission';
  import { readActivity, subscribeToActivity } from './activity-storage';
  import {
    correctCount, currentStreak, dailyGoal, localDate, type ActivityDay, type QuizId,
  } from './activity';
  import { activityQuizzes, standaloneQuizzes } from './activity-quizzes';
  import QuizActivity from './QuizActivity.svelte';
  import OfflineStatus from './OfflineStatus.svelte';
  import StreakFlame from './StreakFlame.svelte';
  import { onDestroy, onMount, tick } from 'svelte';
  import './quiz-button.css';
  import HomeLink from '../shared/HomeLink.svelte';
  import { logger } from '../shared/logger';
  import { createQuizProgress } from './progress-storage';
  import { drawQuizRound } from './recent-round';
  import { gradeQuestion } from './grade';
  import { allQuizQuestions, chooseQuizQuestions, periodicTableQuestions, quizCategories, quizGroups, type Question, type QuizOption } from './questions';
  import GeographySetup from './GeographySetup.svelte';
  import type { GeographyRegion } from './geography-regions';
  import RandomQuiz from './RandomQuiz.svelte';
  import CountryMap from './maps/CountryMap.svelte';
  import { newZealandDifficulties } from './new-zealand/difficulty';
  import NewZealandMap from './new-zealand/NewZealandMap.svelte';
  import PlaceTypePrompt from './new-zealand/PlaceTypePrompt.svelte';
  import landscape from './landscape.svg';
  import randomPatch from './patches/random.svg';
  import PresidentialTermPrompt from './history/PresidentialTermPrompt.svelte';
  import PresidentPrompt from './history/PresidentPrompt.svelte';
  import PresidentNamePicker from './history/PresidentNamePicker.svelte';
  import PresidentsMenu from './history/PresidentsMenu.svelte';
  import PresidentialTermPicker from './history/PresidentialTermPicker.svelte';
  import type { PresidentialTermRange } from './history/president-questions';
  import { readFlags, toggleFlag } from './flag-storage';
  import { getQuizProgress, isQuizOwner, recordQuizProgressChange, subscribeToQuizProgress } from './sync/store';
  import RevisionFlagButton from './RevisionFlagButton.svelte';
  import RevisionFlagIcon from './RevisionFlagIcon.svelte';
  import RevisionQuizSheet from './RevisionQuizSheet.svelte';
  import ElementRecall from './periodic-table/ElementRecall.svelte';
  import { elementDirections } from './periodic-table/elements';
  import { dailyDate, dailyDateLabel, nextDailyMidnight, previousDate } from './daily-date';
  import { createDailySession, missedIndices, scoreOf, type DailySession } from './daily-session';
  import { handOffDailyActivity, isDailyStorageKey, readDailySession, refreshSavedDailySessions,
    requestDailyLock, writeDailySession, type SavedDailySession } from './daily-session-storage';
  import { readMaoriProgress } from './maori-course';
  import { dailyLength } from './random-questions';

  const tileCornerRadius = 0.22;
  const tilePerimeter = 4 * (1 - 2 * tileCornerRadius) + 2 * Math.PI * tileCornerRadius;
  // The SVG rectangle starts at the first corner tangent. Move the fill start to the top center.
  const tileRingOffset = -100 * (0.5 - tileCornerRadius) / tilePerimeter;

  let activity = $state.raw<ReadonlyMap<string, ActivityDay>>(new Map());
  let today = $state(localDate());
  let nzToday = $state(dailyDate());
  const yesterday = $derived(previousDate(nzToday));
  let activityUnavailable = $state(false);
  let dailyResults = $state(getQuizProgress().dailyResults);
  const dailyComplete = $derived(Boolean(activity.get(nzToday)?.dailyComplete));
  let todaySave = $state.raw<SavedDailySession>({ status: 'missing' });
  let yesterdaySave = $state.raw<SavedDailySession>({ status: 'missing' });
  let dailySession = $state.raw<DailySession>();
  let dailyDay = $state<string>();
  let dailyIssue = $state<'busy' | 'invalid'>();
  let dailyAvailable = $state(false);
  let dailySaved = $state(true);
  let releaseDaily: (() => void) | undefined;
  let requested = 0;
  let savedRevision: number | undefined;
  let savedAttemptId: string | undefined;
  let dailyMount = $state(0);

  function updateDailyMenu(now = new Date()) {
    nzToday = dailyDate(now);
    todaySave = playableDailySave(readDailySession(nzToday));
    yesterdaySave = playableDailySave(readDailySession(yesterday));
  }

  function playableDailySave(saved: SavedDailySession): SavedDailySession {
    if (isQuizOwner() && saved.status === 'saved' && saved.session.phase === 'finished'
      && getQuizProgress().dailyResults.get(saved.session.day)?.attemptId !== saved.session.attemptId) {
      return { status: 'missing' };
    }
    return saved;
  }

  function releaseDailyLock() {
    requested++;
    dailyAvailable = false;
    releaseDaily?.();
    releaseDaily = undefined;
  }

  function openDaily(day = dailyDate(), reset = false) {
    releaseDailyLock();
    if (dailyDay !== day) dailySession = undefined;
    dailyDay = day;
    dailyIssue = undefined;
    const request = requested;
    requestDailyLock(day, release => {
      if (request !== requested) {
        release();
        return;
      }
      releaseDaily = release;
      const saved = playableDailySave(readDailySession(day));
      if (saved.status === 'invalid' && !reset) {
        dailyIssue = 'invalid';
        releaseDailyLock();
        return;
      }
      const existing = saved.status === 'saved' ? saved.session : undefined;
      savedRevision = existing?.revision;
      savedAttemptId = existing?.attemptId;
      const memory = dailySession;
      if (memory && !dailySaved && (!existing || existing.attemptId === memory.attemptId
        && existing.revision <= memory.revision)) {
        dailyAvailable = true;
        commitDaily(memory);
        return;
      }
      const next = existing ?? createDailySession(day, readMaoriProgress()?.passed);
      const restored = handOffDailyActivity(next);
      dailySaved = restored === existing || writeDailySession(restored);
      if (dailySaved) {
        savedRevision = restored.revision;
        savedAttemptId = restored.attemptId;
      }
      if (memory?.attemptId !== restored.attemptId || memory.revision !== restored.revision) dailyMount++;
      dailySession = restored;
      dailyAvailable = true;
    }, () => {
      if (request === requested) dailyIssue = 'busy';
    });
  }

  function closeDaily() {
    releaseDailyLock();
    dailyDay = undefined;
    dailySession = undefined;
    updateDailyMenu();
    void tick().then(() => document.querySelector<HTMLButtonElement>('.daily-button')?.focus());
  }

  function commitDaily(next: DailySession) {
    if (!dailyAvailable || next.day !== dailyDay) return false;
    const current = readDailySession(next.day);
    if (current.status === 'invalid' || (current.status === 'saved'
      ? current.session.attemptId !== savedAttemptId || current.session.revision !== savedRevision
      : current.status === 'missing' && savedAttemptId !== undefined)) {
      releaseDailyLock();
      dailyIssue = 'busy';
      return false;
    }
    const changed = {
      ...next,
      revision: next.revision + 1,
      ...(next.phase === 'finished' ? { resultAt: next.resultAt ?? Date.now() } : {}),
    };
    if (isQuizOwner() && changed.phase === 'finished') {
      recordQuizProgressChange({
        id: `daily-result-${changed.attemptId}`,
        kind: 'dailyResult',
        at: changed.resultAt ?? 0,
        day: changed.day,
        attemptId: changed.attemptId,
        first: scoreOf(changed.firstResults),
        final: scoreOf(changed.firstResults) + scoreOf(changed.retryResults),
        total: dailyLength,
      });
    }
    dailySaved = writeDailySession(changed);
    if (dailySaved) {
      savedRevision = changed.revision;
      savedAttemptId = changed.attemptId;
    }
    dailySession = handOffDailyActivity(changed);
    if (dailySaved && dailySession !== changed) writeDailySession(dailySession);
    return true;
  }

  function replayDaily() {
    const day = dailyDate();
    if (dailySession?.day !== day) return openDaily(day);
    if (commitDaily(createDailySession(day, undefined, dailySession))) dailyMount++;
  }

  function dailyStatus(saved: SavedDailySession) {
    if (saved.status !== 'saved') return dailyComplete ? 'Complete' : `${dailyLength} questions`;
    const session = saved.session;
    if (session.phase === 'offer') return 'Review missed questions';
    if (session.phase === 'retry') return `Resume retry · ${session.current + 1} of ${missedIndices(session).length}`;
    if (session.phase === 'finished') return 'Complete';
    return session.firstResults.length || session.step
      ? `Resume · ${session.current + 1} of ${dailyLength}` : `${dailyLength} questions`;
  }

  function dailyProgress(quiz: QuizId) {
    return Math.min(correctCount(activity.get(today), quiz), dailyGoal);
  }

  onMount(() => {
    let active = true;
    let latestRead = 0;
    let visible = new AbortController();
    let midnight: ReturnType<typeof setTimeout>;

    async function refresh() {
      const read = ++latestRead;
      const now = new Date();
      today = localDate(now);
      updateDailyMenu(now);
      clearTimeout(midnight);
      const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      midnight = setTimeout(refreshWhenVisible, Math.min(+nextDay, nextDailyMidnight(now)) - +now);
      const result = await readActivity(visible.signal);
      if (!active || !result || read !== latestRead) return;
      activity = result.days;
      activityUnavailable = result.unavailable;
    }

    function refreshWhenVisible() {
      if (document.visibilityState !== 'visible') {
        visible.abort();
        return;
      }
      if (visible.signal.aborted) visible = new AbortController();
      void refresh();
    }

    function resume() {
      if (document.visibilityState !== 'visible') {
        releaseDailyLock();
      } else {
        updateDailyMenu();
        refreshSavedDailySessions(nzToday, yesterday, dailyDay);
        if (dailyDay && !dailyAvailable && !dailyIssue) openDaily(dailyDay);
      }
      refreshWhenVisible();
    }

    function onStorage(event: StorageEvent) {
      if (!isDailyStorageKey(event.key)) return;
      updateDailyMenu();
      if (!dailyDay || !dailyAvailable || navigator.locks) return;
      const current = readDailySession(dailyDay);
      if (current.status === 'saved' && (current.session.attemptId !== savedAttemptId
        || current.session.revision !== savedRevision)) {
        releaseDailyLock();
        dailyIssue = 'busy';
      }
    }

    const unsubscribe = subscribeToActivity(refreshWhenVisible);
    const unsubscribeProgress = subscribeToQuizProgress(() => {
      if (isQuizOwner()) {
        flagged = readFlags();
        activity = getQuizProgress().activityDays;
        dailyResults = getQuizProgress().dailyResults;
        updateDailyMenu();
        refreshWhenVisible();
      }
    });
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('pagehide', releaseDailyLock);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', resume);
    resume();
    return () => {
      active = false;
      visible.abort();
      clearTimeout(midnight);
      unsubscribe();
      unsubscribeProgress();
      releaseDailyLock();
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('pagehide', releaseDailyLock);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', resume);
    };
  });

  const progress = createQuizProgress();
  let selectedQuiz = $state('random');
  let setup = $state<'new-zealand' | 'presidents' | 'periodic-table' | 'geography'>();
  let setupHeading = $state<HTMLHeadingElement>();
  let geographySetupQuiz = $state<'world-capitals' | 'world-countries'>('world-capitals');
  let selectedGeographyRegion = $state<GeographyRegion>();
  let selectedOption = $state<QuizOption>('all');
  let randomGroupId = $state<string | undefined>();
  let randomSession = $state(false);
  let questions = $state<Question[]>([]);
  let current = $state(0);
  let question = $derived(questions[current]);
  let score = $state(0);
  let finished = $state(false);
  let failedQuestions = $state<Question[]>([]);
  let retryingFailed = $state(false);
  let attempted = false;
  let input = $state<HTMLInputElement>();
  let response = $state('');
  let termSelection = $state<PresidentialTermRange>();
  let result = $state<'correct' | 'incorrect' | 'revealed' | undefined>();
  let started = $state(false);
  const playing = $derived(started && !finished);
  const showTermPrompt = $derived(playing && question?.termRange);
  const elementRecall = $derived(playing && question?.elementRecall);
  let viewportHeight = $state<number>();
  let viewportTop = $state(0);
  let flagged = $state(readFlags());
  let practiceOnly = $state(false);
  const flaggedIds = $derived(new Set(flagged));
  const flaggedElements = $derived(periodicTableQuestions.filter(item => flaggedIds.has(item.id)).length);
  let quizOptions = $state<{ categoryId: string; animate: boolean }>();
  let tilePress = $state.raw<{ categoryId: string; id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> }>();
  const highlightedQuiz = $derived(tilePress?.categoryId ?? (quizOptions?.animate ? quizOptions.categoryId : undefined));
  let suppressTileClick = false;

  onDestroy(cancelTilePress);

  $effect(() => {
    const viewport = window.visualViewport;
    if (!playing || !viewport) return;

    // Safari can pan the visible area as well as shrink it when the keyboard opens.
    const syncViewport = () => {
      if (viewport.scale !== 1) return;
      const typing = document.activeElement instanceof HTMLInputElement;
      viewportHeight = typing ? viewport.height : undefined;
      viewportTop = typing ? viewport.offsetTop : 0;
    };

    const onFocusChange = () => queueMicrotask(syncViewport);
    syncViewport();
    viewport.addEventListener('resize', syncViewport);
    viewport.addEventListener('scroll', syncViewport);
    document.addEventListener('focusin', onFocusChange);
    document.addEventListener('focusout', onFocusChange);
    return () => {
      viewport.removeEventListener('resize', syncViewport);
      viewport.removeEventListener('scroll', syncViewport);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
    };
  });

  async function chooseQuiz(categoryId: string) {
    if (categoryId === 'world-capitals' || categoryId === 'world-countries') {
      geographySetupQuiz = categoryId;
      selectedGeographyRegion = undefined;
      setup = 'geography';
      await tick();
      setupHeading?.focus();
      return;
    }
    if (categoryId === 'new-zealand' || categoryId === 'presidents' || categoryId === 'periodic-table') {
      started = false;
      selectedGeographyRegion = undefined;
      setup = categoryId;
      await tick();
      setupHeading?.focus();
      return;
    }
    startQuiz(categoryId);
  }

  function startGeographyQuiz(region: GeographyRegion | undefined, flaggedOnly: boolean) {
    selectedGeographyRegion = region;
    practiceOnly = flaggedOnly;
    startQuiz(geographySetupQuiz);
  }

  function startQuiz(categoryId = 'random', option: QuizOption = 'all') {
    selectedQuiz = categoryId;
    selectedOption = option;
    setup = undefined;
    const mode = practiceOnly ? 'revision' : 'direct';
    const geographyRegion = categoryId === 'world-capitals' || categoryId === 'world-countries'
      ? selectedGeographyRegion : undefined;
    const historyKey = `${mode}.${categoryId}.${option}${geographyRegion ? `.${geographyRegion}` : ''}`;
    questions = drawQuizRound(historyKey, recent =>
      chooseQuizQuestions(10, Math.random, categoryId, practiceOnly ? {} : progress.read(), option,
        practiceOnly ? flaggedIds : undefined, recent, geographyRegion), item => [item.id]);
    current = 0;
    score = 0;
    failedQuestions = [];
    retryingFailed = false;
    finished = questions.length === 0;
    attempted = false;
    result = undefined;
    response = '';
    termSelection = undefined;
    started = true;
  }

  function startRandomQuiz(groupId?: string) {
    randomGroupId = groupId;
    randomSession = true;
  }

  function cancelTilePress() {
    if (tilePress) clearTimeout(tilePress.timer);
    tilePress = undefined;
  }

  function cancelPointerPress(event: PointerEvent) {
    if (tilePress?.id === event.pointerId) cancelTilePress();
  }

  function suppressReleaseClick(event: MouseEvent) {
    // The release can click through to the newly opened sheet on touch browsers.
    const isPointerClick = event.detail > 0 || (event instanceof PointerEvent && event.pointerType !== '');
    if (!suppressTileClick || !isPointerClick) return;
    suppressTileClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function quizTrigger(categoryId: string, onClick: () => void = () => selectTileAction(categoryId, false)) {
    const supportsRevisionSheet = categoryId !== 'world-capitals' && categoryId !== 'world-countries';
    const onpointerdown = supportsRevisionSheet ? (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      cancelTilePress();
      const timer = setTimeout(() => {
        tilePress = undefined;
        suppressTileClick = true;
        quizOptions = { categoryId, animate: true };
      }, 500);
      tilePress = { categoryId, id: event.pointerId, x: event.clientX, y: event.clientY, timer };
    } : undefined;
    const onpointermove = supportsRevisionSheet ? (event: PointerEvent) => {
      if (tilePress?.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - tilePress.x, event.clientY - tilePress.y) > 10) {
        cancelTilePress();
        suppressTileClick = true;
      }
    } : undefined;
    const onkeydown = supportsRevisionSheet ? (event: KeyboardEvent) => {
      if (event.key !== 'ArrowDown' && !(event.shiftKey && event.key === 'F10')) return;
      event.preventDefault();
      cancelTilePress();
      quizOptions = { categoryId, animate: false };
    } : undefined;
    return {
      'aria-haspopup': supportsRevisionSheet ? 'dialog' as const : undefined,
      oncontextmenu: (event: MouseEvent) => event.preventDefault(),
      onpointerdown,
      onpointermove,
      onpointerleave: supportsRevisionSheet ? cancelPointerPress : undefined,
      onpointercancel: supportsRevisionSheet ? cancelPointerPress : undefined,
      onpointerup: supportsRevisionSheet ? cancelPointerPress : undefined,
      onkeydown,
      onclick: onClick,
    };
  }

  function selectTileAction(categoryId: string, practice: boolean) {
    quizOptions = undefined;
    practiceOnly = practice;
    if (categoryId.startsWith('random:')) {
      startRandomQuiz(categoryId.slice(7) || undefined);
    } else if (practice) {
      startQuiz(categoryId);
    } else {
      void chooseQuiz(categoryId);
    }
  }

  async function advanceQuestion() {
    if (current === questions.length - 1) {
      finished = true;
      return;
    }
    current++;
    attempted = false;
    result = undefined;
    response = '';
    termSelection = undefined;
    await tick();
    if (question.termRange) document.getElementById('prompt')?.focus({ preventScroll: true });
    else input?.focus({ preventScroll: true });
  }

  function retryFailedQuestions() {
    questions = [...failedQuestions];
    failedQuestions = [];
    current = 0;
    score = 0;
    finished = false;
    retryingFailed = true;
    attempted = false;
    result = undefined;
    response = '';
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (result) {
      await advanceQuestion();
      return;
    }

    const guess = question.termRange ? termSelection : response.trim() || undefined;
    const correct = guess !== undefined && gradeQuestion(question, guess);
    // Editing after the answer is shown is practice, not another attempt.
    if (!attempted && !retryingFailed) {
      attempted = true;
      progress.record(question.id, correct);
      submitQuizAnswer('direct', [question.category.id, correct]);
    }
    if (correct) score++;
    else if (!retryingFailed && question.category.id === 'world-capitals' && !failedQuestions.some(item => item.id === question.id)) {
      failedQuestions = [...failedQuestions, question];
    }
    logger.info('quiz', 'graded', { questionId: question.id, correct });
    result = guess === undefined ? 'revealed' : correct ? 'correct' : 'incorrect';
    if (result === 'incorrect') {
      input?.focus({ preventScroll: true });
      input?.select();
    }
  }

  function selectPresident(name: string) {
    if (result) return;
    response = name;
    const correct = gradeQuestion(question, name);
    if (!attempted && !retryingFailed) {
      attempted = true;
      progress.record(question.id, correct);
      submitQuizAnswer('direct', [question.category.id, correct]);
    }
    if (correct) score++;
    logger.info('quiz', 'graded', { questionId: question.id, correct });
    result = correct ? 'correct' : 'incorrect';
  }

  function selectPresidentialTerm(term: number) {
    if (!question?.termRange || result) return;
    termSelection = [term, term];
    const correct = gradeQuestion(question, termSelection);
    if (!attempted && !retryingFailed) {
      attempted = true;
      progress.record(question.id, correct);
      submitQuizAnswer('direct', [question.category.id, correct]);
    }
    if (correct) score++;
    logger.info('quiz', 'graded', { questionId: question.id, correct });
    result = correct ? 'correct' : 'incorrect';
  }

  function restart() {
    startQuiz(selectedQuiz, selectedOption);
  }
</script>

{#snippet tileArtwork(art: string, progress?: number)}
  <span class="tile-progress" class:untracked={progress === undefined} class:goal-met={progress === dailyGoal}
    style:--tile-corner={`${tileCornerRadius * 100}%`} aria-hidden="true">
    <span class="tile-art"><img src={art} alt="" /></span>
    {#if progress !== undefined}
      {@const percent = 100 * progress / dailyGoal}
      <svg class="tile-ring" focusable="false">
        <rect class="tile-ring-track" width="100%" height="100%" rx={`${tileCornerRadius * 100}%`} />
        {#if progress > 0}
          <rect class="tile-ring-fill" width="100%" height="100%" rx={`${tileCornerRadius * 100}%`} pathLength="100"
            stroke-dasharray={progress < dailyGoal ? `${percent} ${100 - percent}` : undefined}
            stroke-dashoffset={tileRingOffset} />
        {/if}
      </svg>
    {/if}
  </span>
{/snippet}

<svelte:window onblur={cancelTilePress} onclickcapture={suppressReleaseClick}
  onpointerdowncapture={event => { if (event.isPrimary) suppressTileClick = false; }} />

{#if dailyDay}
  {#if dailyIssue}
    <main class="daily-message">
      <h1>Daily quiz</h1>
      {#if dailyIssue === 'invalid'}
        <p>This saved quiz can’t be opened.</p>
        <button class="quiz-button" type="button" onclick={() => dailyDay && openDaily(dailyDay, true)}>Reset saved quiz</button>
      {:else}
        <p>This quiz is open in another tab or has been updated.</p>
        <button class="quiz-button" type="button" onclick={() => openDaily(dailyDay)}>Try again</button>
      {/if}
      <button class="quiz-button" type="button" onclick={closeDaily}>Back to quizzes</button>
    </main>
  {:else if dailySession}
    {#if !dailySaved}<p class="daily-message" role="status">Progress can’t be saved on this device.</p>{/if}
    {#if dailySession.day !== nzToday}
      <aside class="daily-message">
        <span>You’re playing {dailyDateLabel(dailySession.day)}.</span>
        <button class="quiz-button" type="button" onclick={() => openDaily()}>Open today’s quiz</button>
      </aside>
    {/if}
    <div inert={!dailyAvailable}>
      {#key dailyMount}
        <RandomQuiz session={dailySession} {commitDaily} {replayDaily} />
      {/key}
    </div>
  {/if}
{:else if randomSession}
  <RandomQuiz groupId={randomGroupId} practiceOnly={practiceOnly} />
{:else}
<main
  class:quiz-home={!started && !setup}
  class:presidents-menu={setup === 'presidents'}
  class:element-quiz={Boolean(elementRecall)}
  class:geography-menu={setup === 'geography'}
  class:playing
  style:--visible-height={viewportHeight ? `${viewportHeight}px` : undefined}
  style:--visible-top={`${viewportTop}px`}
>
  {#if !showTermPrompt && setup !== 'presidents'}
    <header>
      <a class="quiz-breadcrumb" href="/quiz/" aria-label={elementRecall || setup === 'periodic-table' ? 'Science quiz home' : question?.presidentMode ? 'History quiz home' : 'Geography quiz home'}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <ellipse cx="12" cy="12" rx="4.5" ry="10" />
          <path d="M2 12h20M4 6.5Q12 10 20 6.5M4 17.5Q12 14 20 17.5" />
        </svg>
        <span>
          {#if started && question}
            {question.category.metacategory.name} <span class="breadcrumb-divider" aria-hidden="true">/</span> {question.category.name}
            {#if question.category.id === 'new-zealand'}
              <span class="breadcrumb-divider" aria-hidden="true">/</span>
              <span class="difficulty-label">{selectedOption}</span>
            {/if}
          {:else if setup === 'new-zealand'}
            Geography <span class="breadcrumb-divider" aria-hidden="true">/</span> New Zealand
          {:else if setup === 'periodic-table'}
            Science <span class="breadcrumb-divider" aria-hidden="true">/</span> Periodic table
          {:else}
            Geography <span class="breadcrumb-divider" aria-hidden="true">/</span> Quiz
          {/if}
        </span>
      </a>
      {#if !started && !setup}
        <button class="header-random" class:tile-highlighted={highlightedQuiz === 'random:'} type="button" {...quizTrigger('random:')}>
          <span aria-hidden="true">✳</span> Random all
        </button>
      {/if}
      <HomeLink />
    </header>
  {/if}

  {#if elementRecall}
    {#key question.id}
      <ElementRecall recall={elementRecall} counter={`Question ${current + 1} of ${questions.length}`}
        flagged={flaggedIds.has(question.id)} onToggleFlag={() => flagged = toggleFlag(question.id)}
        {response} onResponse={value => response = value} {result} onsubmit={submit} bind:input
        nextLabel={current === questions.length - 1 ? 'See your score' : 'Next question'} />
    {/key}
  {:else}
  <article class:presidents={playing && question?.presidentMode} class:president-names={playing && question?.presidentMode === 'name'}>
    {#if setup === 'geography'}
      <GeographySetup categoryId={geographySetupQuiz} attempts={practiceOnly ? {} : progress.read()}
        {flaggedIds} bind:heading={setupHeading}
        onStart={startGeographyQuiz} />
    {:else if setup === 'presidents'}
      <PresidentsMenu bind:heading={setupHeading} onChoose={mode => startQuiz('presidents', mode)} />
    {:else if setup === 'new-zealand'}
      <section class="setup" aria-labelledby="difficulty-heading">
        <h1 id="difficulty-heading" bind:this={setupHeading} tabindex="-1">Choose a difficulty</h1>
        <div class="difficulty-options">
          {#each newZealandDifficulties as { id, label } (id)}
            <button class="difficulty-button" type="button" onclick={() => startQuiz('new-zealand', id)}>
              {label}
            </button>
          {/each}
        </div>
      </section>
    {:else if setup === 'periodic-table'}
      <section class="setup element-setup" aria-labelledby="periodic-heading">
        <h1 id="periodic-heading" bind:this={setupHeading} tabindex="-1">Periodic table</h1>
        <div class="element-options" aria-label="Quiz direction">
          {#each elementDirections as { id, label, example } (id)}
            <button type="button" onclick={() => startQuiz('periodic-table', id)}>
              <strong>{label}</strong>
              <span aria-hidden="true">{example}</span>
            </button>
          {/each}
        </div>
        <button class="element-review" type="button" disabled={!flaggedElements}
          onclick={() => selectTileAction('periodic-table', true)}>
          <RevisionFlagIcon filled />
          <span>Practise flagged</span>
          <small>{flaggedElements ? `${flaggedElements} saved` : 'No saved questions'}</small>
        </button>
      </section>
    {:else if !started}
      <section class="setup" aria-labelledby="setup-heading">
        <p class="progress">Geography quiz</p>
        <div class="setup-heading">
          <h1 id="setup-heading">Choose a quiz</h1>
          <QuizActivity days={activity} {today} {nzToday} unavailable={activityUnavailable} />
        </div>
        <OfflineStatus />
        <button class="quiz-button daily-button" type="button" onclick={() => openDaily()}>
          Daily quiz
          <span class:daily-stamp={dailyStatus(todaySave) === 'Complete'}>{dailyStatus(todaySave)}</span>
        </button>
        {#if todaySave.status === 'missing' && dailyResults.get(nzToday)}
          {@const result = dailyResults.get(nzToday)!}
          <p class="daily-date">Completed elsewhere · first pass {result.first}/{result.total}, with retries {result.final}/{result.total}</p>
          <button class="daily-again" type="button" onclick={() => openDaily()}>Play again here</button>
        {/if}
        <p class="daily-date">{dailyDateLabel(nzToday)} NZ time</p>
        {#if yesterdaySave.status === 'saved' && yesterdaySave.session.phase !== 'finished'}
          <button class="quiz-button daily-button" type="button" onclick={() => openDaily(yesterday)}>
            Resume {dailyDateLabel(yesterday)} Daily quiz
          </button>
        {/if}
        {#each quizGroups as group (group.id)}
          <section class="category-group" aria-labelledby={`group-${group.id}`}>
            <div class="category-heading"><h2 id={`group-${group.id}`}>{group.name}</h2></div>
            <ul class="quiz-tiles">
              <li>
                <button class="quiz-tile tile-random" class:tile-highlighted={highlightedQuiz === `random:${group.id}`} type="button" {...quizTrigger(`random:${group.id}`)}>
                  {@render tileArtwork(randomPatch)}
                  <span class="tile-label">Random</span>
                </button>
              </li>
              {#each quizCategories.filter(category => category.metacategory.id === group.id) as category (category.id)}
                {@const progress = dailyProgress(category.id)}
                <li>
                  <button class={`quiz-tile tile-${category.id}`} class:tile-highlighted={highlightedQuiz === category.id}
                    aria-describedby={`daily-progress-${category.id}`} type="button" {...quizTrigger(category.id)}>
                    {@render tileArtwork(activityQuizzes[category.id].art, progress)}
                    <StreakFlame {...currentStreak(activity, today, category.id)} badge />
                    <span class="tile-label">{activityQuizzes[category.id].label}</span>
                  </button>
                  <span id={`daily-progress-${category.id}`} class="sr-only">{progress} of {dailyGoal} correct today</span>
                </li>
              {/each}
              {#each standaloneQuizzes.filter(quiz => quiz.group === group.id) as quiz (quiz.id)}
                {@const progress = dailyProgress(quiz.id)}
                <li>
                  <a class={`quiz-tile ${quiz.tile}`} class:tile-highlighted={highlightedQuiz === quiz.id}
                    style:--tile-bg={quiz.color}
                    href={quiz.href} aria-describedby={`daily-progress-${quiz.id}`} {...quizTrigger(quiz.id, () => {})}>
                    {@render tileArtwork(quiz.art, progress)}
                    <StreakFlame {...currentStreak(activity, today, quiz.id)} badge />
                    <span class="tile-label">{quiz.label}</span>
                  </a>
                  <span id={`daily-progress-${quiz.id}`} class="sr-only">{progress} of {dailyGoal} correct today</span>
                </li>
              {/each}
            </ul>
          </section>
        {/each}
      </section>
    {:else if !questions.length && selectedQuiz === 'periodic-table' && practiceOnly}
      <section class="results">
        <h1>No flagged questions</h1>
        <p>Flag a question during an elements quiz to practise it here.</p>
        <button class="quiz-button" type="button" onclick={() => { practiceOnly = false; void chooseQuiz('periodic-table'); }}>Back to periodic table</button>
      </section>
    {:else if !questions.length}
      <section class="results">
        <h1>All questions mastered!</h1>
        <p>You answered every question in this quiz correctly five times in a row.</p>
        <a href="/quiz/">Choose another quiz</a>
      </section>
    {:else if finished}
      <section class="results" aria-labelledby="results-heading">
        <p class="progress">Quiz complete</p>
        <h1 id="results-heading">Your score: {score} out of {questions.length}</h1>
        {#if failedQuestions.length}
          <button class="quiz-button" type="button" onclick={retryFailedQuestions}>Retry missed questions ({failedQuestions.length})</button>
        {/if}
        <button class="quiz-button" type="button" onclick={restart}>Play again</button>
        {#if selectedQuiz === 'periodic-table'}
          <button class="element-back" type="button" onclick={() => { practiceOnly = false; void chooseQuiz('periodic-table'); }}>Back to periodic table</button>
        {/if}
      </section>
    {:else}
      {#if showTermPrompt}
        {#key question.id}
          <PresidentialTermPrompt {question} counter={`Question ${current + 1} of ${questions.length}`}
            flagged={flaggedIds.has(question.id)} onToggleFlag={() => flagged = toggleFlag(question.id)} />
        {/key}
      {:else if question.presidentMode}
        {#key question.id}
          <div class="question-copy">
            <div class="question-meta">
              <p class="progress">Question {current + 1} of {questions.length}</p>
              <RevisionFlagButton flagged={flaggedIds.has(question.id)} onclick={() => flagged = toggleFlag(question.id)} />
            </div>
            <PresidentPrompt {question} />
          </div>
        {/key}
      {:else}
        <div class="visual-clue">
          {#if question.nzLocation}
            <NewZealandMap location={question.nzLocation} />
          {:else if question.mapCode}
            <CountryMap code={question.mapCode} />
          {:else if question.flagCode}
            <img class="flag" src={`/quiz/flags/${question.flagCode}.png`} alt="Country flag" />
          {:else}
            <img src={landscape} alt="" />
          {/if}
        </div>
        <div class="question-copy">
          <div class="question-meta">
            <p class="progress">Question {current + 1} of {questions.length}</p>
            <RevisionFlagButton flagged={flaggedIds.has(question.id)} onclick={() => flagged = toggleFlag(question.id)} />
          </div>
          <h1 id="prompt">
            {#if question.nzPlaceType && question.nzPlaceIcon}
              <PlaceTypePrompt type={question.nzPlaceType} icon={question.nzPlaceIcon} />
            {:else}
              {#each question.clues as clue (clue.id)}
                <span>{clue.text}</span>
              {/each}
            {/if}
          </h1>
        </div>
      {/if}
      <form onsubmit={submit} class:term-form={question.termRange}>
        {#if question.termRange}
          <PresidentialTermPicker bind:selection={termSelection} revealedRange={result ? question.termRange : undefined} onChoose={selectPresidentialTerm} onNext={advanceQuestion} lastQuestion={current === questions.length - 1} />
        {:else if question.presidentMode === 'name'}
          <PresidentNamePicker {question} selected={result ? response : undefined} disabled={Boolean(result)} onChoose={selectPresident} />
        {:else}
          <label for="answer">Your answer</label>
          <input
            id="answer"
            bind:this={input}
            bind:value={response}
            oninput={() => { if (question.category.id !== 'world-capitals' && !retryingFailed) result = undefined; }}
            readonly={Boolean(result) && (question.category.id === 'world-capitals' || result === 'correct')}
            aria-describedby="prompt feedback"
            aria-invalid={result === 'incorrect'}
            autocomplete="off"
            spellcheck="false"
            placeholder="Type your answer"
          />
        {/if}
        {#if !question.termRange}<p role="status" id="feedback" class:incorrect={result === 'incorrect'}>
          {#if result === 'correct'}
            Correct! The answer is {question.answer.accepted[0]}.
          {:else if result === 'incorrect'}
            Not quite. The correct answer is {question.answer.accepted[0]}.
          {:else if result === 'revealed'}
            The answer is {question.answer.accepted[0]}.
          {/if}
        </p>{/if}
        {#if !question.termRange}
        {#if question.presidentMode === 'name'}
          {#if result}
            <button class="quiz-button quiz-submit" type="button" onclick={advanceQuestion}>
              {current === questions.length - 1 ? 'See your score' : 'Next question'}
            </button>
          {/if}
        {:else}
        <button class="quiz-button quiz-submit">
          {#if result}
            {current === questions.length - 1 ? 'See your score' : 'Next question'}
          {:else}
            <span>{question.termRange && !termSelection ? 'Reveal answer' : 'Check answer'}</span>
            <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true">
              <path d="M3 12h17m-7-7 7 7-7 7" />
            </svg>
          {/if}
        </button>
        {/if}
        {/if}
      </form>
    {/if}
  </article>
  {/if}
  {#if quizOptions}
    {@const { categoryId, animate } = quizOptions}
    {@const canFlag = quizCategories.some(category => category.id === categoryId) || categoryId.startsWith('random:')}
    {@const isRandom = categoryId.startsWith('random:')}
    {@const groupId = isRandom ? categoryId.slice(7) : ''}
    {@const title = isRandom ? groupId ? `${quizGroups.find(group => group.id === groupId)?.name} random` : 'Random all' : activityQuizzes[categoryId as QuizId]?.label ?? 'Quiz'}
    {@const savedCount = allQuizQuestions.filter(question => flaggedIds.has(question.id) &&
      (isRandom ? !groupId || question.category.metacategory.id === groupId : question.category.id === categoryId)).length}
    <RevisionQuizSheet {title} {animate} art={isRandom ? randomPatch : activityQuizzes[categoryId as QuizId]?.art} {savedCount} {canFlag}
      onChoose={practice => selectTileAction(categoryId, practice)} onClose={() => quizOptions = undefined} />
  {/if}
</main>
{/if}

<AppUpdate showControls={false} safeToReload={!dailyDay && !randomSession && !started && !setup && !quizOptions} />

<style>
  :global(body) {
    margin: 0;
    background: #f6f5ef;
    color: #173c33;
    font-family: system-ui, sans-serif;
  }
  main {
    width: min(100% - 2rem, 34rem);
    margin: auto;
    padding: clamp(1.5rem, 8vh, 6rem) 0 2rem;
  }
  main.quiz-home {
    width: min(100% - clamp(2rem, 9vw, 6rem), 62rem);
  }
  main.element-quiz { width: min(100% - 1.5rem, 41rem); }
  main.presidents-menu {
    width: min(100% - clamp(1.5rem, 6vw, 3rem), 36rem);
    padding-top: clamp(.65rem, 3.5vh, 2.25rem);
  }
  main.geography-menu {
    width: min(100% - clamp(1.5rem, 6vw, 3rem), 68rem);
    padding-top: clamp(.65rem, 3.5vh, 2.25rem);
  }
  .presidents-menu article { overflow: visible; background: transparent; box-shadow: none; }
  :global(body:has(.president-names)) {
    background: repeating-linear-gradient(113deg, #7c563305 0 1px, transparent 1px 5px), #faf0d9;
    color: #202e48;
  }
  .president-names {
    border: 1px solid #ae8e66;
    border-radius: .35rem;
    background: #faf0d9;
    box-shadow: 0 2px 0 #ad896044, 0 16px 40px #202e4810;
  }
  .president-names form {
    border-top: 3px double #ae8e66;
    background: repeating-linear-gradient(113deg, #7c563306 0 1px, transparent 1px 5px), #fff7e4;
    box-shadow: none;
  }
  .president-names #feedback { color: #17563e; }
  .president-names #feedback.incorrect { color: #8f312a; }
  .president-names .quiz-breadcrumb { color: #202e48; }
  .president-names :global(header) { color: #202e48; }
  @media (width > 40rem) and (pointer: fine) {
    main.playing:has(.term-form) { padding-block: 1rem; }
    .presidents .term-form { padding-bottom: 1.5rem; }
  }
  header, button {
    display: flex;
    align-items: center;
    gap: .65rem;
    font-weight: 600;
  }
  header {
    justify-content: space-between;
    margin: 0 .25rem 1rem;
    font-size: .9rem;
  }
  .header-random {
    width: auto;
    margin: 0 auto 0 .25rem;
    padding: .55rem .65rem;
    border: 1px solid #c39354;
    border-radius: 999px;
    color: #533a20;
    background: #f4dba9;
    box-shadow: 0 2px 0 #c39354;
    white-space: nowrap;
  }
  .question-meta { display: flex; align-items: center; justify-content: space-between; min-height: 2rem; gap: .5rem; }
  .quiz-tile, .quiz-tile img, .header-random { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; -webkit-user-drag: none; }
  .quiz-tile, .header-random { -webkit-tap-highlight-color: transparent; }
  .quiz-tile img { pointer-events: none; }
  .quiz-tile.tile-highlighted .tile-art, .header-random.tile-highlighted { filter: brightness(.92); }
  @media (prefers-reduced-motion: no-preference) {
    button.quiz-tile .tile-art, .header-random { transition: filter 120ms ease-out; }
  }
  .daily-button {
    width: 100%;
    margin-block: 0 1.25rem;
    justify-content: space-between;
  }
  .daily-button span { font-size: .85rem; font-weight: 500; }
  .daily-date { margin: .35rem 0; font-size: .85rem; color: #52665c; }
  .daily-again { border: 0; padding: .2rem 0; background: transparent; color: #1d6250; font: inherit; font-size: .9rem; font-weight: 650; cursor: pointer; }
  .daily-message { position: relative; z-index: 4; width: min(100% - 2rem, 46rem); margin: 1rem auto; }
  aside.daily-message { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
  .quiz-breadcrumb { display: flex; align-items: center; gap: .65rem; color: inherit; text-decoration: none; }
  .quiz-breadcrumb:focus-visible { outline: 3px solid #27776b; outline-offset: 4px; border-radius: .25rem; }
  .quiz-breadcrumb svg { flex: none; width: 1.35rem; height: 1.35rem; }
  .breadcrumb-divider { margin-inline: .25rem; color: #85988c; font-weight: 400; }
  article {
    position: relative;
    overflow: hidden;
    border-radius: 1.4rem;
    background: #fffefa;
    box-shadow: 0 1px 3px #173c3312, 0 16px 40px #173c330d;
  }
  img { display: block; width: 100%; }
  article:has(.term-form) { background: transparent; box-shadow: none; }
  .question-copy { padding: clamp(1.5rem, 6vw, 2.6rem) clamp(1.5rem, 6vw, 2.6rem) 0; }
  form { padding: 0 clamp(1.5rem, 6vw, 2.6rem) clamp(1.5rem, 6vw, 2.6rem); }
  .results { padding: clamp(1.5rem, 6vw, 2.6rem); }
  .setup { padding: clamp(1.5rem, 6vw, 2.6rem); }
  .difficulty-label { text-transform: capitalize; }
  .difficulty-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(.35rem, 2vw, .75rem);
  }
  @media (min-width: 28rem) {
    .difficulty-options { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  .difficulty-options .difficulty-button {
    justify-content: center;
    padding-inline: .35rem;
    border-color: #7797a6;
    background: #dbe9ef;
    color: #173c33;
    font-weight: 600;
    cursor: pointer;
  }
  .difficulty-options .difficulty-button:enabled:hover { background: #c8dfe9; }
  .element-setup h1 { margin-bottom: 1.35rem; }
  .element-options { display: grid; gap: .65rem; }
  .element-options button {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: .25rem .55rem;
    min-height: 3.2rem;
    color: #173c33;
    background: #edf3e9;
    border-color: #c2d0c3;
    text-align: start;
    cursor: pointer;
  }
  .element-options button span { color: #476354; font-size: .85rem; }
  .element-review {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: .45rem;
    margin-top: 1rem;
    color: #173c33;
    background: #fffefa;
    border-color: #c2d0c3;
    text-align: start;
    cursor: pointer;
    font-weight: 650;
  }
  .element-review :global(svg) { flex: none; color: #773b2d; }
  .element-review small { margin-inline-start: auto; color: #536c60; font-weight: 500; }
  .element-review:disabled { opacity: .65; cursor: default; }
  .element-back {
    margin-top: .55rem;
    border-color: transparent;
    color: #185445;
    background: transparent;
    font-weight: 650;
    cursor: pointer;
  }
  @media (hover: hover) and (pointer: fine) {
    .element-options button:hover, .element-review:enabled:hover, .element-back:hover { background: #e2ecde; }
  }
  .setup-heading { display: flex; align-items: center; justify-content: space-between; gap: .6rem; margin: .65rem 0 1.35rem; }
  #setup-heading { margin: 0; }
  .daily-button .daily-stamp {
    border: 1.5px solid #f6d899;
    border-radius: .3rem;
    padding: .16rem .42rem;
    color: #ffe3ad;
    font-size: .7rem;
    font-weight: 800;
    letter-spacing: .08em;
    text-transform: uppercase;
    transform: rotate(-5deg);
  }
  .category-group + .category-group { margin-top: 2.8rem; }
  .category-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .category-heading h2 {
    margin: 0;
    font: 600 clamp(1.35rem, 3vw, 1.8rem)/1.1 Georgia, serif;
    letter-spacing: -.025em;
  }
  .quiz-tiles {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(.25rem, 1.8vw, 1rem);
    padding: 0;
    margin: 0;
    list-style: none;
  }
  .quiz-tile {
    --tile-bg: #f1dfcd;
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-rows: auto auto;
    gap: .35rem;
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    padding: 0;
    margin: 0;
    border: 0;
    color: #28342e;
    background: transparent;
    text-align: center;
    text-decoration: none;
    cursor: pointer;
    transition: translate 160ms ease;
  }
  .tile-random { --tile-bg: #eee3f4; }
  .tile-world-flags { --tile-bg: #f6dfd2; }
  .tile-world-countries { --tile-bg: #e2eadb; }
  .tile-world-capitals { --tile-bg: #eee8c8; }
  .tile-new-zealand { --tile-bg: #dbe9ef; }
  .tile-presidents { --tile-bg: #dbe6f0; }
  .tile-periodic-table { --tile-bg: #e4ede0; }
  .tile-progress {
    --progress-track: #dce2dc;
    --progress-color: #64776d;
    --progress-thickness: .75mm;
    --ring-inset: calc(var(--progress-thickness) / 2);
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1;
  }
  .tile-progress.untracked { --progress-thickness: 0px; }
  .tile-progress.goal-met { --progress-color: #237250; }
  .tile-art {
    position: absolute;
    inset: var(--ring-inset);
    overflow: hidden;
    border-radius: var(--tile-corner);
    background: var(--tile-bg);
  }
  .tile-art img { width: 100%; height: 100%; object-fit: cover; }
  .tile-ring {
    position: absolute;
    inset: var(--ring-inset);
    width: calc(100% - var(--progress-thickness));
    height: calc(100% - var(--progress-thickness));
    overflow: visible;
    pointer-events: none;
  }
  .tile-ring rect {
    fill: none;
    stroke-width: var(--progress-thickness);
  }
  .tile-ring-track { stroke: var(--progress-track); }
  .tile-ring-fill { stroke: var(--progress-color); }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .tile-label {
    display: block;
    min-height: 2.2em;
    min-width: 0;
    overflow-wrap: anywhere;
    padding: 0 .1rem;
    font-size: clamp(.55rem, 2.1vw, 1rem);
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -.02em;
  }
  .flag { box-sizing: border-box; height: 14rem; padding: 1.5rem; object-fit: contain; background: #f2f2ee; }
  .progress {
    margin: 0;
    font-size: .74rem;
    font-weight: 700;
    color: #536c60;
    text-transform: uppercase;
    letter-spacing: .13em;
  }
  h1 {
    margin: .8rem 0 1.8rem;
    font: 500 clamp(2rem, 7vw, 2.75rem)/1.1 Georgia, serif;
    letter-spacing: -.035em;
    text-wrap: balance;
  }
  h1 span, label { display: block; }
  label { font-size: .9rem; font-weight: 600; margin-bottom: .5rem; }
  input { color: inherit; }
  input, button {
    box-sizing: border-box;
    width: 100%;
    border: 1px solid #869c92;
    border-radius: .7rem;
    padding: .95rem 1rem;
    font: inherit;
  }
  :focus-visible { outline: 3px solid #27776b; outline-offset: 3px; }
  input[aria-invalid="true"] { border-color: #a24225; }
  input:read-only { background: #edf6ed; }
  #feedback { margin: 0; font-size: .93rem; font-weight: 500; }
  #feedback:not(:empty) { margin-top: .8rem; }
  #feedback.incorrect { color: #a24225; }
  .term-form .quiz-submit { background: #202e48; }
  .term-form .quiz-submit:hover { background: #344865; }
  button.quiz-submit svg { flex: 0 0 1.35rem; width: 1.35rem; height: 1.35rem; }
  .quiz-tile:focus-visible, .header-random:focus-visible {
    outline: 3px solid #27776b;
    outline-offset: 3px;
  }
  @media (hover: hover) {
    .quiz-tile:hover { translate: 0 -3px; }
    button.header-random:enabled:hover { background: #f1d292; }
  }
  @media (min-width: 44rem) {
    .quiz-tiles { gap: clamp(.75rem, 1.8vw, 1.15rem); }
    .tile-label { font-size: clamp(.78rem, 1.7vw, 1rem); }
  }
  @media (max-width: 24rem) {
    main.quiz-home header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: start;
      gap: .5rem;
    }
    main.quiz-home .quiz-breadcrumb { grid-column: 1; grid-row: 1; min-width: 0; }
    main.quiz-home .header-random { grid-column: 1; grid-row: 2; margin: 0; }
    main.quiz-home header :global(a:last-child) { grid-column: 2; grid-row: 1; }
  }
  @media (max-width: 40rem), (pointer: coarse) {
    :global(html:has(main.playing)), :global(body:has(main.playing)) {
      overflow: hidden;
      overscroll-behavior: none;
    }
    main.playing {
      position: fixed;
      inset: var(--visible-top) 0 auto;
      height: var(--visible-height, 100vh);
      height: var(--visible-height, 100svh);
      box-sizing: border-box;
      padding: .5rem 0 max(.5rem, env(safe-area-inset-bottom));
      container-type: size;
      display: flex;
      flex-direction: column;
    }
    .playing header { margin-bottom: .5rem; }
    main.playing.element-quiz { overflow-y: auto; overscroll-behavior: contain; }
    .element-quiz > :global(.element-recall) { flex: 0 0 auto; }
    .playing article {
      position: relative;
      flex: 1;
      display: grid;
      grid-template-rows: minmax(0, 1fr) auto auto;
    }
    .playing article.presidents { min-height: 0; grid-template-rows: minmax(0, 1fr) auto; }
    .playing article.president-names { grid-template-rows: minmax(0, 1fr) auto; }
    .president-names .question-copy {
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: clamp(1rem, 5vh, 2.4rem) clamp(1.1rem, 6vw, 2.4rem);
      background:
        radial-gradient(ellipse at 50% 40%, #fffdf4 0, #fffdf4b5 54%, transparent 100%),
        repeating-linear-gradient(113deg, #7c563305 0 1px, transparent 1px 5px),
        #f7edda;
    }
    .president-names form { padding: 1.25rem clamp(1rem, 5vw, 2rem) 1.5rem; }
    .president-names .question-copy { overflow-y: auto; overscroll-behavior: contain; }
    main.playing:has(.term-form) { width: 100%; padding: 0; }
    .playing article:has(.term-form) { border-radius: 0; }
    .presidents :global(.term-prompt) { height: calc(100% - 54svh); container-type: size; }
    .presidents:has(.term-form) .term-form { position: fixed; z-index: 3; inset: auto 0 0; height: 54dvh; height: 54svh; padding: 0; background: transparent; box-shadow: none; }
    .presidents:has(.term-form) :global(.ballot) { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
    .presidents:has(.term-form) :global(.dial) { --wheel-limit: 66dvh; min-height: 0; }
    .visual-clue { min-height: 0; }
    .visual-clue img { height: 100%; object-fit: cover; }
    .visual-clue:has(.flag) { position: relative; background: #f2f2ee; }
    .visual-clue .flag { position: absolute; inset: 0; object-fit: contain; padding: 1rem; }
    .question-copy { padding: 1.25rem; }
    #prompt { margin: .5rem 0 0; overflow-wrap: anywhere; }
    form {
      position: relative;
      padding: 1rem 1.25rem 1.25rem;
      background: #fffefa;
      box-shadow: 0 -4px 16px #173c3310;
    }

    @container (height < 34rem) {
      .question-copy { padding: .65rem 1rem; }
      .president-names .question-copy { padding: .9rem 1rem; }
      .president-names form { padding: .85rem .75rem 1rem; }
      #prompt { margin-top: .25rem; font-size: clamp(1.15rem, 6cqw, 1.6rem); }
      .visual-clue .flag { padding: .4rem; }
      form {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        column-gap: .65rem;
        padding: .75rem;
      }
      form.term-form { display: block; }
      form label, form:not(.term-form) .quiz-submit span {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      input { min-width: 0; padding: .65rem; }
      button.quiz-submit { grid-area: 1 / 2; margin: 0; padding-inline: .75rem; font-size: .875rem; }
      #feedback { grid-column: 1 / -1; font-size: .85rem; }
      #feedback:not(:empty) { margin-top: .5rem; }
      .term-form #feedback:not(:empty) { margin: 0 0 .5rem; }
    }
    @container (height < 33rem) {
      .term-form { padding: .25rem .6rem .35rem; }
      .term-form .quiz-submit { padding-block: .53rem; }
    }
    @container (height < 22rem) {
      .playing header { display: none; }
      .question-copy { padding-block: .35rem; }
      #prompt { font-size: 1.1rem; }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .quiz-tile { transition: none; }
  }
</style>
