<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import { presidentialTerms, type PresidentialTermRange } from './president-questions';
  import sail from './art/sail.jpg';
  import rail from './art/rail.jpg';
  import telegraph from './art/telegraph.jpg';
  import radio from './art/radio.jpg';
  import globe from './art/globe.jpg';
  import rocket from './art/rocket.jpg';
  import satellite from './art/satellite.jpg';
  import network from './art/network.jpg';

  let { selection = $bindable(), revealedRange, onChoose, onNext, lastQuestion = false }: {
    selection: PresidentialTermRange | undefined;
    revealedRange?: PresidentialTermRange;
    onChoose?: (term: number) => void;
    onNext?: () => void;
    lastQuestion?: boolean;
  } = $props();

  const hintId = $props.id();
  const finalIndex = presidentialTerms.length - 1;
  let position = $state(0);
  let dial = $state<HTMLDivElement>();
  let seal: HTMLButtonElement;
  let keyboardSubmit = false;
  let dragging = $state(false);
  let coasting = $state(false);
  let coastFrame = 0;
  const pixelsPerTerm = 44;
  const dragThreshold = 5;
  let suppressClick = false;
  let gesture: {
    id: number; owner: Element; centerX: number; verticalDirection: number;
    x: number; y: number; startIndex: number; travel: number;
    samples: { time: number; travel: number }[];
  } | undefined;

  const min = 0;
  const max = finalIndex;
  const step = 23;
  const activeIndex = $derived(Math.round(position));
  const activeTerm = $derived(presidentialTerms[activeIndex]);
  const scenes = [
    { from: 1789, image: sail, label: 'Age of sail' },
    { from: 1840, image: rail, label: 'Railroad expansion' },
    { from: 1880, image: telegraph, label: 'Telegraph era' },
    { from: 1920, image: radio, label: 'Radio age' },
    { from: 1945, image: globe, label: 'Postwar world' },
    { from: 1960, image: rocket, label: 'Space age' },
    { from: 1975, image: satellite, label: 'Satellite age' },
    { from: 2000, image: network, label: 'Connected world' },
  ];
  const answer = $derived(revealedRange && presidentialTerms[revealedRange[0]]);
  const guess = $derived(selection && presidentialTerms[selection[0]]);
  const correct = $derived(!!answer && guess?.index === answer.index);
  const nextLabel = $derived(lastQuestion ? 'See your score' : 'Next question');
  const shownTerm = $derived(answer ?? activeTerm);
  const scene = $derived(scenes.findLast(item => item.from <= shownTerm.startYear) ?? scenes[0]);

  function cancelCoast() {
    if (coastFrame) cancelAnimationFrame(coastFrame);
    coastFrame = 0;
    coasting = false;
  }

  onDestroy(cancelCoast);

  $effect(() => {
    const target = answer?.index;
    if (target === undefined) return;
    // Only the reveal starts this motion. Its intermediate positions aren't guesses.
    untrack(() => {
      cancelCoast();
      gesture = undefined;
      dragging = false;
      if (keyboardSubmit) {
        position = target;
        void tick().then(() => seal?.focus({ preventScroll: true }));
      } else {
        rollTo(target, Math.min(290, 195 + Math.abs(target - position) * 8));
      }
    });
    return cancelCoast;
  });

  function seek(index: number) {
    cancelCoast();
    updatePosition(index);
  }

  function updatePosition(index: number) {
    position = Math.max(min, Math.min(max, index));
  }

  function angleAt(event: PointerEvent) {
    const rect = dial!.getBoundingClientRect();
    const fromCenter = event.clientX - rect.left - rect.width / 2;
    return Math.atan2(fromCenter, Math.max(1, rect.bottom - event.clientY)) * 180 / Math.PI;
  }

  function grab(event: PointerEvent) {
    if (answer || !dial || !event.isPrimary || event.button !== 0) return;
    cancelCoast();
    suppressClick = false;
    const rect = dial.getBoundingClientRect();
    // Keep capture on the same element for the whole gesture, including button taps.
    const owner = (event.target as Element).closest('button') ?? dial;
    owner.setPointerCapture(event.pointerId);
    gesture = {
      id: event.pointerId, owner, centerX: rect.left + rect.width / 2, verticalDirection: 0,
      x: event.clientX, y: event.clientY, startIndex: activeIndex, travel: 0,
      samples: [{ time: event.timeStamp, travel: 0 }],
    };
  }

  function spin(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!dragging && Math.hypot(dx, dy) < dragThreshold) return;
    if (!dx && !dy) return;

    // Keep diagonal strokes steady, but follow the finger as it rounds the rim.
    if (Math.abs(dx) > 1.4 * Math.abs(dy)) gesture.verticalDirection = 0;
    else if (!gesture.verticalDirection && Math.abs(dy) > 1.4 * Math.abs(dx)) {
      gesture.verticalDirection = gesture.x < gesture.centerX ? 1 : -1;
    }
    const delta = gesture.verticalDirection ? dy * gesture.verticalDirection : -dx;
    dragging = true;
    suppressClick = true;
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    gesture.travel += delta;
    gesture.samples.push({ time: event.timeStamp, travel: gesture.travel });
    while (gesture.samples.length > 2 && event.timeStamp - gesture.samples[0].time > 65) {
      gesture.samples.shift();
    }
    updatePosition(position + delta / pixelsPerTerm);
  }

  function release(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    if (event.type === 'lostpointercapture' && event.target !== gesture.owner) return;
    if (event.type === 'pointerup') spin(event);
    const { owner, samples, startIndex, travel: dragged } = gesture;
    gesture = undefined;
    const moved = dragging;
    dragging = false;
    if (event.type !== 'pointerup' || !moved) {
      if (event.type === 'pointerup' && owner !== dial) return;
      seek(Math.round(position + (event.type === 'pointerup' ? angleAt(event) / step : 0)));
      return;
    }

    const earliest = samples[0];
    const latest = samples[samples.length - 1];
    const pause = event.timeStamp - latest.time;
    const elapsed = Math.max(12, event.timeStamp - earliest.time);
    const velocity = pause < 85 ? (latest.travel - earliest.travel) / pixelsPerTerm / elapsed : 0;
    // Travel rises sharply with release speed. A deliberate flick can cross the timeline.
    const strength = Math.min(1, Math.abs(velocity) / .10);
    const travel = Math.sign(velocity) * (max - min) * .95 * strength ** 1.8;
    let target = Math.round(position + travel);
    // Let a short deliberate swipe nudge the wheel even after a pause.
    if (target === startIndex && Math.abs(dragged) >= 12) target += Math.sign(dragged);
    target = Math.max(min, Math.min(max, target));
    rollTo(target, Math.min(950, 190 + Math.abs(target - position) * 12));
  }

  function rollTo(target: number, duration: number) {
    const start = position;
    const distance = target - start;
    if (Math.abs(distance) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      seek(target);
      return;
    }

    coasting = true;
    const started = performance.now();
    function roll(now: number) {
      const progress = Math.min(1, (now - started) / duration);
      updatePosition(start + distance * (1 - (1 - progress) ** 3));
      if (progress < 1) coastFrame = requestAnimationFrame(roll);
      else cancelCoast();
    }
    coastFrame = requestAnimationFrame(roll);
  }

  function onKey(event: KeyboardEvent) {
    if (answer) return;
    const keys: Record<string, number> = {
      ArrowLeft: activeIndex - 1, ArrowDown: activeIndex - 1,
      ArrowRight: activeIndex + 1, ArrowUp: activeIndex + 1,
      PageUp: activeIndex + 6, PageDown: activeIndex - 6,
      Home: min, End: max,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    seek(keys[event.key]);
  }

  function chooseTerm(event: MouseEvent, index = activeIndex) {
    if (answer || (suppressClick && event.detail > 0)) return;
    keyboardSubmit = event.detail === 0;
    cancelCoast();
    position = index;
    selection = [index, index];
    onChoose?.(index);
  }
</script>

<section class="ballot" class:answered={!!answer} class:correct aria-label="Presidential term">
  <div class="controls">
    {#if !answer}
      <div class="readout">
        <button type="button" class="arrow" aria-label="Earlier term" disabled={activeIndex === min} onclick={() => seek(activeIndex - 1)}>←</button>
        <div>
          <strong>{activeTerm.label}</strong>
          <small id={hintId}>Swipe to spin. Tap the seal or a year to answer.</small>
        </div>
        <button type="button" class="arrow" aria-label="Later term" disabled={activeIndex === max} onclick={() => seek(activeIndex + 1)}>→</button>
      </div>
    {/if}
    <div class="verdict" role="status" aria-atomic="true">
      {#if answer}
        <h2>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={correct ? 'M3 13Q6 15 9 20Q14 11 22 4' : 'M5 5Q13 12 19 20 M19 4Q12 13 5 19'} />
          </svg>
          {correct ? 'Right on the mark' : 'Not quite'}
        </h2>
        <strong>{' '}{#if !correct}<span class="sr-only">The answer was{' '}</span>{/if}{answer.label}</strong>
        {#if guess && !correct}<small>You chose {guess.label}</small>{/if}
      {/if}
    </div>
  </div>
  <!-- Only the interactive slider gets a tab stop. After reveal, focus goes to the seal. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="dial"
    class:dragging
    class:coasting
    bind:this={dial}
    role={answer ? 'group' : 'slider'}
    tabindex={answer ? -1 : 0}
    aria-label={answer ? 'Correct term' : 'Choose the term'}
    aria-describedby={answer ? undefined : hintId}
    aria-valuemin={answer ? undefined : min}
    aria-valuemax={answer ? undefined : max}
    aria-valuenow={answer ? undefined : activeIndex}
    aria-valuetext={answer ? undefined : activeTerm.label}
    onkeydown={onKey}
    onpointerdown={grab}
    onpointermove={spin}
    onpointerup={release}
    onpointercancel={release}
    onlostpointercapture={release}
  >
    <div class="rim">
      <button class="seal" bind:this={seal} type="button"
        aria-label={answer ? nextLabel : `Choose ${activeTerm.label}`}
        disabled={!!answer && coasting}
        onclick={event => answer ? onNext?.() : chooseTerm(event)}>
        <img class="scene" src={scene.image} alt="" draggable="false" />
        {#if answer}
          <span class="next">
            {lastQuestion ? 'Score' : 'Next'}
            <svg viewBox="0 0 24 16" aria-hidden="true"><path d="M2 8Q12 7 22 8M15 2L22 8L15 14" /></svg>
          </span>
        {:else}
          <span class="scene-caption">{scene.label} · {activeTerm.startYear}</span>
          <span class="seal-action">Tap to answer</span>
        {/if}
      </button>
      {#each presidentialTerms.slice(min, max + 1) as term (term.index)}
        <div class="mark" aria-hidden={!!answer} class:current={term.index === activeIndex} style:--angle={`${(term.index - position) * step}deg`} class:off-rim={Math.abs((term.index - position) * step) > 105}>
          <button type="button" aria-label={`Choose term ${term.label} by tapping ${term.startYear}`} disabled={Boolean(revealedRange)} onclick={event => chooseTerm(event, term.index)}>
            <span>{term.startYear}</span>
          </button>
        </div>
      {/each}
    </div>
    <span class="pointer" aria-hidden="true"></span>
  </div>
</section>

<style>
  .ballot {
    --ink: #202e48;
    --paper: #fff7e4;
    --red: #8f312a;
    padding: .35rem .6rem .45rem;
    border: 1px solid var(--ink);
    border-radius: 7px 3px 8px 4px / 3px 8px 4px 7px;
    background: repeating-linear-gradient(113deg, #7c563305 0 1px, transparent 1px 5px), #faf0d9;
    box-shadow: 2px 2px 0 #202e4829;
    color: var(--ink);
  }
  /* Share one row so feedback doesn't push the seal out from under the thumb. */
  .controls { flex: none; display: grid; min-height: 5rem; }
  .readout, .verdict { grid-area: 1 / 1; }
  .readout { display: flex; align-items: center; justify-content: space-between; gap: .35rem; text-align: center; }
  .answered { --result: #a02e28; --rim-ink: #812721; border-color: var(--result); }
  .correct { --result: #116340; --rim-ink: #104e39; }
  .verdict {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: .12rem;
    pointer-events: none;
  }
  .verdict h2 {
    display: flex;
    align-items: center;
    gap: .35rem;
    color: var(--result);
    font-size: 1.12rem;
  }
  .verdict h2::before, .verdict h2::after {
    content: '';
    width: clamp(1.5rem, 10vw, 4rem);
    margin-inline: .35rem;
    border-top: 3px double currentColor;
  }
  .verdict svg, .next svg {
    width: 1.2em;
    fill: none;
    stroke: currentColor;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .verdict small { color: var(--result); font-size: .82rem; font-weight: 600; }
  .sr-only { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap; }
  h2 { margin: 0; font: bold 1.05rem Georgia, serif; }
  strong { display: block; font: bold clamp(1.4rem, 6.7vw, 1.9rem)/1.12 Georgia, serif; }
  small { display: block; margin-top: .1rem; font: .72rem/1.2 system-ui, sans-serif; }
  button {
    min-height: 2.5rem;
    padding: .2rem .55rem;
    border: 1px solid #92775a;
    border-radius: 5px 8px 5px 7px / 7px 4px 7px 5px;
    color: var(--ink);
    background: var(--paper);
    font: 700 .8rem system-ui, sans-serif;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    cursor: pointer;
  }
  .arrow { min-width: 2.75rem; min-height: 2.75rem; border-color: transparent; background: transparent; font-size: 1.18rem; }
  button:disabled { opacity: .45; cursor: default; }
  button:active:not(:disabled) { transform: scale(.97); }

  .dial {
    position: relative;
    --diameter: min(100cqw - 1.2rem, var(--wheel-limit, min(30rem, 58dvh)));
    --rim-top: max(0px, 100% - var(--diameter) * .62);
    container-type: inline-size;
    flex: 1;
    min-height: min(18.6rem, 36dvh);
    margin-inline: -.6rem;
    overflow: hidden;
    touch-action: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    user-select: none;
    cursor: grab;
  }
  .dial.dragging { cursor: grabbing; }
  .answered .dial { cursor: default; touch-action: manipulation; }
  .answered .rim { background-color: var(--rim-ink); box-shadow: inset 0 0 0 3px var(--rim-ink), inset 0 0 0 4px #dabb7e; }
  .answered .pointer { background: #ffdd91; }
  .answered .mark button { opacity: 1; pointer-events: none; }
  .answered .current span { color: var(--rim-ink); background: var(--paper); padding: .22rem .35rem; border-radius: .3rem .15rem; }
  .rim {
    position: absolute;
    inset: var(--rim-top) 0 auto;
    width: var(--diameter);
    margin-inline: auto;
    box-sizing: border-box;
    aspect-ratio: 1;
    border: 3px double #dabb7e;
    border-radius: 49.7% 50.2% 49.9% 50.1% / 50.4% 49.8% 50.1% 49.7%;
    background: repeating-linear-gradient(116deg, transparent 0 3px, #fff1be12 3px 4px), #23334e;
    box-shadow: inset 0 0 0 3px #17253c;
    overflow: hidden;
  }
  .mark {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transform: rotate(var(--angle));
    transition: transform 180ms cubic-bezier(.2,.7,.2,1);
    text-align: center;
    color: #fff0cf;
    font: bold clamp(.78rem, 3.7vw, 1.05rem)/1 'Bradley Hand', 'Comic Sans MS', Georgia, serif;
  }
  .mark button {
    position: relative;
    min-width: 2.75rem;
    min-height: 2.75rem;
    margin-top: .35rem;
    padding: .2rem .25rem;
    border: 0;
    color: inherit;
    background: transparent;
    font: inherit;
    pointer-events: auto;
  }
  .dragging .mark, .coasting .mark, .answered .mark { transition: none; }
  .off-rim { visibility: hidden; }
  .mark span { display: inline-block; transform: rotate(-3deg); }
  .mark::before { content: ''; position: absolute; left: 50%; top: 4px; height: 8px; border-left: 1px solid #e2c785; transform: rotate(5deg); }
  .current { color: #ffce93; }
  .current::before { border-width: 3px; }
  .seal {
    z-index: 2;
    position: absolute;
    cursor: pointer;
    padding: 0;
    color: var(--red);
    inset: 21% 26% auto;
    height: 41%;
    width: 48%;
    display: flex;
    justify-content: center;
    border: 3px double #95603a;
    border-radius: 50% 48% 51% 49%;
    background: #f5dcad;
    overflow: hidden;
  }
  .scene-caption { position: absolute; inset: auto 0 19%; color: #33435a; font: 600 .68rem system-ui, sans-serif; }
  .seal-action { position: absolute; inset: auto 0 3%; color: #8f312a; font: 700 .66rem system-ui, sans-serif; }
  .seal:disabled { cursor: default; opacity: 1; }
  .answered .seal {
    box-shadow: 0 0 0 2px var(--rim-ink), 0 0 0 4px #e3bd76;
    transition: transform 140ms cubic-bezier(.23,1,.32,1);
  }
  .answered .scene { height: 64%; }
  .next {
    position: absolute;
    top: 55%;
    display: flex;
    align-items: center;
    gap: .4rem;
    padding: .32em .8em;
    border: 1px solid #f5dcad;
    border-radius: 2em;
    background: var(--ink);
    color: var(--paper);
    font: bold clamp(.92rem, 4.4vw, 1.25rem)/1.1 Georgia, serif;
    box-shadow: 0 2px 0 #95603a;
  }
  .next svg { stroke-width: 2.3; }
  @media (hover: hover) and (pointer: fine) {
    .answered .seal:enabled:hover .next { background: #33496c; }
  }
  .scene {
    display: block;
    height: 75%;
    width: 84%;
    margin-top: 1%;
    object-fit: contain;
    mask-image: radial-gradient(ellipse 70% 72%, #000 56%, transparent 100%);
  }
  .pointer {
    position: absolute;
    top: var(--rim-top);
    left: calc(50% - 6px);
    width: 12px;
    height: 14px;
    background: #d86f51;
    pointer-events: none;
    clip-path: polygon(0 0, 100% 0, 48% 100%);
  }
  :focus-visible { outline: 2px solid #305788; outline-offset: -2px; }
  @media (max-height: 550px) {
    .ballot { padding-block: .18rem .25rem; }
    .dial { min-height: 8rem; }
    .arrow { min-height: 2.25rem; }
    .mark button { margin-top: .2rem; font-size: .75rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .mark, .answered .seal { transition: none; }
    button:active:not(:disabled) { transform: none; }
  }
</style>
