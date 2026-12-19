import { geoArea, geoAzimuthalEquidistant, geoCentroid, geoDistance, geoPath } from 'd3-geo';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import atlasUrl from './world-countries.json?url';

type CountryAtlas = FeatureCollection<Polygon | MultiPolygon>;

export const mapWidth = 576;
export const mapHeight = 336;

let atlasRequest: Promise<CountryAtlas> | undefined;

export function loadCountryAtlas(): Promise<CountryAtlas> {
  atlasRequest ??= fetch(atlasUrl).then(async response => {
    if (!response.ok) throw new Error(`Map request failed (${response.status})`);
    const topology: Topology<{ countries: GeometryCollection }> = await response.json();
    return feature(topology, topology.objects.countries) as CountryAtlas;
  }).catch(error => {
    atlasRequest = undefined;
    throw error;
  });
  return atlasRequest;
}

export function drawCountryMap(canvas: HTMLCanvasElement, atlas: CountryAtlas, code: string): void {
  const context = canvas.getContext('2d');
  const country = atlas.features.find(item => item.id === code);
  if (!context || !country) return;

  const coordinates = country.geometry.type === 'Polygon'
    ? [country.geometry.coordinates]
    : country.geometry.coordinates;
  const parts = coordinates.map(rings => {
    const polygon: Polygon = { type: 'Polygon', coordinates: rings };
    return { polygon, area: geoArea(polygon), center: geoCentroid(polygon) };
  }).sort((a, b) => b.area - a.area);
  const [main, ...islands] = parts;
  const [longitude, latitude] = main.center;
  const projection = geoAzimuthalEquidistant().rotate([-longitude, -latitude]).clipAngle(90);

  // Fit nearby islands with the mainland and keep distant territories out of the crop.
  const [[left, top], [right, bottom]] = geoPath(projection.scale(1)).bounds(main.polygon);
  const radius = Math.max(.2, right - left, bottom - top);
  // Give small countries more geographic context; larger countries can use more of the canvas.
  const focusFraction = Math.max(.18, Math.min(.6, radius * 1.2));
  const insetX = mapWidth * (1 - focusFraction) / 2;
  const insetY = mapHeight * (1 - focusFraction) / 2;
  const nearby = islands.filter(part => part.area > main.area * .02 && geoDistance(main.center, part.center) < radius);
  const focus: MultiPolygon = {
    type: 'MultiPolygon',
    coordinates: [main.polygon.coordinates, ...nearby.map(part => part.polygon.coordinates)],
  };
  projection.fitExtent([[insetX, insetY], [mapWidth - insetX, mapHeight - insetY]], focus);
  projection.clipExtent([[0, 0], [mapWidth, mapHeight]]);
  // Keep borders and coastlines in view when the target is a microstate or a small island.
  if (projection.scale() > 7000) projection.scale(7000).translate([mapWidth / 2, mapHeight / 2]);

  context.setTransform(canvas.width / mapWidth, 0, 0, canvas.height / mapHeight, 0, 0);
  context.fillStyle = '#dcebf0';
  context.fillRect(0, 0, mapWidth, mapHeight);

  const path = geoPath(projection, context);
  context.lineJoin = 'round';
  context.lineWidth = 1;
  context.beginPath();
  path(atlas);
  context.fillStyle = '#efeee5';
  context.fill();
  context.strokeStyle = '#a1aaa0';
  context.stroke();

  context.beginPath();
  path(country);
  context.fillStyle = '#1b6853';
  context.strokeStyle = '#104d3c';
  context.fill();
  context.stroke();

  if (path.area(country) < 32) {
    const center = projection(main.center);
    if (center) {
      context.beginPath();
      context.arc(center[0], center[1], 5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#fffefa';
      context.stroke();
    }
  }
}
