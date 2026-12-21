<script lang="ts">
  import { localDate, localNoon, quizIds, dailyGoal, correctCount, reachedGoal, currentStreak, sourceCounts,
    type ActivityDay, type ActivityFilter } from './activity';
  import { activityQuizzes } from './activity-quizzes';
  import StreakFlame from './StreakFlame.svelte';
  import { dailyLength } from './random-questions';
  import dailyPatch from './patches/daily.svg';

  let { days, today, unavailable }: {
    days: ReadonlyMap<string, ActivityDay>; today: string; unavailable: boolean;
  } = $props();

  const filters: readonly ActivityFilter[] = ['all', ...quizIds, 'daily'];
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
  const shortMonth = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
  let dialog: HTMLDialogElement;
  let chips: HTMLDivElement;
  let filter = $state<ActivityFilter>('all');
  let month = $state('');
  let selected = $state('');
  const thisMonth = $derived(today.slice(0, 7));
  const firstMonth = $derived([...days.keys()].reduce((earliest, date) =>
    date.slice(0, 7) < earliest ? date.slice(0, 7) : earliest, thisMonth));
  const visibleMonth = $derived(month || thisMonth);
  const selectedDate = $derived(selected || today);
  const first = $derived(localNoon(visibleMonth + '-01'));
  const last = $derived(new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate());
  const dates = $derived(Array.from({ length: last }, (_, index) => visibleMonth + '-' + String(index + 1).padStart(2, '0')));
  const streak = $derived(currentStreak(days, today, filter));
  const goals = $derived(dates.filter(date => date <= today && reachedGoal(days.get(date), filter)).length);
  const todayCount = $derived(correctCount(days.get(today), filter));
  const day = $derived(days.get(selectedDate));
  const selectedCount = $derived(correctCount(day, filter));
  const counts = $derived(sourceCounts(day, filter));

  function filterLabel(id: ActivityFilter) {
    if (id === 'all') return 'All quizzes';
    if (id === 'daily') return 'Daily quiz';
    return activityQuizzes[id].label;
  }

  function open() {
    month = '';
    selected = '';
    dialog.showModal();
  }

  function moveMonth(offset: number) {
    const next = new Date(first.getFullYear(), first.getMonth() + offset, 1, 12);
    month = localDate(next).slice(0, 7);
    selected = month === thisMonth ? '' : month + '-01';
  }

  function patchFor(date: string, index: number) {
    if (filter === 'daily') return { art: dailyPatch, color: '#f6e7bf' };
    if (filter !== 'all') return activityQuizzes[filter];
    const available = quizIds.filter(id => correctCount(days.get(date), id) > 0);
    const patches = available.length ? available : quizIds;
    return activityQuizzes[patches[index % patches.length]];
  }

  function status(date: string) {
    if (filter === 'daily') return reachedGoal(days.get(date), filter) ? 'Daily quiz complete' : 'Daily quiz incomplete';
    const total = correctCount(days.get(date), filter);
    return total + ' correct' + (total >= dailyGoal ? ', goal met' : '');
  }
</script>

<button class="activity-button" type="button" aria-haspopup="dialog" onclick={open}>
  <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5" /></svg>
  Activity
</button>

