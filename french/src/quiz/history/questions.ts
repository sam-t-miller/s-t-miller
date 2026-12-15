import { sample } from '../sample';
import { headlines } from './headlines';

const years = Object.keys(headlines).map(Number);

export function chooseHistoryQuestions(random = Math.random) {
  return sample(years, 10, random).map(year => ({
    year,
    clues: sample(headlines[year], 3, random),
  }));
}
