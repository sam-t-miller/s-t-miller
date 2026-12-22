<script lang="ts">
  import { historyYears } from './questions';

  const min = historyYears[0];
  const max = historyYears[historyYears.length - 1];
  const span = max - min;
  const markings = Array.from({ length: 5 }, (_, tick) => Math.round(max - tick * span / 4));
  const decades = new Map<number, number[]>();
  for (const year of historyYears) {
    const decade = Math.floor(year / 10) * 10;
    const years = decades.get(decade) ?? [];
    years.push(year);
    decades.set(decade, years);
  }
  const hintId = $props.id();

  let { year = $bindable(), surface = $bindable(), onSelect }: {
    year: number;
    surface?: HTMLDivElement;
    onSelect?: (year: number) => void;
  } = $props();
  let dragging = $state(false);
  let horizontalPosition = $state(.61);
  let drag: {
    id: number; y: number; x: number; value: number; moved: boolean;
    height: number; width: number; left: number; balloonX: number;
  } | undefined;

  function move(value: number) {
    year = Math.min(max, Math.max(min, Math.round(value)));
    if (!drag) onSelect?.(year);
  }

  function grab(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = surface!.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, value: year, moved: false,
      height: rect.height, width: rect.width, left: rect.left, balloonX: horizontalPosition,
    };
    surface!.setPointerCapture(event.pointerId);
    if (x < .36) {
      const height = (event.clientY - rect.top) / rect.height;
      move(max - (height - .12) / .68 * span);
      drag.value = year;
    }
  }

  function fly(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return;
    const delta = drag.y - event.clientY;
    const sideways = event.clientX - drag.x;
    if (!drag.moved && Math.hypot(sideways, delta) < 3) return;
    drag.moved = dragging = true;
    const nextX = drag.balloonX + sideways / drag.width;
    const edge = 24 / drag.width;
    horizontalPosition = Math.max(edge, Math.min(1 - edge, nextX));
    if (horizontalPosition !== nextX) {
      drag.x = event.clientX;
      drag.balloonX = horizontalPosition;
    }
    const touchX = Math.max(0, Math.min(1, (event.clientX - drag.left) / drag.width));
    const speed = touchX > .76 ? 24 : span / .68;
    const target = drag.value + delta / drag.height * speed;
    move(target);
    drag.y = event.clientY;
    drag.value = target;
    if (target < min || target > max) {
      drag.value = year;
    }
  }

  function land(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    dragging = false;
    onSelect?.(year);
  }

  function onKey(event: KeyboardEvent) {
    const keys: Record<string, number> = {
      ArrowUp: year + 1, ArrowRight: year + 1,
      ArrowDown: year - 1, ArrowLeft: year - 1,
      PageUp: year + 10, PageDown: year - 10, Home: min, End: max,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    move(keys[event.key]);
  }
</script>

<div class="picker">
  <div class="toolbar">
    <button type="button" aria-label="Previous year" disabled={year === min} onclick={() => move(year - 1)}>−</button>
    <strong>{year}</strong>
    <button type="button" aria-label="Next year" disabled={year === max} onclick={() => move(year + 1)}>+</button>
    <select aria-label="Jump to year" value="" onchange={event => {
      move(Number(event.currentTarget.value));
      event.currentTarget.value = '';
    }}>
      <option value="" disabled>Jump to year</option>
      {#each [...decades] as [decade, years] (decade)}
        <optgroup label={`${decade}s`}>
          {#each years as option (option)}
            <option value={option}>{option}</option>
          {/each}
        </optgroup>
      {/each}
    </select>
  </div>
  <div
    class="sky"
    class:dragging
    bind:this={surface}
    role="slider"
    tabindex="0"
    aria-label="Balloon year"
    aria-describedby={hintId}
    aria-valuemin={min}
    aria-valuemax={max}
    aria-valuenow={year}
    style:--balloon-x={`${horizontalPosition * 100}%`}
    style:--altitude={`${12 + 68 * (max - year) / span}%`}
    onpointerdown={grab}
    onpointermove={fly}
    onpointerup={land}
    onpointercancel={land}
    onlostpointercapture={land}
    onkeydown={onKey}
  >
    <div class="hills" aria-hidden="true"></div>
    <div class="cloud" aria-hidden="true"></div>
    <div class="ruler" aria-hidden="true">
      {#each markings as mark (mark)}
        <span style:top={`${100 * (max - mark) / span}%`}>{mark}</span>
      {/each}
    </div>
    <div class="altitude" aria-hidden="true">
      <div class="guide"></div>
      <div class="ruler-dot"></div>
      <div class="balloon">
        <div class="canopy"></div>
        <div class="rigging"></div>
        <div class="basket"></div>
      </div>
    </div>
  </div>
  <p id={hintId}>Drag to fly. Use the right edge to fine-tune.</p>
</div>

<style>
  .picker {
    overflow: hidden;
    border: 1px solid #45635a;
    border-radius: 7px 10px 6px 11px / 10px 6px 9px 6px;
    background: #fcf3dd;
    color: #263d37;
    box-shadow: 2px 3px #45635a34;
    text-align: center;
  }
  .toolbar { display: flex; align-items: center; justify-content: center; gap: .28rem; padding: .15rem .3rem; }
  .toolbar strong { min-width: 3.2rem; font: bold 1.4rem Georgia, serif; font-variant-numeric: lining-nums tabular-nums; }
  .toolbar button, .toolbar select {
    min-height: 2.75rem;
    border: 1px solid transparent;
    background: transparent;
    border-radius: 5px;
    color: inherit;
    padding: 0 .25rem;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    cursor: pointer;
  }
  .toolbar button { min-width: 2.75rem; font: bold 1.25rem system-ui, sans-serif; }
  .toolbar button:disabled { opacity: .45; cursor: default; }
  .toolbar button:active:not(:disabled) { background: #e6d4aa; }
  .toolbar select { min-width: 0; max-width: 50%; margin-left: auto; font: 650 1rem system-ui, sans-serif; }
  .sky {
    --ruler-x: clamp(3.1rem, 23%, 4.4rem);
    position: relative;
    height: clamp(8.75rem, 23dvh, 11rem);
    overflow: hidden;
    border-block: 1px solid #45635a;
    background: linear-gradient(#b2d1d1, #e6e7cb 70%, #ebd0a1);
    touch-action: pinch-zoom;
    user-select: none;
    cursor: grab;
  }
  .sky.dragging { cursor: grabbing; }
  .hills,
  .hills::before, .hills::after {
    position: absolute;
    border: 1px solid #335e56;
    border-radius: 58% 47% 0 0 / 96% 74% 0 0;
    pointer-events: none;
  }
  .hills { inset: auto -10% -33% 13%; height: 60%; background: #9bb39c; rotate: 5deg; }
  .hills::before { content: ''; inset: 13% 30% -14% -35%; rotate: -11deg; background: #729185; }
  .hills::after { content: ''; inset: 26% -5% -5% 32%; rotate: 4deg; background: repeating-linear-gradient(120deg, #4e7467 0 3px, #496f63 3px 4px); }
  .cloud {
    position: absolute;
    top: 19%;
    right: 9%;
    width: 3.9rem;
    height: .8rem;
    border-radius: 70% 83% 33% 62%;
    background: #fff8e898;
    box-shadow: -1.25rem .23rem 0 -.1rem #fff8e898, .85rem -.22rem 0 -.05rem #fff8e898;
  }
  .ruler {
    position: absolute;
    left: var(--ruler-x);
    top: 12%;
    height: 68%;
    border-left: 1px solid #42645b;
  }
  .ruler span {
    position: absolute;
    right: 0;
    translate: 0 -50%;
    padding-right: .65rem;
    font: 700 .69rem ui-monospace, monospace;
  }
  .ruler span::after { content: ''; position: absolute; top: 50%; right: -4px; width: 10px; border-top: 1px solid #42645b; }
  .altitude {
    position: absolute;
    top: var(--altitude);
    inset-inline: 0;
    height: 0;
    pointer-events: none;
    transition: top 160ms cubic-bezier(.2,.7,.2,1);
  }
  .guide {
    position: absolute;
    left: min(var(--ruler-x), var(--balloon-x));
    right: calc(100% - max(var(--ruler-x), var(--balloon-x)));
    border-top: 1px dashed #88392e;
  }
  .ruler-dot {
    position: absolute;
    left: calc(var(--ruler-x) - 3px);
    top: -4px;
    width: 7px;
    height: 7px;
    background: #88392e;
    border-radius: 48% 52% 43% 49%;
  }
  .dragging .altitude { transition: none; }
  .balloon { position: absolute; left: var(--balloon-x); top: 0; translate: -50% -45%; width: 2.4rem; height: 3.4rem; }
  .canopy {
    position: absolute;
    inset: 0 0 25%;
    border: 1.5px solid #593e32;
    border-radius: 49% 48% 45% 45% / 45% 46% 58% 57%;
    background: radial-gradient(ellipse at 34% 26%, #ffffff44, transparent 55%), #a54c38;
    box-shadow: inset 0 0 0 5px #a54c38, inset 0 0 0 10px #f3dcaa;
    rotate: -4deg;
    z-index: 1;
  }
  .rigging { position: absolute; inset: 61% 27% 12%; border-inline: 1px solid #593e32; transform: perspective(15px) rotateX(-24deg); }
  .basket { position: absolute; inset: 86% 28% 0; background: #a07649; border: 1px solid #593e32; border-radius: 2px 2px 4px 3px; }
  p { margin: .25rem .35rem; font: .73rem/1.2 system-ui, sans-serif; }
  :focus-visible { outline: 2px solid #9d412e; outline-offset: -2px; }
  @media (max-height: 620px) { .sky { height: 7.75rem; } }
  @media (prefers-reduced-motion: reduce) { .altitude { transition: none; } }
</style>
