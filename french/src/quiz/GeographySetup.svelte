<script lang="ts">
  import { geoGraticule, geoNaturalEarth1, geoPath } from 'd3-geo';
  import { getEligibleQuizQuestions } from './questions';
  import { geographyRegionName, geographyRegions, geographyRegionForCode, type GeographyRegion } from './geography-regions';
  import { loadCountryAtlas } from './maps/country-map';
  import type { Attempts } from './progress';

  let {
    categoryId,
    attempts,
    flaggedIds,
    heading = $bindable<HTMLHeadingElement>(),
    onStart,
  }: {
    categoryId: 'world-capitals' | 'world-countries';
    attempts: Attempts;
    flaggedIds: ReadonlySet<string>;
    heading?: HTMLHeadingElement;
    onStart: (region: GeographyRegion | undefined, flaggedOnly: boolean) => void;
  } = $props();

  const categoryName = $derived(categoryId === 'world-capitals' ? 'Capitals' : 'Guess the country');
  const allPoolName = $derived(categoryId === 'world-capitals' ? 'All capitals' : 'All countries');
  let selectedRegion = $state<GeographyRegion>();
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
  const roundLength = 'Up to 10 questions';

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
          <rect class="map-hit-area" x="0" y="0" width="740" height="415" />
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
      <div class="mode-list" role="group" aria-label="Start quiz">
        <button class="mode" type="button" disabled={!allCount} onclick={() => onStart(selectedRegion, false)}>
          <span class="mode-top">
            <span class="mode-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
                <rect x="5" y="3" width="14" height="15" rx="2" />
                <path d="M8 21h8M9 8h6m-6 4h4" />
              </svg>
            </span>
            <span class="count">{allCount}</span>
          </span>
          <span class="mode-title">{allPoolName}</span>
          <span class="mode-detail">Full question pool</span>
        </button>
        <button class="mode flagged" type="button" disabled={!flaggedCount} onclick={() => onStart(selectedRegion, true)}>
          <span class="mode-top">
            <span class="mode-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
                <path d="M5 21V4c5-4 9 4 14 0v11c-5 4-9-4-14 0" />
              </svg>
            </span>
            <span class="count">{flaggedCount}</span>
          </span>
          <span class="mode-title">Flagged only</span>
          <span class="mode-detail">Your saved questions</span>
        </button>
      </div>
      {#if !allCount}
        <p class="empty-note" role="status">
          {flaggedCount
            ? 'All questions in this region are mastered. Flagged questions are still available.'
            : 'No questions are available in this region.'}
        </p>
      {:else if !flaggedCount}
        <p class="empty-note" role="status">No flagged questions in this region.</p>
      {/if}
    </aside>
  </div>
</section>

<style>
  .setup { padding: clamp(1.25rem, 4vw, 2.4rem); }
  .progress { margin: 0; color: #536c60; font-size: .72rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .setup-heading { display: flex; align-items: center; justify-content: space-between; gap: .6rem; margin: .65rem 0 1.35rem; }
  h1 { margin: 0; font: 500 clamp(2rem, 5.5vw, 3rem)/1.08 Georgia, serif; letter-spacing: -.035em; text-wrap: balance; }
  .picker { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 1rem; }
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
  .map-hit-area { fill: transparent; pointer-events: all; }
  .land { fill: var(--land); stroke: var(--edge); }
  .land.selected { fill: #60917b; stroke: #245a49; stroke-width: 1.55; }
  .central-click-zone { fill: #f08c37; fill-opacity: .28; stroke: none; pointer-events: none; }
  .central-click-zone.selected { fill-opacity: .43; }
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
  .mode-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .55rem; margin: 1rem 0 0; padding-top: 1rem; border-top: 1px solid #dcded1; }
  .mode {
    display: grid;
    grid-template-rows: auto 1fr auto;
    align-items: start;
    gap: .35rem;
    min-height: 8.4rem;
    padding: .9rem 1rem;
    border: 1px solid #d8ded2;
    border-radius: .8rem;
    background: #fffdf7;
    color: inherit;
    text-align: left;
    cursor: pointer;
    transition: transform 140ms cubic-bezier(.23, 1, .32, 1), background-color 140ms ease, border-color 140ms ease;
  }
  .mode-top { display: flex; width: 100%; align-items: start; justify-content: space-between; gap: .7rem; }
  .mode-icon { display: grid; width: 2.25rem; height: 2.25rem; place-items: center; border-radius: .65rem; background: #e8f0e3; color: #205544; }
  .mode-icon svg { width: 1.2rem; height: 1.2rem; }
  .mode.flagged .mode-icon { background: #faecdf; color: #8a482a; }
  .mode-title { align-self: end; font-size: .98rem; font-weight: 750; }
  .mode-detail { color: #536c60; font-size: .78rem; font-weight: 500; }
  .mode.flagged .count { color: #8a482a; }
  .mode:active:not(:disabled) { transform: scale(.98); }
  .mode:disabled { color: #78857b; cursor: default; }
  .mode:disabled .count { color: #879188; }
  .count { color: #43644f; font-size: 1.2rem; font-weight: 750; font-variant-numeric: tabular-nums; }
  .empty-note { margin: -.3rem 0 .7rem; color: #795044; font-size: .82rem; }
  .map-loading, .map-fallback { display: grid; place-content: center; min-height: 12rem; padding: 1rem; color: #536c60; text-align: center; }
  .retry-map { width: auto; margin: .6rem auto 0; }
  @media (hover: hover) and (pointer: fine) {
    .land:hover { stroke: #245b49; stroke-width: 1.65; }
    .world-button:hover, .mode:hover:not(:disabled) { box-shadow: inset 0 0 0 1px #83a490; background: #f3f6e9; }
  }
  @media (max-width: 48rem) {
    .picker { gap: .75rem; }
    .round-card { padding: 1rem; }
  }
  @media (max-width: 31rem) {
    .mode-list { grid-template-columns: 1fr; gap: .5rem; }
    .mode { min-height: 6.8rem; }
    .mode-list { margin-block: .65rem; padding-top: .6rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .world-button, .region-accessibility-controls button, .mode { transition: none; }
  }
</style>
