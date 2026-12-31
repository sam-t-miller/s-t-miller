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

test('French writing answers disable autocorrect', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/English → French/).click();
  await page.getByRole('button', { name: 'Start a quiz' }).click();
  await expect(page.getByRole('textbox', { name: 'Your answer in French' })).toHaveAttribute('autocorrect', 'off');
});

test('tier controls show vocabulary in 50 word pages', async ({ page }) => {
  await page.goto('/');

  // The range and tier total are siblings; assert against their shared label.
  const count = page.locator('.count');
  const rows = page.locator('.word-row');
  const pagination = page.getByRole('navigation', { name: 'Vocabulary pages above list' });
  const pageLabel = pagination.locator('span');
  const tier100 = page.getByRole('button', { name: 'Top 100 words' });
  await expect(tier100).toBeEnabled();
  await expect(tier100).toHaveAttribute('aria-pressed', 'true');
  await expect(count).toContainText('Showing 1–50 of 100');
  await expect(rows).toHaveCount(50);
  await expect(pageLabel).toHaveText('Page 1 of 2');
  await pagination.getByRole('button', { name: 'Next' }).click();
  await expect(count).toContainText('Showing 51–100 of 100');
  await expect(rows).toHaveCount(50);
  await expect(pageLabel).toHaveText('Page 2 of 2');
  await pagination.getByRole('button', { name: 'Previous' }).click();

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
