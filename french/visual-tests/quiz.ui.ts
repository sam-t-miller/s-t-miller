import { expect, test, type Page } from '@playwright/test';
import { newZealandPlaceDifficulty } from '../src/quiz/new-zealand/difficulty';
import { newZealandQuestions, worldCapitalQuestions, worldCountryQuestions, worldFlagQuestions } from '../src/quiz/questions';
import { expectTodaySourceSummary } from './activity-helpers';

test.use({ baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/` });

async function startGeographyQuiz(page: Page, name: 'Capitals' | 'Guess the country') {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Start quiz', exact: true }).click();
}

for (const width of [320, 1280]) {
  test(`answer and replay the ten question capitals quiz at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'Choose a quiz' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await startGeographyQuiz(page, 'Capitals');

    const answer = page.getByRole('textbox', { name: 'Your answer' });
    const feedback = page.getByRole('status');
    const progress = page.locator('.progress');

    await answer.click();
    await expect(feedback).toBeEmpty();
    await expect(progress).toHaveText('Question 1 of 10');
    await answer.fill('definitely not a capital');
    await answer.press('Enter');
    const firstPrompt = await page.locator('#prompt').innerText();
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
      const prompt = await page.locator('#prompt').innerText();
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
    await page.getByRole('link', { name: 'Geography quiz home' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a quiz' })).toBeVisible();
    await page.getByRole('button', { name: 'Flags' }).click();
    await expect(page.getByRole('img', { name: 'Country flag' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refresh app', exact: true })).toHaveCount(0);
  });
}

test('quiz tiles share equal square frames and labels underneath on mobile and desktop', async ({ page }) => {
  await page.goto('./');

  const grid = page.locator('.quiz-tiles').first();
  const countryFinder = page.getByRole('link', { name: 'Country finder' });
  const headlines = page.getByRole('link', { name: 'Headlines' });
  await expect(grid.locator(':scope > li')).toHaveCount(7);
  await expect(countryFinder).toHaveAttribute('href', '/quiz/countries.html');
  await expect(countryFinder.locator('img')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guess the country' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await expect(headlines).toHaveAttribute('href', '/quiz/history.html');
  await expect(headlines.locator('img')).toBeVisible();

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(4);
    const layout = await grid.locator('.quiz-tile').evaluateAll(tiles =>
      tiles.map(tile => {
        const progress = tile.querySelector('.tile-progress')!;
        const frame = progress.getBoundingClientRect();
        const art = tile.querySelector('.tile-art')!.getBoundingClientRect();
        const image = tile.querySelector('.tile-art img')!.getBoundingClientRect();
        const label = tile.querySelector('.tile-label')!.getBoundingClientRect();
        const track = progress.querySelector<SVGRectElement>('.tile-ring-track');
        const ring = track?.getBoundingClientRect();
        const trackStyle = track && getComputedStyle(track);
        return {
          frame: { width: Math.round(frame.width), height: Math.round(frame.height) },
          art: { width: Math.round(art.width), height: Math.round(art.height), bottom: art.bottom },
          image: { width: Math.round(image.width), height: Math.round(image.height) },
          labelTop: label.top,
          untracked: progress.classList.contains('untracked'),
          insets: [art.left - frame.left, art.top - frame.top, frame.right - art.right, frame.bottom - art.bottom],
          ring: ring && trackStyle ? {
            insets: [ring.left - frame.left, ring.top - frame.top, frame.right - ring.right, frame.bottom - ring.bottom],
            width: parseFloat(trackStyle.strokeWidth),
          } : null,
        };
      }),
    );
    expect(layout.every(item => item.frame.width === layout[0].frame.width && item.frame.height === layout[0].frame.height)).toBe(true);
    expect(layout.every(item => item.frame.width === item.frame.height)).toBe(true);
    expect(layout.every(item => item.image.width === item.art.width && item.image.height === item.art.height)).toBe(true);
    expect(layout.every(item => item.labelTop >= item.art.bottom)).toBe(true);
    const random = layout.find(item => item.untracked)!;
    const tracked = layout.filter(item => !item.untracked);
    expect(random.insets).toEqual([0, 0, 0, 0]);
    expect(random.ring).toBeNull();
    const ringWidth = 0.75 * 96 / 25.4;
    for (const tile of tracked) {
      expect(tile.ring!.width).toBeCloseTo(ringWidth);
      for (const inset of [...tile.insets, ...tile.ring!.insets]) {
        expect(Math.abs(inset - ringWidth / 2)).toBeLessThan(0.05);
      }
    }
  }
});

test.describe('revision controls on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, serviceWorkers: 'block', viewport: { width: 390, height: 700 } });

  test('long-pressing an unflaggeable activity opens a compact explanation', async ({ page }) => {
    await page.goto('./');
    const tile = page.getByRole('link', { name: 'Country finder' });
    await tile.scrollIntoViewIfNeeded();
    const bounds = (await tile.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const touchPoints = [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }];
    const sheet = page.getByRole('dialog', { name: 'Country finder information' });

    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    await expect(sheet).toBeVisible({ timeout: 1500 });
    await expect(sheet.getByText('Questions in this quiz can’t be flagged for practice.')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Start quiz' })).toHaveCount(0);
    expect((await sheet.boundingBox())!.height).toBeLessThan(160);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.touchscreen.tap(10, 10);
    await expect(sheet).toBeHidden();

    await tile.tap();
    await expect(page).toHaveURL(/\/quiz\/countries\.html$/);
  });

  test('opens the revision sheet before lifting a held finger', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');
    await page.getByRole('button', { name: 'Capitals' }).tap();
    await page.getByRole('button', { name: 'Start quiz', exact: true }).tap();
    const revisionFlag = page.getByRole('button', { name: 'Flag for revision' });
    await expect(revisionFlag.locator('..')).toContainText('Question 1 of 10');
    const savedPrompt = await page.locator('#prompt').innerText();
    await revisionFlag.tap();
    await expect(page.getByRole('button', { name: 'Remove revision flag' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Geography quiz home' }).tap();

    const capitalsTile = page.getByRole('button', { name: 'Capitals' });
    await capitalsTile.scrollIntoViewIfNeeded();
    const tile = (await capitalsTile.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    // iOS can keep a touched button hovered even on a touch-only device.
    await touch.send('DOM.enable');
    await touch.send('CSS.enable');
    const { root } = await touch.send('DOM.getDocument');
    const { nodeId } = await touch.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: '.tile-world-capitals',
    });
    await touch.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
    await expect(capitalsTile).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await touch.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    const touchPoints = [{ x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 }];
    const sheet = page.getByRole('dialog', { name: 'Choose quiz mode' });
    const heldArtwork = capitalsTile.locator('.tile-art');
    const otherArtwork = page.getByRole('button', { name: 'Flags', exact: true }).locator('.tile-art');
    const pageOverlay = () => page.locator('main').evaluate(main => getComputedStyle(main, '::after').content);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    await expect(heldArtwork).toHaveCSS('filter', 'brightness(0.92)');
    await expect(otherArtwork).toHaveCSS('filter', 'none');
    expect(await pageOverlay()).toBe('none');
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: touchPoints[0].x, y: touchPoints[0].y - 30 }],
    });
    await page.waitForTimeout(550);
    await expect(sheet).toBeHidden();
    await expect(heldArtwork).toHaveCSS('filter', 'none');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await capitalsTile.scrollIntoViewIfNeeded();

    const heldTile = (await capitalsTile.boundingBox())!;
    touchPoints[0] = { x: heldTile.x + heldTile.width / 2, y: heldTile.y + heldTile.height / 2 };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    expect(await capitalsTile.evaluate(button => button.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true,
    })))).toBe(false);
    await expect(sheet).toBeVisible({ timeout: 1500 });
    expect(await pageOverlay()).toBe('none');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    await expect(sheet).toBeVisible();
    await expect(heldArtwork).toHaveCSS('filter', 'brightness(0.92)');
    await expect(otherArtwork).toHaveCSS('filter', 'none');
    expect((await sheet.boundingBox())!.height).toBeLessThan(240);
    const practice = sheet.getByRole('button', { name: 'Practise flagged 1 saved', exact: true });
    await expect(practice).toBeEnabled();

    await page.touchscreen.tap(10, 10);
    await expect(sheet).toBeHidden();
    await expect(heldArtwork).toHaveCSS('filter', 'none');
    await capitalsTile.press('ArrowDown');
    await expect(sheet).toBeVisible();
    await practice.tap();
    await expect(page.getByText('Question 1 of 1', { exact: true })).toBeVisible();
    await expect(page.locator('#prompt')).toHaveText(savedPrompt);
  });

  test('reserves the country flag area while the image loads', async ({ page }) => {
    let releaseImage!: () => void;
    const pending = new Promise<void>(resolve => { releaseImage = resolve; });
    await page.route('**/quiz/flags/**', async route => {
      await pending;
      await route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"/>',
      });
    });

    await page.goto('./');
    await page.getByRole('button', { name: 'Flags' }).tap();
    const image = page.getByRole('img', { name: 'Country flag' });
    let before;
    try {
      before = await image.boundingBox();
      expect(before!.height).toBeGreaterThan(140);
      expect(await image.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(0);
    } finally {
      releaseImage();
    }
    await expect.poll(() => image.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(640);
    expect(await image.boundingBox()).toEqual(before);
  });
});

