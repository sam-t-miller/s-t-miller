<script lang="ts">
  import { geoEquirectangular, geoPath } from 'd3-geo';
  import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
  import { onDestroy } from 'svelte';
  import HomeLink from '../shared/HomeLink.svelte';
  import { loadCountryAtlas } from './maps/country-map';

  const names: Record<string, string> = { AU: 'Australia', NZ: 'New Zealand' };
  const colors = ['#f2cf79', '#c6a7d4'];
  let atlasPromise = $state(loadCountryAtlas());
  let round = $state(0);
  let targets = $state<string[]>([]);
  let found = $state<string[]>([]);
  let misses = $state<{ x: number; y: number }[]>([]);
  let attempts = $state(0);
  let lastGuess = $state<string | null>(null);
  let finished = $state(false);
  let gameComplete = $state(false);
  let roundsWon = $state(0);
  let messageTimer: ReturnType<typeof setTimeout> | undefined;

  function startRound(retry = false) {
    const pool = ['AU', 'NZ'];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    targets = pool.slice(0, Math.random() < 0.5 ? 1 : 2);
    found = [];
    misses = [];
    attempts = 0;
    lastGuess = null;
    finished = false;
    gameComplete = false;
    if (!retry) round++;
  }
  startRound();

  function continueGame() {
    if (round >= 10) {
      gameComplete = true;
      return;
    }
    startRound();
  }

  function guess(code: string | null, x = 450, y = 260) {
    if (finished || attempts >= targets.length) return;
    attempts++;
    const nextTarget = targets[found.length];
    if (code === nextTarget) {
      found = [...found, code];
      lastGuess = code;
      if (found.length === targets.length) {
        finished = true;
        roundsWon++;
      }
    } else {
      misses = [...misses, { x, y }];
      lastGuess = code;
    }
    if (attempts >= targets.length && found.length < targets.length) finished = true;
    if (messageTimer) clearTimeout(messageTimer);
    messageTimer = setTimeout(() => lastGuess = null, 1300);
  }

  function handleMapTap(event: MouseEvent) {
    const svg = (event.currentTarget as SVGElement).ownerSVGElement!;
    const bounds = svg.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 900 / bounds.width;
    const y = (event.clientY - bounds.top) * 520 / bounds.height;
    const code = (event.target as Element).closest<SVGPathElement>('[data-country]')?.dataset.country ?? null;
    guess(code, x, y);
  }

  function handleKeyboardTap(event: KeyboardEvent) {
    if (event.key !== ' ') return;
    event.preventDefault();
    const code = (event.currentTarget as SVGElement).dataset.country ?? null;
    guess(code);
  }

  function pathFor(atlas: FeatureCollection<Polygon | MultiPolygon>, code: string) {
    const projection = geoEquirectangular().center([145, -28]).scale(500).translate([450, 260]);
    const path = geoPath(projection);
    const feature = atlas.features.find(item => item.id === code) as Feature;
    return path(feature) ?? '';
  }
  onDestroy(() => messageTimer && clearTimeout(messageTimer));
</script>

<svelte:head>
  <title>Find the Countries · Quizzes</title>
  <meta name="theme-color" content="#fbf7ee" />
</svelte:head>

