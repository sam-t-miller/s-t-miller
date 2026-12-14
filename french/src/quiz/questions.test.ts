import { describe, expect, it } from 'vitest';
import { chooseQuizQuestions, worldCapitalQuestions, worldCountryQuestions, worldFlagQuestions } from './questions';
import { gradeTypedAnswer } from './grade';
import countryAtlas from './maps/world-countries.json';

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
    expect(chooseQuizQuestions(1000, Math.random, 'random')).toEqual(expect.arrayContaining(questions));
  });

  it('accepts common aliases and grades against the highlighted country', () => {
    const answer = worldCountryQuestions.find(question => question.mapCode === 'CI')!.answer;
    expect(gradeTypedAnswer(answer, "  cote d'ivoire ")).toBe(true);
    expect(gradeTypedAnswer(answer, 'Ivory Coast')).toBe(true);
    expect(gradeTypedAnswer(answer, 'Ghana')).toBe(false);
  });
});
