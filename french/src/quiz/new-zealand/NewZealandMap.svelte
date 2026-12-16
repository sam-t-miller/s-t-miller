<script lang="ts">
  import { coastline, lakeOutlines, locate } from './map';

  let { location }: { location: [number, number] } = $props();
  const point = $derived(locate(location));
</script>

<div class="map">
  <svg
    viewBox={point.frame.join(' ')}
    role="img"
    aria-label="Map of New Zealand with a red dot marking the location"
  >
    <path d={coastline} fill="#c2d6ad" stroke="#587b66" stroke-linejoin="round" stroke-width="1.5" />
    <path d={lakeOutlines} fill="#94cbd8" stroke="#6398a5" />
    <g transform={`translate(${point.x} ${point.y})`}>
      <circle r="16" fill="none" stroke="#a4271d" stroke-width="2" />
      <circle r="7" fill="#c52d21" stroke="#fffefa" stroke-width="3" />
    </g>
  </svg>
  <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>
</div>

<style>
  .map {
    position: relative;
    overflow: hidden;
    aspect-ratio: 3 / 2;
    background: #dcebf0;
  }
  svg { display: block; width: 100%; height: 100%; overflow: visible; }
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
