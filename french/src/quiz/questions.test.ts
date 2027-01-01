import { describe, expect, it } from 'vitest';
import { allQuizQuestions, chooseQuizQuestions, periodicTableQuestions, worldCapitalQuestions, worldCountryQuestions, worldFlagQuestions } from './questions';
import { gradeTypedAnswer } from './grade';
import countryAtlas from './maps/world-countries.json';
import { elementDirections, periodicElements } from './periodic-table/elements';
import { elementSummaries } from './periodic-table/element-summaries';

describe('world capital quiz questions', () => {
  it('includes the full bundled reference set in the quiz question format', () => {
    expect(worldCapitalQuestions.length).toBeGreaterThanOrEqual(195);
    expect(new Set(worldCapitalQuestions.map(question => question.id)).size).toBe(worldCapitalQuestions.length);
    expect(worldCapitalQuestions.every(question =>
      question.category.id === 'world-capitals' &&
      question.clues[0].text.startsWith('What is the capital of ') &&
      question.answer.kind === 'typed' && question.answer.accepted[0].length > 0,
    )).toBe(true);
  });

  it('selects ten unique random questions by default', () => {
    const selected = chooseQuizQuestions();
    expect(selected).toHaveLength(10);
    expect(new Set(selected.map(question => question.id)).size).toBe(10);
  });

  it('accepts a requested count and caps it at the available question count', () => {
    expect(chooseQuizQuestions(3)).toHaveLength(3);
    expect(chooseQuizQuestions(500)).toHaveLength(worldCapitalQuestions.length);
  });
});

describe('guess the country questions', () => {
  it('pairs each country in the quiz with a distinct map in the bundled atlas', () => {
    const questions = chooseQuizQuestions(500, Math.random, 'world-countries');
    const mapCodes = new Set(countryAtlas.objects.countries.geometries.map(geometry => geometry.id));
    expect(questions).toHaveLength(worldFlagQuestions.length);
    expect(new Set(questions.map(question => question.mapCode)).size).toBe(questions.length);
    for (const question of questions) {
      expect(mapCodes.has(question.mapCode!)).toBe(true);
      expect(question.clues[0].text).toBe('Which country is highlighted?');
      expect(question.flagCode).toBeUndefined();
    }
    expect(chooseQuizQuestions(allQuizQuestions.length, Math.random, 'random')).toEqual(expect.arrayContaining(questions));
  });

  it('accepts common aliases and grades against the highlighted country', () => {
    const answer = worldCountryQuestions.find(question => question.mapCode === 'CI')!.answer;
    expect(gradeTypedAnswer(answer, "  cote d'ivoire ")).toBe(true);
    expect(gradeTypedAnswer(answer, 'Ivory Coast')).toBe(true);
    expect(gradeTypedAnswer(answer, 'Ghana')).toBe(false);
  });
});

describe('periodic table questions', () => {
  it('provides a 50–100 word summary for every element', () => {
    expect(Object.keys(elementSummaries).sort()).toEqual(periodicElements.map(({ symbol }) => symbol).sort());
    for (const [symbol, summary] of Object.entries(elementSummaries)) {
      const wordCount = summary.trim().split(/\s+/).length;
      expect(wordCount, symbol).toBeGreaterThanOrEqual(50);
      expect(wordCount, symbol).toBeLessThanOrEqual(100);
    }
  });

  it('gives each element a distinct cell and one question per direction', () => {
    expect(periodicElements).toHaveLength(118);
    expect(new Set(periodicElements.map(element => element.symbol)).size).toBe(118);
    expect(new Set(periodicElements.map(element => `${element.row}:${element.column}`)).size).toBe(118);
    expect(new Set(periodicTableQuestions.map(question => question.id)).size).toBe(236);
    expect(periodicElements[25]).toMatchObject({ symbol: 'Fe', row: 4, column: 8 });
    expect(periodicElements[56]).toMatchObject({ symbol: 'La', row: 9, column: 3 });
    expect(periodicElements[91]).toMatchObject({ symbol: 'U', row: 10, column: 6 });
    for (const { id } of elementDirections) {
      const draw = chooseQuizQuestions(200, () => 0, 'periodic-table', {}, id);
      expect(draw).toHaveLength(118);
      expect(draw.every(question => question.elementRecall?.direction === id)).toBe(true);
    }
  });

  it('accepts localised names and case-insensitive element symbols', () => {
    const name = periodicTableQuestions.find(question => question.id === 'element-13-symbol-to-name')!;
    const symbol = periodicTableQuestions.find(question => question.id === 'element-13-name-to-symbol')!;
    expect(gradeTypedAnswer(name.answer, '  ALUMINUM  ')).toBe(true);
    expect(gradeTypedAnswer(symbol.answer, ' Al ')).toBe(true);
    expect(gradeTypedAnswer(symbol.answer, 'AL')).toBe(true);
    expect(gradeTypedAnswer(symbol.answer, 'al')).toBe(true);
    expect(gradeTypedAnswer(symbol.answer, 'A l')).toBe(false);
    const flagged = new Set([symbol.id]);
    expect(chooseQuizQuestions(10, () => 0, 'periodic-table', {}, 'all', flagged)).toEqual([symbol]);
  });
});
