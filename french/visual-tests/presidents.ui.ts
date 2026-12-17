import { expect, test } from '@playwright/test';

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

    const answers = ['1789-1797', '', '1801 to 1809', '1809–1817', '1817–1825',
      '1825-1829', '1829-1837', '1837-1841', '1841', '1841-1845'];
    for (const [index, answer] of answers.entries()) {
      await expect(page.getByText(`Question ${index + 1} of 10`)).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveCount(3);
      await expect(input).toHaveValue('');
      await expect(input).toBeInViewport();
      await input.fill(answer);
      await input.press('Enter');
      await expect(feedback).toContainText(answer ? 'Correct!' : 'The answer is 1797–1801.');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.getByRole('button', { name: index === 9 ? 'See your score' : 'Next question' }).click();
    }
    await expect(page.getByText('Your score: 9 out of 10')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(input).toHaveAttribute('placeholder', 'YYYY–YYYY');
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
