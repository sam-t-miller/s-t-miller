<script lang="ts">
  import HomeLink from './shared/HomeLink.svelte';
  import { recordAnswer } from './vocabulary/mastery';
  import { buildQuizSession, gradeAnswer, type QuizMode, type QuizQuestion } from './vocabulary/quiz';
  import { loadProgress, resetProgress, saveProgress } from './vocabulary/progress-storage';
  import { top1000Vocabulary } from './vocabulary/top1000-data';
  import { availableVocabularyTiers, entriesForTier, vocabularyTiers, type VocabularyTier } from './vocabulary/tiers';
  import { validateVocabulary } from './vocabulary/vocabulary';

  const vocabularyResult = validateVocabulary(top1000Vocabulary);
  const availableTiers = availableVocabularyTiers(top1000Vocabulary);
  const pageSize = 50;
  const initialProgress = loadProgress();
  let selectedTier = $state<VocabularyTier>(availableTiers[0] ?? 100);
  let vocabularyPage = $state(1);
  let mode = $state<QuizMode>('reading');
  let progress = $state(initialProgress.unwrapOr({}));
  let storageIssue = $state(initialProgress.isErr() ? initialProgress.error : null);
  let session = $state<readonly QuizQuestion[]>([]);
  let questionIndex = $state(0);
  let selectedAnswer = $state<string | null>(null);
  let typedAnswer = $state('');
  let answerInputFocused = $state(false);
  let answerCorrect = $state<boolean | null>(null);
  let missedQuestions = $state<QuizQuestion[]>([]);
  let sessionCorrect = $state(0);
  let sessionStarted = $state(false);
  let sessionFinished = $state(false);

  const entries = $derived(vocabularyResult.isOk() ? entriesForTier(vocabularyResult.value, selectedTier) : []);
  const pageCount = $derived(Math.max(1, Math.ceil(entries.length / pageSize)));
  const visibleEntries = $derived(entries.slice((vocabularyPage - 1) * pageSize, vocabularyPage * pageSize));
  const firstVisibleEntry = $derived(entries.length === 0 ? 0 : (vocabularyPage - 1) * pageSize + 1);
  const lastVisibleEntry = $derived(Math.min(vocabularyPage * pageSize, entries.length));
  const currentQuestion = $derived(session[questionIndex]);
  const isWriting = $derived(mode === 'writing');

  function beginQuiz(selection: 'all' | 'missed' = 'all') {
    if (storageIssue) return;
    const quiz = buildQuizSession(top1000Vocabulary, {
      mode,
      tier: selectedTier,
      count: 10,
      selection,
      progress,
    });
    session = quiz;
    questionIndex = 0;
    selectedAnswer = null;
    typedAnswer = '';
    answerInputFocused = false;
    answerCorrect = null;
    missedQuestions = [];
    sessionCorrect = 0;
    sessionStarted = true;
    sessionFinished = quiz.length === 0;
  }

  function submitAnswer(answer: string) {
    if (!currentQuestion || answerCorrect !== null) return;
    const correct = isWriting
      ? gradeAnswer(currentQuestion, answer).correct
      : currentQuestion.choices.find((choice) => choice.text === answer)?.lemmaId === currentQuestion.lemmaId;
    selectedAnswer = answer;
    answerCorrect = correct;
    sessionCorrect += correct ? 1 : 0;
    if (!correct) missedQuestions = [...missedQuestions, currentQuestion];
    progress = recordAnswer(progress, currentQuestion, correct);
    const saved = saveProgress(progress);
    if (saved.isErr()) storageIssue = saved.error;
  }

  function advance() {
    if (questionIndex + 1 >= session.length) {
      sessionFinished = true;
      return;
    }
    questionIndex += 1;
    selectedAnswer = null;
    typedAnswer = '';
    answerInputFocused = false;
    answerCorrect = null;
  }

  function resetSavedProgress() {
    if (!window.confirm('Reset saved French vocabulary progress on this device?')) return;
    const reset = resetProgress({ confirmed: true });
    if (reset.isErr()) {
      storageIssue = reset.error;
      return;
    }
    progress = {};
    storageIssue = null;
  }

  function questionCorrection(question: QuizQuestion): string {
    return isWriting ? question.acceptedAnswers[0] ?? question.french : question.readingAnswer;
  }

  function selectTier(tier: VocabularyTier) {
    selectedTier = tier;
    vocabularyPage = 1;
  }
</script>

<svelte:head>
  <title>French vocabulary — browse and practise</title>
  <meta name="description" content="Browse French vocabulary by frequency tier and practise with reading and writing quizzes." />
</svelte:head>