<dialog bind:this={dialog} aria-labelledby="activity-title">
  <div class="heading">
    <h2 id="activity-title">Activity</h2>
    <button class="icon-button" type="button" aria-label="Close activity" onclick={() => dialog.close()}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg>
    </button>
  </div>

  <div class="chip-row">
    <div class="chips" bind:this={chips} role="group" aria-label="Filter by quiz">
      {#each filters as id (id)}
        <button type="button" aria-pressed={id === filter} onclick={() => filter = id}>{filterLabel(id)}</button>
      {/each}
    </div>
    <div class="chip-nav">
      <button class="icon-button" type="button" aria-label="Scroll to earlier quiz filters" onclick={() => chips.scrollBy(-chips.clientWidth * .75, 0)}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg>
      </button>
      <button class="icon-button" type="button" aria-label="Scroll to later quiz filters" onclick={() => chips.scrollBy(chips.clientWidth * .75, 0)}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg>
      </button>
    </div>
  </div>

  {#if unavailable}<p class="warning" role="status">Activity storage is temporarily unavailable. Counts may be incomplete.</p>{/if}

  <dl aria-live="polite">
    <div>
      <dt>{filter === 'daily' ? 'Today' : 'Correct today'}</dt>
      <dd>{filter === 'daily' ? (reachedGoal(days.get(today), filter) ? 'Done' : 'Open') : todayCount}</dd>
    </div>
    <div>
      <dt>Day streak</dt>
      <dd><StreakFlame {...streak} />{streak.length}</dd>
    </div>
    <div>
      <dt>{shortMonth.format(first)} {filter === 'daily' ? 'finishes' : 'goal days'}</dt>
      <dd>{goals}</dd>
    </div>
  </dl>

  <div class="heading month">
    <h3 aria-live="polite">{monthFormat.format(first)}</h3>
    <div class="navigation">
      {#if selectedDate !== today}
        <button class="today" type="button" onclick={() => { month = ''; selected = ''; }}>Today</button>
      {/if}
      <button class="icon-button" type="button" aria-label="Previous month" disabled={visibleMonth <= firstMonth} onclick={() => moveMonth(-1)}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg>
      </button>
      <button class="icon-button" type="button" aria-label="Next month" disabled={visibleMonth >= thisMonth} onclick={() => moveMonth(1)}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg>
      </button>
    </div>
  </div>
  <div class="calendar" role="group" aria-label={monthFormat.format(first)}>
    {#each weekdays as weekday (weekday)}
      <span class="weekday" aria-hidden="true">{weekday}</span>
    {/each}
    {#each dates as date, index (date)}
      {@const total = correctCount(days.get(date), filter)}
      {@const future = date > today}
      <button class="day" type="button" aria-current={date === today ? 'date' : undefined}
        aria-pressed={date === selectedDate} disabled={future}
        aria-label={dateFormat.format(localNoon(date)) + (future ? '' : ', ' + status(date))}
        style:grid-column={index === 0 ? first.getDay() + 1 : undefined} onclick={() => selected = date}>
        <span>{index + 1}</span>
        <span class="mark" aria-hidden="true">
          {#if reachedGoal(days.get(date), filter)}
            {@const patch = patchFor(date, index)}
            <span class="patch" style:background={patch.color} style:--rotation={((index * 13) % 21 - 10) + 'deg'}>
              <img src={patch.art} alt="" />
            </span>
          {:else if total && filter !== 'daily'}
            <span class="partial" style:--progress={total / dailyGoal * 100 + '%'}>{total}/{dailyGoal}</span>
          {:else}
            <span class="empty"></span>
          {/if}
        </span>
      </button>
    {/each}
  </div>
  <p class="goal">{filter === 'daily'
    ? `Finish the ${dailyLength}-question first pass to earn the Daily quiz badge.`
    : `Earn a patch on days with ${dailyGoal} or more correct answers.`}</p>
  <div class="details" aria-live="polite">
    <div class="heading">
      <h3>{selectedDate === today ? 'Today' : dateFormat.format(localNoon(selectedDate))}</h3>
      <span class="total">{filter === 'daily' ? (day?.dailyComplete ? 'Completed' : 'Incomplete') : selectedCount + ' correct'}</span>
    </div>
    {#if filter !== 'daily'}
      <p>Direct {counts.direct} <span aria-hidden="true">·</span> Random {counts.random} <span aria-hidden="true">·</span> Daily {counts.daily}</p>
    {/if}
    {#if day?.dailyComplete}
      <p class="daily-badge"><img src={dailyPatch} alt="" />Daily quiz complete</p>
    {/if}
    {#if filter === 'all' && selectedCount}
      <details>
        <summary>By quiz</summary>
        <ul>
          {#each quizIds as id (id)}
            {@const total = correctCount(day, id)}
            {#if total}<li><span>{filterLabel(id)}</span><b>{total}</b></li>{/if}
          {/each}
        </ul>
      </details>
    {/if}
  </div>
</dialog>

<style>
  button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
  button:disabled { cursor: default; }
  button:focus-visible, summary:focus-visible { outline: 3px solid #27776b; outline-offset: 2px; }
  .activity-button, .navigation { display: inline-flex; align-items: center; gap: .35rem; }
  .activity-button, .today { min-height: 44px; border: none; background: transparent; padding: .25rem; font-weight: 700; }
  svg { display: block; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
  dialog {
    box-sizing: border-box; width: min(35rem, 100% - 1rem); max-height: calc(100dvh - 1rem);
    border: 1px solid #dedfd5; border-radius: 1.35rem; padding: clamp(.8rem, 4vw, 1.65rem);
    background: #fffefa; color: #173c33; box-shadow: 0 16px 40px #173c3326; overscroll-behavior: contain;
  }
  dialog::backdrop { background: #142e2766; }
  :global(body:has(dialog[open])) { overflow: hidden; }
  .heading { display: flex; justify-content: space-between; align-items: center; gap: .5rem; }
  h2, h3, dd { margin: 0; font-family: Georgia, serif; letter-spacing: -.035em; }
  h2 { font-size: 2rem; font-weight: 500; }
  h3 { font-size: clamp(1.1rem, 5vw, 1.45rem); }
  .icon-button { border: 0; border-radius: .55rem; width: 2.65rem; height: 2.65rem; padding: 0; display: grid; place-items: center; background: #f3f4ed; }
  .icon-button:disabled { opacity: .42; }
  .navigation { gap: .15rem; font-size: .8rem; }
  .navigation .icon-button { background: transparent; }
  .chip-row { display: flex; align-items: center; gap: .35rem; }
  .chip-nav { display: none; }
  @media (pointer: fine) {
    .chip-nav { display: flex; align-self: start; margin-top: .65rem; }
    .chip-nav .icon-button { width: 2rem; height: 2.5rem; background: transparent; }
  }
  .chips {
    display: flex; gap: .4rem; overflow-x: auto; margin: .45rem 0 .7rem; padding: .26rem .15rem .58rem;
    scrollbar-width: thin; scrollbar-color: #a5b5a8 #f1f3eb;
  }
  .chips button {
    flex: none; white-space: nowrap; min-height: 40px; padding: .35rem .8rem; border: 1px solid #d6ddd3;
    background: #fffefa; border-radius: 1.6rem; font-size: .8rem; font-weight: 650;
  }
  .chips [aria-pressed="true"] { color: #fff; border-color: #185445; background: #185445; }
  dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 0; padding: .85rem 0; border-radius: .95rem; background: #edf2e9; text-align: center; }
  dl div { display: flex; flex-direction: column-reverse; gap: .15rem; }
  dl div + div { border-left: 1px solid #d5dfd2; }
  dd { display: flex; align-items: center; justify-content: center; gap: .2em; font-size: 1.5rem; font-weight: 700; line-height: 1.05; }
  dd :global(svg) { width: .65em; height: .78em; }
  dt, .goal, .details p { font-size: .78rem; color: #50645a; }
  .month { margin: .7rem 0 .2rem; }
  .calendar { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); row-gap: .1rem; text-align: center; }
  .weekday { padding-bottom: .25rem; font-size: .64rem; font-weight: 750; letter-spacing: .07em; text-transform: uppercase; color: #50645a; }
  .day { border: 0; border-radius: .6rem; display: grid; justify-items: center; gap: .22rem; padding: .25rem 0; background: transparent; font-size: .8rem; font-weight: 700; }
  .day:disabled { color: #768177; }
  .day[aria-current] { color: #a84211; }
  .day[aria-pressed="true"] { background: #edf3ea; box-shadow: inset 0 0 0 1.5px #185445; }
  .day[aria-current][aria-pressed="true"] { background: #fff1dc; box-shadow: inset 0 0 0 1.5px #db8c42; }
  .mark { display: grid; place-items: center; width: min(100%, 2.5rem); height: clamp(1.65rem, 8vw, 2.5rem); }
  .patch, .partial { box-sizing: border-box; height: 96%; aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; }
  .patch { border: 2px solid #fff; outline: 1px solid #827b65; outline-offset: -1px; box-shadow: 0 1.5px 2px #443b324a; overflow: hidden; transform: rotate(var(--rotation)); }
  .patch img { width: 100%; height: 100%; object-fit: cover; transform: scale(1.08); }
  .partial { border: 1px dashed #bb722e; background: linear-gradient(to top, #fbbc68 var(--progress), #fffaf1 var(--progress)); color: #663719; font-size: .66rem; }
  .empty { width: .62rem; height: 2px; background: #b0b9ae; border-radius: .5rem; }
  .day:disabled .empty { width: 4px; height: 4px; background: #d9ded5; }
  .goal { text-align: center; margin: .8rem 0; }
  .details { border-top: 1px solid #dedfd5; padding-top: .78rem; }
  .details h3 { font: 700 .96rem system-ui, sans-serif; }
  .total { border-radius: .45rem; padding: .2rem .45rem; background: #edf2e9; font-size: .75rem; font-weight: 700; }
  .details p { margin: .35rem 0; }
  .daily-badge {
    display: inline-flex; align-items: center; gap: .45rem; min-height: 2.5rem;
    border: 1px solid #d8c28e; border-radius: 1.5rem; padding: .3rem .8rem .3rem .35rem;
    background: #fff8e7; color: #654a1e; font-weight: 750;
  }
  .daily-badge img { width: 1.8rem; height: 1.8rem; border-radius: 50%; }
  details { font-size: .82rem; }
  summary { cursor: pointer; width: fit-content; min-height: 36px; align-content: center; font-weight: 700; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { display: flex; justify-content: space-between; gap: .75rem; padding: .35rem 0; border-top: 1px solid #e8eae1; }
  .warning { padding: .55rem .7rem; background: #fff0da; color: #763f18; border-radius: .45rem; font-size: .8rem; }
  @media (hover: hover) and (pointer: fine) {
    .activity-button:hover, .today:hover { text-decoration: underline; text-underline-offset: 3px; }
    .icon-button:enabled:hover, .day:enabled:hover, .chips button[aria-pressed="false"]:hover { background: #e5eee3; }
  }
</style>
