import { expect, test } from 'vitest';
import { chooseDailyQuizQuestions, chooseRandomQuizQuestions, randomQuestionIds } from './random-questions';
import { presidentQuestions, presidents } from './history/president-questions';
import { maoriChapters } from './maori-course';
import { maoriSentenceBanks } from './maori-sentences';
import { quizCategories } from './questions';

const [firstChapter, secondChapter] = maoriChapters;
const [firstGroup, secondGroup] = firstChapter.groups;

test('Languages Random unlocks the next group after both passes', () => {
  const words = (passed: Record<string, boolean>) =>
    chooseRandomQuizQuestions(500, 'languages', () => 0, {}, undefined, passed)
      .flatMap(question => question.kind === 'maori' && !question.groupId.startsWith('review-') ? [question.word] : []);

  expect(words({})).toEqual(firstGroup.words);
  expect(words({ '1.1:en-mi': true })).toEqual(firstGroup.words);
  expect(words({ '1.1:en-mi': true, '1.1:mi-en': true })).toEqual([...firstGroup.words, ...secondGroup.words]);
});

test('random rounds unlock Chapter 2 after both Chapter 1 finals', () => {
  const passed = Object.fromEntries(firstChapter.groups.flatMap(({ id }) =>
    [[`${id}:en-mi`, true], [`${id}:mi-en`, true]]));
  const words = (passes: Record<string, boolean>) =>
    chooseRandomQuizQuestions(500, 'languages', () => 0, {}, undefined, passes)
      .flatMap(question => question.kind === 'maori' && !question.groupId.startsWith('review-') ? [question.word] : []);
  const firstChapterWords = firstChapter.groups.flatMap(group => group.words);

  expect(words({ ...passed, 'chapter-1:final:en-mi': true })).toEqual(firstChapterWords);
  expect(words({ ...passed, 'chapter-1:final:en-mi': true, 'chapter-1:final:mi-en': true }))
    .toEqual([...firstChapterWords, ...secondChapter.groups[0].words]);
});

test('unlocked Māori sentences join Languages Random and Random all', () => {
  const sentences = (group: string | undefined, passes: Record<string, boolean>, count = 10) =>
    chooseRandomQuizQuestions(count, group, () => 0.999, {}, undefined, passes)
      .flatMap(question => question.kind === 'maori' && question.groupId.startsWith('review-') ? [question.word] : []);
  expect(sentences('languages', { '1.1:en-mi': true })).toEqual([]);
  const both = { '1.1:en-mi': true, '1.1:mi-en': true };
  const firstSentences = maoriSentenceBanks[0].words;
  expect(new Set(sentences('languages', both, 500))).toEqual(new Set(firstSentences));
  const mixed = sentences(undefined, both);
  expect(mixed).not.toHaveLength(0);
  expect(mixed.every(word => firstSentences.includes(word))).toBe(true);
  expect(sentences('geography', both)).toEqual([]);
  expect(sentences('history', both)).toEqual([]);
});

test('Random all mixes unlocked Māori with other kinds and unrelated groups exclude it', () => {
  const mixed = chooseRandomQuizQuestions(10, undefined, () => 0.999);
  const words = mixed.flatMap(question => question.kind === 'maori' ? [question.word] : []);

  expect(words.length).toBeGreaterThan(0);
  expect(words.length).toBeLessThan(mixed.length);
  expect(words.every(word => firstGroup.words.includes(word))).toBe(true);
  for (const group of ['geography', 'history']) {
    expect(chooseRandomQuizQuestions(10, group, () => 0).some(question => question.kind === 'maori')).toBe(false);
  }
  expect(chooseRandomQuizQuestions(10, undefined, () => 0, {}, new Set(['capital-new-zealand'])))
    .toEqual([{ kind: 'typed', question: expect.objectContaining({ id: 'capital-new-zealand' }) }]);
});

test('only Science Random and Random all draw periodic table questions', () => {
  const directions = (group?: string) => chooseRandomQuizQuestions(10, group, () => 0)
    .flatMap(item => item.kind === 'typed' && item.question.elementRecall ? [item.question.elementRecall.direction] : []);
  expect(new Set(directions('science'))).toEqual(new Set(['symbol-to-name', 'name-to-symbol']));
  expect(directions()).not.toHaveLength(0);
  for (const group of ['geography', 'history', 'languages']) expect(directions(group)).toEqual([]);
});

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

