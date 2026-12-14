<script lang="ts">
  import HomeLink from '../shared/HomeLink.svelte';
  import { logger } from '../shared/logger';
  import { gradeTypedAnswer } from './grade';
  import { chooseQuizQuestions, quizCategories, type Question } from './questions';
  import CountryMap from './maps/CountryMap.svelte';
  import landscape from './landscape.svg';

  let questions = $state<Question[]>([]);
  let current = $state(0);
  let question = $derived(questions[current]);
  let score = $state(0);
  let finished = $state(false);
  let countedCorrect = $state(false);
  let input = $state<HTMLInputElement>();
  let response = $state('');
  let result = $state<'correct' | 'incorrect' | 'revealed' | undefined>();
  let selectedCategory = $state('random');
  let started = $state(false);

  function startQuiz() {
    questions = chooseQuizQuestions(10, Math.random, selectedCategory);
    current = 0;
    score = 0;
    finished = false;
    countedCorrect = false;
    result = undefined;
    response = '';
    started = true;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (result) {
      if (current === questions.length - 1) {
        finished = true;
      } else {
        current++;
        countedCorrect = false;
        result = undefined;
        response = '';
        input?.focus();
      }
      return;
    }

    if (!response.trim()) {
      result = 'revealed';
      return;
    }
    const correct = gradeTypedAnswer(question.answer, response);
    result = correct ? 'correct' : 'incorrect';
    if (correct && !countedCorrect) {
      score++;
      countedCorrect = true;
    }
    logger.info('quiz', 'graded', { questionId: question.id, correct });
    if (!correct) {
      result = 'incorrect';
      input?.focus();
      input?.select();
    }
  }

  function restart() {
    startQuiz();
  }

  function changeCategory() {
    started = false;
  }
</script>

<main>
  <header>
    <div class="quiz-breadcrumb">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <ellipse cx="12" cy="12" rx="4.5" ry="10" />
        <path d="M2 12h20M4 6.5Q12 10 20 6.5M4 17.5Q12 14 20 17.5" />
      </svg>
      <span>
        {#if started && question}
          {question.category.metacategory.name} <span class="breadcrumb-divider" aria-hidden="true">/</span> {question.category.name}
        {:else}
          Geography <span class="breadcrumb-divider" aria-hidden="true">/</span> Quiz
        {/if}
      </span>
    </div>
    <HomeLink />
  </header>

  <article>
    {#if !started}
      <section class="setup" aria-labelledby="setup-heading">
        <p class="progress">Geography quiz</p>
        <h1 id="setup-heading">Choose your quiz</h1>
        <label for="category">Category</label>
        <select id="category" bind:value={selectedCategory}>
          <option value="random">Random mix</option>
          {#each quizCategories as category (category.id)}
            <option value={category.id}>{category.name}</option>
          {/each}
        </select>
        <button type="button" onclick={startQuiz}>Start quiz</button>
      </section>
    {:else if finished}
      <section class="results" aria-labelledby="results-heading">
        <p class="progress">Quiz complete</p>
        <h1 id="results-heading">Your score: {score} out of {questions.length}</h1>
        <button type="button" onclick={restart}>Play again</button>
        <button type="button" class="secondary-button" onclick={changeCategory}>Change category</button>
      </section>
    {:else}
      {#if question.mapCode}
        <CountryMap code={question.mapCode} />
      {:else if question.flagCode}
        <img class="flag" src={`https://flagcdn.com/w640/${question.flagCode}.png`} alt="Country flag" />
      {:else}
        <img src={landscape} alt="" />
      {/if}
      <form onsubmit={submit}>
        <p class="progress">Question {current + 1} of {questions.length}</p>
        <h1 id="prompt">
          {#each question.clues as clue (clue.id)}
            <span>{clue.text}</span>
          {/each}
        </h1>
        <label for="answer">Your answer</label>
        <input
          id="answer"
          bind:this={input}
          bind:value={response}
          oninput={() => result = undefined}
          readonly={result === 'correct'}
          aria-describedby="prompt feedback"
          aria-invalid={result === 'incorrect'}
          autocomplete="off"
          spellcheck="false"
          placeholder="Type your answer"
        />
        <p role="status" id="feedback" class:incorrect={result === 'incorrect'}>
          {#if result === 'correct'}
            Correct! The answer is {question.answer.accepted[0]}.
          {:else if result === 'incorrect'}
            Not quite. The correct answer is {question.answer.accepted[0]}.
          {:else if result === 'revealed'}
            The answer is {question.answer.accepted[0]}.
          {/if}
        </p>
        <button>
          {#if result}
            {current === questions.length - 1 ? 'See your score' : 'Next question'}
          {:else}
            Check answer
            <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true">
              <path d="M3 12h17m-7-7 7 7-7 7" />
            </svg>
          {/if}
        </button>
      </form>
      <div class="quiz-actions">
        <button type="button" class="secondary-button" onclick={changeCategory}>Change category</button>
      </div>
    {/if}
  </article>
</main>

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
  header, button {
    display: flex;
    align-items: center;
    gap: .65rem;
    font-weight: 600;
  }
  header { justify-content: space-between; margin: 0 .25rem 1rem; font-size: .9rem; }
  .quiz-breadcrumb { display: flex; align-items: center; gap: .65rem; }
  .quiz-breadcrumb svg { flex: none; width: 1.35rem; height: 1.35rem; }
  .breadcrumb-divider { margin-inline: .25rem; color: #85988c; font-weight: 400; }
  article {
    overflow: hidden;
    border-radius: 1.4rem;
    background: #fffefa;
    box-shadow: 0 1px 3px #173c3312, 0 16px 40px #173c330d;
  }
  img { display: block; width: 100%; }
  form { padding: clamp(1.5rem, 6vw, 2.6rem); }
  .results { padding: clamp(1.5rem, 6vw, 2.6rem); }
  .setup { padding: clamp(1.5rem, 6vw, 2.6rem); }
  .quiz-actions { padding: 0 clamp(1.5rem, 6vw, 2.6rem) clamp(1.5rem, 6vw, 2.6rem); }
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
  input, select, button {
    box-sizing: border-box;
    width: 100%;
    border: 1px solid #869c92;
    border-radius: .7rem;
    padding: .95rem 1rem;
    font: inherit;
    color: inherit;
  }
  :focus-visible { outline: 3px solid #27776b; outline-offset: 3px; }
  input[aria-invalid="true"] { border-color: #a24225; }
  input:read-only { background: #edf6ed; }
  select { display: block; background: white; }
  #feedback { margin: 0; font-size: .93rem; font-weight: 500; }
  #feedback:not(:empty) { margin-top: .8rem; }
  #feedback.incorrect { color: #a24225; }
  button {
    justify-content: center;
    margin-top: 1.25rem;
    border: none;
    font-weight: 600;
    color: white;
    background: #185445;
    cursor: pointer;
  }
  button:enabled:hover { background: #0e4135; }
  button.secondary-button { margin-top: .65rem; border: 1px solid #869c92; color: #185445; background: transparent; }
  button.secondary-button:hover { background: #edf6ed; }
  button:disabled { background: #566e65; cursor: default; }
</style>
