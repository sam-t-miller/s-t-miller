import { expect, test } from '@playwright/test';
import { headlines } from '../src/quiz/history/headlines';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

for (const width of [320, 1280]) {
  test(`guess, skip and replay a history round at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await page.getByRole('link', { name: 'Headlines' }).click();
    await expect(page.getByText('History / Headlines')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What year was it?' })).toBeVisible();
    if (width === 320) {
      expect(await page.locator('main').evaluate(element => getComputedStyle(element).position)).toBe('fixed');
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800);
    }

    const input = page.getByRole('textbox');
    const feedback = page.getByRole('status');
    const seen = new Set<number>();
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Question ${i + 1} of 10`)).toBeVisible();
      await expect(input).toHaveValue('');
      const items = page.getByRole('listitem');
      await expect(items).toHaveCount(3);
      const clues = await items.allInnerTexts();
      const year = Number(Object.keys(headlines).find(key =>
        clues.every(text => headlines[Number(key)].some(clue => text.endsWith(clue)))));
      expect(year).toBeGreaterThanOrEqual(1800);
      expect(seen.has(year)).toBe(false);
      seen.add(year);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

      if (i === 0) {
        await input.fill('19');
        await input.press('Enter');
        await expect(feedback).toBeEmpty();
        await input.fill(String(year === 1800 ? 1801 : year - 1));
        await input.press('Enter');
        await expect(feedback).toContainText('1 year off');
      } else if (i === 1) {
        await expect(input).toHaveValue('');
        await input.press('Enter');
      } else {
        await input.fill(String(year));
        await input.press('Enter');
        await expect(feedback).toContainText('Spot on!');
      }
      await expect(feedback).toContainText(String(year));
      const next = page.getByRole('button', { name: i === 9 ? 'See your score' : 'Next question' });
      await expect(next).toBeFocused();
      await next.press('Enter');
    }
    await expect(page.getByText('You got 8 out of 10')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await expect(page.getByText('Question 1 of 10')).toBeVisible();
    await page.getByRole('link', { name: 'Quizzes' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a quiz' })).toBeVisible();
  });
}
