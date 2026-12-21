import { questionWeight, type Attempts } from '../progress';
import { sample } from '../sample';
import { headlines } from './headlines';

export const historyYears = Object.keys(headlines).map(Number);
export const initialHistoryYear = historyYears[Math.floor(historyYears.length / 2)];

export const historyId = (year: number) => `history-${year}`;

export type HistoryQuestion = ReturnType<typeof chooseHistoryQuestions>[number];

export function chooseHistoryQuestions(random = Math.random, attempts: Attempts = {}, recent?: ReadonlySet<string>) {
  const years = sample(historyYears, 10, random, year => questionWeight(attempts, historyId(year)),
    year => recent?.has(historyId(year)) ?? false);
  return years.map(year => ({
    year,
    clues: sample(headlines[year], 3, random),
  }));
}
