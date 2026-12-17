<script lang="ts">
  import { coastline, lakeOutlines, locate } from './map';

  let { location }: { location: [number, number] } = $props();
  const point = $derived(locate(location));
  const locationKey = $derived(location.join(','));
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let dragging = $state(false);
  const mapTransform = $derived(`translate(${panX} ${panY}) translate(${point.frame[0] + point.frame[2] / 2} ${point.frame[1] + point.frame[3] / 2}) scale(${zoom}) translate(${-point.frame[0] - point.frame[2] / 2} ${-point.frame[1] - point.frame[3] / 2})`);
  let svg: SVGSVGElement;
  let previousPointer: DOMPoint | undefined;

  $effect(() => {
    locationKey;
    zoom = 1;
    panX = 0;
    panY = 0;
  });

  function changeZoom(amount: number) {
    zoom = Math.min(4, Math.max(1, zoom + amount));
  }

  function pointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    dragging = true;
    previousPointer = svg.createSVGPoint();
    previousPointer.x = event.clientX;
    previousPointer.y = event.clientY;
    previousPointer = previousPointer.matrixTransform(svg.getScreenCTM()!.inverse());
    svg.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent) {
    if (!dragging || !previousPointer) return;
    const nextPointer = svg.createSVGPoint();
    nextPointer.x = event.clientX;
    nextPointer.y = event.clientY;
    const current = nextPointer.matrixTransform(svg.getScreenCTM()!.inverse());
    panX += current.x - previousPointer.x;
    panY += current.y - previousPointer.y;
    previousPointer = current;
  }

  function pointerUp(event: PointerEvent) {
    dragging = false;
    previousPointer = undefined;
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
  }
</script>

<div class="map">
  <svg
    bind:this={svg}
    viewBox={point.frame.join(' ')}
    role="img"
    aria-label="Map of New Zealand with a red dot marking the location"
    class:dragging
    onpointerdown={pointerDown}
    onpointermove={pointerMove}
    onpointerup={pointerUp}
    onpointercancel={pointerUp}
  >
    <path transform={mapTransform} d={coastline} fill="#c2d6ad" stroke="#587b66" stroke-linejoin="round" stroke-width="1.5" />
    <path transform={mapTransform} d={lakeOutlines} fill="#94cbd8" stroke="#6398a5" />
    <g transform={`${mapTransform} translate(${point.x} ${point.y})`}>
      <circle r="16" fill="none" stroke="#a4271d" stroke-width="2" />
      <circle r="7" fill="#c52d21" stroke="#fffefa" stroke-width="3" />
    </g>
  </svg>
  <div class="map-controls" aria-label="Map controls">
    <button type="button" aria-label="Zoom in" disabled={zoom >= 4} onclick={() => changeZoom(.5)}>+</button>
    <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onclick={() => changeZoom(-.5)}>−</button>
  </div>
  <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>
</div>

<style>
  .map {
    position: relative;
    overflow: hidden;
    aspect-ratio: 3 / 2;
    background: #dcebf0;
  }
  svg { display: block; width: 100%; height: 100%; overflow: visible; cursor: grab; touch-action: none; }
  svg.dragging { cursor: grabbing; }
  .map-controls {
    position: absolute;
    top: .5rem;
    left: .5rem;
    display: grid;
    gap: .3rem;
  }
  .map-controls button {
    display: grid;
    width: 2.25rem;
    height: 2.25rem;
    place-items: center;
    padding: 0;
    border: 1px solid #587b66;
    border-radius: .4rem;
    color: #173c33;
    background: #fffefaed;
    font: 600 1.25rem/1 system-ui, sans-serif;
    cursor: pointer;
  }
  .map-controls button:disabled { color: #85988c; cursor: default; }
  a {
    position: absolute;
    bottom: 0;
    right: 0;
    padding: .2rem .4rem;
    border-top-left-radius: .4rem;
    color: #385a60;
    background: #fffefad9;
    font-size: .68rem;
  }
  @media (max-width: 40rem), (pointer: coarse) {
    .map { aspect-ratio: auto; height: 100%; }
  }
</style>
