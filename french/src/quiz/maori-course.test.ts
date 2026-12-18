import { describe, expect, it } from 'vitest';
import { gradeMaoriAnswer, isMacronNearMiss, maoriChapters } from './maori-course';

function target(groupId: string, wordId: string) {
  const group = maoriChapters.flatMap(chapter => chapter.groups).find(group => group.id === groupId);
  const word = group?.words.find(word => word.id === wordId);
  if (!word) throw new Error(`Missing ${wordId} in group ${groupId}`);
  return word;
}

describe('Māori translations', () => {
  it.each(['He', 'she', 'they', 'him', 'her', 'them'])('accepts %s on its own for ia', answer => {
    expect(gradeMaoriAnswer(target('1.1', 'ia'), 'mi-en', answer)).toBe(true);
  });

  it('keeps the context separate from the answer in both directions', () => {
    const koe = target('1.1', 'koe');
    expect(koe.english).toBe('you');
    expect(koe.context).toBeTruthy();
    expect(gradeMaoriAnswer(koe, 'mi-en', 'you')).toBe(true);
    expect(gradeMaoriAnswer(koe, 'mi-en', 'you all')).toBe(false);
    expect(gradeMaoriAnswer(koe, 'en-mi', 'koe')).toBe(true);
    expect(gradeMaoriAnswer(target('1.6', 'māmā'), 'mi-en', 'light')).toBe(true);
  });

  it('accepts variants in either direction with accents preserved', () => {
    expect(gradeMaoriAnswer(target('1.1', 'ahau'), 'en-mi', 'au')).toBe(true);
    expect(gradeMaoriAnswer(target('2.4', 'rererangi'), 'mi-en', 'airplane')).toBe(true);
    const monday = target('2.6', 'Mane');
    expect(gradeMaoriAnswer(monday, 'en-mi', 'Rāhina'.normalize('NFD'))).toBe(true);
    expect(gradeMaoriAnswer(monday, 'en-mi', 'Rahina')).toBe(false);
    expect(isMacronNearMiss(monday, 'en-mi', 'Rahina')).toBe(true);
    expect(isMacronNearMiss(monday, 'en-mi', 'Rāhina')).toBe(false);
    expect(gradeMaoriAnswer(target('1.3', 'kuri'), 'en-mi', 'kuri')).toBe(false);
  });

  it('grades the sense shown by the cue for words with multiple meanings', () => {
    const orange = target('1.4', 'karaka');
    const clock = target('1.5', 'karaka');
    expect(orange.context).not.toBe(clock.context);
    expect(gradeMaoriAnswer(orange, 'mi-en', 'orange')).toBe(true);
    expect(gradeMaoriAnswer(clock, 'mi-en', 'clock')).toBe(true);
    expect(gradeMaoriAnswer(clock, 'mi-en', 'orange')).toBe(false);
  });
});
