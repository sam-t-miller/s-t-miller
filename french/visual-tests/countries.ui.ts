import { expect, test } from '@playwright/test';
import { countryNames, regions } from '../src/quiz/country-regions';

test.use({ hasTouch: true, baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

test('a mobile quiz visits ten different regions and resets on replay', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('./');
  await page.getByRole('link', { name: /country finder/i }).click();
  const seen = new Set<string>();
  for (let question = 1; question <= 10; question++) {
    await expect(page.getByLabel(`Question ${question} of 10`)).toBeVisible();
    const name = await page.locator('.region').innerText();
    expect(seen.has(name)).toBe(false);
    seen.add(name);
    const region = regions.find(item => item.name === name)!;
    await expect(page.locator('[data-country]').first()).toBeVisible();
    const visible = await page.locator('[data-country]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-country')));
    expect(visible).toEqual(expect.arrayContaining(region.codes));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

    for (const chip of await page.locator('.chip').allTextContents()) {
      const choice = page.getByRole('button', { name: chip.replace('○ ', ''), exact: true });
      await choice.press('Enter');
    }
    await page.getByRole('button', { name: question < 10 ? /Next question/ : /See your score/ }).click();
  }
  await expect(page.getByRole('heading')).toHaveText('All done!');
  await expect(page.getByText('10 / 10 questions correct')).toBeVisible();
  await page.getByRole('button', { name: /Play again/ }).click();
  await expect(page.getByLabel('Question 1 of 10')).toBeVisible();
  await expect(page.locator('.chip.done')).toHaveCount(0);
});

test('neighboring countries fill the map and count as guesses', async ({ page }) => {
  const balkans = regions.findIndex(region => region.name === 'Balkans');
  await page.addInitScript(value => { Math.random = () => value; }, (balkans + 0.5) / regions.length);
  await page.goto('countries.html');
  await expect(page.locator('.region')).toHaveText('Balkans');
  await page.getByRole('button', { name: 'Hungary', exact: true }).press('Enter');
  await expect(page.locator('.prompt')).toContainText('That’s Hungary.');
  await expect(page.locator('.miss-mark')).toHaveCount(1);
});

test('a single miss ends a multi-country question and advances without retry', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.999; });
  await page.goto('countries.html');
  await expect(page.locator('.chip')).toHaveCount(4);
  const region = await page.locator('.region').innerText();
  const ocean = page.getByRole('button', { name: /Ocean/ });
  await ocean.press('Space');
  await expect(page.locator('.miss-mark')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /try again/i })).toHaveCount(0);
  const next = page.getByRole('button', { name: 'Next question', exact: true });
  await expect(next).toHaveCSS('background-color', 'rgb(24, 84, 69)');
  await next.click();
  await expect(page.getByLabel('Question 2 of 10')).toBeVisible();
  await expect(page.locator('.region')).not.toHaveText(region);
  await expect(page.locator('.miss-mark')).toHaveCount(0);

  for (let question = 2; question < 10; question++) {
    await ocean.press('Space');
    await next.click();
  }
  await ocean.press('Space');
  await page.getByRole('button', { name: 'See your score', exact: true }).click();
  await expect(page.getByText('0 / 10 questions correct')).toBeVisible();
});

for (const { code, offset, underneath } of [
  { code: 'VA', offset: 12, underneath: 'IT' },
  { code: 'VA', offset: 36, underneath: 'IT' },
  { code: 'BB', offset: 14, underneath: null },
]) {
  test(`tap ${offset}px from ${countryNames[code]} without covering the country`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const region = regions.find(item => item.codes.includes(code))!;
    await page.addInitScript(({ regionDraw, targetDraw, regionCount }) => {
      // Order the regions, then one target for the first question.
      let draw = 0;
      Math.random = () => ++draw <= regionCount ? regionDraw : draw === regionCount + 1 ? 0 : targetDraw;
    }, {
      regionCount: regions.length,
      regionDraw: (regions.indexOf(region) + 0.5) / regions.length,
      targetDraw: (region.codes.indexOf(code) + 0.5) / region.codes.length,
    });
    await page.goto('countries.html');
    await expect(page.locator('.chip')).toContainText(countryNames[code]);
    const path = page.locator(`[data-country="${code}"] path`);
    await expect(path).toBeVisible();
    await expect(page.locator('[data-country] circle')).toHaveCount(0);
    const point = await path.evaluate((node, offset) => {
      const box = node.getBoundingClientRect();
      const x = box.left + box.width / 2 + offset;
      const y = box.top + box.height / 2;
      const hit = document.elementFromPoint(x, y)?.closest('[data-country]');
      return { x, y, code: hit?.getAttribute('data-country') ?? null };
    }, offset);
    expect(point.code).toBe(underneath);
    await page.touchscreen.tap(point.x, point.y);
    await expect(page.locator('.chip.done')).toHaveCount(offset < 22 ? 1 : 0);
    await expect(page.locator('.miss-mark')).toHaveCount(offset < 22 ? 0 : 1);
  });
}
