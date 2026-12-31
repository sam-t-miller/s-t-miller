import { expect, test } from '@playwright/test';
import { finderId } from '../src/quiz/country-regions';
import { historyId } from '../src/quiz/history/questions';
import { createDailySession, decodeQuestion } from '../src/quiz/daily-session';
import { maoriChapters, maoriStorageKey } from '../src/quiz/maori-course';
import { progressKey } from '../src/quiz/progress';
import { chooseDailyQuizQuestions, chooseRandomQuizQuestions } from '../src/quiz/random-questions';
import { expectTodaySourceSummary } from './activity-helpers';

import { answer } from './quiz-answers';

const baseURL = `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/`;
test.use({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });

test('retries only missed questions and keeps the first-pass and retry scores', async ({ page }) => {
  test.setTimeout(60_000);
  const date = new Date('2026-12-19T00:00:00Z');
  const questions = chooseDailyQuizQuestions(date);
  const missedTyped = questions.find(question => question.kind === 'typed' && !question.question.presidentMode);
  const missedPopulation = questions.find(question => question.kind === 'population');
  const missedHistory = questions.find(question => question.kind === 'history');
  const missedCountry = questions.find(question => question.kind === 'country-finder');
  const missed = questions.filter(question =>
    question === missedTyped || question === missedPopulation || question === missedHistory || question === missedCountry);
  await page.clock.setFixedTime(date);
  await page.goto('./');
  await page.getByRole('button', { name: /Daily quiz/ }).click();
  for (const [index, question] of questions.entries()) {
    await expect(page.getByText(`Question ${index + 1} of 30`, { exact: true })).toBeVisible();
    await answer(page, question, question === missedPopulation ? 'partial' : missed.includes(question));
    if (question === missedTyped) await expect(page.getByRole('textbox')).toHaveAttribute('readonly', '');
    await page.getByRole('button', { name: index === 29 ? 'Finish first pass' : 'Next question', exact: true }).click();
  }

  await expect(page.getByRole('heading', { name: 'First pass: 26 out of 30' })).toBeFocused();
  await page.reload();
  await page.getByRole('button', { name: /Daily quiz Review missed/ }).click();
  await expect(page.getByRole('heading', { name: 'First pass: 26 out of 30' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry missed questions' }).click();
  for (const [index, question] of missed.entries()) {
    await expect(page.getByText(`Retry ${index + 1} of 4`, { exact: true })).toBeVisible();
    if (question.kind === 'history') {
      await expect(page.getByRole('heading', { name: 'What year was it?' })).toBeFocused();
    }
    if (question.kind === 'country-finder') {
      await expect(page.getByRole('heading', { name: 'Country finder' })).toBeFocused();
      await expect(page.locator('.miss-mark')).toHaveCount(0);
    }
    await answer(page, question, question === missedPopulation);
    if (index === 0) {
      await page.reload();
      await page.getByRole('button', { name: /Daily quiz Resume retry/ }).click();
      await expect(page.getByText('Retry 1 of 4', { exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: index === missed.length - 1 ? 'See your score' : 'Next question', exact: true }).click();
  }

  await expect(page.getByRole('heading', { name: 'Daily quiz complete' })).toBeFocused();
  await expect(page.getByText('26 out of 30', { exact: true })).toBeVisible();
  await expect(page.getByText('29 out of 30', { exact: true })).toBeVisible();
  const progress = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  if (missedTyped?.kind === 'typed') expect(progress[missedTyped.question.id]).toEqual([false]);
  if (missedHistory) expect(progress[historyId(missedHistory.year)]).toEqual([false]);
  if (missedCountry) expect(progress[finderId(missedCountry.targets[0])]).toEqual([false]);

  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Daily quiz Complete' })).toBeVisible();
  await page.getByRole('button', { name: 'Activity' }).click();
  const activity = page.getByRole('dialog', { name: 'Activity' });
  const correctCountryQuestions = questions
    .filter(question => question.kind === 'country-finder' && !missed.includes(question)).length;
  const correctAnswers = questions.length - missed.length;
  const populationCount = questions.filter(question => question.kind === 'population' && question !== missedPopulation).length;
  await activity.getByRole('button', { name: 'Population', exact: true }).click();
  await expectTodaySourceSummary(page, `Direct 0 · Random 0 · Daily ${populationCount}`);
  await activity.getByRole('button', { name: 'All quizzes', exact: true }).click();
  const today = activity.locator('.day[aria-current="date"]');
  await expect(today).toHaveAccessibleName(new RegExp(`\\b${correctAnswers} correct$`));
  await expect(today.locator('.patch')).toHaveCount(0);
  await activity.getByRole('button', { name: 'Country finder', exact: true }).click();
  await expectTodaySourceSummary(page, `Direct 0 · Random 0 · Daily ${correctCountryQuestions}`);
  await activity.getByRole('button', { name: 'Māori', exact: true }).click();
  const maoriCount = questions.filter(question => question.kind === 'maori').length;
  await expectTodaySourceSummary(page, `Direct 0 · Random 0 · Daily ${maoriCount}`);
  await activity.getByRole('button', { name: 'Daily quiz', exact: true }).click();
  await expect(activity.getByRole('button', { name: /Daily quiz complete/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Activity' })).toBeFocused();
});

test('resumes question 16 on the same date and restores locked feedback without regrading', async ({ page, context }) => {
  const day = new Date('2026-12-21T19:15:00Z');
  const questions = chooseDailyQuizQuestions(day);
  await page.clock.setFixedTime(day);
  await page.goto('./');
  await page.getByRole('button', { name: /Daily quiz/ }).click();
  for (const question of questions.slice(0, 15)) {
    await answer(page, question);
    await page.getByRole('button', { name: 'Next question', exact: true }).click();
  }
  await expect(page.getByText('Question 16 of 30', { exact: true })).toBeVisible();
  await page.close();

  const resumed = await context.newPage();
  await resumed.clock.setFixedTime(new Date('2026-12-22T03:19:59Z'));
  await resumed.goto('./');
  await resumed.getByRole('button', { name: 'Daily quiz Resume · 16 of 30' }).click();
  await expect(resumed.getByText('Question 16 of 30', { exact: true })).toBeVisible();
  await resumed.getByRole('textbox').fill('draft answer');
  await resumed.reload();
  await resumed.getByRole('button', { name: 'Daily quiz Resume · 16 of 30' }).click();
  await expect(resumed.getByRole('textbox')).toHaveValue('draft answer');
  await answer(resumed, questions[15]);
  await resumed.reload();
  await resumed.getByRole('button', { name: 'Daily quiz Resume · 16 of 30' }).click();
  await expect(resumed.getByRole('textbox')).toHaveAttribute('readonly', '');
  const question = questions[15];
  if (question.kind !== 'typed') throw new Error('Expected a typed question');
  const attempts = await resumed.evaluate(({ key, id }) => JSON.parse(localStorage.getItem(key)!)[id],
    { key: progressKey, id: question.question.id });
  expect(attempts).toEqual([true]);
  await resumed.getByRole('button', { name: 'Next question', exact: true }).click();
  await expect(resumed.getByText('Question 17 of 30', { exact: true })).toBeVisible();
});

test('an active UTC device can finish yesterday after Auckland midnight and start today', async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ baseURL, timezoneId: 'UTC', locale: 'en-US' });
  try {
    const page = await context.newPage();
    const before = new Date('2026-12-21T10:59:59Z');
    await page.clock.setFixedTime(before);
    await page.goto('./');
    await page.getByRole('button', { name: /Daily quiz/ }).click();
    for (const [index, question] of chooseDailyQuizQuestions(before).entries()) {
      if (index === 29) {
        await page.clock.setFixedTime(new Date('2026-12-21T11:00:00Z'));
        await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
        await expect(page.getByText('You’re playing 21 Dec.')).toBeVisible();
      }
      await answer(page, question);
      await page.getByRole('button', { name: index === 29 ? 'Finish first pass' : 'Next question', exact: true }).click();
    }
    await expect(page.getByRole('heading', { name: 'Daily quiz complete' })).toBeVisible();
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'Daily quiz 30 questions' })).toBeVisible();
    await page.getByRole('button', { name: 'Activity' }).click();
    const dialog = page.getByRole('dialog', { name: 'Activity' });
    await dialog.getByRole('button', { name: 'Daily quiz', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'December 21, 2026, Daily quiz complete' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'December 22, 2026, Daily quiz incomplete' })).toHaveAttribute('aria-current', 'date');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Daily quiz 30 questions' }).click();
    await expect(page.locator('#prompt')).toContainText('ahau');
  } finally {
    await context.close();
  }
});

test('restores a partially played map and a placed timeline card', async ({ page }) => {
  const date = new Date('2026-12-21T19:15:00Z');
  const questions = chooseDailyQuizQuestions(date);
  await page.clock.setFixedTime(date);
  await page.goto('./');
  await page.getByRole('button', { name: /Daily quiz/ }).click();
  await answer(page, questions[0]);
  await page.getByRole('button', { name: 'Next question', exact: true }).click();

  const map = questions[1];
  if (map.kind !== 'country-finder' || map.targets.length < 2) throw new Error('Expected a multi-target map');
  await page.locator(`[data-country="${map.targets[0]}"]`).press('Enter');
  await page.reload();
  await page.getByRole('button', { name: 'Daily quiz Resume · 2 of 30' }).click();
  for (const code of map.targets.slice(1)) await page.locator(`[data-country="${code}"]`).press('Enter');
  await page.getByRole('button', { name: 'Next question', exact: true }).click();
  await answer(page, questions[2]);
  await page.getByRole('button', { name: 'Next question', exact: true }).click();

  const timeline = questions[3];
  if (timeline.kind !== 'timeline') throw new Error('Expected a timeline');
  const first = [...timeline.events].sort((a, b) => a.year - b.year)[0];
  await page.getByRole('group', { name: 'Events' }).getByRole('button', { name: first.title, exact: true }).press('Enter');
  await page.locator('[data-rank="1"]').press('Space');
  await page.reload();
  await page.getByRole('button', { name: 'Daily quiz Resume · 4 of 30' }).click();
  await expect(page.locator('[data-rank="1"]')).toContainText(first.title);
});

test('can reopen a saved draft offline', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-21T19:15:00Z'));
  await page.goto('./');
  await expect(page.getByText('Available offline')).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  await page.getByRole('button', { name: /Daily quiz/ }).click();
  await page.getByRole('textbox').fill('offline draft');
  await context.setOffline(true);
  try {
    await page.goto('./');
    await page.getByRole('button', { name: 'Daily quiz Resume · 1 of 30' }).click();
    await expect(page.getByRole('textbox')).toHaveValue('offline draft');
  } finally {
    await context.setOffline(false);
  }
});

