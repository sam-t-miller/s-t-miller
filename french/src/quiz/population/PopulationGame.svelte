<script lang="ts">
  import { submitQuizAnswer } from '../quiz-submission';
  import { recordRecentAnswer } from '../answer-history';
  import { tick, untrack } from 'svelte';
  import OrderingBoard, { type OrderingQuizStep } from '../ordering/OrderingBoard.svelte';
  import OrderingCard from '../ordering/OrderingCard.svelte';
  import { createOrderingDrag } from '../ordering/ordering-drag.svelte';
  import { countryNames } from '../country-regions';
  import { drawQuizRound, orderingHistorySize } from '../recent-round';
  import { populations } from './populations';
  import { createRound as chooseCountries, placeCountry, populationHistoryMode, scoreRound, type Country } from './round';

  let { quizStep, countries }: { quizStep?: OrderingQuizStep; countries?: Country[] } = $props();
  function createRound() {
    return drawQuizRound(populationHistoryMode, recent => chooseCountries(Math.random, recent),
      country => [country.code], orderingHistorySize);
  }
  let round = $state.raw(untrack(() => {
    const initial = countries ?? createRound();
    const draft = quizStep?.draft;
    return draft ? initial.map((country, index) => ({ ...country, rank: draft.ranks[index] })) : initial;
  }));
  const remaining = $derived(round.filter(country => country.rank === null));
  let score = $state<number | null>(untrack(() => quizStep?.draft?.score ?? null));
  const complete = $derived(score !== null);
  let selected = $state<string>();
  let message = $state('');
  const drag = createOrderingDrag<string>(
    () => { selected = undefined; },
    place,
    (id, rank) => { void activate(round.find(country => country.code === id), rank); },
  );

  function flag(code: string) {
    // Regional indicator letters start at U+1F1E6 for A.
    return String.fromCodePoint(...[...code].map(letter => 0x1f1e6 + letter.charCodeAt(0) - 65));
  }

  function place(code: string, rank: number) {
    if (complete) return;
    round = placeCountry(round, code, rank);
    quizStep?.onDraft?.({ ranks: round.map(country => country.rank), score: null });
    selected = undefined;
    message = `${countryNames[code]} placed at rank ${rank}.`;
  }

  function submit() {
    const correct = scoreRound(round);
    if (complete || correct === null) return;
    cancelDrag();
    score = correct;
    if (!quizStep || quizStep.recordAnswers !== false) {
      for (const country of round) recordRecentAnswer(country.code, country.rank === country.correctRank);
    }
    const result = { correct, total: round.length };
    if (quizStep) quizStep.onAnswer(result, round.map(country => country.rank));
    else submitQuizAnswer('direct', ['population', result]);
  }

  function continueQuiz() {
    if (quizStep) {
      quizStep.onNext(score === round.length);
      return;
    }
    round = createRound();
    score = null;
    message = 'New round';
  }

  async function activate(country: Country | undefined, rank: number | null, keyboard = false) {
    if (country && selected === country.code) selected = undefined;
    else if (selected && rank !== null) place(selected, rank);
    else if (country) {
      selected = country.code;
      if (keyboard && rank === null) {
        await tick();
        document.querySelector<HTMLButtonElement>('[data-rank].empty')?.focus();
      }
    }
  }

  function cancelDrag() {
    drag.cancel();
    selected = undefined;
  }
</script>

<svelte:window onkeydown={event => { if (event.key === 'Escape') cancelDrag(); }} />

{#snippet block(country: Country | undefined, rank: number | null)}
  {@const lifted = drag.lifted}
  <OrderingCard
    label={country && countryNames[country.code]}
    flag={country && flag(country.code)}
    {rank}
    edge={rank === 1 ? 'Most people' : rank === round.length ? 'Fewest people' : undefined}
    answer={complete && country
      ? { value: populations[country.code].toLocaleString('en'), rank: country.correctRank }
      : undefined}
    selected={selected === country?.code}
    target={!!lifted && lifted.rank === rank}
    position={lifted && lifted.item === country?.code ? lifted : undefined}
    disabled={complete || (!country && !selected && !lifted)}
    onclick={click => { if (click.detail === 0) activate(country, rank, true); }}
    onpointerdown={pointerEvent => drag.start(pointerEvent, country?.code)}
    onpointermove={drag.move}
    onpointerup={pointerEvent => drag.drop(pointerEvent, rank)}
    onpointercancel={drag.losePointer}
    onlostpointercapture={drag.losePointer}
  />
{/snippet}

<OrderingBoard
  theme="population"
  title="Rank by population"
  orderTitle="Your ranking"
  orderLabel="Population ranks"
  choicesTitle="Countries"
  count={score ?? round.length - remaining.length}
  total={round.length}
  hasChoices={remaining.length > 0}
  {complete}
  action={complete ? quizStep?.nextLabel ?? 'Play again' : 'Submit answer'}
  onAction={async (event) => {
    if (!complete) {
      submit();
      return;
    }
    continueQuiz();
    if (!quizStep && event.detail === 0) {
      await tick();
      document.querySelector<HTMLButtonElement>('.ordering-screen [aria-pressed]')?.focus();
    }
  }}
  announcement={complete ? `Round complete. ${score} out of ${round.length} correct.` : message}
  counter={quizStep?.counter}
>
  {#snippet ranks()}
    {#each round as _, index}
      {@const rank = index + 1}
      {@render block(round.find(country => country.rank === rank), rank)}
    {/each}
  {/snippet}
  {#snippet choices()}
    {#each remaining as country (country.code)}
      {@render block(country, null)}
    {/each}
  {/snippet}
  {#snippet source()}
    <a href="https://data.worldbank.org/indicator/SP.POP.TOTL">World Bank · 2024</a>
  {/snippet}
</OrderingBoard>
