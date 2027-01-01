<script lang="ts">
  import { submitQuizAnswer } from '../quiz-submission';
  import { recordRecentAnswer } from '../answer-history';
  import { tick, untrack } from 'svelte';
  import OrderingBoard, { type OrderingQuizStep } from '../ordering/OrderingBoard.svelte';
  import OrderingCard from '../ordering/OrderingCard.svelte';
  import { createOrderingDrag } from '../ordering/ordering-drag.svelte';
  import { drawQuizRound, orderingHistorySize } from '../recent-round';
  import { chooseTimelineEvents, type TimelineEvent } from './timeline';
  import TimelineEventSheet from './TimelineEventSheet.svelte';

  interface RankedEvent extends TimelineEvent {
    correctRank: number;
    rank: number | null;
  }

  let { quizStep, events }: { quizStep?: OrderingQuizStep; events?: TimelineEvent[] } = $props();

  function drawEvents() {
    return drawQuizRound('timeline', recent => chooseTimelineEvents(Math.random, recent),
      event => [String(event.year)], orderingHistorySize);
  }

  function createRound(events = drawEvents()): RankedEvent[] {
    const chronological = [...events].sort((a, b) => a.year - b.year);
    return events.map(event => ({
      ...event,
      correctRank: chronological.findIndex(candidate => candidate.year === event.year) + 1,
      rank: null,
    }));
  }

  let round = $state.raw(untrack(() => {
    const initial = createRound(events);
    const draft = quizStep?.draft;
    return draft ? initial.map((event, index) => ({ ...event, rank: draft.ranks[index] })) : initial;
  }));
  const remaining = $derived(round.filter(event => event.rank === null));
  let score = $state<number | null>(untrack(() => quizStep?.draft?.score ?? null));
  const complete = $derived(score !== null);
  let selected = $state<number>();
  let message = $state('');
  let details = $state.raw<TimelineEvent>();
  const drag = createOrderingDrag<number>(
    () => { selected = undefined; },
    place,
    (id, rank) => { void activate(round.find(event => event.year === id), rank); },
  );

  function place(year: number, rank: number) {
    if (complete) return;
    const source = round.find(event => event.year === year);
    if (!source || !Number.isInteger(rank) || rank < 1 || rank > round.length) return;
    round = round.map(event => {
      if (event === source) return { ...event, rank };
      if (event.rank === rank) return { ...event, rank: source.rank };
      return event;
    });
    quizStep?.onDraft?.({ ranks: round.map(event => event.rank), score: null });
    selected = undefined;
    message = `${source.title} placed at position ${rank}.`;
  }

  function submit() {
    if (complete || remaining.length) return;
    cancelDrag();
    score = round.filter(event => event.rank === event.correctRank).length;
    if (!quizStep || quizStep.recordAnswers !== false) {
      for (const event of round) recordRecentAnswer(String(event.year), event.rank === event.correctRank);
    }
    const result = { correct: score, total: round.length };
    if (quizStep) quizStep.onAnswer(result, round.map(event => event.rank));
    else submitQuizAnswer('direct', ['timeline', result]);
  }

  function restart() {
    round = createRound();
    score = null;
    message = 'New round';
  }

  async function activate(event: RankedEvent | undefined, rank: number | null, keyboard = false) {
    if (event && selected === event.year) selected = undefined;
    else if (selected !== undefined && rank !== null) place(selected, rank);
    else if (event) {
      selected = event.year;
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

{#snippet block(event: RankedEvent | undefined, rank: number | null)}
  {@const lifted = drag.lifted}
  {@const opensDetails = complete && !!event}
  <OrderingCard
    label={event?.title}
    {rank}
    edge={rank === 1 ? 'Earliest' : rank === round.length ? 'Latest' : undefined}
    answer={complete && event ? { value: String(event.year), rank: event.correctRank } : undefined}
    selected={selected === event?.year}
    target={!!lifted && lifted.rank === rank}
    position={lifted && lifted.item === event?.year ? lifted : undefined}
    {opensDetails}
    disabled={!event && (complete || (selected === undefined && !lifted))}
    onclick={click => {
      if (opensDetails) details = event;
      else if (click.detail === 0) activate(event, rank, true);
    }}
    onpointerdown={complete ? undefined : pointerEvent => drag.start(pointerEvent, event?.year)}
    onpointermove={complete ? undefined : drag.move}
    onpointerup={complete ? undefined : pointerEvent => drag.drop(pointerEvent, rank)}
    onpointercancel={complete ? undefined : drag.losePointer}
    onlostpointercapture={complete ? undefined : drag.losePointer}
  />
{/snippet}

<OrderingBoard
  theme="timeline"
  title="Order by year"
  orderTitle="Your timeline"
  orderLabel="Timeline positions"
  choicesTitle="Events"
  count={score ?? round.length - remaining.length}
  total={round.length}
  hasChoices={remaining.length > 0}
  {complete}
  action={complete ? quizStep?.nextLabel ?? 'Play again' : 'Reveal the years'}
  onAction={async (event) => {
    if (!complete) {
      submit();
      return;
    }
    if (quizStep) {
      quizStep.onNext(score === round.length);
      return;
    }
    restart();
    if (event.detail === 0) {
      await tick();
      document.querySelector<HTMLButtonElement>('.ordering-screen [aria-pressed]')?.focus();
    }
  }}
  announcement={complete ? `Round complete. ${score} out of ${round.length} in the correct position.` : message}
  counter={quizStep?.counter}
>
  {#snippet ranks()}
    {#each round as _, index}
      {@const rank = index + 1}
      {@render block(round.find(event => event.rank === rank), rank)}
    {/each}
  {/snippet}
  {#snippet choices()}
    {#each remaining as event (event.year)}
      {@render block(event, null)}
    {/each}
  {/snippet}
</OrderingBoard>

{#if details}
  <TimelineEventSheet event={details} onClose={() => { details = undefined; }} />
{/if}
