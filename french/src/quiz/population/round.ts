import { sample } from '../sample';
import { populations } from './populations';

export interface Country {
  code: string;
  correctRank: number;
  rank: number | null;
  revealed: boolean;
}

export function createRound(random = Math.random): Country[] {
  const codes = sample(Object.keys(populations), 5, random);
  const order = [...codes].sort((a, b) => populations[b] - populations[a]);
  return codes.map(code => ({
    code, correctRank: order.indexOf(code) + 1, rank: null, revealed: false,
  }));
}

export function placeCountry(round: Country[], code: string, rank: number): Country[] {
  const source = round.find(country => country.code === code);
  if (!source || !Number.isInteger(rank) || rank < 1 || rank > round.length) return round;

  // The displaced country takes the source's place, even if that means
  // returning to the unranked list. Its population stays revealed.
  return round.map(country => {
    if (country === source) return { ...country, rank, revealed: true };
    if (country.rank === rank) return { ...country, rank: source.rank };
    return country;
  });
}
