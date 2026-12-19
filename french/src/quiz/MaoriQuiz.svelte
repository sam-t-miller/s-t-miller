<script lang="ts">
  import HomeLink from '../shared/HomeLink.svelte';
  import {
    gradeMaoriAnswer, isMacronNearMiss, maoriAnswerOptions, maoriChapters, maoriStorageKey,
    type MaoriDirection, type MaoriGroup, type MaoriWord,
  } from './maori-course';

  const translations = new Intl.ListFormat('en', { type: 'disjunction' });
  type Saved = { version: 1; passed: Record<string, boolean> };
  type Session = { title: string; groupId: string; direction: MaoriDirection; words: MaoriWord[]; index: number; score: number; answered: boolean; correct?: boolean; response: string };
  let saved = $state<Saved>({ version: 1, passed: {} });
  let storageWarning = $state(false);
  let selectedChapter = $state<string>();
  let selectedGroup = $state<MaoriGroup>();
  let session = $state<Session>();
  let input = $state<HTMLInputElement>();
  let failed = $state(false);

  try {
    const raw = localStorage.getItem(maoriStorageKey);
    if (raw) {
      const data: unknown = JSON.parse(raw);
      if (data && typeof data === 'object' && 'version' in data && data.version === 1 && 'passed' in data && data.passed && typeof data.passed === 'object') saved = data as Saved;
    }
  } catch { storageWarning = true; }

  function persist() {
    try { localStorage.setItem(maoriStorageKey, JSON.stringify(saved)); }
    catch { storageWarning = true; }
  }
  function passed(id: string, direction: MaoriDirection) { return saved.passed[`${id}:${direction}`] === true; }
  function unlocked(chapterIndex: number, groupIndex: number) {
    if (chapterIndex === 0 && groupIndex === 0) return true;
    const chapter = maoriChapters[chapterIndex];
    if (groupIndex > 0) {
      const previous = chapter.groups[groupIndex - 1];
      return passed(previous.id, 'en-mi') && passed(previous.id, 'mi-en');
    }
    const previous = maoriChapters[chapterIndex - 1];
    return previous.groups.every(group => passed(group.id, 'en-mi') && passed(group.id, 'mi-en'))
      && passed(`${previous.id}:final`, 'en-mi') && passed(`${previous.id}:final`, 'mi-en');
  }
  function start(group: MaoriGroup, direction: MaoriDirection, chapterTitle: string) {
    selectedGroup = group;
    failed = false;
    session = { title: `${chapterTitle} · ${group.title}`, groupId: group.id, direction, words: [...group.words].sort(() => Math.random() - .5), index: 0, score: 0, answered: false, response: '' };
  }
  function startFinal(chapterIndex: number, direction: MaoriDirection) {
    const chapter = maoriChapters[chapterIndex];
    const all = chapter.groups.flatMap(group => group.words);
    session = { title: `${chapter.title} · ${direction === 'en-mi' ? 'English → Māori' : 'Māori → English'}`, groupId: `${chapter.id}:final`, direction, words: [...all].sort(() => Math.random() - .5), index: 0, score: 0, answered: false, response: '' };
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
        if (won) { saved = { ...saved, passed: { ...saved.passed, [`${session.groupId}:${session.direction}`]: true } }; persist(); }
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
        Translate into {toMaori ? 'Māori' : 'English'}
        <span class="translation" lang={toMaori ? 'en' : 'mi'}>{toMaori ? word.english : word.maori}</span>
      </h1>
      {#if word.context}<p id="translation-context">{word.context}</p>{/if}
      <p class="count">Question {session.index + 1} of {session.words.length} · {session.score} correct</p>
      <form onsubmit={check}>
        <label for="answer">Type one translation</label>
        <input
          id="answer"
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
      {@const canOpen = unlocked(chapterIndex, groupIndex)}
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
          {#each ['en-mi','mi-en'] as direction}
            {@const d = direction as MaoriDirection}
            <button disabled={!canOpen} class:passed={passed(group.id,d)} onclick={() => start(group,d,chapter.title)}>{label(d)} {passed(group.id,d) ? '✓' : ''}</button>
          {/each}
        </div>
      </article>
    {/each}
    {@const groupsPassed = chapter.groups.every(group => passed(group.id, 'en-mi') && passed(group.id, 'mi-en'))}
    <article class="group final">
      <div><p class="eyebrow">Chapter assessment · 100 words each direction</p><h2>Chapter final</h2><p>Both directions need a perfect score to unlock the next chapter.</p></div>
      <div class="actions">{#each ['en-mi','mi-en'] as direction}{@const d = direction as MaoriDirection}<button disabled={!groupsPassed} class:passed={passed(`${chapter.id}:final`,d)} onclick={() => startFinal(chapterIndex,d)}>{label(d)} {passed(`${chapter.id}:final`,d) ? '✓' : ''}</button>{/each}</div>
    </article>
  {:else}
    <p class="eyebrow">Typed answers · macrons count</p><h1>Choose a chapter</h1>
    {#if storageWarning}<p class="notice">Progress could not be saved. You can keep learning during this visit.</p>{/if}
    {#each maoriChapters as chapter, index (chapter.id)}
      {@const canOpen = unlocked(index, 0)}
      <button class="chapter" disabled={!canOpen} onclick={() => { selectedChapter = chapter.id; failed = false; }}><span><strong>Chapter {index + 1}</strong><small>{chapter.title}</small></span><span>{canOpen ? 'Open →' : 'Locked'}</span></button>
    {/each}
  {/if}
</main>

<style>
  .translation { display: block; margin-top: .3rem; }
  .context { display: block; color: #536c60; }
  :global(body){margin:0;background:#f6f5ef;color:#173c33;font:1rem/1.55 system-ui,sans-serif}main{width:min(100% - 2rem,48rem);margin:auto;padding:2rem 0 4rem}header{display:flex;justify-content:space-between;align-items:center;margin-bottom:2rem}.crumb{color:inherit;text-decoration:none;font-weight:650}.crumb span{padding:0 .4rem;color:#829187}h1{font:500 clamp(2rem,7vw,3rem)/1.1 Georgia,serif;letter-spacing:-.035em;margin:.4rem 0 1.5rem}h2{font:500 1.55rem/1.2 Georgia,serif;margin:.2rem 0 .5rem}.eyebrow,.count{font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:#536c60;font-weight:700}.group,article{background:#fffefa;border-radius:1rem;padding:1.25rem;margin:1rem 0;box-shadow:0 1px 3px #173c3312}.group p:not(.eyebrow){margin:.4rem 0}.actions{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem}button,input{font:inherit;border:1px solid #869c92;border-radius:.65rem;padding:.75rem 1rem;color:inherit;background:#fff}button{cursor:pointer}button:disabled{cursor:not-allowed;opacity:.55}.actions button{flex:1;min-width:11rem}.passed{background:#e4eee5}.primary{width:100%;margin-top:1rem;background:#173c33;color:#fff;border:0;font-weight:700}.chapter{display:flex;width:100%;justify-content:space-between;align-items:center;text-align:left;margin:.7rem 0;background:#fffefa}.chapter span:first-child{display:grid}.chapter small{color:#536c60}.back{border:0;background:transparent;padding:.5rem 0;color:#245f51}.final{border:2px solid #c39354}label{display:block;font-weight:650;margin:.5rem 0}input{box-sizing:border-box;width:100%;font-size:1.1rem}.macrons{display:flex;gap:.35rem;margin-top:.6rem}.macrons button{min-width:2.8rem;padding:.45rem}.word-list{padding-left:1.2rem;max-height:16rem;overflow:auto}.word-list li{display:flex;justify-content:space-between;gap:1rem;padding:.25rem 0}.good{color:#205b3d}.bad,.notice{color:#8c352d}.notice{padding:.8rem;background:#f8e9e4;border-radius:.6rem}@media(min-width:40rem){.group{display:grid;grid-template-columns:1fr auto;align-items:center;gap:1rem}.actions{margin:0}}
</style>
