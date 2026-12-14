import { describe, expect, it } from 'vitest';
import { gradeTypedAnswer } from './grade';
import { newZealandCapital } from './questions';

describe('typed answers', () => {
  it.each([
    ['Wellington', true],
    ['  wELLIngton  ', true],
    ['Auckland', false],
    ['Welling', false],
    ['Wellington City', false],
    ['  ', false],
  ] as const)('grades "%s" as %s', (input, expected) => {
    expect(gradeTypedAnswer(newZealandCapital.answer, input)).toBe(expected);
  });

  it('matches a curated alternative with equivalent Unicode and spacing', () => {
    const answer = { kind: 'typed', accepted: ['Mexico City', 'Ciudad de México'] } as const;
    expect(gradeTypedAnswer(answer, 'ciudad  de Me\u0301xico')).toBe(true);
    expect(gradeTypedAnswer(answer, 'Ciudad de Mexico')).toBe(true);
  });

  it('ignores accents in canonical answers', () => {
    expect(gradeTypedAnswer({ kind: 'typed', accepted: ['Chișinău'] }, 'Chisinau')).toBe(true);
  });
});