test('the flags category shows a flag and accepts a case-insensitive country name', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Flags' }).click();

  const flag = page.getByRole('img', { name: 'Country flag' });
  await expect(flag).toBeVisible();
  const source = await flag.getAttribute('src');
  const question = worldFlagQuestions.find(item => source?.endsWith(`/${item.flagCode}.png`));
  expect(question).toBeDefined();

  await page.getByRole('textbox', { name: 'Your answer' }).fill(question!.answer.accepted[0].toUpperCase());
  await page.getByRole('textbox', { name: 'Your answer' }).press('Enter');
  await expect(page.getByRole('status')).toContainText('Correct!');
  await page.getByRole('link', { name: 'Geography quiz home' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a quiz' })).toBeVisible();
});

test('the map quiz renders the highlighted country and grades a typed answer', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  // Preserve catalog order to exercise the first two countries predictably.
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await startGeographyQuiz(page, 'Guess the country');

  const map = page.getByRole('img', { name: 'Unlabeled regional map with one country highlighted in green' });
  await expect(map).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Which country is highlighted?' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const drawing = map.locator('canvas');
  const firstMap = await drawing.evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let highlighted = 0;
    let surroundingLand = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] === 27 && pixels[index + 1] === 104 && pixels[index + 2] === 83) highlighted++;
      if (pixels[index] === 239 && pixels[index + 1] === 238 && pixels[index + 2] === 229) surroundingLand++;
    }
    return { highlighted, surroundingLand, image: canvas.toDataURL() };
  });
  expect(firstMap.highlighted).toBeGreaterThan(100);
  expect(firstMap.surroundingLand).toBeGreaterThan(100);

  const answer = page.getByRole('textbox', { name: 'Your answer' });
  await expect(answer).toHaveValue('');
  await answer.fill(' afghanistan ');
  await answer.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Correct! The answer is Afghanistan.');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText('Question 2 of 10')).toBeVisible();
  expect(await drawing.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).not.toBe(firstMap.image);

  await answer.fill('Afghanistan');
  await answer.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Not quite. The correct answer is Albania.');
});

