import { expect, test } from '@playwright/test';
import { countryCodes } from '../src/quiz/flags';
import { populations } from '../src/quiz/population/populations';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

test('rank, reveal, swap and replay five countries', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./');
  await page.getByRole('link', { name: 'Population', exact: true }).click();
  const tray = page.getByRole('group', { name: 'Countries' });
  const rank = (n: number) => page.locator(`[data-rank="${n}"]`);
  await expect(tray.getByRole('button')).toHaveCount(5);
  await expect(page.locator('.population')).toHaveCount(0);
  const countries = (await tray.locator('.name').allTextContents())
    .map(name => ({ name, population: populations[countryCodes[name]] }))
    .sort((a, b) => b.population - a.population);
  const card = (i: number) => tray.getByRole('button', { name: countries[i].name, exact: true });

  await card(0).dragTo(rank(2));
  await expect(rank(2)).toHaveClass(/incorrect/);
  await expect(rank(2)).toContainText(countries[0].population.toLocaleString('en'));
  await expect(page.locator('.population')).toHaveCount(1);
  await card(1).dragTo(rank(1));
  await expect(rank(1)).toHaveClass(/incorrect/);

  for (const i of [2, 3, 4]) {
    await card(i).press('Enter');
    await rank(i + 1).press('Space');
    await expect(rank(i + 1)).toHaveClass(/\bcorrect\b/);
  }
  await expect(page.getByRole('button', { name: 'Play again' })).toHaveCount(0);
  await rank(2).dragTo(rank(1));
  await expect(page.getByRole('status')).toContainText('5 out of 5 correct');
  await expect(page.locator('.correct')).toHaveCount(5);
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(tray.getByRole('button')).toHaveCount(5);
  await expect(page.locator('.population')).toHaveCount(0);
});

test.describe('phone controls', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

  test('the whole board fits and accepts touch dragging and tapping', async ({ page }) => {
    await page.goto('population.html');
    const cards = page.getByRole('group', { name: 'Countries' }).getByRole('button');
    const slots = page.getByRole('group', { name: 'Population ranks' }).getByRole('button');
    await expect(cards.last()).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

    const from = (await cards.last().boundingBox())!;
    const to = (await slots.first().boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const x = from.x + from.width / 2;
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from.y + 15 }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: to.y + 15 }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(slots.first().locator('.population')).toBeVisible();
    await cards.first().tap();
    await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
    await slots.last().tap();
    await expect(slots.last().locator('.population')).toBeVisible();
    await expect(cards).toHaveCount(3);
  });
});
