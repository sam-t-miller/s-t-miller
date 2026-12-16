import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQuizProgress } from './progress-storage';
import { progressKey, questionWeight } from './progress';
import { chooseQuizQuestions, worldCapitalQuestions } from './questions';
import { chooseHistoryQuestions, historyId } from './history/questions';
import { createCountryQuiz, finderId, regions } from './country-regions';
import { sample } from './sample';

const mastered = [true, true, true, true, true];

describe('quiz attempts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('retains only the latest five per question across rounds and tabs', () => {
    const storage = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    const quiz = createQuizProgress();
    quiz.record('a', false);
    createQuizProgress().record('b', true);
    for (let i = 0; i < 4; i++) quiz.record('a', true);
    expect(questionWeight(quiz.read(), 'a')).toBe(2);
    quiz.record('a', true);
    expect(JSON.parse(storage.get(progressKey))).toEqual({ a: mastered, b: [true] });
    expect(questionWeight(createQuizProgress().read(), 'a')).toBe(0);
  });

  it.each(['{', 'null', '[]', '{"a":[1]}', '{"a":[true,true,true,true,true,true]}'])(
    'preserves invalid saved data and keeps playing in memory for %s', raw => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const setItem = vi.fn();
      vi.stubGlobal('localStorage', { getItem: () => raw, setItem });
      const quiz = createQuizProgress();
      quiz.record('a', false);
      expect(quiz.read()).toEqual({ a: [false] });
      expect(setItem).not.toHaveBeenCalled();
    },
  );

  it('keeps old and new results in memory if saving fails', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('localStorage', {
      getItem: () => '{"a":[true]}',
      setItem: () => { throw new Error('full'); },
    });
    const quiz = createQuizProgress();
    quiz.record('a', false);
    quiz.record('a', true);
    expect(quiz.read().a).toEqual([true, false, true]);
  });
});

describe('adaptive selection', () => {
  it('adds a chance for each miss, retains unseen and partial streaks, and never repeats a draw', () => {
    const attempts = { partial: mastered.slice(1), once: [false], twice: [false, true, false], mastered };
    const ids = ['new', 'partial', 'once', 'twice', 'mastered'];
    const weight = (id: string) => questionWeight(attempts, id);
    const draws = Array.from({ length: 7 }, (_, i) => sample(ids, 1, () => (i + 0.5) / 7, weight)[0]);
    expect(draws).toEqual(['new', 'partial', 'once', 'once', 'twice', 'twice', 'twice']);
    expect(sample(ids, 10, () => 0.999, weight)).toEqual(['twice', 'once', 'partial', 'new']);
  });

  it('shares progress across category, geography and random draws and allows short rounds', () => {
    const attempts = Object.fromEntries(worldCapitalQuestions.slice(1).map(q => [q.id, mastered]));
    const first = worldCapitalQuestions[0];
    expect(chooseQuizQuestions(10, Math.random, 'world-capitals', attempts)).toEqual([first]);
    attempts[first.id] = mastered;
    expect(chooseQuizQuestions(10, Math.random, 'world-capitals', attempts)).toEqual([]);
    for (const mode of ['random', 'geography']) {
      const mixed = chooseQuizQuestions(10, () => 0, mode, attempts);
      expect(mixed).toHaveLength(10);
      expect(mixed.some(q => q.category.id === 'world-capitals')).toBe(false);
    }
  });

  it('tracks years independently of their rotating clues', () => {
    const attempts = { [historyId(1800)]: mastered, [historyId(1801)]: [false, false] };
    expect(chooseHistoryQuestions(() => 0, attempts)[0].year).toBe(1801);
    expect(chooseHistoryQuestions(() => 0.01, attempts)[0].year).toBe(1801);
  });

  it('skips mastered targets and empty regions and uses each country only once', () => {
    const attempts = Object.fromEntries(regions.flatMap(r => r.codes.map(code => [finderId(code), mastered])));
    expect(createCountryQuiz(Math.random, attempts)).toEqual([]);
    delete attempts[finderId('DK')]; // Scandinavia and Nordic countries
    const quiz = createCountryQuiz(() => 0.999, attempts);
    expect(quiz.map(q => q.targets)).toEqual([['DK']]);
  });
});
