import { sample } from '../sample';
import { populations } from './populations';

export const populationHistoryMode = 'population';

export interface Country {
  code: string;
  correctRank: number;
  rank: number | null;
}

export function createRound(random = Math.random, recent?: ReadonlySet<string>): Country[] {
  const codes = sample(Object.keys(populations), 5, random, undefined, code => recent?.has(code) ?? false);
  const order = [...codes].sort((a, b) => populations[b] - populations[a]);
  return codes.map(code => ({
    code, correctRank: order.indexOf(code) + 1, rank: null,
  }));
}

export function scoreRound(round: Country[]): number | null {
  if (round.some(country => country.rank === null)) return null;
  return round.filter(country => country.rank === country.correctRank).length;
}

export function placeCountry(round: Country[], code: string, rank: number): Country[] {
  const source = round.find(country => country.code === code);
  if (!source || !Number.isInteger(rank) || rank < 1 || rank > round.length) return round;

  // The displaced country takes the source's place, even if that means
  // returning to the unranked list.
  return round.map(country => {
    if (country === source) return { ...country, rank };
    if (country.rank === rank) return { ...country, rank: source.rank };
    return country;
  });
}
