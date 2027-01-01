<script lang="ts">
  import { onMount, tick } from 'svelte';
  import AppUpdate from '../shared/AppUpdate.svelte';
  import { submitQuizAnswer } from './quiz-submission';
  import { recordRecentAnswer } from './answer-history';
  import HomeLink from '../shared/HomeLink.svelte';
  import SentenceHints from './SentenceHints.svelte';
  import { sample } from './sample';
  import {
    chooseMaoriGroupSentences, gradeMaoriAnswer, isMacronNearMiss, isMaoriFinalUnlocked,
    isMaoriGroupUnlocked, isMaoriSentenceQuizUnlocked, maoriAnswerOptions, maoriChapters,
    maoriGroupItems, maoriPreviewUnlocked, maoriQuestionId, maoriSentenceRoundLength,
    maoriStorageKey, passedMaoriDirection, readMaoriProgress,
    type MaoriCourseItem, type MaoriDirection, type MaoriGroup, type MaoriProgress,
  } from './maori-course';
  import { getQuizProgress, isQuizOwner, recordQuizProgressChange, subscribeToQuizProgress } from './sync/store';

  const translations = new Intl.ListFormat('en', { type: 'disjunction' });
  const directions = ['mi-en', 'en-mi'] as const;
  type Session = {
    title: string;
    scope: string;
    direction: MaoriDirection;
    items: MaoriCourseItem[];
    sentenceGroup?: MaoriGroup;
    finished?: boolean;
    index: number;
    score: number;
    answered: boolean;
    correct?: boolean;
    response: string;
  };
  const initialProgress = readMaoriProgress();
  let saved = $state<MaoriProgress>(initialProgress ?? { version: 1, passed: {} });
  let storageWarning = $state(!initialProgress);
  let selectedChapter = $state<string>();
  let session = $state<Session>();
  let input = $state<HTMLInputElement>();
  let resultHeading = $state<HTMLHeadingElement>();
  let failed = $state(false);
  let chapterScrollY = 0;

  onMount(() => subscribeToQuizProgress(() => {
    if (isQuizOwner()) saved = { version: 1, passed: getQuizProgress().maoriPasses };
  }));

  function persist() {
    try { localStorage.setItem(maoriStorageKey, JSON.stringify(saved)); }
    catch { storageWarning = true; }
  }
  function passed(id: string, direction: MaoriDirection) { return passedMaoriDirection(saved.passed, id, direction); }
  function start(title: string, scope: string, direction: MaoriDirection, items: MaoriCourseItem[], sentenceGroup?: MaoriGroup) {
    if (!session) chapterScrollY = window.scrollY;
    failed = false;
    session = {
      title, scope, direction, sentenceGroup,
      items: sentenceGroup ? items : sample(items, items.length),
      index: 0, score: 0, answered: false, response: '',
    };
  }
  async function startSentences(group: MaoriGroup, direction: MaoriDirection) {
    start(`Putting it all together · ${group.title}`, `${group.id}:sentences`, direction, chooseMaoriGroupSentences(group.id), group);
    await tick();
    input?.focus({ preventScroll: true });
  }
  async function returnToChapter(group: MaoriGroup, direction: MaoriDirection) {
    session = undefined;
    await tick();
    window.scrollTo(0, chapterScrollY);
    document.getElementById(`sentences-${group.id}-${direction}`)?.focus({ preventScroll: true });
  }
  function startFinal(chapterIndex: number, direction: MaoriDirection) {
    const chapter = maoriChapters[chapterIndex];
    start(`${chapter.title} · ${label(direction)}`, `${chapter.id}:final`, direction, chapter.groups.flatMap(maoriGroupItems));
  }
  async function check(event: SubmitEvent) {
    event.preventDefault();
    if (!session) return;
    if (session.answered) {
      if (session.index + 1 === session.items.length) {
        const won = session.score === session.items.length;
        if (won && !passed(session.scope, session.direction)) {
          saved = { ...saved, passed: { ...saved.passed, [`${session.scope}:${session.direction}`]: true } };
          if (isQuizOwner()) {
            recordQuizProgressChange({
              id: crypto.randomUUID(), kind: 'pass', at: Date.now(), scope: session.scope, direction: session.direction,
            });
          } else persist();
        }
        if (session.sentenceGroup) {
          session.finished = true;
          await tick();
          resultHeading?.focus();
        } else {
          failed = !won;
          session = undefined;
          await tick();
          window.scrollTo(0, chapterScrollY);
        }
        return;
      }
      session = { ...session, index: session.index + 1, answered: false, correct: undefined, response: '' };
      input?.focus({ preventScroll: true });
      return;
    }
    const current = session.items[session.index];
    const correct = gradeMaoriAnswer(current.word, session.direction, session.response);
    recordRecentAnswer(maoriQuestionId(current, session.direction), correct, Date.now(), true);
    submitQuizAnswer('direct', ['maori', correct]);
    session = { ...session, answered: true, correct, score: session.score + Number(correct) };
  }
  function back() { session = undefined; selectedChapter = undefined; }
  function label(direction: MaoriDirection) { return direction === 'en-mi' ? 'English → Māori' : 'Māori → English'; }
