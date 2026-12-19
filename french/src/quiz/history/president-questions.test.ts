import { describe, expect, it } from 'vitest';
import { gradeQuestion, gradeTypedAnswer } from '../grade';
import { chooseQuizQuestions } from '../questions';
import { chooseRandomQuizQuestions } from '../random-questions';
import { presidentialTerms, presidentQuestions } from './president-questions';

const names = presidentQuestions.filter(q => q.presidentMode === 'name');
const years = presidentQuestions.filter(q => q.presidentMode === 'years');

describe('US presidents', () => {
  it('pairs each continuous presidency with name questions and one question per term', () => {
    expect(names).toHaveLength(47);
    expect(years).toHaveLength(69);
    expect(new Set(names.map(q => q.answer.accepted[0])).size).toBe(45);
    expect(new Set(presidentQuestions.map(q => q.id)).size).toBe(116);
    expect(new Set(years.map(q => q.clues[0].text)).size).toBe(69);
    const termClues = new Set<string>();
    for (const question of years) {
      const [title, ...events] = question.clues;
      const linkedName = names.find(name => name.id === question.reverseId)!;
      expect(title.text).toContain(linkedName.answer.accepted[0]);
      expect(events).toHaveLength(3);
      for (const event of events) {
        expect(termClues.has(event.text), `Reused term clue: ${event.text}`).toBe(false);
        termClues.add(event.text);
      }
      expect(events.every(event => !/\d{4}/.test(event.text))).toBe(true);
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

  it('asks about each timeline term exactly once', () => {
    expect(years.map(question => question.termRange)).toEqual(presidentialTerms.map(term => [term.index, term.index]));
    expect(presidentialTerms).toHaveLength(69);
  });

  it('labels consecutive, partial, and current terms in chronological order', () => {
    expect(presidentialTerms.slice(0, 3).map(term => term.label)).toEqual(['1789–1793', '1793–1797', '1797–1801']);
    expect(presidentialTerms.slice(13, 15).map(term => term.label)).toEqual(['Mar–Apr 1841', '1841–1845']);
    expect(presidentialTerms.slice(42, 46).map(term => term.label)).toEqual(['1933–1937', '1937–1941', '1941–1945', 'Jan–Apr 1945']);
    expect(presidentialTerms.at(-1)?.label).toBe('2025–present');
    for (const [index, term] of presidentialTerms.slice(0, -1).entries()) {
      expect(term.endYear).toBe(presidentialTerms[index + 1].startYear);
    }
  });

  it.each([
    ['George Washington · first term', [0, 0], '1789–1793'],
    ['William Henry Harrison · presidency', [13, 13], 'Mar–Apr 1841'],
    ['Abraham Lincoln · first term', [20, 20], '1861–1865'],
    ['Abraham Lincoln · second term', [21, 21], 'Mar–Apr 1865'],
    ['Grover Cleveland · First presidency', [28, 28], '1885–1889'],
    ['Grover Cleveland · Second presidency', [30, 30], '1893–1897'],
    ['Franklin D. Roosevelt · first term', [42, 42], '1933–1937'],
    ['Richard Nixon · second term', [54, 54], '1973–1974'],
    ['Barack Obama · first term', [64, 64], '2009–2013'],
    ['Barack Obama · second term', [65, 65], '2013–2017'],
    ['Donald Trump · First presidency', [66, 66], '2017–2021'],
    ['Donald Trump · Second presidency', [68, 68], '2025–present'],
  ] as const)('grades the term selection for %s', (name, range, dates) => {
    const question = years.find(q => q.clues[0].text === name)!;
    expect(gradeQuestion(question, range)).toBe(true);
    expect(gradeQuestion(question, [range[0], range[1] + 1])).toBe(false);
    expect(gradeQuestion(question, dates)).toBe(false);
    expect(question.answer.accepted[0]).toBe(dates);
  });

  it('does not give away a later question by asking its reverse in the same round', () => {
    const mixed = chooseRandomQuizQuestions(100, 'history', () => 0);
    const typed = mixed.flatMap(q => q.kind === 'typed' ? [q.question] : []);
    expect(typed.length).toBeGreaterThan(0);
    for (const q of typed) {
      if (q.reverseId) expect(typed.some(other => other.id === q.reverseId)).toBe(false);
    }
    const presidentialGroups = typed
      .filter(question => question.presidentMode)
      .map(question => question.id.replace(/-(?:name|years-\d+)$/, ''));
    expect(new Set(presidentialGroups).size).toBe(presidentialGroups.length);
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
