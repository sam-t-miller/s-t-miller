import { expect, test } from '@playwright/test';

test('the quiz starts above the vocabulary list without scrolling', async ({ page }) => {
  await page.goto('/');

  const sections = page.getByRole('main').getByRole('heading', { level: 2 });
  await expect(sections).toHaveText(['Practise', 'Browse words']);

  const startQuiz = page.getByRole('button', { name: 'Start a quiz' });
  await expect(startQuiz).toBeInViewport();
  await startQuiz.click();
  await expect(page.getByText('Question 1 of 10')).toBeVisible();
});

test('tier controls change the displayed list to each complete vocabulary tier', async ({ page }) => {
  await page.goto('/');

  const count = page.locator('.count strong');
  const rows = page.locator('.word-row');
  const tier100 = page.getByRole('button', { name: 'Top 100 words' });
  await expect(tier100).toBeEnabled();
  await expect(tier100).toHaveAttribute('aria-pressed', 'true');
  await expect(count).toHaveText('100');
  await expect(rows).toHaveCount(100);

  for (const tier of [250, 500, 1000]) {
    const button = page.getByRole('button', { name: `Top ${tier.toLocaleString()} words` });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(count).toHaveText(String(tier));
    await expect(rows).toHaveCount(tier);
    await expect(tier100).toHaveAttribute('aria-pressed', 'false');
  }
});