for (const mode of [
  { name: 'Easy', firstAnswer: 'Auckland', roundLength: 8 },
  { name: 'Medium', firstAnswer: 'Tauranga', roundLength: 10 },
  { name: 'All', firstAnswer: 'Auckland', roundLength: 10 },
]) {
  test(`New Zealand starts a round in ${mode.name} from the chosen pool`, async ({ page }) => {
    await page.addInitScript(() => { Math.random = () => 0; });
    await page.goto('./');
    await page.getByRole('button', { name: 'New Zealand' }).click();
    await page.getByRole('button', { name: mode.name, exact: true }).click();
    await expect(page.getByText(`Question 1 of ${mode.roundLength}`)).toBeVisible();
    await page.getByRole('textbox', { name: 'Your answer' }).press('Enter');
    await expect(page.getByRole('status')).toHaveText(`The answer is ${mode.firstAnswer}.`);
  });
}

test('New Zealand shows a new dot, reveals misses and keeps Hard on replay', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await page.getByRole('button', { name: 'New Zealand' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a difficulty' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'All', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Hard', exact: true }).click();
  const map = page.getByRole('img', { name: /Map of New Zealand/ });
  const marker = map.locator('g');
  const answer = page.getByRole('textbox', { name: 'Your answer' });
  const feedback = page.getByRole('status');
  await expect(page.getByRole('heading', { name: 'Which town or city is marked?' })).toBeVisible();
  await expect(marker).toBeInViewport({ ratio: 1 });
  const first = await marker.getAttribute('transform');
  await answer.fill('Kumeū');
  await answer.press('Enter');
  await expect(feedback).toHaveText('Correct! The answer is Kumeū-Huapai.');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(marker).not.toHaveAttribute('transform', first!);
  await answer.fill('Kumeū');
  await answer.press('Enter');
  await expect(feedback).toHaveText('Not quite. The correct answer is Beachlands-Pine Harbour.');
  await expect(marker).toBeInViewport({ ratio: 1 });
  for (let i = 2; i < 10; i++) {
    await page.getByRole('button', { name: 'Next question' }).click();
    await answer.press('Enter');
  }
  await page.getByRole('button', { name: 'See your score' }).click();
  await expect(page.getByRole('heading', { name: 'Your score: 1 out of 10' })).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(map).toBeVisible();
  await expect(answer).toHaveValue('');
  await answer.press('Enter');
  const hard = newZealandQuestions.filter(question => newZealandPlaceDifficulty(question.answer.accepted[0]) === 'hard');
  await expect(feedback).toHaveText(`The answer is ${hard[10].answer.accepted[0]}.`);
});

