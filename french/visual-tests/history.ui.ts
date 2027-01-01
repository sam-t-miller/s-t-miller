import { expect, test } from '@playwright/test';
import { headlines } from '../src/quiz/history/headlines';
import { initialHistoryYear } from '../src/quiz/history/questions';
import { chooseTimelineEvents } from '../src/quiz/history/timeline';
import { answer } from './quiz-answers';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

test('Timeline deals eleven boards without reusing a year', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  const titleYears = new Map(Object.entries(headlines).flatMap(([year, events]) =>
    events.map(event => [event.title, year] as const)));
  const cards = page.getByRole('group', { name: 'Events' }).locator('.name');
  const seen = new Set<string>();

  for (let round = 0; round < 11; round++) {
    await page.goto('timeline.html');
    await expect(cards).toHaveCount(5);
    for (const title of await cards.allTextContents()) {
      const year = titleYears.get(title);
      expect(year).toBeDefined();
      expect(seen.has(year!)).toBe(false);
      seen.add(year!);
    }
  }
});

test.describe('event summaries', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

  test('Timeline loads an article on each opening after revealing the years', async ({ page }) => {
    const events = chooseTimelineEvents(() => 0);
    const earliest = [...events].sort((a, b) => a.year - b.year)[0];
    const article = 'Article content for the timeline quiz. '.repeat(45).trim();
    let requests = 0;
    let respond: () => void = () => {};
    const waitForResponse = new Promise<void>(resolve => { respond = resolve; });
    await page.route('https://en.wikipedia.org/w/api.php?*', async route => {
      requests++;
      const params = new URL(route.request().url()).searchParams;
      if (requests === 1) {
        expect(params.get('titles')).toBe('Battle of Marengo');
        await waitForResponse;
        await route.fulfill({ json: { query: { pages: [{ pageid: 157671, title: 'Battle of Marengo', extract: article }] } } });
      } else if (requests === 2) {
        await route.abort();
      } else {
        await route.fulfill({ json: { batchcomplete: true } });
      }
    });
    await page.addInitScript(() => { Math.random = () => 0; });
    await page.goto('timeline.html');
    await expect(page.locator('[aria-haspopup="dialog"]')).toHaveCount(0);
    await answer(page, { kind: 'timeline', events });
    expect(requests).toBe(0);

    const cards = page.getByRole('group', { name: 'Timeline positions' }).getByRole('button');
    const card = cards.first();
    await expect(cards).toHaveCount(5);
    await expect(card).toContainText(earliest.title);
    await card.tap();
    const dialog = page.getByRole('dialog', { name: earliest.title });
    try {
      await expect(dialog.getByRole('status')).toHaveText('Loading from Wikipedia…');
    } finally {
      respond();
    }
    await expect(dialog.getByText(article)).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Battle of Marengo' })).toHaveAttribute('href', 'https://en.wikipedia.org/?curid=157671');
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(card).toBeFocused();
    await card.press('Enter');
    await expect(dialog.getByRole('status')).toHaveText('Couldn’t load the event details.');
    await expect(dialog.getByText(article)).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Close event details' }).tap();
    await cards.nth(1).tap();
    await expect(page.getByRole('dialog').getByRole('status')).toHaveText('No article found for this headline.');
    expect(requests).toBe(3);
  });

  test('tapping or using the keyboard opens one year-free summary at a time', async ({ page }) => {
    await page.goto('./history.html');
    const balloon = page.getByRole('slider', { name: 'Balloon year' });
    const jump = page.getByRole('combobox', { name: 'Jump to year' });
    const buttons = page.getByRole('listitem').getByRole('button');
    const popup = page.locator(':popover-open');
    await jump.selectOption('1800');
    await expect(popup).toHaveCount(0);
    await expect(buttons).toHaveCount(3);

    for (const button of await buttons.all()) {
      const title = await button.innerText();
      const clue = Object.values(headlines).flat().find(item => title.endsWith(item.title));
      if (!clue) throw new Error(`Unknown headline ${title}`);
      await button.tap();
      await expect(popup).toHaveCount(1);
      await expect(popup).toHaveText(clue.summary);
      await expect(popup).toBeInViewport({ ratio: 1 });
    }
    await buttons.last().tap();
    await expect(popup).toHaveCount(0);
    await buttons.first().press('Enter');
    await expect(popup).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(balloon).toHaveAttribute('aria-valuenow', '1800');
    await buttons.first().tap();
    await balloon.tap({ position: { x: 135, y: 80 } });
    await expect(popup).toHaveCount(0);

    await page.getByRole('button', { name: 'Check year' }).click();
    const next = page.getByRole('button', { name: 'Next question' });
    await buttons.last().tap();
    await expect(popup).toHaveCount(1);
    await next.press('Enter');
    await expect(popup).toHaveCount(0);
    await expect(balloon).toBeFocused();
  });
});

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

    const balloon = page.getByRole('slider', { name: 'Balloon year' });
    const jump = page.getByRole('combobox', { name: 'Jump to year' });
    const feedback = page.getByRole('status');
    const seen = new Set<number>();
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Question ${i + 1} of 10`)).toBeVisible();
      await expect(balloon).toHaveAttribute('aria-valuenow', String(initialHistoryYear));
      const items = page.getByRole('listitem');
      await expect(items).toHaveCount(3);
      const clues = await items.getByRole('button').allInnerTexts();
      const year = Number(Object.keys(headlines).find(key =>
        clues.every(text => headlines[Number(key)].some(clue => text.endsWith(clue.title)))));
      expect(year).toBeGreaterThanOrEqual(1800);
      expect(seen.has(year)).toBe(false);
      seen.add(year);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

      if (i === 0) {
        await jump.selectOption(String(year === 1800 ? 1801 : year - 1));
        await page.getByRole('button', { name: 'Check year' }).click();
        await expect(feedback).toContainText('1 year off');
      } else if (i === 1) {
        await jump.selectOption(String(year === 1800 ? 1801 : year - 1));
        await page.getByRole('button', { name: 'Check year' }).click();
      } else {
        await jump.selectOption(String(year));
        await page.getByRole('button', { name: 'Check year' }).click();
        await expect(feedback).toContainText('Spot on!');
      }
      await expect(feedback).toContainText(String(year));
      const next = page.getByRole('button', { name: i === 9 ? 'See your score' : 'Next question' });
      await expect(next).toBeFocused();
      await next.press('Enter');
    }
    await expect(page.getByText('You got 8 out of 10')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(balloon).toBeFocused();
    await expect(balloon).toHaveAttribute('aria-valuenow', String(initialHistoryYear));
    await expect(page.getByText('Question 1 of 10')).toBeVisible();
    await page.getByRole('link', { name: 'Quizzes' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a quiz' })).toBeVisible();
  });
}

test('the balloon flies with a touch drag and supports one-year adjustment', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./history.html');
  const balloon = page.getByRole('slider', { name: 'Balloon year' });
  const rect = (await balloon.boundingBox())!;
  const touch = await context.newCDPSession(page);
  const x = Math.round(rect.x + rect.width * .61);
  const y = Math.round(rect.y + rect.height / 2);
  const canopy = balloon.locator('.balloon');
  const { x: startX } = (await canopy.boundingBox())!;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 45, y }] });
  await expect.poll(async () => (await canopy.boundingBox())!.x).toBeGreaterThan(startX + 30);
  await expect(balloon).toHaveAttribute('aria-valuenow', String(initialHistoryYear));
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 45, y: y - 25 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const flownYear = Number(await balloon.getAttribute('aria-valuenow'));
  expect(flownYear).toBeGreaterThan(initialHistoryYear);
  await balloon.press('ArrowDown');
  await expect(balloon).toHaveAttribute('aria-valuenow', String(flownYear - 1));
  await balloon.press('Home');
  await expect(balloon).toHaveAttribute('aria-valuenow', '1800');
  await balloon.press('End');
  await expect(balloon).toHaveAttribute('aria-valuenow', '2026');
});
