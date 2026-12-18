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
    const clues = page.getByRole('list', { name: 'Clues' });
    await expect(clues.getByRole('listitem')).toHaveCount(3);
    await expect(clues.getByText(/Whiskey Rebellion/)).toBeVisible();

    const answers = [
      ['1789–1793', '1793–1797'],
      ['1793–1797', '1793–1797'],
      ['1801–1805', '1805–1809'],
      ['1809–1813', '1813–1817'],
      ['1817–1821', '1821–1825'],
      ['1825–1829', '1825–1829'],
      ['1829–1833', '1833–1837'],
      ['1837–1841', '1837–1841'],
      ['Mar–Apr 1841', 'Mar–Apr 1841'],
      ['1841–1845', '1841–1845'],
    ] as const;
    const firstWheel = page.getByRole('slider', { name: 'First term' });
    const lastWheel = page.getByRole('slider', { name: 'Last term' });
    const check = page.getByRole('button', { name: 'Check answer' });
    const reveal = page.getByRole('button', { name: 'Reveal answer' });
    await expect(input).toHaveCount(0);
    for (const [index, [first, last]] of answers.entries()) {
      await expect(page.getByText(`Question ${index + 1} of 10`)).toBeVisible();
      await expect(firstWheel).toHaveAttribute('aria-valuetext', '1789–1793');
      await expect(lastWheel).toHaveCount(0);
      await expect(reveal).toBeVisible();
      if (index === 2) {
        await reveal.click();
        await expect(feedback).toContainText('The answer is 1801–1809.');
        await expect(page.getByRole('list', { name: 'Correct terms' })).toContainText('1805–1809');
      } else {
        const firstIndex = presidentialTerms.findIndex(term => term.label === first);
        const lastIndex = presidentialTerms.findIndex(term => term.label === last);
        for (let i = 0; i < firstIndex; i++) await firstWheel.press('ArrowRight');
        await expect(firstWheel).toHaveAttribute('aria-valuetext', first);
        await expect(firstWheel).toBeInViewport({ ratio: 1 });
        await page.getByRole('button', { name: 'Use first term' }).click();
        await expect(lastWheel).toBeFocused();
        await expect(lastWheel).toHaveAttribute('aria-valuemin', String(firstIndex));
        await expect(lastWheel).toHaveAttribute('aria-valuemax', String(firstIndex + 5));
        const finish = page.getByRole('button', { name: firstIndex === lastIndex ? 'Stop at one' : 'Use last term' });
        if (firstIndex !== lastIndex) await expect(lastWheel).toHaveAttribute('aria-valuetext', last);
        await expect(finish).toBeInViewport({ ratio: 1 });
        await finish.click();
        await expect(finish).toHaveAttribute('aria-pressed', 'true');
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
    await expect(firstWheel).toHaveAttribute('aria-valuetext', '1789–1793');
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


test('History random narrows the last-term choices and can change the first pick', async ({ page, context }) => {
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
  const firstWheel = page.getByRole('slider', { name: 'First term' });
  const lastWheel = page.getByRole('slider', { name: 'Last term' });
  const useFirst = page.getByRole('button', { name: 'Use first term' });
  await expect(firstWheel).toBeInViewport({ ratio: 1 });
  await firstWheel.press('End');
  await expect(firstWheel).toHaveAttribute('aria-valuetext', '2025–present');
  await useFirst.click();
  await expect(lastWheel).toHaveAttribute('aria-valuemin', '68');
  await expect(lastWheel).toHaveAttribute('aria-valuemax', '68');
  await expect(page.getByRole('button', { name: 'Use last term' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Change first' }).click();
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
  await expect(firstWheel).not.toHaveAttribute('aria-valuetext', '1789–1793');
  const image = firstWheel.locator('.scene');
  await expect(image).toBeVisible();
  await firstWheel.press('End');
  await expect(image).toHaveAttribute('alt', 'Connected world');

  await firstWheel.press('Home');
  const input = await context.newCDPSession(page);
  const time = Date.now() / 1000;
  const startX = rim.x + rim.width * .88;
  const endX = rim.x + rim.width * .12;
  const y = rim.y + rim.height * .45;
  await input.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startX, y, button: 'left', buttons: 1, clickCount: 1, timestamp: time });
  await input.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: endX, y, buttons: 1, timestamp: time + .016 });
  await input.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: endX, y, button: 'left', clickCount: 1, timestamp: time + .02 });
  await expect.poll(async () => Number(await firstWheel.getAttribute('aria-valuenow'))).toBeGreaterThan(58);
  await expect(firstWheel).not.toHaveClass(/coasting/);

  await page.getByRole('combobox', { name: 'Jump to era' }).selectOption({ label: '1789–1824' });
  await firstWheel.press('Home');
  await firstWheel.press('PageUp');
  await firstWheel.press('ArrowRight');
  await expect(firstWheel).toHaveAttribute('aria-valuetext', '1817–1821');
  await useFirst.click();
  await expect(lastWheel).toHaveAttribute('aria-valuetext', '1821–1825');
  await expect(lastWheel).toHaveAttribute('aria-valuemax', '12');
  await page.getByRole('button', { name: 'Use last term' }).click();
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('status')).toContainText('Correct! The answer is 1817–1825.');
  const correct = page.getByRole('list', { name: 'Correct terms' });
  await expect(correct.getByRole('listitem')).toHaveText(['1817–1821', '1821–1825']);
  const attempts = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
  expect(attempts[questionId]).toEqual([true]);
});
