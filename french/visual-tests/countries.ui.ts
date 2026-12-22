import { expect, test, type Page } from '@playwright/test';
import { countryNames, finderId, regions } from '../src/quiz/country-regions';
import { progressKey } from '../src/quiz/progress';
import { allQuizQuestions } from '../src/quiz/questions';
import { chooseRandomQuizQuestions } from '../src/quiz/random-questions';

test.use({ hasTouch: true, baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

async function expectTodaySourceSummary(page: Page, summary: string) {
  const activity = page.getByRole('dialog', { name: 'Activity' });
  await activity.locator('.day[aria-current="date"]').click();
  const dayDetails = page.getByRole('dialog', { name: 'Today' });
  await expect(dayDetails.getByText(summary, { exact: true })).toBeVisible();
  await dayDetails.getByRole('button', { name: 'Close day details' }).click();
}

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

for (const width of [320, 1280]) {
  test(`Geography Random uses the standalone Country Finder map at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const mastered = [
      ...allQuizQuestions.filter(question => question.category.metacategory.id === 'geography').map(question => question.id),
      ...Object.keys(countryNames).filter(code => code !== 'NZ').map(finderId),
    ];
    const attempts = Object.fromEntries(mastered.map(id => [id, Array(5).fill(true)]));
    const ranking = chooseRandomQuizQuestions(10, 'geography', () => 0, attempts)
      .find(question => question.kind === 'population');
    if (!ranking) throw new Error('The mixed round needs a population ranking');
    await page.addInitScript(({ key, attempts }) => {
      Math.random = () => 0;
      localStorage.setItem(key, JSON.stringify(attempts));
    }, { key: progressKey, attempts });

    const map = page.locator('main .map');
    const requestedCountry = page.locator('.chip');
    await page.goto('countries.html');
    await expect(requestedCountry).toContainText('New Zealand');
    await expect(map.locator('svg')).toBeVisible();
    const standaloneWidth = (await map.boundingBox())!.width;
    const standaloneRegion = await page.locator('.region').innerText();

    await page.goto('./');
    await page.getByRole('region', { name: 'Geography' }).getByRole('button', { name: 'Random', exact: true }).click();
    const tray = page.getByRole('group', { name: 'Countries', exact: true });
    const ordered = [...ranking.countries].sort((a, b) => a.correctRank - b.correctRank);
    for (const [index, country] of ordered.entries()) {
      await tray.getByRole('button', { name: countryNames[country.code], exact: true }).press('Enter');
      await page.locator(`[data-rank="${index + 1}"]`).press('Space');
    }
    await page.getByRole('button', { name: 'Submit answer', exact: true }).click();
    await page.getByRole('button', { name: 'Next question', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Country finder' })).toBeFocused();
    await expect(page.getByText('Question 2 of 2', { exact: true })).toBeVisible();
    await expect(page.locator('.region')).toHaveText(standaloneRegion);
    await expect(requestedCountry).toContainText('New Zealand');
    await expect(map.locator('svg')).toBeVisible();
    expect((await map.boundingBox())!.width).toBe(standaloneWidth);

    await page.getByRole('button', { name: /Ocean/ }).press('Space');
    await expect(page.locator('.prompt')).toHaveText('Not quite. You needed New Zealand.');
    await expect(page.locator('.miss-mark')).toHaveCount(1);
    await page.getByRole('button', { name: 'See your score', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your score: 1 out of 2' })).toBeVisible();
    const progress = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), progressKey);
    expect(progress[finderId('NZ')]).toEqual([false]);
  });
}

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

test('Country finder records 18 correct country taps and shows the toast on the tenth', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.999; });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('link', { name: 'Country finder' }).click();
  const toast = page.getByTestId('quiz-goal-toast');

  let correct = 0;
  while (correct < 18) {
    const pending = await page.locator('.chip').allTextContents();
    for (const chip of pending) {
      await page.getByRole('button', { name: chip.replace('○ ', ''), exact: true }).press('Enter');
      correct++;
      if (correct === 10) {
        await expect(toast).toContainText('Country finder');
        await expect(toast).toContainText('10 correct today');
        await expect(toast.getByText('10 correct today')).toBeHidden();
      }
      if (correct === 18) break;
    }
    if (correct < 18) await page.getByRole('button', { name: 'Next question', exact: true }).click();
  }

  // A later miss must leave all the correct taps in the current group credited.
  await page.getByRole('button', { name: /Ocean/ }).press('Space');
  await expect(page.locator('.miss-mark')).toBeVisible();
  await page.getByRole('link', { name: 'Back to quizzes' }).click();
  await page.getByRole('button', { name: 'Activity' }).click();
  await page.getByRole('dialog', { name: 'Activity' }).getByRole('button', { name: 'Country finder', exact: true }).click();
  await expectTodaySourceSummary(page, 'Direct 18 · Random 0 · Daily 0');
});