test('restores a Daily sentence and its draft offline', async ({ page, context }) => {
  const [chapter] = maoriChapters;
  const passes = Object.fromEntries([...chapter.groups.map(group => group.id), `${chapter.id}:final`]
    .flatMap(id => [[`${id}:en-mi`, true], [`${id}:mi-en`, true]]));
  const session = Array.from({ length: 28 }, (_, i) => createDailySession(`2026-12-${String(i + 1).padStart(2, '0')}`, passes))
    .find(round => round.questions.some(q => q.kind === 'maori' && q.group.startsWith('review-')))!;
  const index = session.questions.findIndex(q => q.kind === 'maori' && q.group.startsWith('review-'));
  const question = decodeQuestion(session.questions[index]);
  if (question?.kind !== 'maori') throw new Error('Expected a Māori sentence');
  session.current = index;
  session.firstResults = Array(index).fill(true);
  await page.clock.setFixedTime(new Date(`${session.day}T12:00:00+13:00`));
  await page.goto('./');
  await expect(page.getByText('Available offline')).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(round => localStorage.setItem(`quiz.daily.${round.day}`, JSON.stringify(round)), session);
  await page.reload();
  const resume = page.getByRole('button', { name: `Daily quiz Resume · ${index + 1} of 30` });
  await resume.click();
  const prompt = question.direction === 'en-mi' ? question.word.english : question.word.maori;
  await expect(page.locator('#prompt span')).toHaveText(prompt);
  await page.getByRole('textbox').fill('sentence draft');
  await context.setOffline(true);
  try {
    await page.goto('./');
    await resume.click();
    await expect(page.locator('#prompt span')).toHaveText(prompt);
    await expect(page.getByRole('textbox')).toHaveValue('sentence draft');
    await answer(page, question);
    await expect(page.getByRole('status')).toContainText('Correct!');
  } finally {
    await context.setOffline(false);
  }
});

