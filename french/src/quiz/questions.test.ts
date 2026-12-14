import { describe, expect, it } from 'vitest';
import { chooseQuizQuestions, worldCapitalQuestions } from './questions';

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