test('the tenth correct answer in a quiz shows one passive toast', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(2026, 11, 20, 12));
  await page.goto('./');

  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('quiz-activity', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('days', 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('days').put({
        date: '2026-12-20',
        dailyComplete: false,
        correct: {
          'world-flags': { direct: 4, random: 0, daily: 0 },
          'world-capitals': { direct: 3, random: 1, daily: 1 },
        },
      });
    });
    db.close();
  });

  await startGeographyQuiz(page, 'Capitals');
  const toast = page.getByTestId('quiz-goal-toast');
  for (let correct = 6; correct <= 11; correct++) {
    const prompt = await page.locator('#prompt').innerText();
    const question = worldCapitalQuestions.find(entry => entry.clues[0].text === prompt)!;
    const answer = page.getByRole('textbox', { name: 'Your answer' });
    await answer.fill(question.answer.accepted[0]);
    await answer.press('Enter');
    await expect(page.getByRole('status')).toContainText('Correct!');
    if (correct === 10) {
      const message = toast.getByText('10 correct today');
      await expect(message).toBeVisible();
      await expect(toast).toContainText('Capitals');
      expect(await message.evaluate(element => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        return !!hit?.closest('[data-testid="quiz-goal-toast"]');
      })).toBe(false);
      await expect(message).toBeHidden();
    } else {
      await expect(toast).toBeEmpty();
    }
    await page.getByRole('button', { name: 'Next question' }).click();
  }

  await page.getByRole('link', { name: 'Geography quiz home' }).click();
  await page.getByRole('button', { name: 'Activity' }).click();
  await page.getByRole('dialog', { name: 'Activity' }).getByRole('button', { name: 'Capitals', exact: true }).click();
  await expectTodaySourceSummary(page, 'Direct 9 · Random 1 · Daily 1');
});

