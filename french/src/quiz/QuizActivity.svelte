<script lang="ts">
  import { tick } from 'svelte';
  import { localDate, localNoon, quizIds, dailyGoal, correctCount, goalProgress, reachedGoal, currentStreak, sourceCounts,
    type ActivityDay, type ActivityFilter } from './activity';
  import { activityQuizzes } from './activity-quizzes';
  import StreakFlame from './StreakFlame.svelte';
  import { dailyLength } from './random-questions';
  import dailyPatch from './patches/daily.svg';

  let { days, today: localToday, nzToday, unavailable }: {
    days: ReadonlyMap<string, ActivityDay>; today: string; nzToday: string; unavailable: boolean;
  } = $props();

  const filters: readonly ActivityFilter[] = ['all', ...quizIds, 'daily'];
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
  const shortMonth = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
  let dialog: HTMLDialogElement;
  let dayDialog: HTMLDialogElement;
  let chips: HTMLDivElement;
  let badgeRail = $state<HTMLDivElement>();
  let filter = $state<ActivityFilter>('all');
  const today = $derived(filter === 'daily' ? nzToday : localToday);
  let month = $state('');
  let selected = $state('');
  let badgeScroll = $state(0);
  let badgeRailWidth = $state(0);
  const thisMonth = $derived(today.slice(0, 7));
  const firstMonth = $derived([...days.values()].reduce((earliest, day) =>
    (filter !== 'daily' || day.dailyComplete) && day.date.slice(0, 7) < earliest
      ? day.date.slice(0, 7) : earliest, thisMonth));
  const visibleMonth = $derived(month && month >= firstMonth && month <= thisMonth ? month : thisMonth);
  const selectedDate = $derived(selected && selected <= today && selected.startsWith(visibleMonth) ? selected : today);
  const first = $derived(localNoon(visibleMonth + '-01'));
  const last = $derived(new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate());
  const dates = $derived(Array.from({ length: last }, (_, index) => visibleMonth + '-' + String(index + 1).padStart(2, '0')));
  const streak = $derived(currentStreak(days, today, filter));
  const goals = $derived(dates.filter(date => date <= today && reachedGoal(days.get(date), filter)).length);
  const todayCount = $derived(correctCount(days.get(today), filter));
  const day = $derived(days.get(selectedDate));
  const selectedCount = $derived(correctCount(day, filter));
  const counts = $derived(sourceCounts(day, filter));
  const activityIds = $derived(filter === 'all' ? quizIds : filter === 'daily' ? [] : [filter]);
  const quizTotals = $derived(activityIds.map(id => ({
    id,
    ...activityQuizzes[id],
    total: correctCount(day, id),
  })));
  const badges = $derived([
    ...quizTotals.filter(quiz => quiz.total >= dailyGoal).map(quiz => ({
      id: quiz.id,
      label: quiz.label,
      art: quiz.art,
      color: quiz.color,
      result: `${quiz.total} correct`,
    })),
    ...(filter !== 'daily' && day?.dailyComplete ? [{
      id: 'daily',
      label: 'Daily quiz',
      art: dailyPatch,
      color: '#f4e4ae',
      result: 'First pass complete',
    }] : []),
  ]);
  const progress = $derived(quizTotals.filter(quiz => quiz.total > 0 && quiz.total < dailyGoal));
  const railMax = $derived(Math.max(0, badgeRailWidth - (badgeRail?.clientWidth ?? 0)));
  const railThumbWidth = $derived(badgeRailWidth > 0
    ? Math.min(100, (badgeRail?.clientWidth ?? 0) / badgeRailWidth * 100)
    : 100);
  const railThumbPosition = $derived(railMax > 0 ? badgeScroll / railMax * (100 - railThumbWidth) : 0);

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

  async function openDay(date: string) {
    selected = date;
    await tick();
    badgeRail?.scrollTo({ left: 0, behavior: 'instant' });
    dayDialog.showModal();
    await tick();
    syncBadgeScroll();
  }

  function syncBadgeScroll() {
    badgeScroll = badgeRail?.scrollLeft ?? 0;
    badgeRailWidth = badgeRail?.scrollWidth ?? 0;
  }

  function closeDayOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    if (!dayDialog?.open) return;
    event.preventDefault();
    dayDialog.close();
  }

  function moveMonth(offset: number) {
    const next = new Date(first.getFullYear(), first.getMonth() + offset, 1, 12);
    month = localDate(next).slice(0, 7);
    selected = month === thisMonth ? '' : month + '-01';
  }

  function patchFor(date: string, index: number) {
    if (filter === 'daily') return { art: dailyPatch, color: '#f6e7bf' };
    if (filter !== 'all') return activityQuizzes[filter];
    const earned = quizIds.filter(id => reachedGoal(days.get(date), id));
    return activityQuizzes[earned[index % earned.length]];
  }

  function status(date: string) {
    if (filter === 'daily') return reachedGoal(days.get(date), filter) ? 'Daily quiz complete' : 'Daily quiz incomplete';
    const total = correctCount(days.get(date), filter);
    return total + ' correct' + (reachedGoal(days.get(date), filter) ? ', goal met' : '');
  }
