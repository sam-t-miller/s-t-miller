<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { presidentialTerms, type PresidentialTermRange } from './president-questions';
  import sail from './art/sail.jpg';
  import rail from './art/rail.jpg';
  import telegraph from './art/telegraph.jpg';
  import radio from './art/radio.jpg';
  import globe from './art/globe.jpg';
  import rocket from './art/rocket.jpg';
  import satellite from './art/satellite.jpg';
  import network from './art/network.jpg';

  let { selection = $bindable(), revealedRange }: {
    selection: PresidentialTermRange | undefined;
    revealedRange?: PresidentialTermRange;
  } = $props();

  const headingId = $props.id();
  const hintId = headingId + '-hint';
  const finalIndex = presidentialTerms.length - 1;
  const eras = [1789, 1825, 1850, 1875, 1900, 1925, 1950, 1975, 2000].map(year => ({
    year,
    index: presidentialTerms.findIndex(term => term.startYear >= year),
  }));
  let first = $state<number>();
  let position = $state(0);
  let dial = $state<HTMLDivElement>();
  let dragging = $state(false);
  let coasting = $state(false);
  let coastFrame = 0;
  let gesture: {
    id: number; angle: number; moved: boolean;
    samples: { time: number; angle: number }[];
  } | undefined;

  const min = $derived(first ?? 0);
  const max = $derived(first === undefined ? finalIndex : Math.min(first + 5, finalIndex));
  const step = $derived(first === undefined ? 23 : 30);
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
  const scene = $derived(scenes.findLast(item => item.from <= activeTerm.startYear) ?? scenes[0]);
  const correctTerms = $derived(revealedRange && presidentialTerms.slice(revealedRange[0], revealedRange[1] + 1));
  const era = $derived(eras.findLast(item => item.index <= activeIndex)?.index ?? 0);

  function cancelCoast() {
    if (coastFrame) cancelAnimationFrame(coastFrame);
    coastFrame = 0;
    coasting = false;
  }

  onDestroy(cancelCoast);

  $effect(() => {
    if (revealedRange) cancelCoast();
  });

  function seek(index: number) {
    cancelCoast();
    updatePosition(index);
  }

  function updatePosition(index: number) {
    const next = Math.max(min, Math.min(max, index));
    if (Math.round(next) !== activeIndex) selection = undefined;
    position = next;
  }

  function angleAt(event: PointerEvent) {
    const rect = dial!.getBoundingClientRect();
    const fromCenter = event.clientX - rect.left - rect.width / 2;
    return Math.atan2(fromCenter, Math.max(1, rect.bottom - event.clientY)) * 180 / Math.PI;
  }

  function grab(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    cancelCoast();
    const angle = angleAt(event);
    gesture = { id: event.pointerId, angle, moved: false, samples: [{ time: event.timeStamp, angle }] };
    dial?.setPointerCapture(event.pointerId);
  }

  function spin(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    const angle = angleAt(event);
    const delta = angle - gesture.angle;
    if (!gesture.moved && Math.abs(delta) < 2.5) return;
    gesture.moved = dragging = true;
    gesture.angle = angle;
    gesture.samples.push({ time: event.timeStamp, angle });
    while (gesture.samples.length > 2 && event.timeStamp - gesture.samples[0].time > 65) {
      gesture.samples.shift();
    }
    updatePosition(position - delta / step);
  }

  function release(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    const { angle, moved, samples } = gesture;
    gesture = undefined;
    dragging = false;
    if (event.type !== 'pointerup' || !moved) {
      seek(Math.round(position + (event.type === 'pointerup' ? angle / step : 0)));
      return;
    }

    const earliest = samples[0];
    const latest = samples[samples.length - 1];
    const pause = event.timeStamp - latest.time;
    const elapsed = Math.max(12, event.timeStamp - earliest.time);
    const velocity = pause < 85 ? (earliest.angle - latest.angle) / step / elapsed : 0;
    // Travel rises sharply with release speed. A deliberate flick can cross the timeline.
    const strength = Math.min(1, Math.abs(velocity) / .10);
    const travel = Math.sign(velocity) * (max - min) * .95 * strength ** 1.8;
    const target = Math.max(min, Math.min(max, Math.round(position + travel)));
    const start = position;
    const distance = target - start;
    if (Math.abs(distance) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      seek(target);
      return;
    }

    coasting = true;
    const duration = Math.min(950, 190 + Math.abs(distance) * 12);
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

  async function lockFirst() {
    cancelCoast();
    first = activeIndex;
    position = Math.min(first + 1, finalIndex);
    await tick();
    dial?.focus({ preventScroll: true });
  }

  function stopAtFirst() {
    if (first === undefined) return;
    seek(first);
    selection = [first, first];
  }

  function lockLast() {
    if (first === undefined) return;
    seek(activeIndex);
    selection = [first, activeIndex];
  }

  async function changeFirst() {
    if (first === undefined) return;
    cancelCoast();
    position = first;
    first = undefined;
    selection = undefined;
    await tick();
    dial?.focus({ preventScroll: true });
  }
</script>

<section class="ballot" aria-labelledby={headingId}>
  {#if correctTerms}
    <h2 id={headingId}>Correct terms</h2>
    <ul class="correct" aria-label="Correct terms">
      {#each correctTerms as term (term.index)}
        <li>{term.label}</li>
      {/each}
    </ul>
    {#if selection && (selection[0] !== revealedRange?.[0] || selection[1] !== revealedRange?.[1])}
      <p class="summary">Your picks: {presidentialTerms[selection[0]].label}
        {#if selection[0] !== selection[1]} and {presidentialTerms[selection[1]].label}{/if}
      </p>
    {/if}
  {:else}
    <div class="toolbar">
      <h2 id={headingId}>{first === undefined ? 'First term' : 'Last term'}</h2>
      {#if first === undefined}
        <select aria-label="Jump to era" value={era} onchange={event => seek(Number(event.currentTarget.value))}>
          {#each eras as item, index (item.year)}
            <option value={item.index}>{item.year}–{eras[index + 1] ? eras[index + 1].year - 1 : 'present'}</option>
          {/each}
        </select>
      {:else}
        <button class="secondary" type="button" onclick={changeFirst}>Change first</button>
      {/if}
    </div>
    <div class="readout">
      <button type="button" class="arrow" aria-label="Earlier term" disabled={activeIndex === min} onclick={() => seek(activeIndex - 1)}>←</button>
      <div>
        <strong>{activeTerm.label}</strong>
        <small id={hintId}>{first === undefined ? 'Drag the rim to spin' : `First: ${presidentialTerms[first].label}`}</small>
      </div>
      <button type="button" class="arrow" aria-label="Later term" disabled={activeIndex === max} onclick={() => seek(activeIndex + 1)}>→</button>
    </div>
    <div
      class="dial"
      class:dragging
      class:coasting
      bind:this={dial}
      role="slider"
      tabindex="0"
      aria-labelledby={headingId}
      aria-describedby={hintId}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={activeIndex}
      aria-valuetext={activeTerm.label}
      onkeydown={onKey}
      onpointerdown={grab}
      onpointermove={spin}
      onpointerup={release}
      onpointercancel={release}
      onlostpointercapture={release}
    >
      <div class="rim" aria-hidden="true">
        <div class="seal">
          <img class="scene" src={scene.image} alt={scene.label} draggable="false" />
        </div>
        {#each presidentialTerms.slice(min, max + 1) as term (term.index)}
          <div class="mark" class:current={term.index === activeIndex} style:--angle={`${(term.index - position) * step}deg`} class:off-rim={Math.abs((term.index - position) * step) > 105}>
            <span>{term.startYear}</span>
          </div>
        {/each}
      </div>
      <span class="pointer" aria-hidden="true"></span>
    </div>
    <div class="actions">
      {#if first === undefined}
        <button class="primary" type="button" onclick={lockFirst}>Use first term</button>
      {:else}
        <button class="secondary" type="button" aria-pressed={selection?.[1] === first} onclick={stopAtFirst}>Stop at one</button>
        {#if max > min}
          <button class="primary" type="button" disabled={activeIndex === first} aria-pressed={selection?.[1] === activeIndex && activeIndex !== first} onclick={lockLast}>Use last term</button>
        {/if}
      {/if}
    </div>
  {/if}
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
  .toolbar, .readout, .actions { display: flex; align-items: center; justify-content: space-between; gap: .35rem; }
  .toolbar { border-bottom: 3px double #9c633b; }
  h2 { margin: 0; font: bold 1.05rem Georgia, serif; }
  .readout { text-align: center; }
  strong { display: block; font: bold clamp(1.1rem, 4.8vw, 1.55rem)/1.12 Georgia, serif; }
  small { display: block; margin-top: .1rem; font: .72rem/1.2 system-ui, sans-serif; }
  button, select {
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
  select { min-height: 2.25rem; max-width: 58%; font-size: 1rem; }
  .arrow { min-width: 2.75rem; min-height: 2.75rem; border-color: transparent; background: transparent; font-size: 1.18rem; }
  .toolbar button { min-height: 2.25rem; }
  button:disabled { opacity: .45; cursor: default; }
  button:active:not(:disabled) { transform: translateY(1px); }
  .primary { background: var(--red); color: var(--paper); border-color: #6c2923; }
  [aria-pressed="true"] { outline: 2px solid #afa36c; outline-offset: -4px; }
  .actions { justify-content: center; border-top: 1px solid #9c633b80; padding-top: .3rem; }
  .dial {
    position: relative;
    width: min(100%, clamp(10.5rem, 42dvh, 18rem));
    aspect-ratio: 2;
    margin-inline: auto;
    overflow: hidden;
    touch-action: pinch-zoom;
    user-select: none;
    cursor: grab;
  }
  .dial.dragging { cursor: grabbing; }
  .rim {
    position: absolute;
    inset: 0 0 auto;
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
    transform: rotate(var(--angle));
    transition: transform 180ms cubic-bezier(.2,.7,.2,1);
    text-align: center;
    color: #fff0cf;
    font: bold clamp(.78rem, 3.7vw, 1.05rem)/1 'Bradley Hand', 'Comic Sans MS', Georgia, serif;
  }
  .dragging .mark, .coasting .mark { transition: none; }
  .off-rim { visibility: hidden; }
  .mark span { display: inline-block; padding-top: 1rem; transform: rotate(-3deg); }
  .mark::before { content: ''; position: absolute; left: 50%; top: 4px; height: 8px; border-left: 1px solid #e2c785; transform: rotate(5deg); }
  .current { color: #ffce93; }
  .current::before { border-width: 3px; }
  .seal {
    position: absolute;
    inset: 21% 26% auto;
    height: 41%;
    display: flex;
    justify-content: center;
    border: 3px double #95603a;
    border-radius: 50% 48% 51% 49%;
    background: #f5dcad;
    overflow: hidden;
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
    top: 0;
    left: calc(50% - 6px);
    width: 12px;
    height: 14px;
    background: #d86f51;
    clip-path: polygon(0 0, 100% 0, 48% 100%);
  }
  .correct { display: flex; flex-wrap: wrap; gap: .3rem; margin: .4rem 0 0; padding: 0; list-style: none; }
  .correct li { padding: .3rem .45rem; border: 1px solid #35634f; border-radius: 5px 7px 5px 4px; background: #e8f0e3; color: #244d3c; font-weight: 700; }
  .summary { margin: .4rem 0 0; font-size: .83rem; }
  :focus-visible { outline: 2px solid #305788; outline-offset: -2px; }
  @media (max-height: 550px) {
    .ballot { padding-block: .18rem .25rem; }
    .dial { width: min(100%, clamp(8rem, 32dvh, 10.25rem)); }
    .arrow { min-height: 2.25rem; }
    .actions button { min-height: 2.2rem; }
    .mark span { padding-top: .8rem; font-size: .75rem; }
  }
  @media (prefers-reduced-motion: reduce) { .mark { transition: none; } }
</style>
