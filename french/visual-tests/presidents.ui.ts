import { expect, test } from '@playwright/test';
import { progressKey } from '../src/quiz/progress';
import { presidentQuestions, presidentialTerms } from '../src/quiz/history/president-questions';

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
    const feedback = page.getByRole('status');
    const input = page.getByRole('textbox');
    await expect(page.getByText('30 Apr 1789 – 4 Mar 1797')).toBeVisible();
    await page.getByRole('button', { name: /George Washington/ }).click();
    await expect(feedback).toContainText('Correct! The answer is George Washington.');
    await page.getByRole('button', { name: 'Next question' }).click();
    await page.locator('fieldset[aria-labelledby="ballot-heading"] button').filter({ hasNotText: 'John Adams' }).first().click();
    await expect(feedback).toContainText('Not quite. The correct answer is John Adams.');

    await page.getByRole('link', { name: 'History quiz home' }).click();
    await tile.click();
    await page.getByRole('button', { name: 'President to years' }).click();
    await expect(page.getByRole('heading', { name: 'George Washington' })).toBeVisible();
    const clues = page.getByRole('list', { name: 'Clues' });
    await expect(clues.getByRole('listitem')).toHaveCount(3);
    await expect(clues.getByText(/Judiciary Act/)).toBeVisible();

    const answers = presidentialTerms.slice(0, 10).map(term => term.label);
    const wheel = page.getByRole('slider', { name: 'Choose the term' });
    await expect(input).toHaveCount(0);
    for (const [index, answer] of answers.entries()) {
      await expect(page.getByText(`Question ${index + 1} of 10`)).toBeVisible();
      if (index === 1) {
        await expect(clues.getByText(/Whiskey Rebellion/)).toBeVisible();
        await expect(clues.getByText(/Judiciary Act/)).toHaveCount(0);
      }
      const chosen = index === 1 ? answers[index + 1] : answer;
      const answerIndex = presidentialTerms.findIndex(term => term.label === chosen);
      await wheel.press('Home');
      for (let i = 0; i < answerIndex; i++) await wheel.press('ArrowRight');
      await expect(wheel).toHaveAttribute('aria-valuetext', chosen);
      await expect(wheel).toBeInViewport({ ratio: 1 });
      await wheel.locator('.seal').click();
      await expect(page.getByRole('status')).toContainText(index === 1 ? 'The answer was 1793–1797' : `Right on the mark ${answer}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.getByRole('button', { name: index === 9 ? 'See your score' : 'Next question' }).click();
    }
    await expect(page.getByText('Your score: 9 out of 10')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(wheel).toHaveAttribute('aria-valuetext', '1789–1793');
  });
}

test('the full term prompt fits above the wheel on a phone', async ({ page }) => {
  const terms = presidentQuestions.filter(q => q.termRange);
  const length = (q: typeof terms[number]) => q.clues.map(clue => clue.text).join('').length;
  const longest = terms.reduce((a, b) => length(a) > length(b) ? a : b);
  await page.addInitScript(({ key, attempts }) => {
    localStorage.setItem(key, JSON.stringify(attempts));
  }, {
    key: progressKey,
    attempts: Object.fromEntries(terms.filter(q => q !== longest).map(q => [q.id, Array(5).fill(true)])),
  });
  await page.setViewportSize({ width: 390, height: 706 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Presidents', exact: true }).click();
  await page.getByRole('button', { name: 'President to years' }).click();

  const heading = page.getByRole('heading', { name: longest.clues[0].text });
  const clues = page.getByRole('list', { name: 'Clues' });
  const picker = page.getByRole('region', { name: 'Presidential term' });
  await expect(picker.getByRole('button', { name: /Earlier term|Later term/ })).toHaveCount(0);
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(clues).toBeInViewport({ ratio: 1 });
  const box = (await clues.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await picker.boundingBox())!.y + 1);
  await expect(page.getByRole('link', { name: 'History quiz home' })).toHaveAttribute('href', '/quiz/');
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('href', '/');
});

test('tap a year on the wheel to submit the presidential term', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await page.getByRole('button', { name: 'Presidents', exact: true }).click();
  await page.getByRole('button', { name: 'President to years' }).click();
  await page.getByRole('button', { name: 'Choose term 1789–1793 by tapping 1789' }).click();
  await expect(page.getByRole('status')).toContainText('Right on the mark 1789–1793');
});

test('History Random opens each Presidents direction and Headlines directly', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await page.getByRole('region', { name: 'History' }).getByRole('button', { name: 'Random' }).click();
  await expect(page.getByRole('heading', { name: 'Who was the US president?' })).toBeVisible();
  await expect(page.getByText('History · Presidents')).toBeVisible();
  await expect(page.getByText('Mark one candidate')).toHaveCount(0);
  await expect(page.getByRole('slider')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Your answer' }).fill('Washington');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('status')).toContainText('Correct!');
  await page.getByRole('button', { name: 'Next question' }).click();
  const wheel = page.getByRole('slider', { name: 'Choose the term' });
  await expect(page.getByText('Question 2 of 10')).toBeVisible();
  await expect(wheel).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await wheel.locator('.seal').press('Enter');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText('History / Headlines')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Quiz navigation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What year was it?' })).toBeFocused();
  await expect(page.getByRole('main')).toHaveCSS('position', 'fixed');
  await expect(page.getByText('Question 3 of 10')).toBeVisible();
  await page.getByRole('combobox', { name: 'Jump to year' }).selectOption('1801');
  await page.getByRole('button', { name: 'Check year' }).click();
  await expect(page.getByRole('status')).toHaveText(/^It was \d{4}\. Your guess of \d{4} was \d+ years? off\.$/);
  const next = page.getByRole('button', { name: 'Next question' });
  await expect(next).toBeFocused();
  await next.press('Enter');
  await expect(page.getByText('Question 4 of 10')).toBeVisible();
  await expect(page.getByRole('main')).toHaveCSS('position', 'static');
});


test('History random keeps the presidential term wheel playable', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  const questionId = 'president-4-mar-1817-years-1';
  const masteredPresidents = Object.fromEntries(
    presidentQuestions.filter(q => q.id !== questionId).map(q => [q.id, Array(5).fill(true)]),
  );
  await page.addInitScript(({ key, attempts }) => {
    Math.random = () => 0;
    localStorage.setItem(key, JSON.stringify(attempts));
  }, { key: progressKey, attempts: masteredPresidents });
  await page.goto('./');
  await page.getByRole('region', { name: 'History' }).getByRole('button', { name: 'Random' }).click();
  await expect(page.getByRole('heading', { name: 'James Monroe · first term' })).toBeVisible();
  const firstWheel = page.getByRole('slider', { name: 'Choose the term' });
  await expect(firstWheel).toBeInViewport({ ratio: 1 });
  await firstWheel.press('End');
  await expect(firstWheel).toHaveAttribute('aria-valuetext', '2025–present');
  await firstWheel.press('Home');

  // Drag the rim left from its top and verify that the preview advances.
  const rim = (await firstWheel.boundingBox())!;
  await page.mouse.move(rim.x + rim.width / 2, rim.y + 10);
  await page.mouse.down();
  await page.mouse.move(rim.x + rim.width / 5, rim.y + 38, { steps: 5 });
  const beforeRelease = Number(await firstWheel.getAttribute('aria-valuenow'));
  await page.mouse.up();
  await expect.poll(async () => Number(await firstWheel.getAttribute('aria-valuenow'))).toBeGreaterThan(beforeRelease);
  await expect(firstWheel).not.toHaveClass(/coasting/);
  await expect(firstWheel).not.toHaveAttribute('aria-valuetext', '2025–present');
  const image = firstWheel.locator('.scene');
  await expect(image).toBeVisible();
  await firstWheel.press('End');
  await expect(firstWheel.getByText('Connected world · 2025')).toBeVisible();

  await firstWheel.press('Home');
  const input = await context.newCDPSession(page);
  const flick = (await firstWheel.boundingBox())!;
  // The dial extends beyond the rotating year buttons. Start on that stationary edge
  // so pointer capture does not depend on where a year is during the Home transition.
  const startX = flick.x + flick.width - 4;
  const endX = flick.x + 4;
  const y = flick.y + flick.height * .35;
  await expect.poll(() => firstWheel.evaluate((dial, point) =>
    document.elementFromPoint(point.x, point.y) === dial, { x: startX, y },
  )).toBe(true);
  await page.mouse.move(startX, y);
  const time = Date.now() / 1000;
  await input.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startX, y, button: 'left', buttons: 1, clickCount: 1, timestamp: time });
  await input.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: endX, y, buttons: 1, timestamp: time + .016 });
  await input.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: endX, y, button: 'left', clickCount: 1, timestamp: time + .02 });
  await expect.poll(async () => Number(await firstWheel.getAttribute('aria-valuenow'))).toBeGreaterThan(58);
  await expect(firstWheel).not.toHaveClass(/coasting/);

  await firstWheel.press('Home');
  await firstWheel.press('PageUp');
  await firstWheel.press('ArrowRight');
  await expect(firstWheel).toHaveAttribute('aria-valuetext', '1817–1821');
  await firstWheel.locator('.seal').click();
  await expect(page.getByRole('status')).toContainText('Right on the mark 1817–1821');
  const attempts = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  expect(attempts[questionId]).toEqual([true]);
});
