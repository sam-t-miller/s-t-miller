<script lang="ts">
  import { tick } from 'svelte';
  import { presidentialTerms, type PresidentialTermRange } from './president-questions';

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
  let gesture: { id: number; angle: number; start: number; moved: boolean; time: number; speed: number } | undefined;

  const min = $derived(first ?? 0);
  const max = $derived(first === undefined ? finalIndex : Math.min(first + 5, finalIndex));
  const step = $derived(first === undefined ? 23 : 30);
  const activeIndex = $derived(Math.round(position));
  const activeTerm = $derived(presidentialTerms[activeIndex]);
  const scene = $derived(activeTerm.startYear < 1840 ? 'sail'
    : activeTerm.startYear < 1880 ? 'rail'
    : activeTerm.startYear < 1920 ? 'telegraph'
    : activeTerm.startYear < 1945 ? 'radio'
    : activeTerm.startYear < 1960 ? 'globe'
    : activeTerm.startYear < 1975 ? 'rocket'
    : activeTerm.startYear < 2000 ? 'satellite' : 'network');
  const sceneLabel = $derived(scene === 'sail' ? 'Age of sail'
    : scene === 'rail' ? 'Railroad expansion'
    : scene === 'telegraph' ? 'Telegraph era'
    : scene === 'radio' ? 'Radio age'
    : scene === 'globe' ? 'Postwar world'
    : scene === 'rocket' ? 'Space age'
    : scene === 'satellite' ? 'Satellite age' : 'Connected world');
  const correctTerms = $derived(revealedRange && presidentialTerms.slice(revealedRange[0], revealedRange[1] + 1));
  const era = $derived(eras.findLast(item => item.index <= activeIndex)?.index ?? 0);

  function seek(index: number) {
    const next = Math.max(min, Math.min(max, index));
    if (Math.round(next) !== activeIndex) selection = undefined;
    position = next;
  }

  function angleAt(event: PointerEvent) {
    const rect = dial!.getBoundingClientRect();
    return Math.atan2(event.clientX - rect.left - rect.width / 2, rect.bottom - event.clientY) * 180 / Math.PI;
  }

  function grab(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    const angle = angleAt(event);
    gesture = { id: event.pointerId, angle, start: angle, moved: false, time: event.timeStamp, speed: 0 };
    dial?.setPointerCapture(event.pointerId);
  }

  function spin(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    const angle = angleAt(event);
    if (!gesture.moved && Math.abs(angle - gesture.start) < 2.5) return;
    const delta = (angle - gesture.angle) / step;
    gesture.speed = gesture.speed * .45 - delta / Math.max(8, event.timeStamp - gesture.time) * .55;
    gesture.time = event.timeStamp;
    gesture.angle = angle;
    gesture.moved = dragging = true;
    seek(position - delta);
  }

  function release(event: PointerEvent) {
    if (gesture?.id !== event.pointerId) return;
    const cancelled = event.type !== 'pointerup';
    const momentum = event.timeStamp - gesture.time < 90 ? Math.max(-8, Math.min(8, gesture.speed * 150)) : 0;
    const distance = cancelled ? 0 : gesture.moved ? momentum : gesture.angle / step;
    gesture = undefined;
    dragging = false;
    seek(Math.round(position + distance));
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

  async function changeFirst() {
    if (first === undefined) return;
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
          <span>★　★　★</span>
          <svg class="scene" viewBox="0 0 120 82" role="img" aria-label={sceneLabel}>
            <path d="M10 70H110M22 72Q60 66 98 72" />
            {#if scene === 'sail'}
              <path d="M31 57H91L82 66H42ZM59 16V56M59 20L34 50H58ZM64 26L86 49H64ZM63 30L76 46H63Z" />
              <path d="M25 73q7-5 14 0t14 0 14 0 14 0 14 0" />
            {:else if scene === 'rail'}
              <path d="M22 54H87L98 64H16ZM33 54V35H72L85 54M39 35V25H63L72 35M46 25V16H59V25M27 64L20 72M87 64L94 72M12 74L106 68M19 77L101 71M47 41H57M63 41H72" />
            {:else if scene === 'telegraph'}
              <path d="M59 15V69M31 69H87M43 33H75M37 45H81M47 20L59 14 71 20M33 30L41 26M85 30L77 26M31 53L22 57M87 53L96 57" />
              <circle cx="59" cy="15" r="3" />
            {:else if scene === 'radio'}
              <path d="M26 35L91 20M32 33V65H91V31ZM41 42H68V60H41ZM76 42A4 4 0 1 0 76 42.1M87 41V59M38 29V23M48 26V21M59 24V18" />
              <path d="M45 47L51 44 57 47 63 44" />
            {:else if scene === 'globe'}
              <circle cx="60" cy="42" r="27" />
              <path d="M34 42H86M60 15Q39 42 60 69M60 15Q81 42 60 69M42 26Q60 33 78 26M42 58Q60 51 78 58M60 69V77M47 78H73M24 71H96" />
            {:else if scene === 'rocket'}
              <path d="M59 14Q83 31 69 58L60 67 50 58Q36 32 59 14ZM49 44L35 49 42 63 53 56M70 44L84 49 77 63 66 56M55 68L53 77 60 72 67 77 65 68" />
              <circle cx="60" cy="38" r="5" />
              <path d="M30 70L34 65M90 70L86 65M22 38H29M91 38H98" />
            {:else if scene === 'satellite'}
              <path d="M54 37L67 50M60 31L73 44M50 40L41 49 50 58 59 49ZM64 52L73 43 82 52 73 61ZM60 44L70 34M49 35Q60 21 75 23M42 29Q59 12 80 16" />
              <circle cx="61" cy="45" r="5" />
            {:else}
              <circle cx="60" cy="43" r="8" />
              <circle cx="31" cy="25" r="5" /><circle cx="89" cy="25" r="5" />
              <circle cx="30" cy="63" r="5" /><circle cx="90" cy="63" r="5" />
              <path d="M36 28L54 39M84 28L66 39M36 60L54 47M84 60L66 47M60 15V32M60 54V73M22 43H51M69 43H98" />
            {/if}
          </svg>
          <small class="scene-caption">{sceneLabel} · {activeTerm.startYear}</small>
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
          <button class="primary" type="button" disabled={activeIndex === first} aria-pressed={selection?.[1] === activeIndex && activeIndex !== first} onclick={() => { if (first !== undefined) selection = [first, activeIndex]; }}>Use last term</button>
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
  .dragging .mark { transition: none; }
  .off-rim { visibility: hidden; }
  .mark span { display: inline-block; padding-top: 1rem; transform: rotate(-3deg); }
  .mark::before { content: ''; position: absolute; left: 50%; top: 4px; height: 8px; border-left: 1px solid #e2c785; transform: rotate(5deg); }
  .current { color: #ffce93; }
  .current::before { border-width: 3px; }
  .seal {
    position: absolute;
    inset: 25%;
    display: grid;
    align-content: start;
    justify-items: center;
    gap: .02rem;
    padding-top: .18rem;
    border: 3px double #95603a;
    border-radius: 50% 48% 51% 49%;
    background: #f2dbab;
    color: var(--red);
    font-size: .65rem;
  }
  .scene { width: 73%; height: 47%; fill: none; stroke: var(--ink); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; rotate: -2deg; }
  .scene-caption { font: bold clamp(.36rem, 1.6vw, .49rem)/1 Georgia, serif; text-align: center; text-transform: uppercase; letter-spacing: .035em; }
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
  @media (prefers-reduced-motion: reduce) { .mark { transition: none; } }
</style>
