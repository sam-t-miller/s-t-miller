<script lang="ts">
  import HomeLink from '../../shared/HomeLink.svelte';
  import { chooseTimelineEvents } from './timeline';

  let events = $state(chooseTimelineEvents());
  let submitted = $state(false);

  const orderedEvents = $derived([...events].sort((a, b) => a.year - b.year));
  const correctPositions = $derived(
    submitted ? events.filter((event, index) => event === orderedEvents[index]).length : 0,
  );

  function move(index: number, direction: -1 | 1) {
    const destination = index + direction;
    if (submitted || destination < 0 || destination >= events.length) return;
    const reordered = [...events];
    [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
    events = reordered;
  }

  function restart() {
    events = chooseTimelineEvents();
    submitted = false;
  }
</script>

<main>
  <nav aria-label="Quiz navigation">
    <a href="/quiz/"><span aria-hidden="true">←</span> Quizzes</a>
    <HomeLink />
  </nav>
  <article>
    <header>
      <span>History / Timeline</span>
      <span>Five events</span>
    </header>
    <div class="masthead">
      <span class="art" aria-hidden="true">↟</span>
      <h1>Put history in order</h1>
    </div>
    <p class="instructions">Move the events into chronological order, from earliest to latest.</p>

    <ol aria-label="Events to put in chronological order">
      {#each events as event, index (event.title)}
        <li>
          <span class="position" aria-label={`Position ${index + 1}`}>{index + 1}</span>
          <div class="event-copy">
            <span>{event.title}</span>
            {#if submitted}
              <strong class="year">{event.year}</strong>
            {/if}
          </div>
          {#if !submitted}
            <div class="controls" aria-label={`Reorder ${event.title}`}>
              <button
                type="button"
                aria-label={`Move ${event.title} earlier`}
                disabled={index === 0}
                onclick={() => move(index, -1)}
              >↑</button>
              <button
                type="button"
                aria-label={`Move ${event.title} later`}
                disabled={index === events.length - 1}
                onclick={() => move(index, 1)}
              >↓</button>
            </div>
          {/if}
        </li>
      {/each}
    </ol>

    {#if submitted}
      <section class="result" aria-live="polite">
        <h2>You placed {correctPositions} of 5 in the right position</h2>
        <p>The year for each event is shown beside it.</p>
        <button type="button" onclick={restart}>Play again</button>
      </section>
    {:else}
      <button class="submit" type="button" onclick={() => { submitted = true; }}>Reveal the years</button>
    {/if}
  </article>
</main>

<style>
  :global(body) {
    margin: 0;
    background: radial-gradient(#b6a17242 .8px, transparent 1px) 0 0 / 18px 18px, #f7eddc;
    color: #253d38;
    font-family: system-ui, sans-serif;
  }
  main { width: min(100% - 2rem, 40rem); margin: auto; padding: clamp(.5rem, 4vh, 3rem) 0 2rem; }
  nav, header, .masthead { display: flex; align-items: center; }
  nav, header { justify-content: space-between; }
  nav { margin: 0 .25rem .75rem; }
  nav a { color: inherit; font-weight: 650; text-decoration: none; }
  nav a:hover { text-decoration: underline; }
  nav a span { margin-right: .3rem; font-size: 1.2rem; }
  article {
    padding: clamp(1rem, 5vw, 2rem);
    border: 2px solid;
    border-radius: 6px 10px 5px 12px / 10px 7px 12px 6px;
    background: #fffdf4;
    box-shadow: 4px 5px #ddba81, 5px 6px currentColor, 0 14px 36px #70522c18;
  }
  header {
    border-block: 1px solid;
    border-bottom: 4px double;
    padding: .55rem 0;
    font: bold clamp(.72rem, 3vw, .85rem) ui-monospace, monospace;
    text-transform: uppercase;
    letter-spacing: .055em;
  }
  .masthead { justify-content: center; gap: .7rem; margin: 1.1rem 0 .5rem; }
  .art { color: #b24f35; font: 3rem/1 Georgia, serif; transform: rotate(-12deg); }
  h1, h2 { margin: 0; font: bold clamp(1.8rem, 7vw, 2.6rem)/1.05 Georgia, serif; letter-spacing: -.04em; text-wrap: balance; }
  .instructions { margin: 0 0 1.25rem; text-align: center; }
  ol { margin: 0; padding: 0; border-block: 1px solid; list-style: none; }
  li { display: flex; align-items: center; gap: .75rem; padding: .65rem 0; }
  li + li { border-top: 1px dashed #bdb8a2; }
  .position {
    flex: none; display: grid; place-items: center; width: 1.8rem; aspect-ratio: 1;
    border: 1.7px solid; border-radius: 46% 55% 48% 53%; background: #ffdfa0; font-weight: bold;
  }
  li:nth-child(2n) .position { background: #f8c0aa; }
  li:nth-child(3n) .position { background: #bfe0cf; }
  .event-copy { display: flex; align-items: center; justify-content: space-between; gap: .5rem; flex: 1; min-width: 0; font: clamp(1rem, 4vw, 1.2rem)/1.3 Georgia, serif; }
  .year { flex: none; padding: .15rem .45rem; border-radius: .35rem; background: #dcebdc; font: bold 1rem ui-monospace, monospace; }
  .controls { display: grid; grid-template-rows: 1fr 1fr; gap: .2rem; }
  button { color: inherit; cursor: pointer; }
  .controls button {
    min-width: 2.35rem; min-height: 1.65rem; padding: 0 .4rem; border: 1px solid #526b60;
    border-radius: .4rem; background: #f4ecd8; font: bold 1rem/1 system-ui, sans-serif;
  }
  .controls button:disabled { opacity: .35; cursor: default; }
  button:focus-visible { outline: 3px solid #d9825f; outline-offset: 2px; }
  .submit, .result button { display: block; min-height: 3rem; margin: 1.25rem auto 0; padding: .65rem 1.4rem; border: 2px solid #253d38; border-radius: 10px 7px 11px 8px; background: #dcebdc; font: 650 1rem system-ui, sans-serif; }
  .result { margin-top: 1.4rem; text-align: center; }
  .result h2 { font-size: clamp(1.35rem, 5vw, 1.8rem); }
  .result p { margin-bottom: 0; }
  @media (max-width: 360px) {
    li { gap: .45rem; }
    .position { width: 1.55rem; }
    .controls button { min-width: 2rem; }
  }
</style>
