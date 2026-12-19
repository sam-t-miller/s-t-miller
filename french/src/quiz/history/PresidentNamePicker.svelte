<script lang="ts">
  import type { Question } from '../questions';
  import { presidentQuestions } from './president-questions';

  let {
    question,
    selected,
    disabled = false,
    onChoose,
  }: {
    question: Question;
    selected?: string;
    disabled?: boolean;
    onChoose: (name: string) => void;
  } = $props();

  const names = [...new Set(
    presidentQuestions
      .filter(candidate => candidate.presidentMode === 'name')
      .map(candidate => candidate.answer.accepted[0]),
  )];
  const choices = $derived.by(() => {
    const answer = question.answer.accepted[0];
    const questionIndex = presidentQuestions.findIndex(candidate => candidate.id === question.id);
    const distractors = Array.from({ length: names.length - 1 }, (_, offset) =>
      names[(questionIndex + offset + 5) % names.length],
    ).filter(name => name !== answer);
    return [answer, ...distractors.slice(0, 3)].sort((left, right) =>
      ((names.indexOf(left) + questionIndex * 7) % names.length)
      - ((names.indexOf(right) + questionIndex * 7) % names.length),
    );
  });
</script>

<fieldset class="ballot" aria-labelledby="ballot-heading">
  <legend id="ballot-heading">Mark one candidate</legend>
  <div class="choices">
    {#each choices as name, index (name)}
      <button
        type="button"
        class:selected={selected === name}
        class:correct={disabled && name === question.answer.accepted[0]}
        class:incorrect={disabled && selected === name && name !== question.answer.accepted[0]}
        disabled={disabled}
        aria-pressed={selected === name}
        onclick={() => onChoose(name)}
      >
        <span class="mark" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <span>{name}</span>
        {#if disabled && name === question.answer.accepted[0]}
          <span class="check" aria-label="Correct answer">✓</span>
        {/if}
      </button>
    {/each}
  </div>
</fieldset>

<style>
  .ballot {
    min-width: 0;
    padding: 0;
    margin: 0;
    border: 0;
    color: #202e48;
  }
  legend {
    margin-bottom: .65rem;
    color: #8f312a;
    font: 750 .68rem/1.4 system-ui, sans-serif;
    letter-spacing: .17em;
    text-transform: uppercase;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: .55rem;
  }
  button {
    display: grid;
    grid-template-columns: 1.8rem minmax(0, 1fr) auto;
    align-items: center;
    gap: .5rem;
    min-height: 3.25rem;
    padding: .5rem .6rem;
    border: 1px solid #ae8e66;
    border-radius: 2px;
    background: #fff7e4;
    color: inherit;
    box-shadow: 0 1px 0 #ad896044;
    font: 600 clamp(.9rem, 2.4vw, 1.08rem)/1.2 Georgia, serif;
    text-align: left;
    cursor: pointer;
    transition: transform 140ms cubic-bezier(.23, 1, .32, 1), background-color 140ms ease, border-color 140ms ease;
  }
  .mark {
    display: grid;
    width: 1.65rem;
    aspect-ratio: 1;
    place-items: center;
    border: 1px solid #ae8e66;
    border-radius: 50%;
    color: #8f312a;
    font: 700 .62rem/1 system-ui, sans-serif;
    letter-spacing: .04em;
  }
  .check { color: #17563e; font: 700 1.1rem/1 system-ui, sans-serif; }
  button.selected { border-color: #8f312a; background: #f9e8cc; box-shadow: inset 0 0 0 1px #8f312a; }
  button.correct { border-color: #17563e; background: #eaf0de; box-shadow: inset 0 0 0 1px #17563e; }
  button.incorrect { border-color: #8f312a; background: #f8e3d6; }
  button:focus-visible { outline: 2px solid #96521b; outline-offset: 2px; }
  button:enabled:active { transform: scale(.98); }
  @media (hover: hover) and (pointer: fine) {
    button:enabled:hover { border-color: #8f312a; background: #fffaf0; }
  }
  @media (max-width: 22rem) {
    .choices { grid-template-columns: 1fr; gap: .4rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    button { transition: none; }
    button:enabled:active { transform: none; }
  }
</style>
