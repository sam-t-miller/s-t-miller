import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import { land, lakes } from './map.json';

// Map units are kilometres. Project the marker and outlines together.
export function nzProjection() {
  return geoAzimuthalEqualArea().rotate([-173, 41]).scale(6371).translate([0, 0]);
}

const project = nzProjection();
const path = geoPath(project);
export const coastline = path({ type: 'MultiPolygon', coordinates: land.map(ring => [ring]) });
export const lakeOutlines = path({ type: 'MultiPolygon', coordinates: lakes.map(ring => [ring]) });

// Overlapping frames keep at least a third of the target island in view,
// including for places at the tips of the islands and around Cook Strait.
export function locate(location: [number, number]) {
  const [x, y] = project(location)!;
  let frame: [number, number, number, number];
  if (y < -320) frame = [-75, -735, 560, 475];
  else if (y < -45 || x > 115) frame = [-45, -380, 585, 510];
  else if (y < 325) frame = [-325, -95, 540, 465];
  else frame = [-530, 230, 570, 475];
  return { x, y, frame };
}
