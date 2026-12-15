import { describe, expect, it } from 'vitest';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { chooseTargets, createCountryQuiz, regions } from './country-regions';
import { countryCodes } from './flags';
import { drawRegion, mapHeight, mapWidth, markerRadius } from './maps/region-map';
import topology from './maps/world-countries.json';

const world = topology as unknown as Topology<{ countries: GeometryCollection }>;
const atlas = feature(world, world.objects.countries) as FeatureCollection<Polygon | MultiPolygon>;

describe('country finder regions', () => {
  it('draws ten different regions and chooses targets from each one', () => {
    for (const value of [0, 0.5, 0.999]) {
      const quiz = createCountryQuiz(() => value);
      expect(quiz).toHaveLength(10);
      expect(new Set(quiz.map(question => question.region.name)).size).toBe(10);
      for (const { region, targets } of quiz) {
        expect(region.codes).toEqual(expect.arrayContaining(targets));
      }
    }
    expect(createCountryQuiz(() => 0)[0].region).not.toBe(createCountryQuiz(() => 0.999)[0].region);
  });

  it('covers the complete quiz reference set', () => {
    expect(new Set(regions.flatMap(region => region.codes))).toEqual(new Set(Object.values(countryCodes)));
  });

  it.each(regions)('$name keeps each prompt country visible and markers separate', region => {
    const { codes } = region;
    expect(codes.length).toBeGreaterThanOrEqual(2);
    expect(codes.length).toBeLessThanOrEqual(10);
    const { choices } = drawRegion(atlas, region);
    const shapes = choices.filter(shape => codes.includes(shape.code));
    expect(shapes.map(shape => shape.code).sort()).toEqual([...codes].sort());
    for (const { area, center: [x, y], d } of shapes) {
      expect(d).toBeTruthy();
      expect(area).toBeGreaterThan(0);
      expect(x).toBeGreaterThan(markerRadius);
      expect(x).toBeLessThan(mapWidth - markerRadius);
      expect(y).toBeGreaterThan(markerRadius);
      expect(y).toBeLessThan(mapHeight - markerRadius);
    }
    const markers = shapes.filter(shape => shape.marker);
    for (const [index, { center: [x, y] }] of markers.entries()) {
      for (const { center: [otherX, otherY] } of markers.slice(index + 1)) {
        expect(Math.hypot(x - otherX, y - otherY)).toBeGreaterThan(2 * markerRadius);
      }
    }
  });

  it.each(regions)('$name offers one to four distinct targets', region => {
    const { codes } = region;
    expect(chooseTargets(region, () => 0)).toEqual([codes[0]]);
    const targets = chooseTargets(region, () => 0.999);
    expect(targets).toHaveLength(Math.min(4, codes.length));
    expect(new Set(targets).size).toBe(targets.length);
    for (const code of targets) expect(codes).toContain(code);
  });
});
