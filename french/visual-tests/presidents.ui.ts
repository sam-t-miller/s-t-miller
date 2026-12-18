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

    const answers = [
      ['1789–1799', '1789–1793', '1793–1797'],
      ['1789–1799', '1793–1797', '1793–1797'],
      ['1800–1824', '1801–1805', '1805–1809'],
      ['1800–1824', '1809–1813', '1813–1817'],
      ['1800–1824', '1817–1821', '1821–1825'],
      ['1825–1849', '1825–1829', '1825–1829'],
      ['1825–1849', '1829–1833', '1833–1837'],
      ['1825–1849', '1837–1841', '1837–1841'],
      ['1825–1849', 'Mar–Apr 1841', 'Mar–Apr 1841'],
      ['1825–1849', '1841–1845', '1841–1845'],
    ];
    const periods = page.getByRole('group', { name: 'Periods' });
    const timeline = page.getByRole('group', { name: 'Presidential terms' });
    const term = (dates: string) => timeline.getByRole('button', { name: dates, exact: true });
    const check = page.getByRole('button', { name: 'Check answer' });
    const reveal = page.getByRole('button', { name: 'Reveal answer' });
    await expect(input).toHaveCount(0);
    for (const [index, [period, first, last]] of answers.entries()) {
      await expect(page.getByText(`Question ${index + 1} of 10`)).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveCount(3);
      await expect(timeline).toHaveCount(0);
      await expect(reveal).toBeVisible();
      if (index === 2) {
        await reveal.click();
        await expect(feedback).toContainText('The answer is 1801–1809.');
        await expect(page.getByRole('list', { name: 'Correct terms' })).toContainText('1805–1809');
      } else {
        await periods.getByRole('button', { name: period }).click();
        await expect(page.getByRole('heading', { name: period })).toBeFocused();
        if (index === 0) {
          await term(first).focus();
          await term(first).press('Space');
          await expect(reveal).toBeVisible();
          await term(first).press('Tab');
          await expect(term(last)).toBeFocused();
          await term(last).press('Space');
        } else {
          await term(first).click();
          await term(last).click();
        }
        await expect(timeline.locator('[aria-pressed="true"]')).toHaveCount(first === last ? 1 : 2);
        await expect(check).toBeInViewport();
        await check.click();
        await expect(feedback).toContainText(index === 1 ? 'Not quite. The correct answer is 1797–1801.' : 'Correct!');
        if (index === 1) {
          await expect(page.getByRole('list', { name: 'Correct terms' })).toContainText('1797–1801');
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.getByRole('button', { name: index === 9 ? 'See your score' : 'Next question' }).click();
    }
    await expect(page.getByText('Your score: 8 out of 10')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(periods.getByRole('button')).toHaveCount(10);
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


test('History random can grade terms picked in two periods', async ({ page }) => {
  const questionId = 'president-4-mar-1817-years';
  const masteredPresidents = Object.fromEntries(
    presidentQuestions.filter(q => q.id !== questionId).map(q => [q.id, Array(5).fill(true)]),
  );
  await page.addInitScript(({ key, attempts }) => {
    Math.random = () => 0;
    localStorage.setItem(key, JSON.stringify(attempts));
  }, { key: progressKey, attempts: masteredPresidents });
  await page.goto('./');
  await page.getByRole('region', { name: 'History' }).getByRole('button', { name: 'Random' }).click();
  await expect(page.getByRole('heading', { name: 'James Monroe' })).toBeVisible();
  const timeline = page.getByRole('group', { name: 'Presidential terms' });
  await page.getByRole('button', { name: '1800–1824' }).click();
  await expect(timeline.getByRole('button', { name: '1797–1801' })).toBeVisible();
  await timeline.getByRole('button', { name: '1817–1821', exact: true }).click();
  await page.getByRole('button', { name: 'All periods' }).click();
  await page.getByRole('button', { name: '1825–1849' }).click();
  await expect(page.getByText('First term', { exact: true })).toBeVisible();
  await timeline.getByRole('button', { name: '1821–1825', exact: true }).click();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('status')).toContainText('Correct! The answer is 1817–1825.');
  const correct = page.getByRole('list', { name: 'Correct terms' });
  await expect(correct.getByRole('listitem')).toHaveText(['1817–1821', '1821–1825']);
  const attempts = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  expect(attempts[questionId]).toEqual([true]);
});