</script>

<svelte:window onkeydown={closeDayOnEscape} />

<button class="activity-button" type="button" aria-haspopup="dialog" onclick={open}>
  <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5" /></svg>
  Activity
</button>

<dialog class="activity-dialog" bind:this={dialog} aria-labelledby="activity-title">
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
      {@const total = filter === 'daily' ? 0 : goalProgress(days.get(date), filter)}
      {@const future = date > today}
      <button class="day" type="button" aria-current={date === today ? 'date' : undefined}
        aria-pressed={date === selectedDate} disabled={future}
        aria-label={dateFormat.format(localNoon(date)) + (future ? '' : ', ' + status(date))}
        style:grid-column={index === 0 ? first.getDay() + 1 : undefined} onclick={() => openDay(date)}>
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
</dialog>

<dialog class="day-sheet" bind:this={dayDialog} aria-labelledby="day-title">
  <span class="sheet-handle" aria-hidden="true"></span>
  <div class="sheet-heading">
    <div>
      <h2 id="day-title">{selectedDate === today ? 'Today' : dateFormat.format(localNoon(selectedDate))}</h2>
      <p>{selectedDate === today ? `${dateFormat.format(localNoon(selectedDate))} · ` : ''}{filter === 'daily'
        ? (day?.dailyComplete ? 'Daily quiz complete' : 'Daily quiz incomplete')
        : `${selectedCount} correct answers`}</p>
    </div>
    <button class="icon-button" type="button" aria-label="Close day details" onclick={() => dayDialog.close()}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg>
    </button>
  </div>
  <div class="sheet-content">
    <section class="badge-section" aria-labelledby="badge-heading">
      <div class="section-heading">
        <h3 id="badge-heading">Badges earned <span class="count">{badges.length}</span></h3>
      </div>
      {#if badges.length}
        <div class="badge-rail-frame">
          <!-- The focusable region lets keyboard users scroll the badge list with arrow keys. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="badge-rail" bind:this={badgeRail} onscroll={syncBadgeScroll}
            role="region" aria-label="Earned badges" tabindex="0">
            <ul class="badge-list">
              {#each badges as badge (badge.id)}
                <li class="badge-card">
                  <span class="earned-patch" style:background={badge.color}>
                    <img src={badge.art} alt="" draggable="false" />
                  </span>
                  <span class="badge-label"><strong>{badge.label}</strong><small>{badge.result}</small></span>
                </li>
              {/each}
            </ul>
          </div>
          {#if badges.length > 3}
            <div class="badge-scroll-track" aria-hidden="true">
              <span style:width={railThumbWidth + '%'} style:transform={`translateX(${railThumbPosition / railThumbWidth * 100}%)`}></span>
            </div>
          {/if}
        </div>
      {:else}
        <p class="empty-state">No badges earned yet.</p>
      {/if}
    </section>

    {#if progress.length}
      <section class="progress-section" aria-labelledby="progress-heading">
        <h3 id="progress-heading">Quiz progress</h3>
        <ul class="progress-list">
          {#each progress as quiz (quiz.id)}
            <li class="progress-item">
              <span>{quiz.label}</span>
              <b>{quiz.total} / {dailyGoal}</b>
              <span class="progress-track" aria-hidden="true">
                <span style:width={quiz.total / dailyGoal * 100 + '%'}></span>
              </span>
            </li>
          {/each}
        </ul>
      </section>
    {:else if filter === 'daily' && !day?.dailyComplete}
      <p class="daily-hint">Finish the {dailyLength}-question first pass to earn today's patch.</p>
    {/if}
  </div>
  {#if filter !== 'daily'}
    <footer class="source-summary" aria-label="Correct answers by source">
      <span>Direct {counts.direct} <span aria-hidden="true">·</span> Random {counts.random} <span aria-hidden="true">·</span> Daily {counts.daily}</span>
    </footer>
  {/if}
</dialog>

<style>
  button { font: inherit; color: inherit; cursor: pointer; touch-action: manipulation; }
  button:disabled { cursor: default; }
  button:focus-visible { outline: 3px solid #27776b; outline-offset: 2px; }
  .activity-button, .navigation { display: inline-flex; align-items: center; gap: .35rem; }
  .activity-button, .today { min-height: 44px; border: none; background: transparent; padding: .25rem; font-weight: 700; }
  svg { display: block; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
  .activity-dialog {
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
  dt, .goal { font-size: .78rem; color: #50645a; }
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
  .day-sheet {
    position: fixed;
    inset: auto 0 0;
    box-sizing: border-box;
    display: none;
    flex-direction: column;
    width: min(46rem, 100vw);
    max-width: none;
    max-height: min(42rem, calc(100dvh - max(.5rem, env(safe-area-inset-top))));
    margin: 0 auto;
    padding: .55rem 0 0;
    overflow: hidden;
    border: 1px solid #dedfd5;
    border-bottom: 0;
    border-radius: 1.35rem 1.35rem 0 0;
    background: #fffefa;
    color: #173c33;
    box-shadow: 0 -15px 55px #122b1e30;
  }
  .day-sheet[open] { display: flex; }
  .day-sheet::backdrop { background: #142e2766; }
  .sheet-handle {
    flex: none;
    width: 2.35rem;
    height: .25rem;
    margin: .12rem auto .6rem;
    border-radius: 1rem;
    background: #d4dbd1;
  }
  .sheet-heading {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: space-between;
    gap: .75rem;
    padding: .1rem 1.4rem 1rem;
  }
  .sheet-heading h2 { font-size: clamp(1.55rem, 5vw, 2rem); }
  .sheet-heading p { margin: .28rem 0 0; color: #50645a; font-size: .83rem; }
  .sheet-heading .icon-button { flex: none; }
  .sheet-content {
    min-height: 0;
    flex: 1 1 auto;
    overflow: auto;
    overscroll-behavior: contain;
    padding: .1rem 1.4rem 1.15rem;
    scrollbar-width: thin;
    scrollbar-color: #aabcae transparent;
  }
  .badge-section, .progress-section { min-width: 0; }
  .section-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: .55rem; }
  .section-heading h3, .progress-section h3 {
    display: flex;
    align-items: center;
    gap: .45rem;
    margin: 0;
    font-size: .86rem;
    font-weight: 700;
  }
  .count {
    display: inline-grid;
    min-width: 1.4rem;
    height: 1.4rem;
    place-items: center;
    border-radius: .45rem;
    background: #e9efe5;
    color: #3e5b4d;
    font-size: .7rem;
    font-variant-numeric: tabular-nums;
  }
  .badge-rail-frame { min-width: 0; padding: .68rem .55rem .5rem; border-radius: .88rem; background: #eff3e9; }
  .badge-rail {
    min-width: 0;
    overflow: auto hidden;
    overscroll-behavior-x: contain;
    touch-action: pan-x pan-y;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
    user-select: none;
  }
  .badge-list {
    box-sizing: border-box;
    display: flex;
    width: 100%;
    gap: .45rem;
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .badge-rail::-webkit-scrollbar { display: none; }
  .badge-rail:focus-visible { outline: 2px solid #27776b; outline-offset: 2px; border-radius: .4rem; }
  .badge-card {
    box-sizing: border-box;
    display: grid;
    flex: 0 0 calc((100% - .9rem) / 3);
    align-content: start;
    justify-items: center;
    min-width: 0;
    gap: .34rem;
    padding: .05rem .12rem .2rem;
    text-align: center;
  }
  .earned-patch {
    box-sizing: border-box;
    display: grid;
    width: 3rem;
    aspect-ratio: 1;
    place-items: center;
    overflow: hidden;
    border: 2px solid #fffefa;
    border-radius: 50%;
    outline: 1px solid #9e987f;
    box-shadow: 0 2px 3px #39453638;
  }
  .earned-patch img { display: block; width: 100%; height: 100%; object-fit: cover; transform: scale(1.06); pointer-events: none; }
  .badge-label { display: block; max-width: 100%; min-width: 0; }
  .badge-label strong { display: block; overflow-wrap: anywhere; font-size: .78rem; font-weight: 680; line-height: 1.22; }
  .badge-label small { display: block; margin-top: .14rem; color: #50645a; font-size: .68rem; line-height: 1.2; }
  .badge-scroll-track { height: .18rem; margin-top: .55rem; overflow: hidden; border-radius: 2rem; background: #dfe8dd; }
  .badge-scroll-track span { display: block; height: 100%; border-radius: inherit; background: #91a99a; }
  .progress-section { margin-top: 1.05rem; }
  .progress-list { display: grid; gap: .66rem; list-style: none; padding: 0; margin: .65rem 0 0; }
  .progress-item { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: .28rem .7rem; font-size: .82rem; }
  .progress-item > span:first-child { min-width: 0; font-weight: 570; }
  .progress-item b { color: #50645a; font-size: .75rem; font-variant-numeric: tabular-nums; }
  .progress-track { grid-column: 1 / -1; height: .3rem; overflow: hidden; border-radius: 2rem; background: #e6ede3; }
  .progress-track span { display: block; height: 100%; border-radius: inherit; background: #39735c; }
  .empty-state, .daily-hint { color: #50645a; font-size: .82rem; }
  .source-summary {
    display: flex;
    flex: none;
    gap: 1rem;
    padding: .82rem 1.4rem max(.82rem, env(safe-area-inset-bottom));
    border-top: 1px solid #dce3d8;
    background: #f7f8f3;
    color: #50645a;
    font-size: .74rem;
  }
  @media (prefers-reduced-motion: no-preference) {
    .day-sheet[open] {
      transition: opacity 180ms ease-out, transform 220ms cubic-bezier(.23, 1, .32, 1), overlay 220ms allow-discrete, display 220ms allow-discrete;
      opacity: 1;
      transform: translateY(0);
    }
    @starting-style {
      .day-sheet[open] { opacity: 0; transform: translateY(.75rem); }
    }
  }
  .warning { padding: .55rem .7rem; background: #fff0da; color: #763f18; border-radius: .45rem; font-size: .8rem; }
  @media (hover: hover) and (pointer: fine) {
    .activity-button:hover, .today:hover { text-decoration: underline; text-underline-offset: 3px; }
    .icon-button:enabled:hover, .day:enabled:hover, .chips button[aria-pressed="false"]:hover { background: #e5eee3; }
  }
</style>
