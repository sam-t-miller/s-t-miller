import { describe, expect, it } from 'vitest';
import {
  chooseMaoriGroupSentences, findMaoriItem, gradeMaoriAnswer, isMacronNearMiss,
  isMaoriGroupUnlocked, isMaoriSentenceQuizUnlocked,
  maoriChapters, maoriGroupItems, maoriQuestionId,
} from './maori-course';
import { maoriSentenceBanks } from './maori-sentences';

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

describe('Māori group sentence practice', () => {
  const groups = maoriChapters.flatMap(chapter => chapter.groups);

  it('includes a bank for every group and keeps the chapter finals at 100 words', () => {
    for (const chapter of maoriChapters) {
      expect(chapter.groups.flatMap(group => group.words)).toHaveLength(100);
    }
    expect(maoriSentenceBanks.map(bank => bank.introducedIn)).toEqual(groups.map(group => group.id));
    const questionIds = new Set<string>();
    for (const bank of maoriSentenceBanks) {
      expect(bank.words.length).toBeGreaterThanOrEqual(bank.introducedIn === '1.1' ? 10 : 7);
      for (const item of maoriGroupItems(bank)) {
        expect(findMaoriItem(bank.id, item.word.id)).toBe(item.word);
        for (const direction of ['en-mi', 'mi-en'] as const) {
          const id = maoriQuestionId(item, direction);
          expect(questionIds.has(id)).toBe(false);
          questionIds.add(id);
        }
      }
    }
  });

  it('uses vocabulary from each newly introduced group', () => {
    for (const [index, bank] of maoriSentenceBanks.entries()) {
      const sentences = bank.words.map(word => ` ${word.maori.toLowerCase().replace(/[.,!?]/gu, '')} `);
      const used = new Set(groups[index].words.map(word => word.maori.toLowerCase())
        .filter(word => sentences.some(sentence => sentence.includes(` ${word} `))));
      expect(used.size, `vocabulary from group ${bank.introducedIn}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('opens after both word quizzes and leaves the next group independent of sentence scores', () => {
    const onePass = { '1.1:en-mi': true };
    const bothPasses = { ...onePass, '1.1:mi-en': true };
    expect(isMaoriSentenceQuizUnlocked({}, 0, 0)).toBe(false);
    expect(isMaoriSentenceQuizUnlocked({ ...onePass, '1.1:sentences:en-mi': true }, 0, 0)).toBe(false);
    expect(isMaoriSentenceQuizUnlocked(bothPasses, 0, 0)).toBe(true);
    expect(isMaoriSentenceQuizUnlocked(bothPasses, 0, 1)).toBe(false);
    expect(isMaoriSentenceQuizUnlocked({ '2.1:en-mi': true, '2.1:mi-en': true }, 1, 0)).toBe(false);
    expect(isMaoriGroupUnlocked(bothPasses, 0, 1)).toBe(true);
  });

  it('draws ten distinct sentences from the current group and any earlier group', () => {
    for (const [index, bank] of maoriSentenceBanks.entries()) {
      const earlier = maoriSentenceBanks.slice(0, index).flatMap(bank => bank.words);
      for (const random of [() => 0, () => 0.99]) {
        const items = chooseMaoriGroupSentences(bank.introducedIn, random);
        expect(new Set(items.map(item => maoriQuestionId(item, 'en-mi'))).size).toBe(10);
        expect(items.filter(item => bank.words.includes(item.word))).toHaveLength(index === 0 ? 10 : 7);
        expect(items.filter(item => earlier.includes(item.word))).toHaveLength(index === 0 ? 0 : 3);
      }
    }
    const fromChapterOne = maoriSentenceBanks[0].words;
    expect(chooseMaoriGroupSentences('2.8', () => 0).filter(item => fromChapterOne.includes(item.word))).toHaveLength(3);
  });

  it('grades full sentences in both directions with optional punctuation and required macrons', () => {
    const student = findMaoriItem('review-1-2', 'student')!;
    const hungry = findMaoriItem('review-1-2', 'hungry')!;
    expect(gradeMaoriAnswer(student, 'en-mi', '  kei te harikoa te ākonga  '.normalize('NFD'))).toBe(true);
    expect(gradeMaoriAnswer(student, 'en-mi', 'Kei te harikoa te akonga')).toBe(false);
    expect(isMacronNearMiss(student, 'en-mi', 'Kei te harikoa te akonga.')).toBe(true);
    expect(gradeMaoriAnswer(student, 'mi-en', 'The student')).toBe(false);
    expect(gradeMaoriAnswer(hungry, 'en-mi', 'Kei te hiakai au')).toBe(true);
    expect(gradeMaoriAnswer(hungry, 'mi-en', 'I’m hungry!')).toBe(true);
  });
});