test('recovering a Daily activity entry after its journal was cleared gives one credit', async ({ page }) => {
  const date = new Date('2026-12-21T19:15:00Z');
  const [question] = chooseDailyQuizQuestions(date);
  await page.clock.setFixedTime(date);
  await page.goto('./');
  await page.getByRole('button', { name: /Daily quiz/ }).click();
  await answer(page, question);
  await page.goto('./');
  const expectOneCredit = async () => {
    await page.getByRole('button', { name: 'Activity' }).click();
    await page.getByRole('dialog', { name: 'Activity' }).getByRole('button', { name: 'Māori', exact: true }).click();
    await expectTodaySourceSummary(page, 'Direct 0 · Random 0 · Daily 1');
  };
  await expectOneCredit();
  await expect.poll(() => page.evaluate(() =>
    Object.keys(localStorage).some(key => key.startsWith('quiz-activity:pending:')))).toBe(false);
  await page.evaluate(() => {
    const key = 'quiz.daily.2026-12-22';
    const session = JSON.parse(localStorage.getItem(key)!);
    session.pendingActivity = [{
      id: `${session.attemptId}:0:grade`, date: '2026-12-22', quiz: 'maori', credits: 1, dailyComplete: false,
    }];
    localStorage.setItem(key, JSON.stringify(session));
  });
  await page.reload();
  await expectOneCredit();
});

