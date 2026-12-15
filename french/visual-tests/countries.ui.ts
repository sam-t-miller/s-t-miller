import { expect, test } from '@playwright/test';
import { regionGroups } from '../src/quiz/country-regions';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

test('each region shows its own choices and resets progress on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('./');
  await page.getByRole('link', { name: /country finder/ }).click();
  const picker = page.getByRole('combobox', { name: 'Region' });
  await expect(page.locator('[data-country=AU]')).toBeVisible();
  for (const region of regionGroups.flatMap(group => group.regions)) {
    await picker.selectOption({ label: region.name });
    const visible = await page.locator('[data-country]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-country')));
    expect(visible).toEqual(expect.arrayContaining(region.codes));
    await expect(page.locator('.picker span')).toContainText(region.name);
    await expect(page.getByLabel('Round 1 of 10')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});

test('neighboring countries fill the map and count as guesses', async ({ page }) => {
  await page.goto('countries.html');
  await page.getByLabel('Region').selectOption({ label: 'Balkans' });
  await page.getByRole('button', { name: 'Hungary', exact: true }).press('Enter');
  await expect(page.locator('.answer')).toContainText('That’s Hungary.');
  await expect(page.locator('.miss-mark')).toHaveCount(1);
});

test('retry a round, complete a regional game and switch maps', async ({ page }) => {
  await page.goto('countries.html');
  const picker = page.getByRole('combobox', { name: 'Region' });
  await picker.selectOption({ label: 'Eastern Caribbean' });
  const chips = page.locator('.chip');
  const first = await chips.allTextContents();
  const ocean = page.getByRole('button', { name: /Ocean/ });
  for (const _ of first) await ocean.press('Space');
  await page.getByRole('button', { name: /Try this round again/ }).click();
  expect(await chips.allTextContents()).toEqual(first);

  for (let round = 1; round <= 10; round++) {
    for (const chip of await chips.allTextContents()) {
      const choice = page.getByRole('button', { name: chip.replace('○ ', ''), exact: true });
      if (await choice.locator('circle').count()) await choice.locator('circle').click();
      else await choice.press('Enter');
    }
    await page.getByRole('button', { name: round < 10 ? /Next round/ : /See your score/ }).click();
  }
  await expect(page.getByRole('heading')).toHaveText('All done!');
  await expect(page.getByText('9 / 10 rounds solved on the first try')).toBeVisible();
  await picker.selectOption({ label: 'Balkans' });
  await expect(page.getByLabel('Round 1 of 10')).toBeVisible();
  await expect(page.locator('.chip.done')).toHaveCount(0);
});
