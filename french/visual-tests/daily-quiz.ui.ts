import { expect, test, type Page } from '@playwright/test';
import { finderId } from '../src/quiz/country-regions';
import { historyId } from '../src/quiz/history/questions';
import { maoriStorageKey } from '../src/quiz/maori-course';
import { progressKey } from '../src/quiz/progress';
import { chooseDailyQuizQuestions, chooseRandomQuizQuestions } from '../src/quiz/random-questions';

import { answer } from './quiz-answers';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

async function expectTodaySourceSummary(page: Page, summary: string) {
  const activity = page.getByRole('dialog', { name: 'Activity' });
  await activity.locator('.day[aria-current="date"]').click();
  const dayDetails = page.getByRole('dialog', { name: 'Today' });
  await expect(dayDetails.getByText(summary, { exact: true })).toBeVisible();
  await dayDetails.getByRole('button', { name: 'Close day details' }).click();
}

test('retries only missed questions and keeps the first-pass and retry scores', async ({ page }) => {
  test.setTimeout(60_000);
  const date = new Date(2026, 11, 19, 12);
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
  const countryCounts = questions
    .filter(question => question.kind === 'country-finder' && !missed.includes(question))
    .map(question => question.targets.length);
  const correctAnswers = 26 + countryCounts.reduce((credit, count) => credit + count - 1, 0);
  const populationCount = questions.filter(question => question.kind === 'population' && question !== missedPopulation).length;
  await activity.getByRole('button', { name: 'Population', exact: true }).click();
  await expectTodaySourceSummary(page, `Direct 0 · Random 0 · Daily ${populationCount}`);
  await activity.getByRole('button', { name: 'All quizzes', exact: true }).click();
  const today = activity.locator('.day[aria-current="date"]');
  await expect(today).toHaveAccessibleName(new RegExp(`\\b${correctAnswers} correct$`));
  await expect(today.locator('.patch')).toHaveCount(0);
  await activity.getByRole('button', { name: 'Country finder', exact: true }).click();
  const countriesFound = countryCounts.reduce((total, count) => total + count, 0);
  await expectTodaySourceSummary(page, `Direct 0 · Random 0 · Daily ${countriesFound}`);
  await activity.getByRole('button', { name: 'Māori', exact: true }).click();
  const maoriCount = questions.filter(question => question.kind === 'maori').length;
  await expectTodaySourceSummary(page, `Direct 0 · Random 0 · Daily ${maoriCount}`);
  await activity.getByRole('button', { name: 'Daily quiz', exact: true }).click();
  await expect(activity.getByRole('button', { name: /Daily quiz complete/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Activity' })).toBeFocused();
});

test('Languages Random reads saved Māori passes and scores unlocked words', async ({ page }) => {
  const passed = { '1.1:en-mi': true, '1.1:mi-en': true };
  const questions = chooseRandomQuizQuestions(10, 'languages', () => 0.999, {}, undefined, passed)
    .filter(question => question.kind === 'maori');
  await page.addInitScript(({ key, passed }) => {
    Math.random = () => 0.999;
    localStorage.setItem(key, JSON.stringify({ version: 1, passed }));
  }, { key: maoriStorageKey, passed });
  await page.goto('./');
  await page.getByRole('region', { name: 'Languages' }).getByRole('button', { name: 'Random', exact: true }).click();

  for (const [index, question] of questions.entries()) {
    const prompt = question.direction === 'en-mi' ? question.word.english : question.word.maori;
    await expect(page.locator('#prompt span')).toHaveText(prompt);
    await answer(page, question, index > 0);
    if (index === 0) await expect(page.getByRole('status')).toContainText('Correct!');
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
