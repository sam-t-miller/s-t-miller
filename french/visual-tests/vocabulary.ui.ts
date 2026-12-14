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

test('tier controls show vocabulary in 50 word pages', async ({ page }) => {
  await page.goto('/');

  // The range and tier total are siblings; assert against their shared label.
  const count = page.locator('.count');
  const rows = page.locator('.word-row');
  const tier100 = page.getByRole('button', { name: 'Top 100 words' });
  await expect(tier100).toBeEnabled();
  await expect(tier100).toHaveAttribute('aria-pressed', 'true');
  await expect(count).toContainText('Showing 1–50 of 100');
  await expect(rows).toHaveCount(50);
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).first().click();
  await expect(count).toContainText('Showing 51–100 of 100');
  await expect(rows).toHaveCount(50);
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Previous', exact: true }).first().click();

  for (const tier of [250, 500, 1000]) {
    const button = page.getByRole('button', { name: `Top ${tier.toLocaleString()} words` });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(count).toContainText(`Showing 1–50 of ${tier}`);
    await expect(rows).toHaveCount(50);
    await expect(tier100).toHaveAttribute('aria-pressed', 'false');
  }
});
