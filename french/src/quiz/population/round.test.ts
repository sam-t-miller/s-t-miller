import { expect, test } from 'vitest';
import { countryCodes } from '../flags';
import { populations } from './populations';
import { createRound, placeCountry } from './round';

test('the population pool has known country codes and no ambiguous ranks', () => {
  const codes = new Set(Object.values(countryCodes));
  const values = Object.values(populations);
  expect(Object.keys(populations).every(code => codes.has(code))).toBe(true);
  expect(values.every(value => Number.isSafeInteger(value) && value > 0)).toBe(true);
  expect(new Set(values).size).toBe(values.length);
});

test('five distinct countries start hidden and are graded against the whole round', () => {
  const round = createRound(() => 0);
  expect(new Set(round.map(country => country.code)).size).toBe(5);
  expect(round.every(country => country.rank === null && !country.revealed)).toBe(true);
  const sorted = [...round].sort((a, b) => populations[b.code] - populations[a.code]);
  expect(sorted.map(country => country.correctRank)).toEqual([1, 2, 3, 4, 5]);
  const placed = placeCountry(round, sorted[4].code, 5);
  expect(placed.filter(country => country.revealed)).toEqual([{ ...sorted[4], rank: 5, revealed: true }]);
});

test('countries can move, displace a country to the tray and swap ranks without hiding answers', () => {
  let round = createRound();
  const [a, b] = round;
  round = placeCountry(round, a.code, 1);
  round = placeCountry(round, b.code, 1);
  expect(round[0]).toMatchObject({ rank: null, revealed: true });
  round = placeCountry(round, a.code, 3);
  round = placeCountry(round, a.code, 2);
  round = placeCountry(round, b.code, 2);
  expect(round.map(country => country.rank)).toEqual([1, 2, null, null, null]);
  expect(round.map(country => country.revealed)).toEqual([true, true, false, false, false]);
  expect(placeCountry(round, a.code, 6)).toBe(round);
  expect(placeCountry(round, 'unknown', 3)).toBe(round);
});
