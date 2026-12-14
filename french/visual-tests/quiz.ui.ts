import { expect, test } from '@playwright/test';
import { worldCapitalQuestions, worldFlagQuestions } from '../src/quiz/questions';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

for (const width of [320, 1280]) {
  test(`answer and replay the ten question capitals quiz at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    const heading = page.getByRole('heading');
    await expect(heading).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.getByLabel('Category').selectOption('world-capitals');
    await page.getByRole('button', { name: 'Start quiz' }).click();

    const answer = page.getByRole('textbox', { name: 'Your answer' });
    const feedback = page.getByRole('status');
    const progress = page.locator('.progress');

    await answer.click();
    await expect(feedback).toBeEmpty();
    await expect(progress).toHaveText('Question 1 of 10');
    await answer.fill('definitely not a capital');
    await answer.press('Enter');
    const firstPrompt = await heading.innerText();
    const first = worldCapitalQuestions.find(question => question.clues[0].text === firstPrompt);
    expect(first).toBeDefined();
    await expect(feedback).toHaveText(`Not quite. The correct answer is ${first!.answer.accepted[0]}.`);
    await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible();
    await page.getByRole('button', { name: 'Next question' }).click();

    // A blank submission reveals the answer and still advances through the quiz.
    await answer.focus();
    await answer.press('Enter');
    await expect(feedback).toContainText('The answer is');
    await page.getByRole('button', { name: 'Next question' }).click();

    for (let index = 2; index < 10; index++) {
      await expect(progress).toHaveText(`Question ${index + 1} of 10`);
      const prompt = await heading.innerText();
      const question = worldCapitalQuestions.find(item => item.clues[0].text === prompt);
      expect(question).toBeDefined();
      await answer.fill(question!.answer.accepted[0]);
      await answer.press('Enter');
      await expect(feedback).toContainText('Correct!');
      const buttonName = index === 9 ? 'See your score' : 'Next question';
      await page.getByRole('button', { name: buttonName }).click();
    }

    await expect(page.getByRole('heading', { name: 'Your score: 8 out of 10' })).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(answer).toHaveValue('');
    await expect(answer).toBeEditable();
    await expect(progress).toHaveText('Question 1 of 10');
    await page.getByRole('button', { name: 'Change category' }).click();
    await expect(page.getByRole('heading', { name: 'Choose your quiz' })).toBeVisible();
    await page.getByLabel('Category').selectOption('world-flags');
    await page.getByRole('button', { name: 'Start quiz' }).click();
    await expect(page.getByRole('img', { name: 'Country flag' })).toBeVisible();
  });
}

test('the flags category shows a flag and accepts a case-insensitive country name', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Category').selectOption('world-flags');
  await page.getByRole('button', { name: 'Start quiz' }).click();

  const flag = page.getByRole('img', { name: 'Country flag' });
  await expect(flag).toBeVisible();
  const source = await flag.getAttribute('src');
  const question = worldFlagQuestions.find(item => source?.endsWith(`/${item.flagCode}.png`));
  expect(question).toBeDefined();

  await page.getByRole('textbox', { name: 'Your answer' }).fill(question!.answer.accepted[0].toUpperCase());
  await page.getByRole('textbox', { name: 'Your answer' }).press('Enter');
  await expect(page.getByRole('status')).toContainText('Correct!');
  await page.getByRole('button', { name: 'Change category' }).click();
  await expect(page.getByRole('heading', { name: 'Choose your quiz' })).toBeVisible();
});
