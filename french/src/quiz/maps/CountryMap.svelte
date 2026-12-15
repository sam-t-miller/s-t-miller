<script lang="ts">
  import { drawCountryMap, loadCountryAtlas, mapHeight, mapWidth } from './country-map';

  let { code }: { code: string } = $props();
  let atlasRequest = $state(loadCountryAtlas());
</script>

<div class="map">
  {#await atlasRequest}
    <p role="status">Loading map…</p>
  {:then atlas}
    <div class="map-image" role="img" aria-label="Unlabeled regional map with one country highlighted in green">
      <canvas
        width={mapWidth * 2}
        height={mapHeight * 2}
        {@attach (canvas) => drawCountryMap(canvas, atlas, code)}
      ></canvas>
    </div>
  {:catch}
    <div>
      <p role="status">The map couldn’t load.</p>
      <button type="button" onclick={() => atlasRequest = loadCountryAtlas()}>Retry map</button>
    </div>
  {/await}
</div>

<style>
  .map {
    display: grid;
    place-items: center;
    aspect-ratio: 12 / 7;
    background: #dcebf0;
    text-align: center;
  }
  .map-image { width: 100%; }
  canvas { display: block; width: 100%; height: auto; }
  @media (max-width: 40rem), (pointer: coarse) {
    .map {
      aspect-ratio: auto;
      height: 100%;
      grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    }
    .map-image, canvas { height: 100%; }
    canvas { object-fit: contain; }
  }
  button {
    padding: .5rem .85rem;
    border: 1px solid #185445;
    border-radius: .5rem;
    background: #fffefa;
    color: #185445;
    font: inherit;
    cursor: pointer;
  }
</style>
