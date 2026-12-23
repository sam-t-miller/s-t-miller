<script lang="ts">
  import { onMount } from 'svelte';
  import AppUpdate from '../shared/AppUpdate.svelte';
  import { submitQuizAnswer } from './quiz-submission';
  import { recordRecentAnswer } from './answer-history';
  import HomeLink from '../shared/HomeLink.svelte';
  import { sample } from './sample';
  import {
    gradeMaoriAnswer, isMacronNearMiss, isMaoriGroupUnlocked, maoriAnswerOptions, maoriChapters, maoriQuestionId,
    maoriStorageKey, passedMaoriDirection, readMaoriProgress,
    type MaoriDirection, type MaoriGroup, type MaoriProgress, type MaoriWord,
  } from './maori-course';
  import { getQuizProgress, isSyncEnrolled, recordQuizProgressChange, subscribeToQuizProgress } from './sync/store';
  import SyncStatus from './SyncStatus.svelte';

  const translations = new Intl.ListFormat('en', { type: 'disjunction' });
  type Session = { title: string; groupId: string; direction: MaoriDirection; words: MaoriWord[]; index: number; score: number; answered: boolean; correct?: boolean; response: string };
  const initialProgress = readMaoriProgress();
  let saved = $state<MaoriProgress>(initialProgress ?? { version: 1, passed: {} });
  let storageWarning = $state(!initialProgress);
  let selectedChapter = $state<string>();
  let selectedGroup = $state<MaoriGroup>();
  let session = $state<Session>();
  let input = $state<HTMLInputElement>();
  let failed = $state(false);

  onMount(() => subscribeToQuizProgress(() => {
    if (isSyncEnrolled()) saved = { version: 1, passed: getQuizProgress().maoriPasses };
  }));

  function persist() {
    try { localStorage.setItem(maoriStorageKey, JSON.stringify(saved)); }
    catch { storageWarning = true; }
  }
  function passed(id: string, direction: MaoriDirection) { return passedMaoriDirection(saved.passed, id, direction); }
  function start(group: MaoriGroup, direction: MaoriDirection, chapterTitle: string) {
    selectedGroup = group;
    failed = false;
    session = { title: `${chapterTitle} · ${group.title}`, groupId: group.id, direction, words: sample(group.words, group.words.length), index: 0, score: 0, answered: false, response: '' };
  }
  function startFinal(chapterIndex: number, direction: MaoriDirection) {
    const chapter = maoriChapters[chapterIndex];
    const all = chapter.groups.flatMap(group => group.words);
    session = { title: `${chapter.title} · ${direction === 'en-mi' ? 'English → Māori' : 'Māori → English'}`, groupId: `${chapter.id}:final`, direction, words: sample(all, all.length), index: 0, score: 0, answered: false, response: '' };
    selectedChapter = chapter.id;
    selectedGroup = undefined;
    failed = false;
  }
  function check(event: SubmitEvent) {
    event.preventDefault();
    if (!session) return;
    if (session.answered) {
      if (session.index + 1 === session.words.length) {
        const won = session.score === session.words.length;
        if (won) {
          saved = { ...saved, passed: { ...saved.passed, [`${session.groupId}:${session.direction}`]: true } };
          persist();
          if (isSyncEnrolled()) recordQuizProgressChange({
            id: crypto.randomUUID(), kind: 'pass', at: Date.now(), scope: session.groupId, direction: session.direction,
          });
        }
        failed = !won;
        session = undefined;
        return;
      }
      session = { ...session, index: session.index + 1, answered: false, correct: undefined, response: '' };
      input?.focus({ preventScroll: true });
      return;
    }
    const current = session.words[session.index];
    const correct = gradeMaoriAnswer(current, session.direction, session.response);
    recordRecentAnswer(maoriQuestionId(current, session.direction), correct, Date.now(), true);
    submitQuizAnswer('direct', ['maori', correct]);
    session = { ...session, answered: true, correct, score: session.score + Number(correct) };
  }
  function back() { session = undefined; selectedGroup = undefined; selectedChapter = undefined; }
  function label(direction: MaoriDirection) { return direction === 'en-mi' ? 'English → Māori' : 'Māori → English'; }
</script>

