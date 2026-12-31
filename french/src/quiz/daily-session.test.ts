import { expect, test } from 'vitest';
import { dailyDate, nextDailyMidnight, previousDate } from './daily-date';
import { createDailySession, decodeQuestion, gradeDailyStep, missedIndices, nextDailyStep, parseDailySession } from './daily-session';
import { chooseDailyQuestionsForDate } from './random-questions';
import { maoriChapters } from './maori-course';

test.each([
  ['2026-12-21T11:00:00Z', '2026-12-21', '2026-12-22'],
  ['2026-06-21T12:00:00Z', '2026-06-21', '2026-06-22'],
  ['2026-04-05T12:00:00Z', '2026-04-05', '2026-04-06'],
  ['2026-09-27T11:00:00Z', '2026-09-27', '2026-09-28'],
  ['2026-12-31T11:00:00Z', '2026-12-31', '2027-01-01'],
])('switches Auckland dates at %s', (instant, before, after) => {
  const at = Date.parse(instant);
  expect(dailyDate(new Date(at - 1))).toBe(before);
  expect(dailyDate(new Date(at))).toBe(after);
  expect(nextDailyMidnight(new Date(at - 18 * 3_600_000))).toBe(at);
  expect(previousDate(after)).toBe(before);
});

test('stores the drawn question variants and resolves Māori words to the catalog', () => {
  const day = '2026-12-22';
  const passes = { '1.1:en-mi': true, '1.1:mi-en': true };
  const session = createDailySession(day, passes);
  const saved = parseDailySession(JSON.parse(JSON.stringify(session)), day)!;
  expect(saved.questions.map(decodeQuestion)).toEqual(chooseDailyQuestionsForDate(day, passes));
  const maori = saved.questions.map(decodeQuestion).find(question => question?.kind === 'maori');
  const original = chooseDailyQuestionsForDate(day, passes).find(question => question.kind === 'maori');
  expect(maori?.word).toBe(original?.word);
  expect(createDailySession(day, undefined, saved).questions).toEqual(saved.questions);
});

test('resolves saved sentence questions after more course progress has been made', () => {
  const [chapter, nextChapter] = maoriChapters;
  const passesFor = (chapter: typeof nextChapter) => Object.fromEntries(
    [...chapter.groups.map(group => group.id), `${chapter.id}:final`].flatMap(id =>
      [[`${id}:en-mi`, true], [`${id}:mi-en`, true]]));
  const passes = passesFor(chapter);
  const day = Array.from({ length: 28 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`).find(date =>
    chooseDailyQuestionsForDate(date, passes).some(question => question.kind === 'maori' && question.groupId.startsWith('review-')))!;
  expect(day).toBeDefined();
  const questions = chooseDailyQuestionsForDate(day, passes);
  const session = createDailySession(day, passes);
  const saved = parseDailySession(JSON.parse(JSON.stringify(session)), day)!;
  expect(saved.questions.map(decodeQuestion)).toEqual(questions);
  expect(createDailySession(day, { ...passes, ...passesFor(nextChapter) }, saved)
    .questions).toEqual(saved.questions);
});

test('restores a grade before Next and keeps one grade per question', () => {
  const day = '2026-12-21';
  const session = createDailySession(day);
  const step = { kind: 'typed', feedback: 'revealed', response: '' } as const;
  const graded = gradeDailyStep(session, step, false, []);
  expect(gradeDailyStep(graded, step, true, [])).toBe(graded);
  expect(parseDailySession(graded, day)).toEqual(graded);
  expect(missedIndices(graded)).toEqual([0]);
  const next = nextDailyStep(graded);
  expect(next).toMatchObject({ phase: 'first', current: 1, firstResults: [false], step: null });
  expect(nextDailyStep(next)).toBe(next);
  expect(parseDailySession({ ...graded, step: null }, day)).toBeUndefined();
  expect(parseDailySession({ ...graded, current: 80 }, day)).toBeUndefined();
  expect(parseDailySession({ ...graded, version: 2 }, day)).toBeUndefined();
});

test('accepts perfect, skipped-retry and completed-retry sessions with a recoverable result time', () => {
  const day = '2026-12-22';
  const base = createDailySession(day);
  const perfect = { ...base, phase: 'finished' as const, firstResults: Array(30).fill(true), resultAt: 123 };
  expect(parseDailySession(perfect, day)).toMatchObject({ phase: 'finished', resultAt: 123 });

  const missed = [false, ...Array(29).fill(true)];
  const skipped = { ...base, phase: 'finished' as const, firstResults: missed };
  expect(parseDailySession(skipped, day)).toMatchObject({ phase: 'finished', resultAt: 0 });
  const retried = { ...skipped, retryResults: [true] };
  expect(parseDailySession(retried, day)).toMatchObject({ phase: 'finished', retryResults: [true] });
  expect(parseDailySession({ ...skipped, retryResults: [true, false] }, day)).toBeUndefined();
});
