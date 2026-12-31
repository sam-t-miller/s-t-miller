import { describe, expect, it } from 'vitest';
import {
  findMaoriItem, gradeMaoriAnswer, isMacronNearMiss, isMaoriReviewUnlocked,
  maoriChapters, maoriGroupItems, maoriQuestionId,
} from './maori-course';
import { maoriSentenceReviews } from './maori-sentences';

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

describe('Māori sentence reviews', () => {
  it('pairs consecutive groups and keeps the chapter finals at 100 words', () => {
    const pairs = maoriChapters.flatMap(chapter => {
      expect(chapter.groups.flatMap(group => group.words)).toHaveLength(100);
      return chapter.groups.flatMap((group, index) =>
        index % 2 === 0 ? [[group.id, chapter.groups[index + 1].id]] : []);
    });
    expect(maoriSentenceReviews.map(review => review.groupIds)).toEqual(pairs);
    const questionIds = new Set<string>();
    for (const review of maoriSentenceReviews) {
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
    for (const review of maoriSentenceReviews) {
      const sentences = review.words.map(word => ` ${word.maori.toLowerCase().replace(/[.,!?]/gu, '')} `);
      for (const id of review.groupIds) {
        const group = groups.find(group => group.id === id)!;
        const used = new Set(group.words.map(word => word.maori.toLowerCase())
          .filter(word => sentences.some(sentence => sentence.includes(` ${word} `))));
        expect(used.size, `${review.id} vocabulary from group ${id}`).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('requires both directions for both source groups and access to the chapter', () => {
    expect(isMaoriReviewUnlocked({ '1.1:en-mi': true, '1.1:mi-en': true, '1.2:mi-en': true },
      maoriSentenceReviews[0])).toBe(false);
    expect(isMaoriReviewUnlocked({ '1.1:en-mi': true, '1.1:mi-en': true, '1.2:mi-en': true, '1.2:en-mi': true },
      maoriSentenceReviews[0])).toBe(true);
    expect(isMaoriReviewUnlocked({ '2.1:en-mi': true, '2.1:mi-en': true, '2.2:en-mi': true, '2.2:mi-en': true },
      maoriSentenceReviews[4])).toBe(false);
  });

  it('grades full sentences in both directions with optional punctuation and required macrons', () => {
    const [student, hungry] = maoriSentenceReviews[0].words;
    expect(gradeMaoriAnswer(student, 'en-mi', '  kei te harikoa te ākonga  '.normalize('NFD'))).toBe(true);
    expect(gradeMaoriAnswer(student, 'en-mi', 'Kei te harikoa te akonga')).toBe(false);
    expect(isMacronNearMiss(student, 'en-mi', 'Kei te harikoa te akonga.')).toBe(true);
    expect(gradeMaoriAnswer(student, 'mi-en', 'The student')).toBe(false);
    expect(gradeMaoriAnswer(hungry, 'en-mi', 'Kei te hiakai au')).toBe(true);
    expect(gradeMaoriAnswer(hungry, 'mi-en', 'I’m hungry!')).toBe(true);
  });
});
