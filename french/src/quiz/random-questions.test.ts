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

test('History Random mixes Presidents and Headlines without repeating years', () => {
  const questions = chooseRandomQuizQuestions(10, 'history', () => 0);
  const years = questions.flatMap(question => question.kind === 'history' ? [question.year] : []);
  const presidents = questions.filter(question => question.kind === 'typed' && question.question.category.id === 'presidents');
  expect(years.length).toBeGreaterThan(0);
  expect(new Set(years).size).toBe(years.length);
  expect(presidents.length + years.length).toBe(10);
  expect(presidents.length).toBeGreaterThan(0);
});

test.each([[undefined, true], ['geography', false]] as const)('Presidents eligibility in %s random', (group, included) => {
  const questions = chooseRandomQuizQuestions(10, group, () => 0);
  expect(questions.some(question => question.kind === 'typed' && question.question.category.id === 'presidents')).toBe(included);
});
