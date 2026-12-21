import { geoAzimuthalEquidistant, geoPath } from 'd3-geo';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { countryNames, type Region } from '../country-regions';

export const mapWidth = 760;
export const mapHeight = 560;
const minTapSize = 44; // CSS pixels

export function tapPadding(area: number, scale: number) {
  // Approximate the width of the largest land mass, then pad both sides
  // to give small countries a finger-sized target at the current zoom.
  return Math.max(0, (minTapSize / scale - Math.sqrt(area)) / 2);
}

export function drawRegion(atlas: FeatureCollection<Polygon | MultiPolygon>, region: Region) {
  const countries = atlas.features.filter(item => region.codes.includes(String(item.id)));
  const [longitude, latitude] = region.center;
  const projection = geoAzimuthalEquidistant()
    .rotate([-longitude, -latitude])
    .clipAngle(region.radius)
    .fitExtent([[36, 36], [mapWidth - 36, mapHeight - 36]], { type: 'FeatureCollection', features: countries });
  // Use the radius only to frame the view. Large countries such as Russia
  // should continue to the edge of the map without an artificial border.
  projection.clipAngle(90).clipExtent([[-4, -4], [mapWidth + 4, mapHeight + 4]]);
  const path = geoPath(projection);

  const land: string[] = [];
  const choices = [];
  for (const { id, geometry } of atlas.features) {
    const d = path(geometry);
    if (!d) continue;
    const code = String(id);
    const inRegion = region.codes.includes(code);
    // Keep territories and tiny fragments at the frame edge as land.
    // Other visible neighbors are playable distractors.
    if (!countryNames[code] || (!inRegion && path.area(geometry) < 1400)) {
      land.push(d);
      continue;
    }
    // Use the largest visible island for sizing and keyboard feedback.
    const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const { polygon, area } = parts.map(coordinates => {
      const polygon: Polygon = { type: 'Polygon', coordinates };
      return { polygon, area: path.area(polygon) };
    }).reduce((a, b) => a.area >= b.area ? a : b);
    const [[minX, minY], [maxX, maxY]] = path.bounds(geometry);
    choices.push({
      code,
      d,
      area,
      center: path.centroid(polygon),
      answerCircle: {
        center: [(minX + maxX) / 2, (minY + maxY) / 2] as [number, number],
        radius: Math.hypot(maxX - minX, maxY - minY) / 2 + 6,
      },
    });
  }
  choices.sort((a, b) => b.area - a.area);
  return { choices, land: land.join('') };
}
