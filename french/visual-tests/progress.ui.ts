import { expect, test } from '@playwright/test';
import { progressKey } from '../src/quiz/progress';
import { worldCapitalQuestions } from '../src/quiz/questions';
import { headlines } from '../src/quiz/history/headlines';
import { historyId } from '../src/quiz/history/questions';
import { countryNames, finderId, regions } from '../src/quiz/country-regions';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

test('a capitals answer can only be submitted once, then five successes retire the question', async ({ page }) => {
  const [first] = worldCapitalQuestions;
  await page.goto('./');
  await page.evaluate(({ key, ids }) => {
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(ids.map(id => [id, Array(5).fill(true)]))));
  }, { key: progressKey, ids: worldCapitalQuestions.slice(1).map(q => q.id) });
  const start = page.getByRole('button', { name: 'Capitals' });
  const openCapitals = async () => {
    await start.click();
    await page.getByRole('button', { name: 'Start quiz', exact: true }).click();
  };
  await openCapitals();
  const answer = page.getByRole('textbox');
  await expect(page.getByText('Question 1 of 1')).toBeVisible();
  await answer.press('Enter');
  await expect(page.getByRole('status')).toContainText('The answer is');
  await expect(answer).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'See your score' }).click();
  await page.reload();
  expect(await page.evaluate(({ key, id }) => JSON.parse(localStorage.getItem(key)!)[id],
    { key: progressKey, id: first.id })).toEqual([false]);
  await openCapitals();
  for (let i = 0; i < 5; i++) {
    await answer.fill(first.answer.accepted[0]);
    await answer.press('Enter');
    await page.getByRole('button', { name: 'See your score' }).click();
    await page.getByRole('button', { name: 'Play again' }).click();
  }
  await expect(page.getByRole('heading', { name: 'All questions mastered!' })).toBeVisible();
  await page.getByRole('link', { name: 'Choose another quiz' }).click();
  await start.click();
  await expect(page.getByText('All questions in this region are mastered.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start quiz', exact: true })).toBeDisabled();
});

test('history and country finder retire the last year and country on replay', async ({ page }) => {
  await page.goto('./');
  const ids = [
    ...Object.keys(headlines).map(year => historyId(Number(year))),
    ...regions.flatMap(r => r.codes.map(finderId)),
  ];
  await page.evaluate(({ key, ids, last }) => {
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(ids.map(id =>
      [id, Array(last.includes(id) ? 4 : 5).fill(true)]))));
  }, { key: progressKey, ids, last: [historyId(1800), finderId('NZ')] });
  await page.goto('history.html');
  await page.getByRole('combobox', { name: 'Jump to year' }).selectOption('1800');
  await page.getByRole('button', { name: 'Check year' }).click();
  await page.getByRole('button', { name: 'See your score' }).click();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByText('All years mastered!')).toBeVisible();

  await page.goto('countries.html');
  await page.getByRole('button', { name: 'New Zealand', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'See your score' }).click();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByText('All countries mastered!')).toBeVisible();
});

test('a wrong tap records only the requested country and leaves later targets unseen', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.999; });
  await page.goto('countries.html');
  const chips = page.locator('.chip');
  await expect(chips).toHaveCount(4);
  const targets = (await chips.allTextContents()).map(chip =>
    Object.keys(countryNames).find(code => countryNames[code] === chip.slice(2))!);
  await page.getByRole('button', { name: countryNames[targets[0]], exact: true }).press('Enter');
  await page.getByRole('button', { name: /Ocean/ }).press('Space');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey)).toEqual({
    [finderId(targets[0])]: [true],
    [finderId(targets[1])]: [false],
  });
});