<svelte:head><title>Māori words · Languages</title><meta name="description" content="Learn Māori words by theme with typed quizzes and strict macron spelling." /></svelte:head>
<main>
  <header><a href="/quiz/" class="crumb">Languages <span aria-hidden="true">/</span> Māori</a><HomeLink /></header>
  {#if session}
    {@const word = session.words[session.index]}
    {@const answers = maoriAnswerOptions(word, session.direction)}
    {@const toMaori = session.direction === 'en-mi'}
    <article>
      <p class="eyebrow">{session.title}</p>
      <h1 id="prompt">
        <span class="translation" lang={toMaori ? 'en' : 'mi'}>{toMaori ? word.english : word.maori}</span>
      </h1>
      {#if word.context}<p id="translation-context">{word.context}</p>{/if}
      <p class="count">Question {session.index + 1} of {session.words.length} · {session.score} correct</p>
      <form onsubmit={check}>
        <input
          id="answer"
          aria-label="Translation"
          bind:this={input}
          bind:value={session.response}
          aria-describedby={word.context ? 'prompt translation-context' : 'prompt'}
          autocomplete="off"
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
              <strong lang={toMaori ? 'mi' : 'en'}>{translations.format(answers)}</strong>.
            {/if}
          </p>
        {/if}
        <button class="primary">{session.answered ? session.index + 1 === session.words.length ? 'See result' : 'Next word' : 'Check answer'}</button>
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
      <article class="group">
        <div><p class="eyebrow">Group {groupIndex + 1} · {group.words.length} words</p><h2>{group.title}</h2><p>{group.lesson}</p>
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
          {#each ['mi-en','en-mi'] as direction}
            {@const d = direction as MaoriDirection}
            <button disabled={!canOpen} class:passed={passed(group.id,d)} onclick={() => start(group,d,chapter.title)}>{label(d)} {passed(group.id,d) ? '✓' : ''}</button>
          {/each}
        </div>
      </article>
    {/each}
    {@const groupsPassed = chapter.groups.every(group => passed(group.id, 'en-mi') && passed(group.id, 'mi-en'))}
    <article class="group final">
      <div><p class="eyebrow">Chapter assessment · 100 words each direction</p><h2>Chapter final</h2><p>Both directions need a perfect score to unlock the next chapter.</p></div>
      <div class="actions">{#each ['mi-en','en-mi'] as direction}{@const d = direction as MaoriDirection}<button disabled={!groupsPassed} class:passed={passed(`${chapter.id}:final`,d)} onclick={() => startFinal(chapterIndex,d)}>{label(d)} {passed(`${chapter.id}:final`,d) ? '✓' : ''}</button>{/each}</div>
    </article>
  {:else}
    <SyncStatus />
    <p class="eyebrow">Typed answers · macrons count</p><h1>Choose a chapter</h1>
    {#if storageWarning}<p class="notice">Progress could not be saved. You can keep learning during this visit.</p>{/if}
    {#each maoriChapters as chapter, index (chapter.id)}
      {@const canOpen = isMaoriGroupUnlocked(saved.passed, index, 0)}
      <button class="chapter" disabled={!canOpen} onclick={() => { selectedChapter = chapter.id; failed = false; }}><span><strong>Chapter {index + 1}</strong><small>{chapter.title}</small></span><span>{canOpen ? 'Open →' : 'Locked'}</span></button>
    {/each}
  {/if}
</main>

<AppUpdate safeToReload={!session && !selectedChapter} />

<style>
  .translation { display: block; margin-top: .3rem; }
  .context { display: block; color: #536c60; }
  :global(body){margin:0;background:#f6f5ef;color:#173c33;font:1rem/1.55 system-ui,sans-serif}main{width:min(100% - 2rem,48rem);margin:auto;padding:2rem 0 4rem}header{display:flex;justify-content:space-between;align-items:center;margin-bottom:2rem}.crumb{color:inherit;text-decoration:none;font-weight:650}.crumb span{padding:0 .4rem;color:#829187}h1{font:500 clamp(2rem,7vw,3rem)/1.1 Georgia,serif;letter-spacing:-.035em;margin:.4rem 0 1.5rem}h2{font:500 1.55rem/1.2 Georgia,serif;margin:.2rem 0 .5rem}.eyebrow,.count{font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:#536c60;font-weight:700}.group,article{background:#fffefa;border-radius:1rem;padding:1.25rem;margin:1rem 0;box-shadow:0 1px 3px #173c3312}.group p:not(.eyebrow){margin:.4rem 0}.actions{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem}button,input{font:inherit;border:1px solid #869c92;border-radius:.65rem;padding:.75rem 1rem;color:inherit;background:#fff}button{cursor:pointer}button:disabled{cursor:not-allowed;opacity:.55}.actions button{flex:1;min-width:11rem}.passed{background:#e4eee5}.primary{width:100%;margin-top:1rem;background:#173c33;color:#fff;border:0;font-weight:700}.chapter{display:flex;width:100%;justify-content:space-between;align-items:center;text-align:left;margin:.7rem 0;background:#fffefa}.chapter span:first-child{display:grid}.chapter small{color:#536c60}.back{border:0;background:transparent;padding:.5rem 0;color:#245f51}.final{border:2px solid #c39354}input{box-sizing:border-box;width:100%;font-size:1.1rem}.macrons{display:flex;gap:.35rem;margin-top:.6rem}.macrons button{min-width:2.8rem;padding:.45rem}.word-list{padding-left:1.2rem;max-height:16rem;overflow:auto}.word-list li{display:flex;justify-content:space-between;gap:1rem;padding:.25rem 0}.good{color:#205b3d}.bad,.notice{color:#8c352d}.notice{padding:.8rem;background:#f8e9e4;border-radius:.6rem}@media(min-width:40rem){.group{display:grid;grid-template-columns:1fr auto;align-items:center;gap:1rem}.actions{margin:0}}
</style>
