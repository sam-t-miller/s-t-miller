import { expect, test } from 'vitest';
import { chooseRandomQuizQuestions } from './random-questions';

test.each([undefined, 'geography'])('one population ranking joins the %s random quiz', group => {
  const questions = chooseRandomQuizQuestions(10, group, () => group ? 0.75 : 0.65);
  expect(questions).toHaveLength(10);
  const rankings = questions.filter(question => question.kind === 'population');
  expect(rankings).toHaveLength(1);
  expect(new Set(rankings[0].countries.map(country => country.code)).size).toBe(5);
  expect(rankings[0].countries.every(country => country.rank === null)).toBe(true);
  expect(questions.some(question => question.kind === 'history')).toBe(!group);
});

test('History Random stays history-only and never draws the same year twice', () => {
  const questions = chooseRandomQuizQuestions(10, 'history', () => 0);
  const years = questions.filter(question => question.kind === 'history').map(question => question.year);
  expect(new Set(years).size).toBe(10);
});
