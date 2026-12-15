<script lang="ts">
  import HomeLink from '../shared/HomeLink.svelte';
  import { chooseTargets, countryNames, regionGroups } from './country-regions';
  import { loadCountryAtlas } from './maps/country-map';
  import { drawRegion, mapHeight, mapWidth, markerRadius } from './maps/region-map';

  const colors = [
    '#f2cf79', '#c6a7d4', '#f59985', '#a7c5fc', '#ffc9a2',
    '#e994b8', '#d6df91', '#bfaa97', '#f9b64d', '#f5e6ba',
  ];
  let region = $state.raw(regionGroups[0].regions[0]);
  let atlasPromise = $state(loadCountryAtlas());
  let round = $state(0);
  let targets = $state<string[]>([]);
  let found = $state<string[]>([]);
  let misses = $state<{ x: number; y: number }[]>([]);
  let attempts = $state(0);
  let lastGuess = $state<string | null>(null);
  let finished = $state(false);
  let gameComplete = $state(false);
  let firstTryWins = $state(0);
  let retrying = $state(false);

  function startRound(retry = false) {
    retrying = retry;
    if (!retry) {
      targets = chooseTargets(region);
      round++;
    }
    found = [];
    misses = [];
    attempts = 0;
    lastGuess = null;
    finished = false;
    gameComplete = false;
  }
  startRound();

  function restart() {
    round = 0;
    firstTryWins = 0;
    startRound();
  }

  function continueGame() {
    if (round >= 10) {
      gameComplete = true;
      return;
    }
    startRound();
  }

  function guess(code: string | null, x: number, y: number) {
    if (finished || attempts >= targets.length) return;
    attempts++;
    lastGuess = code;
    const nextTarget = targets[found.length];
    if (code === nextTarget) {
      found = [...found, code];
      if (found.length === targets.length) {
        finished = true;
        if (!retrying) firstTryWins++;
      }
    } else {
      misses = [...misses, { x, y }];
    }
    if (attempts >= targets.length && found.length < targets.length) finished = true;
  }

  function handleMapTap(event: MouseEvent, code: string | null) {
    const svg = (event.currentTarget as SVGElement).ownerSVGElement!;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    guess(code, point.x, point.y);
  }

  function handleKeyboardTap(event: KeyboardEvent, code: string | null, [x, y]: [number, number]) {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    guess(code, x, y);
  }
</script>

<svelte:head>
  <title>Find the Countries · Quizzes</title>
  <meta name="theme-color" content="#fbf7ee" />
</svelte:head>

