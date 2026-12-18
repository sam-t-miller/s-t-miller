import { expect, test } from '@playwright/test';
import { progressKey } from '../src/quiz/progress';
import { presidentQuestions } from '../src/quiz/history/president-questions';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

for (const width of [320, 1280]) {
  test(`choose both Presidents modes and complete a round at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 480 : 800 });
    await page.addInitScript(() => { Math.random = () => 0; });
    await page.goto('./');
    const tile = page.getByRole('button', { name: 'Presidents', exact: true });
    await tile.click();
    await expect(page.getByRole('heading', { name: 'US presidents' })).toBeFocused();
    await page.getByRole('button', { name: 'Dates to president' }).click();
    const input = page.getByRole('textbox');
    const feedback = page.getByRole('status');
    await expect(page.getByText('30 Apr 1789 – 4 Mar 1797')).toBeVisible();
    await input.fill('Washington');
    await input.press('Enter');
    await expect(feedback).toContainText('Correct! The answer is George Washington.');
    await page.getByRole('button', { name: 'Next question' }).click();
    await input.fill('Adams');
    await input.press('Enter');
    await expect(feedback).toContainText('Not quite. The correct answer is John Adams.');

    await page.getByRole('link', { name: 'History quiz home' }).click();
    await tile.click();
    await page.getByRole('button', { name: 'President to years' }).click();
    await expect(page.getByRole('heading', { name: 'George Washington' })).toBeVisible();
    await expect(page.getByText(/Whiskey Rebellion/)).toBeVisible();

    const ranges = [[1, 2], [2, 2], [4, 5], [6, 7], [8, 9], [10, 10], [11, 12], [13, 13], [14, 14], [15, 15]];
    const timeline = page.getByRole('group', { name: 'Presidential terms' });
    const block = (term: number) => timeline.getByRole('button', { name: `Term ${term}`, exact: true });
    const check = page.getByRole('button', { name: 'Check answer' });
    const reveal = page.getByRole('button', { name: 'Reveal answer' });
    await expect(input).toHaveCount(0);
    await expect(timeline.getByRole('button')).toHaveCount(69);
    await expect(timeline).not.toContainText('1789');
    for (const [index, [first, last]] of ranges.entries()) {
      await expect(page.getByText(`Question ${index + 1} of 10`)).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveCount(3);
      await expect(timeline.locator('[aria-pressed="true"]')).toHaveCount(0);
      await expect(reveal).toBeVisible();
      if (index === 0) {
        await block(first).focus();
        await block(first).press('Space');
        await expect(reveal).toBeVisible();
        await block(first).press('ArrowRight');
        await expect(block(last)).toBeFocused();
        await block(last).press('Space');
      } else if (index !== 2) {
        await block(first).click();
        await block(last).click();
      }
      if (index === 2) {
        await reveal.click();
        await expect(feedback).toContainText('The answer is 1801–1809.');
      } else {
        await expect(timeline.locator('[aria-pressed="true"]')).toHaveCount(last - first + 1);
        await expect(check).toBeInViewport();
        await check.click();
        await expect(feedback).toContainText(index === 1 ? 'Not quite. The correct answer is 1797–1801.' : 'Correct!');
        if (index === 1) {
          await expect(timeline.getByRole('button', { name: 'Term 3, part of the correct answer', exact: true })).toBeDisabled();
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.getByRole('button', { name: index === 9 ? 'See your score' : 'Next question' }).click();
    }
    await expect(page.getByText('Your score: 8 out of 10')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(timeline.getByRole('button')).toHaveCount(69);
    await expect(reveal).toBeVisible();
  });
}

test('History random includes playable Presidents questions', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await page.getByRole('region', { name: 'History' }).getByRole('button', { name: 'Random' }).click();
  await expect(page.getByText('History · Presidents')).toBeVisible();
  await page.getByRole('textbox').fill('Washington');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('status')).toContainText('Correct!');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText('History · Headlines')).toBeVisible();
});


test('History random can grade a presidential term selection', async ({ page }) => {
  const masteredNames = Object.fromEntries(
    presidentQuestions.filter(q => q.presidentMode === 'name').map(q => [q.id, Array(5).fill(true)]),
  );
  await page.addInitScript(({ key, attempts }) => {
    Math.random = () => 0;
    localStorage.setItem(key, JSON.stringify(attempts));
  }, { key: progressKey, attempts: masteredNames });
  await page.goto('./');
  await page.getByRole('region', { name: 'History' }).getByRole('button', { name: 'Random' }).click();
  await expect(page.getByRole('heading', { name: 'George Washington' })).toBeVisible();
  const timeline = page.getByRole('group', { name: 'Presidential terms' });
  await timeline.getByRole('button', { name: 'Term 2', exact: true }).click();
  await timeline.getByRole('button', { name: 'Term 1', exact: true }).click();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('status')).toContainText('Correct! The answer is 1789–1797.');
  const attempts = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  expect(attempts['president-30-apr-1789-years']).toEqual([true]);
});
