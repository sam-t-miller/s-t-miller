import { expect, test } from '@playwright/test';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

for (const width of [320, 1280]) {
  test(`answer and replay the capitals quiz at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'What is the capital of New Zealand?' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    const answer = page.getByRole('textbox', { name: 'Your answer' });
    const check = page.getByRole('button', { name: 'Check answer' });
    const feedback = page.getByRole('status');
    await answer.fill('   ');
    await expect(check).toBeDisabled();
    await answer.fill('Auckland');
    await check.click();
    await expect(feedback).toContainText('Try again');
    await expect(answer).toBeFocused();
    await answer.fill(' wellington ');
    await expect(feedback).toBeEmpty();
    await answer.press('Enter');
    await expect(feedback).toHaveText('Correct! The answer is Wellington.');
    await expect(answer).not.toBeEditable();

    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(feedback).toBeEmpty();
    await expect(answer).toHaveValue('');
    await expect(answer).toBeFocused();
    await expect(answer).toBeEditable();
    await expect(check).toBeDisabled();
  });
}