<main class="game">
  <header>
    <HomeLink />
    <div class="score" aria-label="Round {round} of 10">{round}<small> / 10</small></div>
  </header>
  <section class="intro">
    <p class="eyebrow">Oceania · round {Math.min(round, 10)}</p>
    <h1>{gameComplete ? 'All done!' : 'Find the countries'}</h1>
    <p class="prompt">{#if gameComplete}You found the countries in {roundsWon} of 10 rounds.{:else if finished && found.length === targets.length}Lovely work! You found them all.{:else if finished}Out of taps. Try this round again.{:else}Find these countries in order, with {targets.length} {targets.length === 1 ? 'tap' : 'taps'}.{/if}</p>
  </section>
  {#await atlasPromise}
    <div class="map loading" role="status">Unfolding the map…</div>
  {:then atlas}
    <div class="map">
      <svg viewBox="0 0 900 520">
        <defs>
          <pattern id="sea-lines" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M0 30 Q8 27 16 30 T32 30" fill="none" stroke="#ffffff" stroke-opacity=".24" stroke-width="2" />
          </pattern>
        </defs>
        <rect width="900" height="520" fill="#84b8d0" role="button" tabindex="0" aria-label="Ocean, an incorrect answer" onclick={handleMapTap} onkeydown={handleKeyboardTap} />
        <rect width="900" height="520" fill="url(#sea-lines)" pointer-events="none" />
        {#each ['AU', 'NZ'] as code, i (code)}
          <path d={pathFor(atlas, code)} class:found={found.includes(code)} fill={found.includes(code) ? '#63ae80' : colors[i]} data-country={code} role="button" tabindex="0" aria-label="{names[code]}{found.includes(code) ? ', found' : ''}" onclick={handleMapTap} onkeydown={handleKeyboardTap} />
        {/each}
        {#each ['AU', 'NZ'] as code (code)}
          <path d={pathFor(atlas, code)} class="touch-area" data-country={code} aria-hidden="true" onclick={handleMapTap} />
        {/each}
        {#each misses as miss, i (i)}
          <g class="miss-mark" transform="translate({miss.x} {miss.y})" aria-label="Wrong tap"><circle r="17" /><path d="M-8 -8 L8 8 M8 -8 L-8 8" /></g>
        {/each}
        {#if lastGuess}
          <g class="toast"><rect x="300" y="24" width="300" height="52" rx="20" /><text x="450" y="58">{targets.includes(lastGuess) ? `That's ${names[lastGuess]}!` : 'Try another spot'}</text></g>
        {/if}
      </svg>
      <span class="north" aria-hidden="true">N ↑</span>
    </div>
  {:catch}
    <button class="retry" onclick={() => atlasPromise = loadCountryAtlas()}>Map didn’t load. Try again</button>
  {/await}

  {#if !gameComplete}<section class="answer" aria-label="Countries to find">
    <div class="chips">
      {#each targets as code (code)}
        <span class:done={found.includes(code)} class="chip">{#if found.includes(code)}✓{:else}○{/if} {names[code]}</span>
      {/each}
    </div>
    <p aria-live="polite">{#if finished && found.length === targets.length}{#if round < 10}Round complete · <button class="inline" onclick={continueGame}>Next round →</button>{:else}All rounds complete{/if}{:else if finished}No taps left · <button class="inline" onclick={() => startRound(true)}>Try this round again ↻</button>{:else}{targets.length - attempts} {targets.length - attempts === 1 ? 'tap' : 'taps'} left{/if}</p>
  </section>{:else}<section class="answer" aria-live="polite"><p>Score · {roundsWon} / 10 rounds found</p><button class="inline" onclick={() => { round = 0; roundsWon = 0; startRound(); }}>Play again ↻</button></section>{/if}
  <footer><a href="/quiz/">Back to quizzes</a><span>Take your time · the map is made for tapping</span></footer>
</main>

<style>
  :global(*) { box-sizing: border-box; }
  :global(body) { margin: 0; min-height: 100vh; color: #30271e; background: #fbf7ee; background-image: radial-gradient(#9a82641c .7px, transparent .7px); background-size: 5px 5px; font-family: Georgia, 'Times New Roman', serif; }
  .game { width: min(100% - 1.5rem, 62rem); min-height: 100svh; margin: auto; padding: 1rem 0 1.5rem; display: flex; flex-direction: column; }
  header { display:flex; justify-content:space-between; align-items:center; min-height:3.5rem; }
  :global(header .home-link) { color:inherit; }
  .score { border:2px solid #30271e; border-radius:50%; width:3.2rem; height:3.2rem; display:grid; place-items:center; font-size:1.05rem; box-shadow:3px 4px #30271e2b; }
  .score small { font-size:.63rem; }
  .intro { text-align:center; padding:.5rem 0 .8rem; }
  .eyebrow { margin:0 0 .3rem; color:#8b6243; text-transform:uppercase; letter-spacing:.16em; font:700 .73rem system-ui,sans-serif; }
  h1 { margin:0; font-size:clamp(2rem,7vw,3.3rem); letter-spacing:-.04em; }
  .prompt { margin:.45rem 0 0; font-size:clamp(1rem,3vw,1.25rem); }
  .map { position:relative; width:100%; border:5px solid #30271e; border-radius:1.35rem; overflow:hidden; background:#84b8d0; box-shadow:5px 7px #30271e35; touch-action:manipulation; }
  svg { display:block; width:100%; height:auto; }
  svg path { stroke:#30271e; stroke-width:4; stroke-linejoin:round; cursor:pointer; transition:fill .15s,filter .15s; }
  svg path:hover, svg path:focus { filter:brightness(1.06); stroke-width:7; outline:none; }
  svg path.found { fill:#63ae80; }
  svg path.touch-area { fill:none; stroke:transparent; stroke-width:44px; vector-effect:non-scaling-stroke; pointer-events:stroke; }
  .toast rect { fill:#fff8e8; stroke:#30271e; stroke-width:3; }
  .toast { pointer-events:none; }
  .toast text { text-anchor:middle; font:bold 23px Georgia,serif; fill:#30271e; }
  .miss-mark { pointer-events:none; }
  .miss-mark circle { fill:#fff8e8; stroke:#30271e; stroke-width:3; }
  .miss-mark path { fill:none; stroke:#ce5449; stroke-width:5; stroke-linecap:round; }
  .north { position:absolute; right:.8rem; top:.7rem; padding:.3rem .55rem; background:#fff8e8d9; border-radius:1rem; font:bold .85rem system-ui; }
  .answer { text-align:center; padding:.8rem .25rem .3rem; }
  .chips { display:flex; justify-content:center; flex-wrap:wrap; gap:.55rem; }
  .chip { min-height:3rem; padding:.55rem 1rem; border:2px solid #30271e; border-radius:999px; background:#fffdf5; font-size:clamp(1rem,3vw,1.3rem); box-shadow:2px 3px #30271e20; }
  .chip.done { background:#63ae80; }
  .answer p { min-height:1.6rem; margin:.65rem 0 0; font-size:1.05rem; }
  .inline { border:0; background:none; color:#8e452e; text-decoration:underline; font:inherit; cursor:pointer; }
  footer { margin-top:auto; padding-top:.8rem; display:flex; justify-content:space-between; gap:1rem; font: .8rem system-ui,sans-serif; color:#766b5c; }
  footer a { color:inherit; }
  .retry { margin:3rem auto; padding:1rem; }
  @media (max-width:520px) { .game { width:min(100% - 1rem,62rem); padding-top:.4rem; } .map { border-width:4px; border-radius:1rem; } footer span { text-align:right; } }
</style>
