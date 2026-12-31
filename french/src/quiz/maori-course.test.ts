import { describe, expect, it } from 'vitest';
import {
  chooseMaoriChapterSentences, findMaoriItem, gradeMaoriAnswer, isMacronNearMiss,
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

describe('Māori chapter sentence practice', () => {
  it('pairs consecutive groups and keeps the chapter finals at 100 words', () => {
    const pairs = maoriChapters.flatMap(chapter => {
      expect(chapter.groups.flatMap(group => group.words)).toHaveLength(100);
      return chapter.groups.flatMap((group, index) =>
        index % 2 === 0 ? [[group.id, chapter.groups[index + 1].id]] : []);
    });
    expect(maoriSentenceBanks.map(review => review.groupIds)).toEqual(pairs);
    const questionIds = new Set<string>();
    for (const review of maoriSentenceBanks) {
      expect(review.words).toHaveLength(10);
      for (const item of maoriGroupItems(review)) {
        expect(findMaoriItem(review.id, item.word.id)).toBe(item.word);
        for (const direction of ['en-mi', 'mi-en'] as const) questionIds.add(maoriQuestionId(item, direction));
      }
    }
    expect(questionIds.size).toBe(160);
  });

  it('practises at least four distinct vocabulary items from each group in a pair', () => {
    const groups = maoriChapters.flatMap(chapter => chapter.groups);
    for (const review of maoriSentenceBanks) {
      const sentences = review.words.map(word => ` ${word.maori.toLowerCase().replace(/[.,!?]/gu, '')} `);
      for (const id of review.groupIds) {
        const group = groups.find(group => group.id === id)!;
        const used = new Set(group.words.map(word => word.maori.toLowerCase())
          .filter(word => sentences.some(sentence => sentence.includes(` ${word} `))));
        expect(used.size, `${review.id} vocabulary from group ${id}`).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('opens after both finals and leaves the next chapter independent of sentence scores', () => {
    const [first, second] = maoriChapters;
    const groupPasses = Object.fromEntries(first.groups.flatMap(({ id }) =>
      [[`${id}:en-mi`, true], [`${id}:mi-en`, true]]));
    const oneFinal = { ...groupPasses, 'chapter-1:final:en-mi': true };
    const bothFinals = { ...oneFinal, 'chapter-1:final:mi-en': true };
    expect(isMaoriSentenceQuizUnlocked(groupPasses, first)).toBe(false);
    expect(isMaoriSentenceQuizUnlocked(oneFinal, first)).toBe(false);
    expect(isMaoriSentenceQuizUnlocked(bothFinals, first)).toBe(true);
    expect(isMaoriSentenceQuizUnlocked(bothFinals, second)).toBe(false);
    expect(isMaoriGroupUnlocked(bothFinals, 1, 0)).toBe(true);
  });

  it.each(maoriChapters)('draws ten distinct sentences from across $title', chapter => {
    const banks = maoriSentenceBanks.filter(bank => chapter.groups.some(group => group.id === bank.groupIds[0]));
    for (const random of [() => 0, () => 0.99]) {
      const items = chooseMaoriChapterSentences(chapter, random);
      expect(new Set(items.map(item => maoriQuestionId(item, 'en-mi'))).size).toBe(10);
      for (const bank of banks) {
        const count = items.filter(item => item.groupId === bank.id).length;
        expect(count).toBeGreaterThanOrEqual(2);
        expect(count).toBeLessThanOrEqual(3);
      }
    }
  });

  it('grades full sentences in both directions with optional punctuation and required macrons', () => {
    const [student, hungry] = maoriSentenceBanks[0].words;
    expect(gradeMaoriAnswer(student, 'en-mi', '  kei te harikoa te ākonga  '.normalize('NFD'))).toBe(true);
    expect(gradeMaoriAnswer(student, 'en-mi', 'Kei te harikoa te akonga')).toBe(false);
    expect(isMacronNearMiss(student, 'en-mi', 'Kei te harikoa te akonga.')).toBe(true);
    expect(gradeMaoriAnswer(student, 'mi-en', 'The student')).toBe(false);
    expect(gradeMaoriAnswer(hungry, 'en-mi', 'Kei te hiakai au')).toBe(true);
    expect(gradeMaoriAnswer(hungry, 'mi-en', 'I’m hungry!')).toBe(true);
  });
});