test('Flags keeps 18 first-try answers and shows the toast on the tenth', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Flags', exact: true }).click();

  const answer = page.getByRole('textbox', { name: 'Your answer' });
  const feedback = page.locator('#feedback');
  const toast = page.getByTestId('quiz-goal-toast');

  for (let round = 0; round < 2; round++) {
    for (const [index, question] of worldFlagQuestions.slice(round * 10, (round + 1) * 10).entries()) {
      if (index < 9) await answer.fill(question.answer.accepted[0]);
      await answer.press('Enter');
      if (index < 9) await expect(feedback).toContainText('Correct!');
      if (round === 1 && index === 0) {
        await expect(toast).toContainText('Flags');
        await expect(toast).toContainText('10 correct today');
      }
      const advance = index === 9 ? 'See your score' : 'Next question';
      await page.getByRole('button', { name: advance }).click();
    }
    await expect(page.getByRole('heading', { name: 'Your score: 9 out of 10' })).toBeVisible();
    if (round === 0) await page.getByRole('button', { name: 'Play again' }).click();
  }

  await page.getByRole('link', { name: 'Geography quiz home' }).click();
  await page.getByRole('button', { name: 'Activity' }).click();
  await page.getByRole('dialog', { name: 'Activity' }).getByRole('button', { name: 'Flags', exact: true }).click();
  await expectTodaySourceSummary(page, 'Direct 18 · Random 0 · Daily 0');
});

test('reopening a quiz after reload draws a different first question', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await startGeographyQuiz(page, 'Capitals');
  const prompt = page.locator('#prompt');
  await expect(prompt).toHaveText(worldCapitalQuestions[0].clues[0].text);

  await page.reload();
  await startGeographyQuiz(page, 'Capitals');
  await expect(prompt).toHaveText(worldCapitalQuestions[10].clues[0].text);
});

test('Guess the country keeps the tenth-answer toast in view as the phone keyboard moves', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await startGeographyQuiz(page, 'Guess the country');

  const answer = page.getByRole('textbox', { name: 'Your answer' });
  const toast = page.getByTestId('quiz-goal-toast');
  const setKeyboardOffset = (top: number) => page.evaluate(offset => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: offset ? 410 : innerHeight },
      offsetTop: { configurable: true, value: offset },
    });
    viewport.dispatchEvent(new Event('resize'));
    viewport.dispatchEvent(new Event('scroll'));
  }, top);

  await answer.focus();
  await setKeyboardOffset(180);
  for (const [index, question] of worldCountryQuestions.slice(0, 10).entries()) {
    await answer.fill(question.answer.accepted[0]);
    await answer.press('Enter');
    await expect(page.locator('#feedback')).toContainText('Correct!');
    if (index < 9) {
      await expect(toast).toBeEmpty();
      await answer.press('Enter');
    }
  }

  await expect(toast).toContainText('Guess the country');
  await expect(toast).toContainText('10 correct today');
  await expect(toast).toHaveCSS('top', '192px');
  await setKeyboardOffset(0);
  await expect(toast).toHaveCSS('top', '12px');
  await page.getByRole('button', { name: 'See your score' }).click();
  await expect(page.getByRole('heading', { name: 'Your score: 10 out of 10' })).toBeVisible();
  await page.getByRole('link', { name: 'Geography quiz home' }).click();
  await page.getByRole('button', { name: 'Activity' }).click();
  await page.getByRole('dialog', { name: 'Activity' }).getByRole('button', { name: 'Guess the country', exact: true }).click();
  await expectTodaySourceSummary(page, 'Direct 10 · Random 0 · Daily 0');
});