<main>
  <header class="page-header">
    <div class="page-header-top">
      <p class="eyebrow"><span class="eyebrow-mark" aria-hidden="true">F</span> French vocabulary</p>
      <HomeLink />
    </div>
    <h1>A little French,<br />word by word.</h1>
    <p class="subtitle">Build your vocabulary from the most common words. French and English stay side by side as you browse.</p>
  </header>

  <section class="practice" aria-labelledby="practice-title">
    <div class="section-heading">
      <div><p class="eyebrow section-kicker">Active recall</p><h2 id="practice-title">Practise</h2></div>
      <p class="sample-note">10 questions · {selectedTier.toLocaleString()} tier</p>
    </div>

    {#if storageIssue}
      <div class="storage-warning" role="alert">
        <p><strong>Your saved progress could not be used.</strong> {storageIssue.message} It has been preserved, and practice is paused so it cannot be overwritten.</p>
        <button type="button" class="secondary-button" onclick={resetSavedProgress}>Reset saved progress</button>
      </div>
    {/if}

    {#if !sessionStarted}
      <div class="quiz-setup">
        <fieldset class="mode-picker">
          <legend>Choose a direction</legend>
          <label class:chosen={mode === 'reading'}><input type="radio" name="mode" value="reading" bind:group={mode} /> French → English <span>recognise the meaning</span></label>
          <label class:chosen={mode === 'writing'}><input type="radio" name="mode" value="writing" bind:group={mode} /> English → French <span>write the French</span></label>
        </fieldset>
        <button class="primary-button" type="button" disabled={Boolean(storageIssue)} onclick={() => beginQuiz()}>Start a quiz <span aria-hidden="true">→</span></button>
        {#if Object.values(progress).some((form) => form.attemptCount > form.correctCount)}
          <button class="text-button" type="button" disabled={Boolean(storageIssue)} onclick={() => beginQuiz('missed')}>Practise missed words</button>
        {/if}
      </div>
    {:else if sessionFinished}
      <div class="quiz-result" aria-live="polite">
        <p class="result-score">{sessionCorrect}<span> / {session.length}</span></p>
        <h3>{missedQuestions.length === 0 ? 'Well done.' : 'Keep these in practice.'}</h3>
        {#if missedQuestions.length}
          <p class="result-summary">{missedQuestions.length} {missedQuestions.length === 1 ? 'answer' : 'answers'} to review</p>
          <ul class="missed-list">
            {#each missedQuestions as question (question.id)}<li><span>{question.french}</span><span>{question.readingAnswer}</span></li>{/each}
          </ul>
          <button class="primary-button" type="button" onclick={() => beginQuiz('missed')}>Practise these misses <span aria-hidden="true">→</span></button>
        {:else}
          <p class="result-summary">You got every answer right.</p>
        {/if}
        <button class="text-button" type="button" onclick={() => (sessionStarted = false)}>Back to quiz setup</button>
      </div>
    {:else if currentQuestion}
      <div class="quiz-card" class:answering={answerInputFocused}>
        <div class="quiz-progress"><span>Question {questionIndex + 1} of {session.length}</span><span>{sessionCorrect} correct</span></div>
        <div class="progress-track" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuemax={session.length} aria-valuenow={questionIndex + (answerCorrect === null ? 0 : 1)}><span style={`width: ${((questionIndex + (answerCorrect === null ? 0 : 1)) / session.length) * 100}%`}></span></div>
        <div class="question-context">
          <p class="question-direction">{isWriting ? 'Translate into French' : 'What does this mean?'}</p>
          <h3 class="question-prompt">{currentQuestion.prompt}</h3>
        </div>
        {#if isWriting}
          <form class="answer-form" onsubmit={(event) => { event.preventDefault(); submitAnswer(typedAnswer); }}>
            <label class="visually-hidden" for="writing-answer">Your answer in French</label>
            <input id="writing-answer" class="answer-input" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" bind:value={typedAnswer} onfocus={() => (answerInputFocused = true)} onblur={() => (answerInputFocused = false)} disabled={answerCorrect !== null} placeholder="Type your answer…" />
            <button class="primary-button" type="submit" disabled={!typedAnswer.trim() || answerCorrect !== null}>Check answer</button>
          </form>
        {:else}
          <div class="answer-options" role="group" aria-label="Choose the English meaning">
            {#each currentQuestion.choices as choice (choice.lemmaId)}
              <button class="answer-option" class:correct-choice={answerCorrect !== null && choice.lemmaId === currentQuestion.lemmaId} class:wrong-choice={selectedAnswer === choice.text && answerCorrect === false} type="button" disabled={answerCorrect !== null} onclick={() => submitAnswer(choice.text)}>{choice.text}</button>
            {/each}
          </div>
        {/if}
        {#if answerCorrect !== null}
          <div class:feedback-correct={answerCorrect} class:feedback-wrong={!answerCorrect} class="answer-feedback" aria-live="polite">
            <strong>{answerCorrect ? 'Correct' : 'Not quite'}</strong>
            {#if !answerCorrect}<span>The answer is <b>{questionCorrection(currentQuestion)}</b>.</span>{/if}
            <button class="primary-button" type="button" onclick={advance}>{questionIndex + 1 === session.length ? 'See your score' : 'Next question'} <span aria-hidden="true">→</span></button>
          </div>
        {/if}
      </div>
    {:else}
      <div class="quiz-result"><h3>No questions in this tier yet.</h3><p class="result-summary">Choose a larger tier or another direction.</p><button class="text-button" type="button" onclick={() => (sessionStarted = false)}>Back to quiz setup</button></div>
    {/if}
  </section>

  <section class="browse" aria-labelledby="browse-title">
    <div class="section-heading">
      <div>
        <p class="eyebrow section-kicker">First exposure</p>
        <h2 id="browse-title">Browse words</h2>
      </div>
      <p class="sample-note">{top1000Vocabulary.length.toLocaleString()} words</p>
    </div>

    <div class="tier-picker">
      <p id="tier-label" class="tier-label">Show the top</p>
      <div class="tier-options" role="group" aria-labelledby="tier-label">
        {#each vocabularyTiers as tier}
          <button class:active={selectedTier === tier} type="button" aria-pressed={selectedTier === tier} disabled={!availableTiers.includes(tier)} aria-label={`Top ${tier.toLocaleString()} words`} onclick={() => selectTier(tier)}>
            {tier.toLocaleString()}
          </button>
        {/each}
      </div>
      <span class="tier-suffix">words</span>
    </div>

    {#if vocabularyResult.isOk()}
      <p class="count" aria-live="polite">Showing <strong>{firstVisibleEntry}–{lastVisibleEntry}</strong> of {entries.length} words in this tier</p>
      <nav class="vocabulary-pagination" aria-label="Vocabulary pages above list">
        <button class="page-button" type="button" disabled={vocabularyPage === 1} onclick={() => (vocabularyPage -= 1)}>Previous</button>
        <span aria-live="polite">Page {vocabularyPage} of {pageCount}</span>
        <button class="page-button" type="button" disabled={vocabularyPage === pageCount} onclick={() => (vocabularyPage += 1)}>Next</button>
      </nav>
      <div class="word-list">
        <table aria-label="French and English vocabulary">
          <thead><tr class="list-head"><th scope="col">Français</th><th scope="col">English</th></tr></thead>
          <tbody>
            {#each visibleEntries as entry (entry.id)}
              <tr class="word-row">
                <td class="french-cell">
                  <p class="word-meta"><span class="part-of-speech">{entry.partOfSpeech}</span><span class="rank">#{entry.frequencyRank}</span></p>
                  <p class="french-word">{#if entry.article}<span class="article">{entry.article}</span>{/if}{entry.lemma}</p>
                  {#if entry.gender}<p class="gender">{entry.gender}</p>{/if}
                  {#if entry.forms.length}<p class="form-hint">Forms: {#each entry.forms as form, index}{#if index > 0}<span aria-hidden="true"> · </span>{/if}<span>{form.form}</span>{/each}</p>{/if}
                </td>
                <td class="english-cell">{#each entry.glosses as gloss, index}{#if index > 0}<span aria-hidden="true"> · </span>{/if}<span>{gloss.text}</span>{#if gloss.senseCue}<span class="sense"> ({gloss.senseCue})</span>{/if}{/each}</td>
              </tr>
            {:else}
              <tr><td colspan="2" class="empty-state">No sample words in this tier yet.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      <nav class="vocabulary-pagination pagination-bottom" aria-label="Vocabulary pages below list">
        <button class="page-button" type="button" disabled={vocabularyPage === 1} onclick={() => (vocabularyPage -= 1)}>Previous</button>
        <span>Page {vocabularyPage} of {pageCount}</span>
        <button class="page-button" type="button" disabled={vocabularyPage === pageCount} onclick={() => (vocabularyPage += 1)}>Next</button>
      </nav>
      <p class="sample-caption">Adapted from the <a href="https://noosflashcards.com/resources/frequency-lists/french" target="_blank" rel="noreferrer">Noos French frequency list</a> (OpenSubtitles 2018 / <a href="https://github.com/hermitdave/FrequencyWords" target="_blank" rel="noreferrer">FrequencyWords</a>; meanings from <a href="https://kaikki.org/dictionary/French/" target="_blank" rel="noreferrer">Wiktionary via Kaikki</a>). Vocabulary data: CC BY-SA 4.0.</p>
    {:else}
      <p class="error" role="alert">The sample vocabulary could not be validated: {vocabularyResult.error.message}</p>
    {/if}
  </section>
</main>
