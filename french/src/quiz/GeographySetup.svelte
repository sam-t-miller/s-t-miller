<script lang="ts">
  import { untrack } from 'svelte';
  import { geoGraticule, geoNaturalEarth1, geoPath } from 'd3-geo';
  import { getEligibleQuizQuestions } from './questions';
  import { geographyRegionName, geographyRegions, geographyRegionForCode, type GeographyRegion } from './geography-regions';
  import { loadCountryAtlas } from './maps/country-map';
  import type { Attempts } from './progress';

  let {
    categoryId,
    attempts,
    flaggedIds,
    initialFlaggedOnly,
    heading = $bindable<HTMLHeadingElement>(),
    onStart,
    onBack,
  }: {
    categoryId: 'world-capitals' | 'world-countries';
    attempts: Attempts;
    flaggedIds: ReadonlySet<string>;
    initialFlaggedOnly: boolean;
    heading?: HTMLHeadingElement;
    onStart: (region: GeographyRegion | undefined, flaggedOnly: boolean) => void;
    onBack: () => void;
  } = $props();

  const categoryName = $derived(categoryId === 'world-capitals' ? 'Capitals' : 'Guess the country');
  const allPoolName = $derived(categoryId === 'world-capitals' ? 'All capitals' : 'All countries');
  let selectedRegion = $state<GeographyRegion>();
  let flaggedOnly = $state(untrack(() => initialFlaggedOnly));
  let atlasPromise = $state(loadCountryAtlas());
  let atlas = $state<Awaited<ReturnType<typeof loadCountryAtlas>>>();
  let mapIssue = $state(false);
  const worldProjection = geoNaturalEarth1().fitExtent([[12, 6], [728, 409]], { type: 'Sphere' });
  const worldPath = geoPath(worldProjection).digits(1);
  const graticulePath = worldPath(geoGraticule()()) ?? '';

  type MapPoint = [x: number, y: number];
  const regionAnchors = {
    'north-america': [-102, 42],
    'central-america': [-84, 14],
    'south-america': [-62, -15],
    europe: [15, 52],
    africa: [20, 2],
    asia: [100, 33],
    'central-asia': [68, 42],
    oceania: [140, -25],
  } satisfies Record<GeographyRegion, [longitude: number, latitude: number]>;
  const regionMapCenters = geographyRegions.map(region => ({
    id: region.id,
    point: worldProjection(regionAnchors[region.id]) as MapPoint,
  }));
  const centralClickZone: readonly MapPoint[] = [
    [143, 170], [147, 158], [158, 146], [173, 139], [190, 137], [207, 140],
    [225, 144], [242, 150], [258, 159], [271, 170], [279, 181], [277, 193],
    [269, 204], [257, 212], [243, 216], [230, 213], [218, 206], [208, 201],
    [199, 204], [192, 214], [183, 221], [173, 221], [164, 216], [157, 206],
    [152, 194], [146, 185],
  ];
  const centralClickZonePath = `M${centralClickZone.map(point => point.join(',')).join('L')}Z`;

  function insidePolygon(point: MapPoint, polygon: readonly MapPoint[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      const crosses = (yi > point[1]) !== (yj > point[1])
        && point[0] < (xj - xi) * (point[1] - yi) / (yj - yi) + xi;
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function nearestRegion(point: MapPoint): GeographyRegion {
    let nearest = regionMapCenters[0];
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const center of regionMapCenters) {
      const distance = (point[0] - center.point[0]) ** 2 + (point[1] - center.point[1]) ** 2;
      if (distance < nearestDistance) {
        nearest = center;
        nearestDistance = distance;
      }
    }
    return nearest.id;
  }

  function clipPolygon(points: MapPoint[], a: number, b: number, c: number): MapPoint[] {
    const clipped: MapPoint[] = [];
    for (let index = 0; index < points.length; index++) {
      const start = points[index];
      const end = points[(index + 1) % points.length];
      const startDistance = a * start[0] + b * start[1] - c;
      const endDistance = a * end[0] + b * end[1] - c;
      const startInside = startDistance <= 0;
      const endInside = endDistance <= 0;
      if (startInside) clipped.push(start);
      if (startInside !== endInside) {
        const ratio = startDistance / (startDistance - endDistance);
        clipped.push([
          start[0] + ratio * (end[0] - start[0]),
          start[1] + ratio * (end[1] - start[1]),
        ]);
      }
    }
    return clipped;
  }

  const catchmentPaths = regionMapCenters.map(center => {
    let polygon: MapPoint[] = [[0, 0], [740, 0], [740, 415], [0, 415]];
    for (const neighbor of regionMapCenters) {
      if (neighbor.id === center.id) continue;
      const a = 2 * (neighbor.point[0] - center.point[0]);
      const b = 2 * (neighbor.point[1] - center.point[1]);
      const c = neighbor.point[0] ** 2 + neighbor.point[1] ** 2
        - center.point[0] ** 2 - center.point[1] ** 2;
      polygon = clipPolygon(polygon, a, b, c);
      if (!polygon.length) break;
    }
    return {
      id: center.id,
      d: polygon.length ? `M${polygon.map(point => point.join(',')).join('L')}Z` : '',
    };
  }).filter(region => region.d);

  $effect(() => {
    const request = atlasPromise;
    mapIssue = false;
    void request.then(
      result => {
        if (atlasPromise === request) atlas = result;
      },
      () => {
        if (atlasPromise === request) mapIssue = true;
      },
    );
  });

  const mapPaths = $derived.by(() => {
    if (!atlas) return [];
    const path = worldPath;
    return atlas.features.flatMap(country => {
      const code = String(country.id);
      const region = geographyRegionForCode(code);
      const d = path(country);
      return region && d ? [{ code, region, d }] : [];
    });
  });

  const allCount = $derived(getEligibleQuizQuestions(
    categoryId, attempts, 'all', undefined, selectedRegion,
  ).length);
  const flaggedCount = $derived(getEligibleQuizQuestions(
    categoryId, {}, 'all', flaggedIds, selectedRegion,
  ).length);
  const selectedCount = $derived(flaggedOnly ? flaggedCount : allCount);
  const roundCount = $derived(Math.min(10, selectedCount));
  const roundLength = $derived(roundCount
    ? roundCount + (roundCount === 1 ? ' question' : ' questions')
    : 'No flagged questions in this region');

  function chooseRegion(region: GeographyRegion | undefined) {
    selectedRegion = region;
  }

  function chooseFromMap(event: MouseEvent) {
    const svg = event.currentTarget as SVGSVGElement;
    const screenTransform = svg.getScreenCTM();
    if (!screenTransform) return;
    const projected = new DOMPoint(event.clientX, event.clientY).matrixTransform(screenTransform.inverse());
    const point: MapPoint = [projected.x, projected.y];
    if (insidePolygon(point, centralClickZone)) {
      chooseRegion('central-america');
      return;
    }
    const land = (event.target as Element).closest<SVGPathElement>('path.land[data-region]');
    const landRegion = land?.dataset.region as GeographyRegion | undefined;
    chooseRegion(landRegion ?? nearestRegion(point));
  }

  function retryMap() {
    atlas = undefined;
    atlasPromise = loadCountryAtlas();
  }
</script>

<section class="setup" aria-labelledby="region-heading">
  <p class="progress">Geography quiz · {categoryName}</p>
  <div class="setup-heading">
    <h1 id="region-heading" bind:this={heading} tabindex="-1">Choose a region</h1>
  </div>
  <p class="intro">Click anywhere on the map. Oceans choose the nearest region; the amber area includes Central America and the Caribbean.</p>

  <div class="picker">
    <section class="map-card" aria-labelledby="map-heading">
      <div class="map-heading">
        <h2 id="map-heading">World map</h2>
        <button class="world-button" type="button" aria-pressed={selectedRegion === undefined}
          onclick={() => chooseRegion(undefined)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <ellipse cx="12" cy="12" rx="4.5" ry="10" />
            <path d="M2 12h20M4 6.5Q12 10 20 6.5M4 17.5Q12 14 20 17.5" />
          </svg>
          Whole world
        </button>
      </div>
      {#if atlas}
        <svg class="world-map" viewBox="0 0 740 415" role="presentation" onclick={chooseFromMap}>
          <path class="graticule" d={graticulePath} />
          {#each catchmentPaths as catchment (catchment.id)}
            <path class={'catchment region-' + catchment.id} class:selected={selectedRegion === catchment.id} d={catchment.d} />
          {/each}
          {#each mapPaths as country (country.code)}
            <path
              class={'land region-' + country.region}
              class:selected={country.region === selectedRegion
                || (selectedRegion === 'north-america' && country.region === 'central-america')}
              d={country.d}
              data-code={country.code}
              data-region={country.region}
              role="presentation"
            />
          {/each}
          <path class="central-click-zone"
            class:selected={selectedRegion === 'central-america' || selectedRegion === 'north-america'}
            d={centralClickZonePath} />
        </svg>
      {:else if mapIssue}
        <div class="map-fallback" role="status">
          <p>The map couldn’t load. You can still choose a region below.</p>
          <label class="fallback-region-label">
            Choose a region
            <select value={selectedRegion ?? 'whole-world'}
              onchange={event => chooseRegion(event.currentTarget.value === 'whole-world'
                ? undefined : event.currentTarget.value as GeographyRegion)}>
              <option value="whole-world">Whole world</option>
              {#each geographyRegions as region (region.id)}
                <option value={region.id}>{region.name}</option>
              {/each}
            </select>
          </label>
          <button class="retry-map" type="button" onclick={retryMap}>Retry map</button>
        </div>
      {:else}
        <div class="map-loading" role="status">Loading map…</div>
      {/if}
      <div class="region-accessibility-controls" role="group" aria-label="Choose a map region">
        <button type="button" aria-pressed={selectedRegion === undefined} onclick={() => chooseRegion(undefined)}>
          Whole world
        </button>
        {#each geographyRegions as region (region.id)}
          <button type="button"
            aria-pressed={selectedRegion === region.id} onclick={() => chooseRegion(region.id)}>
            {region.name}
          </button>
        {/each}
      </div>
    </section>

    <aside class="round-card" aria-labelledby="round-heading">
      <h2 class="round-heading" id="round-heading">Your round</h2>
      <p class="selection-name">{selectedRegion ? geographyRegionName(selectedRegion) : 'Whole world'}</p>
      <p class="round-length">{roundLength}</p>
      {#if selectedRegion === 'north-america'}
        <p class="pool-note">Includes Central America questions.</p>
      {/if}
      <div class="mode-list" role="group" aria-label="Question pool">
        <button class="mode" type="button" aria-pressed={!flaggedOnly} onclick={() => flaggedOnly = false}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <rect x="5" y="3" width="14" height="15" rx="2" />
            <path d="M8 21h8M9 8h6m-6 4h4" />
          </svg>
          <span>{allPoolName}</span><span class="count">{allCount}</span>
        </button>
        <button class="mode flagged" type="button" aria-pressed={flaggedOnly} onclick={() => flaggedOnly = true}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="M5 21V4c5-4 9 4 14 0v11c-5 4-9-4-14 0" />
          </svg>
          <span>Flagged only</span><span class="count">{flaggedCount}</span>
        </button>
      </div>
      {#if selectedCount === 0}
        <p class="empty-note" role="status">
          {flaggedOnly
            ? 'No flagged questions in this region. Choose another region or all questions.'
            : 'All questions in this region are mastered. Choose another region or review flagged questions.'}
        </p>
      {/if}
      <button class="start" type="button" disabled={!roundCount}
        onclick={() => onStart(selectedRegion, flaggedOnly)}>
        Start quiz
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M4 12h15m-6-6 6 6-6 6" />
        </svg>
      </button>
      <button class="back" type="button" onclick={onBack}>Back to quizzes</button>
    </aside>
  </div>
</section>

<style>
  .setup { padding: clamp(1.25rem, 4vw, 2.4rem); }
  .progress { margin: 0; color: #536c60; font-size: .72rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .setup-heading { display: flex; align-items: center; justify-content: space-between; gap: .6rem; margin: .65rem 0 1.35rem; }
  h1 { margin: 0; font: 500 clamp(2rem, 5.5vw, 3rem)/1.08 Georgia, serif; letter-spacing: -.035em; text-wrap: balance; }
  .intro { margin: -.65rem 0 1.2rem; color: #536c60; }
  .picker { display: grid; grid-template-columns: minmax(0, 2.2fr) minmax(17rem, 1fr); align-items: start; gap: 1rem; }
  .map-card, .round-card {
    overflow: hidden;
    border: 1px solid #dcded1;
    border-radius: 1.05rem;
    background: #fbfaf4;
    box-shadow: 0 2px 0 #e8e6db;
  }
  .map-heading { display: flex; align-items: center; justify-content: space-between; gap: .6rem; padding: .65rem .85rem; }
  .map-heading h2, .round-heading { margin: 0; font-size: .92rem; font-weight: 700; }
  .world-button {
    width: auto;
    min-height: 2.75rem;
    padding: .35rem .8rem;
    border: 1px solid #ccd6cb;
    border-radius: 99rem;
    background: #fffdf7;
    color: inherit;
    font-size: .84rem;
    font-weight: 700;
    cursor: pointer;
  }
  .world-button svg { width: 1.15rem; height: 1.15rem; vertical-align: middle; margin-inline-end: .3rem; }
  .world-button[aria-pressed="true"] { border-color: #729482; background: #e3eee1; }
  .world-map { display: block; width: 100%; height: auto; aspect-ratio: 740 / 415; background: radial-gradient(ellipse at 46% 32%, #f0f5e7, #dcece5 75%); cursor: pointer; }
  .graticule { fill: none; stroke: #adcbc0; stroke-width: .65; pointer-events: none; }
  .land { stroke-width: .8; stroke-linejoin: round; cursor: pointer; }
  .region-north-america { --land: #bed1ab; --edge: #6d8a62; --accent: #4e7842; }
  .region-central-america { --land: #efb57b; --edge: #ae7443; --accent: #a85a24; }
  .region-south-america { --land: #d8d69f; --edge: #909558; --accent: #717b33; }
  .region-europe { --land: #c6d8c1; --edge: #759881; --accent: #4c7b60; }
  .region-africa { --land: #e8ce9f; --edge: #a99162; --accent: #98632d; }
  .region-asia { --land: #e4c7ad; --edge: #aa886d; --accent: #a05d40; }
  .region-central-asia { --land: #d3c5dc; --edge: #9983a9; --accent: #745a8a; }
  .region-oceania { --land: #c3d6ce; --edge: #789c91; --accent: #477c71; }
  .catchment { fill: var(--land); fill-opacity: .15; stroke: var(--edge); stroke-width: .8; stroke-dasharray: 2.2 2.2; pointer-events: all; }
  .catchment.selected { fill-opacity: .26; stroke-width: 1.4; }
  .land { fill: var(--land); stroke: var(--edge); }
  .land.selected { fill: #60917b; stroke: #245a49; stroke-width: 1.55; }
  .central-click-zone { fill: #f08c37; fill-opacity: .28; stroke: #9c4f1f; stroke-width: 1.6; stroke-dasharray: 5 3; stroke-linejoin: round; pointer-events: none; }
  .central-click-zone.selected { fill-opacity: .43; stroke-width: 2.2; }
  .region-accessibility-controls {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
  .region-accessibility-controls:focus-within {
    position: static;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: .4rem;
    width: auto;
    height: auto;
    margin: 0;
    padding: .65rem .75rem;
    overflow: visible;
    clip: auto;
    clip-path: none;
    border-top: 1px solid #cbdcd4;
    white-space: normal;
  }
  .region-accessibility-controls button {
    justify-content: flex-start;
    min-height: 2.75rem;
    padding: .35rem .5rem;
    border: 1px solid #dce1d5;
    border-radius: .58rem;
    background: #fffdf3;
    color: #173c33;
    text-align: left;
    cursor: pointer;
  }
  .region-accessibility-controls button[aria-pressed="true"] { border-color: #658876; background: #e7eee2; }
  .fallback-region-label { display: grid; gap: .35rem; max-width: 20rem; margin-block: .6rem; font-weight: 650; }
  .fallback-region-label select { min-height: 2.7rem; padding: .4rem .55rem; border: 1px solid #ccd6cb; border-radius: .6rem; background: #fffdf7; color: inherit; font: inherit; }
  .round-card { padding: 1.1rem; }
  .round-heading { color: #536c60; }
  .selection-name { margin: .3rem 0 0; font: 400 clamp(1.9rem, 3vw, 2.35rem)/1.05 Georgia, serif; letter-spacing: -.04em; }
  .round-length { margin: .45rem 0 0; color: #536c60; font-size: .88rem; }
  .pool-note { margin: .65rem 0 0; padding: .55rem .7rem; border-radius: .6rem; background: #e8f0e3; color: #315b46; font-size: .8rem; }
  .mode-list { display: grid; gap: .32rem; margin: .9rem 0; padding-top: .8rem; border-top: 1px solid #dcded1; }
  .mode {
    display: grid;
    grid-template-columns: 1.2rem minmax(0, 1fr) auto;
    align-items: center;
    gap: .6rem;
    min-height: 3rem;
    padding: .4rem .55rem;
    border: 1px solid transparent;
    border-radius: .62rem;
    background: transparent;
    color: inherit;
    font-size: .86rem;
    font-weight: 650;
    text-align: left;
    cursor: pointer;
  }
  .mode svg { width: 1.2rem; height: 1.2rem; }
  .mode[aria-pressed="true"] { border-color: #b5cbb8; background: #e8f0e3; }
  .mode.flagged svg { color: #8a482a; }
  .count { color: #536c60; font-size: .8rem; font-weight: 550; font-variant-numeric: tabular-nums; }
  .empty-note { margin: -.3rem 0 .7rem; color: #795044; font-size: .82rem; }
  .start, .back {
    justify-content: center;
    min-height: 3rem;
    border: 1px solid #205544;
    border-radius: .65rem;
    cursor: pointer;
  }
  .start { background: #205544; color: white; }
  .start svg { width: 1.2rem; height: 1.2rem; margin-inline-start: .3rem; }
  .start:disabled { border-color: #d7ded2; background: #e8ebe3; color: #58695b; cursor: default; }
  .back { margin-top: .45rem; background: transparent; color: #205544; }
  .map-loading, .map-fallback { display: grid; place-content: center; min-height: 12rem; padding: 1rem; color: #536c60; text-align: center; }
  .retry-map { width: auto; margin: .6rem auto 0; }
  @media (hover: hover) and (pointer: fine) {
    .land:hover { stroke: #245b49; stroke-width: 1.65; }
    .world-button:hover, .mode:hover { box-shadow: inset 0 0 0 1px #83a490; background: #f3f6e9; }
    .start:enabled:hover { background: #174637; }
  }
  @media (max-width: 48rem) {
    .picker { grid-template-columns: 1fr; gap: .75rem; }
    .round-card { padding: .9rem 1rem; }
  }
  @media (max-width: 31rem) {
    .mode-list { margin-block: .65rem; padding-top: .6rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .world-button, .region-accessibility-controls button, .mode, .start { transition: none; }
  }
</style>