</script>

<svelte:head><title>Māori words · Languages</title><meta name="description" content="Learn Māori words by theme with typed quizzes and strict macron spelling." /></svelte:head>
<main>
  <header><a href="/quiz/" class="crumb">Languages <span aria-hidden="true">/</span> Māori</a><HomeLink /></header>
  {#if session?.finished && session.sentenceGroup}
    {@const { sentenceGroup, title, direction, score, items } = session}
    <article>
      <p class="eyebrow">{title} · {label(direction)}</p>
      <h1 bind:this={resultHeading} tabindex="-1">{score} of {items.length} correct</h1>
      {#if storageWarning}<p class="notice">Progress could not be saved. You can keep learning during this visit.</p>{/if}
      <div class="actions">
        <button type="button" onclick={() => startSentences(sentenceGroup, direction)}>Try again</button>
        <button type="button" onclick={() => returnToChapter(sentenceGroup, direction)}>Back to chapter</button>
      </div>
    </article>
  {:else if session}
    {@const { word } = session.items[session.index]}
    {@const answers = maoriAnswerOptions(word, session.direction)}
    {@const toMaori = session.direction === 'en-mi'}
    {@const { sentenceGroup, direction } = session}
    {#if sentenceGroup}
      <button class="back" type="button" onclick={() => returnToChapter(sentenceGroup, direction)}>← Back to chapter</button>
    {/if}
    <article>
      <p class="eyebrow">{session.title}{sentenceGroup ? ` · ${label(direction)}` : ''}</p>
      <h1 id="prompt">
        {#if !toMaori && word.sentenceHints}
          {#key session.index}
            <span class="translation">
              <SentenceHints segments={word.sentenceHints} lang="mi" punctuation="." answerInput={input} />
            </span>
          {/key}
        {:else}
          <span class="translation" lang={toMaori ? 'en' : 'mi'}>{toMaori ? word.english : word.maori}</span>
        {/if}
      </h1>
      {#if !sentenceGroup && word.context}<p id="translation-context">{word.context}</p>{/if}
      <p class="count">Question {session.index + 1} of {session.items.length} · {session.score} correct</p>
      <form onsubmit={check}>
        <input
          id="answer"
          aria-label="Translation"
          bind:this={input}
          bind:value={session.response}
          aria-describedby={!sentenceGroup && word.context ? 'prompt translation-context' : 'prompt'}
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          readonly={session.answered}
        />
        {#if toMaori && !session.answered}
          <div class="macrons" aria-label="Insert a macron vowel">
            {#each ['ā','ē','ī','ō','ū'] as vowel}<button type="button" onclick={() => { session = { ...session!, response: `${session!.response}${vowel}` }; input?.focus(); }}> {vowel} </button>{/each}
          </div>
        {/if}
        {#if session.answered}
          <p class:good={session.correct} class:bad={!session.correct} role="status">
            {#if session.correct}
              Correct.
            {:else}
              {#if isMacronNearMiss(word, session.direction, session.response)}
                Check the macrons.
              {/if}
              {answers.length > 1 ? 'Accepted translations include' : 'The answer is'}
              <strong lang={toMaori ? 'mi' : 'en'}>{translations.format(answers.map(answer => answer.replace(/\.$/u, '')))}</strong>.
            {/if}
          </p>
        {/if}
        <button class="primary">
          {#if !session.answered}Check answer
          {:else if session.index + 1 === session.items.length}See result
          {:else if sentenceGroup}Next sentence
          {:else}Next word
          {/if}
        </button>
      </form>
    </article>
  {:else if selectedChapter}
    {@const chapterIndex = maoriChapters.findIndex(ch => ch.id === selectedChapter)}
    {@const chapter = maoriChapters[chapterIndex]}
    <button class="back" onclick={back}>← Chapters</button>
    <h1>{chapter.title}</h1>
    {#if failed}<p class="notice">A chapter pass needs every answer correct. Practise the missed words and try that direction again.</p>{/if}
    {#each chapter.groups as group, groupIndex (group.id)}
      {@const canOpen = isMaoriGroupUnlocked(saved.passed, chapterIndex, groupIndex)}
      {@const sentencesUnlocked = isMaoriSentenceQuizUnlocked(saved.passed, chapterIndex, groupIndex)}
      <article class="group">
        <div><p class="eyebrow">Group {groupIndex + 1} · {group.words.length} words</p><h2 id={`group-title-${group.id}`}>{group.title}</h2><p>{group.lesson}</p>
          <details>
            <summary>Study this group</summary>
            <ul class="word-list">
              {#each group.words as item (item.id)}
                <li>
                  <span>
                    {translations.format(maoriAnswerOptions(item, 'mi-en'))}
                    {#if item.context}<small class="context">{item.context}</small>{/if}
                  </span>
                  <strong lang="mi">{translations.format(maoriAnswerOptions(item, 'en-mi'))}</strong>
                </li>
              {/each}
            </ul>
          </details>
        </div>
        <div class="actions">
          {#each directions as direction (direction)}
            <button disabled={!canOpen} class:passed={passed(group.id,direction)} onclick={() => start(`${chapter.title} · ${group.title}`, group.id, direction, maoriGroupItems(group))}>{label(direction)} {passed(group.id,direction) ? '✓' : ''}</button>
          {/each}
        </div>
      </article>
      <article class="group sentence-practice" aria-labelledby={`sentence-title-${group.id} group-title-${group.id}`}>
        <div>
          <p class="eyebrow">Optional practice · {maoriSentenceRoundLength} sentences</p>
          <h2 id={`sentence-title-${group.id}`}>Putting it all together</h2>
          {#if !sentencesUnlocked}
            <p>Pass this group in both directions to unlock.</p>
          {:else if chapterIndex > 0 || groupIndex > 0}
            <p>Use words from this group with vocabulary you’ve already learned.</p>
          {:else}
            <p>Use this group’s new words in full sentences.</p>
          {/if}
        </div>
        <div class="actions">
          {#each directions as direction (direction)}
            {@const complete = passed(`${group.id}:sentences`, direction)}
            <button id={`sentences-${group.id}-${direction}`} disabled={!sentencesUnlocked} class:passed={complete}
              aria-label={`${label(direction)} sentence practice for ${group.title}${complete ? ', completed' : ''}`}
              onclick={() => startSentences(group, direction)}>{label(direction)} {complete ? '✓' : ''}</button>
          {/each}
        </div>
      </article>
    {/each}
    <article class="group final">
      <div>
        <p class="eyebrow">Chapter assessment · 100 words each direction</p>
        <h2>Chapter final</h2>
        <p>Complete the chapter with a perfect score in both directions.</p>
      </div>
      <div class="actions">
        {#each directions as direction (direction)}
          {@const complete = passed(`${chapter.id}:final`, direction)}
          <button disabled={!isMaoriFinalUnlocked(saved.passed, chapter)} class:passed={complete} onclick={() => startFinal(chapterIndex,direction)}>{label(direction)} {complete ? '✓' : ''}</button>
        {/each}
      </div>
    </article>
  {:else}
    <p class="eyebrow">Typed answers · macrons count</p><h1>Choose a chapter</h1>
    {#if maoriPreviewUnlocked}<p>All chapters are unlocked in this preview.</p>{/if}
    {#if storageWarning}<p class="notice">Progress could not be saved. You can keep learning during this visit.</p>{/if}
    {#each maoriChapters as chapter, index (chapter.id)}
      {@const canOpen = isMaoriGroupUnlocked(saved.passed, index, 0)}
      <button class="chapter" disabled={!canOpen} onclick={() => { selectedChapter = chapter.id; failed = false; }}><span><strong>Chapter {index + 1}</strong><small>{chapter.title}</small></span><span>{canOpen ? 'Open →' : 'Locked'}</span></button>
    {/each}
  {/if}
</main>

<AppUpdate showControls={false} safeToReload={!session && !selectedChapter} />

<style>
  .translation { display: block; margin-top: .3rem; }
  .sentence-practice { border-inline-start: .25rem solid #639183; }
  .macrons { flex-wrap: wrap; }
  .context { display: block; color: #536c60; }
  :global(body){margin:0;background:#f6f5ef;color:#173c33;font:1rem/1.55 system-ui,sans-serif}main{width:min(100% - 2rem,48rem);margin:auto;padding:2rem 0 4rem}header{display:flex;justify-content:space-between;align-items:center;margin-bottom:2rem}.crumb{color:inherit;text-decoration:none;font-weight:650}.crumb span{padding:0 .4rem;color:#829187}h1{font:500 clamp(2rem,7vw,3rem)/1.1 Georgia,serif;letter-spacing:-.035em;margin:.4rem 0 1.5rem}h2{font:500 1.55rem/1.2 Georgia,serif;margin:.2rem 0 .5rem}.eyebrow,.count{font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:#536c60;font-weight:700}.group,article{background:#fffefa;border-radius:1rem;padding:1.25rem;margin:1rem 0;box-shadow:0 1px 3px #173c3312}.group p:not(.eyebrow){margin:.4rem 0}.actions{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem}button,input{font:inherit;border:1px solid #869c92;border-radius:.65rem;padding:.75rem 1rem;color:inherit;background:#fff}button{cursor:pointer}button:disabled{cursor:not-allowed;opacity:.55}.actions button{flex:1;min-width:11rem}.passed{background:#e4eee5}.primary{width:100%;margin-top:1rem;background:#173c33;color:#fff;border:0;font-weight:700}.chapter{display:flex;width:100%;justify-content:space-between;align-items:center;text-align:left;margin:.7rem 0;background:#fffefa}.chapter span:first-child{display:grid}.chapter small{color:#536c60}.back{border:0;background:transparent;padding:.5rem 0;color:#245f51}.final{border:2px solid #c39354}input{box-sizing:border-box;width:100%;font-size:1.1rem}.macrons{display:flex;gap:.35rem;margin-top:.6rem}.macrons button{min-width:2.8rem;padding:.45rem}.word-list{padding-left:1.2rem;max-height:16rem;overflow:auto}.word-list li{display:flex;justify-content:space-between;gap:1rem;padding:.25rem 0}.good{color:#205b3d}.bad,.notice{color:#8c352d}.notice{padding:.8rem;background:#f8e9e4;border-radius:.6rem}@media(min-width:40rem){.group{display:grid;grid-template-columns:1fr auto;align-items:center;gap:1rem}.actions{margin:0}}
</style>