test('Languages Random reads saved Māori passes and scores unlocked sentences and words', async ({ page }) => {
  const [chapter] = maoriChapters;
  const passed = Object.fromEntries([...chapter.groups.map(group => group.id), `${chapter.id}:final`]
    .flatMap(id => [[`${id}:en-mi`, true], [`${id}:mi-en`, true]]));
  const questions = chooseRandomQuizQuestions(10, 'languages', () => 0.76, {}, undefined, passed)
    .filter(question => question.kind === 'maori');
  const scored = questions.find(question => question.groupId === 'review-1-2');
  expect(scored).toBeDefined();
  expect(questions.some(question => !question.groupId.startsWith('review-'))).toBe(true);
  await page.addInitScript(({ key, passed }) => {
    Math.random = () => 0.76;
    localStorage.setItem(key, JSON.stringify({ version: 1, passed }));
  }, { key: maoriStorageKey, passed });
  await page.goto('./');
  await page.getByRole('region', { name: 'Languages' }).getByRole('button', { name: 'Random', exact: true }).click();

  for (const [index, question] of questions.entries()) {
    const prompt = question.direction === 'en-mi' ? question.word.english : question.word.maori;
    await expect(page.locator('#prompt span')).toHaveText(prompt);
    if (index === 0) await expect(page.locator('#answer')).toHaveAttribute('autocorrect', 'off');
    await answer(page, question, question !== scored);
    if (question === scored) await expect(page.getByRole('status')).toContainText('Correct!');
    await page.getByRole('button', { name: index === 9 ? 'See your score' : 'Next question' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Your score: 1 out of 10' })).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).passed, maoriStorageKey)).toEqual(passed);
  await page.goto('./');
  await page.getByRole('button', { name: 'Activity' }).click();
  const activity = page.getByRole('dialog', { name: 'Activity' });
  await activity.getByRole('button', { name: 'Māori', exact: true }).click();
  await expectTodaySourceSummary(page, 'Direct 0 · Random 1 · Daily 0');
  await expect(activity.getByRole('button', { name: 'Random', exact: true })).toHaveCount(0);
});
