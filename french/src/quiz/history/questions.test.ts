import { describe, expect, it } from 'vitest';
import { headlines } from './headlines';
import { chooseHistoryQuestions } from './questions';

describe('history quiz', () => {
  it('covers every year from 1800 to 2026 with distinct, non-spoiling clues', () => {
    const years = Array.from({ length: 227 }, (_, index) => 1800 + index);
    expect(Object.keys(headlines).map(Number)).toEqual(years);
    const all = Object.values(headlines).flat();
    expect(new Set(all.map(clue => clue.title)).size).toEqual(all.length);
    for (const year of years) {
      const clues = headlines[year];
      expect(clues.length).toBeGreaterThanOrEqual(5);
      expect(clues.length).toBeLessThanOrEqual(10);
      for (const { title, summary } of clues) {
        expect(title.trim()).not.toBe('');
        expect(title).not.toContain(String(year));
        expect(summary, title).toMatch(/^[A-Z][^.!?]+\.$/);
        expect(summary, title).not.toMatch(/\d|\b(eighteen|nineteen|twenty|two thousand)\b/i);
      }
    }
  });

  it('draws ten different years with three different headlines each', () => {
    const questions = chooseHistoryQuestions();
    expect(questions).toHaveLength(10);
    expect(new Set(questions.map(q => q.year)).size).toBe(10);
    for (const { year, clues } of questions) {
      expect(clues).toHaveLength(3);
      expect(new Set(clues.map(clue => clue.title)).size).toBe(3);
      expect(headlines[year]).toEqual(expect.arrayContaining(clues));
    }
  });

  it('can draw both ends of the range and vary the clues for a year', () => {
    const first = chooseHistoryQuestions(() => 0);
    expect(first[0]).toEqual({ year: 1800, clues: headlines[1800].slice(0, 3) });
    let draw = 0;
    const other = chooseHistoryQuestions(() => draw++ === 0 ? 0 : 0.9999);
    expect(other[0].year).toBe(first[0].year);
    expect(other[0].clues).not.toEqual(first[0].clues);
    const last = chooseHistoryQuestions(() => 0.9999);
    expect(last[0].year).toBe(2026);
  });
});