<main class="game">
  <header>
    <HomeLink />
    <label class="picker">
      <span>{region.name} ▾</span>
      <select aria-label="Region" bind:value={() => region, next => {
        region = next;
        restart();
      }}>
        {#each regionGroups as group (group.name)}
          <optgroup label={group.name}>
            {#each group.regions as option (option.name)}
              <option value={option}>{option.name}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
    </label>
    <div class="score" aria-label="Round {round} of 10">{round}<small> / 10</small></div>
  </header>
  <section class="intro">
    <h1>{gameComplete ? 'All done!' : 'Find the countries'}</h1>
    <p class="prompt">
      {#if gameComplete}
        You finished all 10 rounds in {region.name}.
      {:else if finished && found.length === targets.length}
        Lovely work! You found them all.
      {:else if finished}
        Out of taps. Try this round again.
      {:else}
        Find these countries in order, with {targets.length} {targets.length === 1 ? 'tap' : 'taps'}.
      {/if}
    </p>
  </section>
  {#await atlasPromise}
    <div class="map loading" role="status">Unfolding the map…</div>
  {:then atlas}
    {@const map = drawRegion(atlas, region)}
    <div class="map">
      <svg viewBox="0 0 {mapWidth} {mapHeight}">
        <defs>
          <pattern id="sea-lines" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M0 30 Q8 27 16 30 T32 30" fill="none" stroke="#ffffff" stroke-opacity=".24" stroke-width="2" />
          </pattern>
        </defs>
        <rect width={mapWidth} height={mapHeight} fill="#84b8d0" role="button" tabindex="0" aria-label="Ocean, an incorrect answer" onclick={event => handleMapTap(event, null)} onkeydown={event => handleKeyboardTap(event, null, [mapWidth / 2, mapHeight / 2])} />
        <rect width={mapWidth} height={mapHeight} fill="url(#sea-lines)" pointer-events="none" />
        <path d={map.land} fill="#e2dac7" stroke="#766b5c" stroke-width="2" />
        {#each map.choices as country, i (country.code)}
          {@const code = country.code}
          {@const done = found.includes(code)}
          <g
            class="country"
            fill={done ? '#63ae80' : colors[i % colors.length]}
            data-country={code}
            role="button"
            tabindex="0"
            aria-label="{countryNames[code]}{done ? ', found' : ''}"
            onclick={event => handleMapTap(event, code)}
            onkeydown={event => handleKeyboardTap(event, code, country.center)}
          >
            <path d={country.d} />
            {#if country.marker}
              <circle cx={country.center[0]} cy={country.center[1]} r={markerRadius} />
            {/if}
          </g>
        {/each}
        {#each misses as miss, i (i)}
          <g class="miss-mark" transform="translate({miss.x} {miss.y})" aria-label="Wrong tap"><circle r="17" /><path d="M-8 -8 L8 8 M8 -8 L-8 8" /></g>
        {/each}
      </svg>
      <span class="north" aria-hidden="true">N ↑</span>
    </div>
  {:catch}
    <button class="retry" onclick={() => atlasPromise = loadCountryAtlas()}>Map didn’t load. Try again</button>
  {/await}

  {#if !gameComplete}
    <section class="answer" aria-label="Countries to find">
      <div class="chips">
        {#each targets as code (code)}
          <span class:done={found.includes(code)} class="chip">{#if found.includes(code)}✓{:else}○{/if} {countryNames[code]}</span>
        {/each}
      </div>
      <p aria-live="polite">
        {#if lastGuess && !found.includes(lastGuess)}That’s {countryNames[lastGuess]}. {/if}
        {#if finished && found.length === targets.length}
          <button class="inline" onclick={continueGame}>{round < 10 ? 'Next round →' : 'See your score →'}</button>
        {:else if finished}
          No taps left · <button class="inline" onclick={() => startRound(true)}>Try this round again ↻</button>
        {:else}
          {targets.length - attempts} {targets.length - attempts === 1 ? 'tap' : 'taps'} left
        {/if}
      </p>
    </section>
  {:else}
    <section class="answer" aria-live="polite">
      <p>{firstTryWins} / 10 rounds solved on the first try</p>
      <button class="inline" onclick={restart}>Play again ↻</button>
    </section>
  {/if}
  <footer><a href="/quiz/">Back to quizzes</a><span>Take your time · the map is made for tapping</span></footer>
</main>

<style>
  :global(*) { box-sizing: border-box; }
  :global(body) { margin: 0; min-height: 100vh; color: #30271e; background: #fbf7ee; background-image: radial-gradient(#9a82641c .7px, transparent .7px); background-size: 5px 5px; font-family: Georgia, 'Times New Roman', serif; }
  .game { width: min(100% - 1.5rem, 52rem); min-height: 100svh; margin: auto; padding: 1rem 0 1.5rem; display: flex; flex-direction: column; }
  header { display:flex; justify-content:space-between; align-items:center; min-height:3.5rem; }
  :global(header .home-link) { color:inherit; }
  .picker { position:relative; width:min(60%, 21rem); padding:.55rem .4rem; border:2px solid; border-radius:1rem; text-align:center; text-wrap:balance; background:#fffdf5; }
  .picker:focus-within { outline:2px solid #185445; outline-offset:3px; }
  select { position:absolute; inset:0; width:100%; height:100%; opacity:0; font-size:1rem; cursor:pointer; }
  .score { border:2px solid #30271e; border-radius:50%; width:3.2rem; height:3.2rem; display:flex; align-items:baseline; justify-content:center; padding-top:.8rem; gap:.15rem; font-size:1.05rem; box-shadow:3px 4px #30271e2b; }
  .score small { font-size:.8rem; }
  .intro { text-align:center; padding:.5rem 0 .8rem; }
  h1 { margin:0; font-size:clamp(2rem,7vw,3.3rem); letter-spacing:-.04em; }
  .prompt { margin:.45rem 0 0; font-size:clamp(1rem,3vw,1.25rem); }
  .map { position:relative; width:100%; border:5px solid #30271e; border-radius:1.35rem; overflow:hidden; background:#84b8d0; box-shadow:5px 7px #30271e35; touch-action:manipulation; }
  svg { display:block; width:100%; height:auto; }
  .country { stroke:#30271e; stroke-width:2.5; stroke-linejoin:round; cursor:pointer; transition:fill .15s,filter .15s; }
  .country:hover, .country:focus-visible { filter:brightness(1.1); stroke-width:4; }
  .country circle { stroke:#30271e; stroke-width:3; }
  .miss-mark { pointer-events:none; }
  .miss-mark circle { fill:#fff8e8; stroke:#30271e; stroke-width:3; }
  .miss-mark path { fill:none; stroke:#ce5449; stroke-width:5; stroke-linecap:round; }
  .north { pointer-events:none; position:absolute; right:.4rem; top:.4rem; padding:.25rem .4rem; background:#fff8e8d9; border-radius:1rem; font:bold .85rem system-ui; }
  .answer { text-align:center; padding:.8rem .25rem .3rem; }
  .chips { display:flex; justify-content:center; flex-wrap:wrap; gap:.55rem; }
  .chip { min-height:3rem; padding:.55rem 1rem; border:2px solid #30271e; border-radius:999px; background:#fffdf5; font-size:clamp(1rem,3vw,1.3rem); box-shadow:2px 3px #30271e20; }
  .chip.done { background:#63ae80; }
  .answer p { min-height:1.6rem; margin:.65rem 0 0; font-size:1.05rem; }
  .inline { border:0; background:none; color:#8e452e; text-decoration:underline; font:inherit; cursor:pointer; }
  footer { margin-top:auto; padding-top:.8rem; display:flex; justify-content:space-between; gap:1rem; font: .8rem system-ui,sans-serif; color:#766b5c; }
  footer a { color:inherit; }
  .retry { margin:3rem auto; padding:1rem; }
  @media (max-width:520px) { .game { width:calc(100% - 1rem); padding-top:.4rem; } .map { border-width:4px; border-radius:1rem; } footer span { text-align:right; } }
</style>
