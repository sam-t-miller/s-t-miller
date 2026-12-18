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
    const clueSheet = page.getByRole('dialog', { name: 'Clues' });
    await expect(clueSheet).toBeHidden();
    await page.getByRole('button', { name: 'Clues', exact: true }).click();
    await expect(clueSheet.getByRole('listitem')).toHaveCount(3);
    await expect(clueSheet.getByText(/Whiskey Rebellion/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(clueSheet).toBeHidden();

    const answers = [
      [0, '1789–1793', '1793–1797'],
      [0, '1793–1797', '1793–1797'],
      [0, '1801–1805', '1805–1809'],
      [0, '1809–1813', '1813–1817'],
      [1, '1817–1821', '1821–1825'],
      [1, '1825–1829', '1825–1829'],
      [1, '1829–1833', '1833–1837'],
      [2, '1837–1841', '1837–1841'],
      [2, 'Mar–Apr 1841', 'Mar–Apr 1841'],
      [2, '1841–1845', '1841–1845'],
    ] as const;
    const browse = page.getByRole('slider', { name: 'Browse years' });
    const firstOptions = page.getByRole('group', { name: 'First term options' });
    const lastOptions = page.getByRole('group', { name: 'Last term options' });
    const check = page.getByRole('button', { name: 'Check answer' });
    const reveal = page.getByRole('button', { name: 'Reveal answer' });
    await expect(input).toHaveCount(0);
    for (const [index, [window, first, last]] of answers.entries()) {
      await expect(page.getByText(`Question ${index + 1} of 10`)).toBeVisible();
      await expect(browse).toHaveValue('0');
      await expect(lastOptions).toHaveCount(0);
      await expect(reveal).toBeVisible();
      if (index === 2) {
        await reveal.click();
        await expect(feedback).toContainText('The answer is 1801–1809.');
        await expect(page.getByRole('list', { name: 'Correct terms' })).toContainText('1805–1809');
      } else {
        for (let pageIndex = 0; pageIndex < window; pageIndex++) await browse.press('ArrowRight');
        const firstTerm = firstOptions.getByRole('button', { name: first, exact: true });
        await expect(firstOptions.getByRole('button').last()).toBeInViewport({ ratio: 1 });
        if (index === 0) {
          await firstTerm.press('Space');
          await expect(page.getByRole('heading', { name: 'Last term', exact: true })).toBeFocused();
        } else {
          await firstTerm.click();
        }
        await expect(lastOptions.getByRole('button')).toHaveCount(6);
        await expect(lastOptions.getByRole('button').last()).toBeInViewport({ ratio: 1 });
        await expect(browse).toHaveCount(0);
        const lastTerm = lastOptions.getByRole('button').filter({ hasText: last });
        await expect(lastTerm).toBeInViewport({ ratio: 1 });
        if (index === 0) await lastTerm.press('Space');
        else await lastTerm.click();
        await expect(lastTerm).toHaveAttribute('aria-pressed', 'true');
        await expect(check).toBeInViewport({ ratio: 1 });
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
    await expect(browse).toHaveValue('0');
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


test('History random narrows the last-term choices and can change the first pick', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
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
  const browse = page.getByRole('slider', { name: 'Browse years' });
  const firstOptions = page.getByRole('group', { name: 'First term options' });
  const lastOptions = page.getByRole('group', { name: 'Last term options' });
  await expect(firstOptions.getByRole('button').last()).toBeInViewport({ ratio: 1 });
  await browse.press('End');
  await expect(browse).toHaveAttribute('aria-valuetext', '2017–present');
  await firstOptions.getByRole('button', { name: '2025–present' }).click();
  await expect(lastOptions.getByRole('button')).toHaveCount(1);
  await expect(lastOptions.getByRole('button')).toContainText('Same term');
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await expect(browse).toHaveAttribute('aria-valuetext', '2017–present');
  await browse.press('Home');
  await page.getByRole('button', { name: 'Later years' }).click();
  await firstOptions.getByRole('button', { name: '1817–1821' }).click();
  await expect(lastOptions.getByRole('button')).toHaveText([
    /1817–1821/, '1821–1825', '1825–1829', '1829–1833', '1833–1837', '1837–1841',
  ]);
  await expect(browse).toHaveCount(0);
  await expect(lastOptions.getByRole('button').last()).toBeInViewport({ ratio: 1 });
  await lastOptions.getByRole('button', { name: '1821–1825' }).click();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('status')).toContainText('Correct! The answer is 1817–1825.');
  const correct = page.getByRole('list', { name: 'Correct terms' });
  await expect(correct.getByRole('listitem')).toHaveText(['1817–1821', '1821–1825']);
  const attempts = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  expect(attempts[questionId]).toEqual([true]);
});