test('a second mixed round draws different questions, regions, and ranking countries', () => {
  const first = chooseRandomQuizQuestions(10, undefined, () => 0);
  const recent = new Set(first.flatMap(randomQuestionIds));
  const second = chooseRandomQuizQuestions(10, undefined, () => 0, {}, undefined, {}, recent);

  expect(second).toHaveLength(first.length);
  expect(second.map(question => question.kind)).toEqual(first.map(question => question.kind));
  expect(second.flatMap(randomQuestionIds).filter(id => recent.has(id))).toEqual([]);
});

test('a small flagged pool fills the round with recent questions as needed', () => {
  const one = 'capital-new-zealand';
  const two = 'capital-australia';
  const flagged = new Set([one, two]);
  const recent = new Set([one]);
  const choose = (count: number) => chooseRandomQuizQuestions(count, 'geography', () => 0, {}, flagged, {}, recent)
    .flatMap(randomQuestionIds);

  expect(choose(1)).toEqual([two]);
  expect(choose(10)).toEqual([two, one]);
});

test.each([[undefined, true], ['history', true], ['geography', false], ['languages', false]] as const)('Presidents eligibility in %s random', (group, included) => {
  const questions = chooseRandomQuizQuestions(10, group, () => 0);
  const directions = new Set(questions.flatMap(question =>
    question.kind === 'typed' && question.question.presidentMode ? [question.question.presidentMode] : [],
  ));
  expect(directions).toEqual(new Set(included ? ['name', 'years'] : []));
});

test('skips a Presidents pool emptied by selecting its reverse direction earlier in the round', () => {
  const [firstName, secondName] = presidentQuestions.filter(question => question.presidentMode === 'name');
  const flagged = new Set([firstName.id, firstName.reverseId!, secondName.id]);
  const mixed = chooseRandomQuizQuestions(10, 'history', () => 0, {}, flagged);
  expect(mixed).toEqual([
    { kind: 'typed', question: firstName },
    { kind: 'typed', question: secondName },
  ]);
});

test('each daily quiz has 30 shuffled questions with at least two per category', () => {
  const categories = [
    ...quizCategories.filter(category => category.id !== presidents.id && category.id !== 'periodic-table')
      .map(category => category.id),
    'presidents-name', 'presidents-years', 'history', 'timeline', 'population', 'country-finder', 'maori',
  ];
  for (let day = 1; day <= 31; day++) {
    const questions = chooseDailyQuizQuestions(new Date(Date.UTC(2026, 11, day)));
    const ids = questions.map(question => question.kind !== 'typed' ? question.kind
      : question.question.presidentMode ? `presidents-${question.question.presidentMode}` : question.question.category.id);
    expect(questions).toHaveLength(30);
    for (const category of categories) expect(ids.filter(id => id === category).length).toBeGreaterThanOrEqual(2);
    expect(questions.every(question => question.kind !== 'maori' || firstGroup.words.includes(question.word))).toBe(true);
    expect(new Set(ids.slice(0, 15)).size).toBeGreaterThan(1);
    expect(new Set(questions.map(question => JSON.stringify(question))).size).toBe(30);
  }
});

test('daily quizzes can use newly unlocked groups without including later ones', () => {
  const passed = { '1.1:en-mi': true, '1.1:mi-en': true };
  const words = Array.from({ length: 31 }, (_, day) => new Date(Date.UTC(2026, 11, day + 1)))
    .flatMap(date => chooseDailyQuizQuestions(date, passed))
    .flatMap(question => question.kind === 'maori' ? [question.word] : []);
  const unlocked = [...firstGroup.words, ...secondGroup.words, ...maoriSentenceBanks[0].words];

  expect(words.some(word => secondGroup.words.includes(word))).toBe(true);
  expect(words.every(word => unlocked.includes(word))).toBe(true);
});

test('the daily quiz stays stable until midnight in Auckland', () => {
  const morning = chooseDailyQuizQuestions(new Date('2026-12-18T19:00:00Z'));
  const evening = chooseDailyQuizQuestions(new Date('2026-12-19T10:59:59.999Z'));
  const tomorrow = chooseDailyQuizQuestions(new Date('2026-12-19T11:00:00Z'));
  expect(evening).toEqual(morning);
  expect(tomorrow).not.toEqual(morning);
});
