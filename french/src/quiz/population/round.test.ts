import { expect, test } from 'vitest';
import { countryCodes } from '../flags';
import { populations } from './populations';
import { createRound, placeCountry, scoreRound } from './round';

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
  expect(round.every(country => country.rank === null)).toBe(true);
  const sorted = [...round].sort((a, b) => populations[b.code] - populations[a.code]);
  expect(sorted.map(country => country.correctRank)).toEqual([1, 2, 3, 4, 5]);
  expect(scoreRound(round)).toBeNull();
});

test('countries can move, displace a country to the tray and swap ranks', () => {
  let round = createRound();
  const [a, b] = round;
  round = placeCountry(round, a.code, 1);
  round = placeCountry(round, b.code, 1);
  expect(round[0].rank).toBeNull();
  round = placeCountry(round, a.code, 3);
  round = placeCountry(round, a.code, 2);
  round = placeCountry(round, b.code, 2);
  expect(round.map(country => country.rank)).toEqual([1, 2, null, null, null]);
  expect(scoreRound(round)).toBeNull();
  expect(placeCountry(round, a.code, 6)).toBe(round);
  expect(placeCountry(round, 'unknown', 3)).toBe(round);
});

test.each([
  { ranks: [1, 2, 3, 4, 5], score: 5 },
  { ranks: [2, 1, 3, 4, 5], score: 3 },
  { ranks: [2, 3, 4, 5, 1], score: 0 },
])('a full ranking scores $score points and can still be rearranged', ({ ranks, score }) => {
  let round = createRound();
  for (const country of round) {
    expect(scoreRound(round)).toBeNull();
    round = placeCountry(round, country.code, ranks[country.correctRank - 1]);
  }
  expect(scoreRound(round)).toBe(score);
  const [first, second] = round;
  const swapped = placeCountry(round, first.code, second.rank!);
  expect(swapped[0].rank).toBe(second.rank);
  expect(swapped[1].rank).toBe(first.rank);
});
