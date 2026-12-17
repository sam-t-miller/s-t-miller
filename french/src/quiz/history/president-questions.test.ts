import { describe, expect, it } from 'vitest';
import { gradeTypedAnswer } from '../grade';
import { chooseQuizQuestions } from '../questions';
import { chooseRandomQuizQuestions } from '../random-questions';
import { presidentQuestions } from './president-questions';

const names = presidentQuestions.filter(q => q.presidentMode === 'name');
const years = presidentQuestions.filter(q => q.presidentMode === 'years');

describe('US presidents', () => {
  it('pairs each continuous presidency with one independent question in each direction', () => {
    expect(names).toHaveLength(47);
    expect(years).toHaveLength(47);
    expect(new Set(names.map(q => q.answer.accepted[0])).size).toBe(45);
    expect(new Set(presidentQuestions.map(q => q.id)).size).toBe(94);
    expect(new Set(years.map(q => q.clues[0].text)).size).toBe(47);
    for (const [i, question] of years.entries()) {
      const [title, ...events] = question.clues;
      expect(title.text).toContain(names[i].answer.accepted[0]);
      expect(events.length).toBeGreaterThanOrEqual(3);
      expect(events.length).toBeLessThanOrEqual(5);
      expect(new Set(events.map(event => event.text)).size).toBe(events.length);
      expect(events.every(event => !/\d{4}/.test(event.text))).toBe(true);
      expect(gradeTypedAnswer(question.answer, question.answer.accepted[0])).toBe(true);
    }
  });

  it.each([
    ['  van   buren ', ['Martin Van Buren']],
    ['Cleveland', ['Grover Cleveland', 'Grover Cleveland']],
    ['Trump', ['Donald Trump', 'Donald Trump']],
    ['John Adams', ['John Adams']],
    ['John Q. Adams', ['John Quincy Adams']],
    ['William Harrison', ['William Henry Harrison']],
    ['Franklin Delano Roosevelt', ['Franklin D. Roosevelt']],
    ['Lyndon Johnson', ['Lyndon B. Johnson']],
    ['George H.W. Bush', ['George H. W. Bush']],
    ['George HW Bush', ['George H. W. Bush']],
    ['hw', ['George H. W. Bush']],
    ['W. Bush', ['George W. Bush']],
    ['George W Bush', ['George W. Bush']],
    ['W', ['George W. Bush']],
  ] as const)('matches %s only to the right president', (input, expected) => {
    expect(names.filter(q => gradeTypedAnswer(q.answer, input)).map(q => q.answer.accepted[0])).toEqual(expected);
  });

  it.each(['Adams', 'Harrison', 'Roosevelt', 'Johnson', 'Bush', 'George Bush', 'Buren', ''])(
    'rejects incomplete or ambiguous names like "%s"', guess => {
      expect(names.some(q => gradeTypedAnswer(q.answer, guess))).toBe(false);
    },
  );

  it('grades exact years, including short, nonconsecutive and open presidencies', () => {
    const matches = (guess: string) => years.filter(q => gradeTypedAnswer(q.answer, guess)).map(q => q.clues[0].text);
    expect(matches('1841-1841')).toEqual(['William Henry Harrison']);
    expect(matches('1881')).toEqual(['James A. Garfield']);
    expect(matches('1885 – 1889')).toEqual(['Grover Cleveland · First presidency']);
    expect(matches('1893 to 1897')).toEqual(['Grover Cleveland · Second presidency']);
    expect(matches('2017—2021')).toEqual(['Donald Trump · First presidency']);
    expect(matches('2025-present')).toEqual(['Donald Trump · Second presidency']);
    for (const bad of ['1797-1789', '1789-1796', '1885-1897', '2025-2029', '1789']) {
      expect(matches(bad)).toEqual([]);
    }
  });

  it('does not give away a later question by asking its reverse in the same round', () => {
    const mixed = chooseRandomQuizQuestions(100, 'history', () => 0);
    const typed = mixed.flatMap(q => q.kind === 'typed' ? [q.question] : []);
    expect(typed).toHaveLength(47);
    for (const q of typed) expect(typed.some(other => other.id === q.reverseId)).toBe(false);
  });

  it('retires mastered questions independently and shares them with random rounds', () => {
    const attempts = Object.fromEntries(names.map(q => [q.id, Array(5).fill(true)]));
    expect(chooseQuizQuestions(10, Math.random, 'presidents', attempts, 'name')).toEqual([]);
    expect(chooseQuizQuestions(10, () => 0, 'presidents', attempts, 'years')).toEqual(years.slice(0, 10));
    const mixed = chooseRandomQuizQuestions(10, 'history', () => 0, attempts);
    const typed = mixed.flatMap(q => q.kind === 'typed' ? [q.question] : []);
    expect(typed.length).toBeGreaterThan(0);
    expect(typed.every(q => q.presidentMode === 'years')).toBe(true);
    expect(new Set(typed.map(q => q.id)).size).toBe(typed.length);
  });
});
