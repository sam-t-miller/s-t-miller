import { expect, test, type Page } from '@playwright/test';
import { activityQuizzes, quizIds, type QuizId } from '../src/quiz/activity-quizzes';
import { createCountryQuiz } from '../src/quiz/country-regions';
import { chooseHistoryQuestions } from '../src/quiz/history/questions';
import { chooseTimelineEvents } from '../src/quiz/history/timeline';
import { chooseMaoriGroupSentences, maoriChapters, maoriStorageKey } from '../src/quiz/maori-course';
import { createRound } from '../src/quiz/population/round';
import { chooseQuizQuestions } from '../src/quiz/questions';
import { chooseDailyQuizQuestions, chooseRandomQuizQuestions } from '../src/quiz/random-questions';
import { expectTodaySourceSummary } from './activity-helpers';
import { answer } from './quiz-answers';

test.use({
  baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/`,
  reducedMotion: 'reduce',
});

const date = '2026-12-21';
const prefix = 'quiz-activity:pending:';
const first = () => 0;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 21, 12));
  await page.addInitScript(() => { Math.random = () => 0; });
});

function answerTyped(id: 'world-flags' | 'world-countries' | 'world-capitals' | 'new-zealand') {
  return async (page: Page) => {
    if (id === 'new-zealand') await button(page, 'All').click();
    const [question] = chooseQuizQuestions(1, first, id);
    await answer(page, { kind: 'typed', question });
  };
}

async function openMaoriGroup(page: Page) {
  await page.getByRole('button', { name: /Chapter 1 People and descriptions/ }).click();
  await button(page, 'Māori → English').first().click();
}

async function answerMaori(page: Page) {
  const prompt = await page.locator('.translation').innerText();
  const word = maoriChapters[0].groups[0].words.find(word => word.maori === prompt)!;
  await page.getByRole('textbox', { name: 'Translation' }).fill(word.english);
  await button(page, 'Check answer').click();
  await expect(page.getByRole('status')).toHaveText('Correct.');
}

test('Māori answer fields disable autocorrect', async ({ page }) => {
  await page.goto('maori.html');
  await openMaoriGroup(page);
  await expect(page.getByRole('textbox', { name: 'Translation' })).toHaveAttribute('autocorrect', 'off');
});

const gradeFirstAnswer = {
  'world-flags': answerTyped('world-flags'),
  'world-countries': answerTyped('world-countries'),
  'world-capitals': answerTyped('world-capitals'),
  'new-zealand': answerTyped('new-zealand'),
  'periodic-table': async page => {
    await button(page, 'Symbol → name').click();
    await page.getByRole('textbox', { name: 'Your answer' }).fill('Hydrogen');
    await button(page, 'Check answer').click();
  },
  'country-finder': async page => {
    const [{ targets }] = createCountryQuiz(first);
    await page.locator(`[data-country="${targets[0]}"]`).press('Enter');
  },
  population: page => answer(page, { kind: 'population', countries: createRound(first) }),
  presidents: async page => {
    await button(page, 'Dates to president').click();
    await page.getByRole('button', { name: /George Washington/ }).click();
  },
  headlines: async page => {
    const [question] = chooseHistoryQuestions(first);
    await answer(page, { kind: 'history', ...question });
  },
  timeline: page => answer(page, { kind: 'timeline', events: chooseTimelineEvents(first) }),
  maori: async page => {
    await openMaoriGroup(page);
    await answerMaori(page);
  },
} satisfies Record<QuizId, (page: Page) => Promise<void>>;

async function launch(page: Page, id: QuizId) {
  const quiz = activityQuizzes[id];
  await page.getByRole('href' in quiz ? 'link' : 'button', { name: quiz.label, exact: true }).click();
  if (id === 'world-capitals' || id === 'world-countries') {
    await page.getByRole('button', { name: id === 'world-capitals' ? /All capitals/ : /All countries/ }).click();
  }
}

async function expectCount(page: Page, id: QuizId, direct: number, random = 0) {
  const dialog = page.getByRole('dialog', { name: 'Activity' });
  await button(page, 'Activity').click();
  await dialog.getByRole('button', { name: activityQuizzes[id].label, exact: true }).click();
  await expectTodaySourceSummary(page, `Direct ${direct} · Random ${random} · Daily 0`);
  await dialog.getByRole('button', { name: 'Close activity' }).click();
}

async function seedActivity(page: Page, id: QuizId, direct: number) {
  await page.evaluate(({ date, id, direct }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('quiz-activity', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('days', 'readwrite');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
      tx.objectStore('days').put({ date, correct: { [id]: { direct, random: 0, daily: 0 } }, dailyComplete: false });
    };
  }), { date, id, direct });
}

for (const id of quizIds) {
  test(`${activityQuizzes[id].label} credits a correct answer once and keeps it after navigation`, async ({ page }) => {
    await page.goto('./');
    await expectCount(page, id, 0);
    await seedActivity(page, id, 9);
    await launch(page, id);
    await gradeFirstAnswer[id](page);
    const toast = page.getByTestId('quiz-goal-toast');
    await expect(toast).toContainText(activityQuizzes[id].label);
    await expect(toast).toContainText('10 correct today');

    if ('href' in activityQuizzes[id]) await page.goBack();
    else await page.getByRole('link', { name: /quiz home/ }).click();

    await expectCount(page, id, 10);
    await page.reload();
    await expectCount(page, id, 10);
    await expect(page.getByTestId('quiz-goal-toast')).toBeEmpty();
  });
}

for (const id of ['population', 'timeline'] as const) {
  test(`${id} gives no credit for three correct placements`, async ({ page }) => {
    await page.goto('./');
    await launch(page, id);
    await answer(page, id === 'population'
      ? { kind: 'population', countries: createRound(first) }
      : { kind: 'timeline', events: chooseTimelineEvents(first) }, 'partial');
    await expect(page.getByRole('status')).toContainText('3 out of 5');
    await page.goBack();
    await expectCount(page, id, 0);
  });
}

for (const source of ['Random', 'Daily'] as const) {
  test(`${source} attributes correct answers and gives partial Population rounds zero credit`, async ({ page }) => {
    const questions = source === 'Daily'
      ? chooseDailyQuizQuestions(new Date(2026, 11, 21, 12))
      : chooseRandomQuizQuestions(10, undefined, first);
    const counts = new Map<QuizId, number>();
    let partial = false;
    await page.goto('./');
    await page.getByRole('button', { name: source === 'Daily' ? /Daily quiz/ : /Random all/ }).click();
    for (const [index, question] of questions.entries()) {
      const partialRound = question.kind === 'population' && !partial;
      await answer(page, question, partialRound ? 'partial' : false);
      partial ||= partialRound;
      if (partialRound) await expect(page.getByRole('status')).toContainText('3 out of 5');
      const id = question.kind === 'typed' ? question.question.category.id
        : question.kind === 'history' ? 'headlines' : question.kind;
      const credits = Number(!partialRound);
      counts.set(id, (counts.get(id) ?? 0) + credits);
      if (index < questions.length - 1) await button(page, 'Next question').click();
    }
    expect(partial).toBe(true);
    // Leave on the last answer, before opening the score or the retry screen.
    await page.goto('./');
    await button(page, 'Activity').click();
    const dialog = page.getByRole('dialog', { name: 'Activity' });
    for (const [id, count] of counts) {
      await dialog.getByRole('button', { name: activityQuizzes[id].label, exact: true }).click();
      await expectTodaySourceSummary(page, `Direct 0 · Random ${source === 'Random' ? count : 0} · Daily ${source === 'Daily' ? count : 0}`);
    }
  });
}

test('the periodic table supports both recall directions and flags just the question saved', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 470 });
  await page.goto('./');
  const science = page.getByRole('region', { name: 'Science' });
  await science.getByRole('button', { name: 'Periodic table' }).click();
  await expect(page.getByRole('heading', { name: 'Periodic table' })).toBeFocused();
  const practise = page.getByRole('button', { name: /Practise flagged/ });
  await expect(practise).toBeDisabled();
  await button(page, 'Symbol → name').click();

  const map = page.getByRole('img', { name: /Unlabelled periodic table/ });
  const flag = button(page, 'Flag for revision');
  await expect(page.locator('#prompt')).toHaveText('H');
  await expect(map).toHaveAccessibleName(/period 1, group 1$/);
  await expect(map.locator('.highlighted')).toHaveCount(1);
  await expect(map).toHaveText('');
  await expect(flag.locator('svg')).toBeVisible();
  await flag.click();
  await expect(button(page, 'Remove revision flag')).toHaveAttribute('aria-pressed', 'true');
  const name = page.getByRole('textbox', { name: 'Your answer' });
  const aboutHydrogen = page.getByText('About Hydrogen', { exact: true });
  const hydrogenSummary = page.getByText('Hydrogen means “water former”', { exact: false });
  await expect(aboutHydrogen).toHaveCount(0);
  await expect(name).toHaveAttribute('autocomplete', 'off');
  await name.fill('Hydrogen');
  await name.press('Enter');
  await expect(page.locator('#feedback')).toContainText('Correct.');
  await expect(aboutHydrogen).toBeVisible();
  await expect(hydrogenSummary).toBeHidden();
  await aboutHydrogen.press('Enter');
  await expect(hydrogenSummary).toBeVisible();
  await aboutHydrogen.click();
  await expect(hydrogenSummary).toBeHidden();
  await aboutHydrogen.click();
  await button(page, 'Next question').click();
  await expect(page.locator('#prompt')).toHaveText('He');
  await expect(map).toHaveAccessibleName(/period 1, group 18$/);
  await expect(name).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect(aboutHydrogen).toHaveCount(0);
  await name.fill('Hydrogen');
  await name.press('Enter');
  await expect(page.locator('#feedback')).toContainText('Not quite.');
  const heliumSummary = page.getByText('Helium takes its name from Helios', { exact: false });
  await expect(heliumSummary).toBeHidden();
  await page.getByText('About Helium', { exact: true }).click();
  await expect(heliumSummary).toBeVisible();

  await page.getByRole('link', { name: 'Science quiz home' }).click();
  await science.getByRole('button', { name: 'Periodic table' }).click();
  await button(page, 'Name → symbol').click();
  await expect(page.locator('#prompt')).toHaveText('Hydrogen');
  await expect(flag).toHaveAttribute('aria-pressed', 'false');
  const symbol = page.getByRole('textbox', { name: 'Chemical symbol' });
  await expect(symbol).toHaveAttribute('autocomplete', 'off');
  await symbol.fill('h');
  await symbol.press('Enter');
  await expect(page.locator('#feedback')).toContainText('Correct.');
  await expect(aboutHydrogen).toBeVisible();

  await page.getByRole('link', { name: 'Science quiz home' }).click();
  await page.getByRole('button', { name: 'Periodic table', exact: true }).click();
  await button(page, 'Symbol → name').click();
  await page.getByRole('textbox', { name: 'Your answer' }).press('Enter');
  await expect(page.locator('#feedback')).toContainText('Answer:');
  await expect(page.getByText(/^About /)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible();

  await page.getByRole('link', { name: 'Science quiz home' }).click();
  await science.getByRole('button', { name: 'Periodic table' }).click();
  await expect(practise).toContainText('1 saved');
  await practise.click();
  await expect(page.getByText('Question 1 of 1')).toBeVisible();
  await expect(page.locator('#prompt')).toHaveText('H');
  await name.fill('Hydrogen');
  await button(page, 'Check answer').click();
  await button(page, 'See your score').click();
  await expect(page.getByRole('heading', { name: 'Your score: 1 out of 1' })).toBeVisible();
});

test('Science Random scores both element directions through the mixed-round flow', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('region', { name: 'Science' }).getByRole('button', { name: 'Random', exact: true }).click();
  const questions = chooseRandomQuizQuestions(10, 'science', first);
  for (const [index, question] of questions.entries()) {
    await expect(page.getByRole('img', { name: /Unlabelled periodic table/ })).toBeVisible();
    const elementInfo = page.locator('.element-info');
    await expect(elementInfo).toHaveCount(0);
    await answer(page, question);
    await expect(page.locator('#feedback')).toContainText('Correct.');
    await expect(elementInfo.locator('p')).toBeHidden();
    await elementInfo.locator('summary').click();
    await expect(elementInfo.locator('p')).toBeVisible();
    await button(page, index < questions.length - 1 ? 'Next question' : 'See your score').click();
  }
  await expect(page.getByRole('heading', { name: 'Your score: 10 out of 10' })).toBeVisible();
});

test('offers an optional Māori sentence quiz after each vocabulary group and saves a perfect round offline', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('./');
  await expect(page.getByText('Available offline')).toBeVisible();
  await launch(page, 'maori');
  const chapter = page.getByRole('button', { name: /Chapter 1 People and descriptions/ });
  const nextChapter = page.getByRole('button', { name: /Chapter 2 A day out/ });
  await expect(nextChapter).toBeDisabled();
  await chapter.click();
  const firstReview = page.getByRole('article', { name: 'Putting it all together Who is here?', exact: true });
  const secondReview = page.getByRole('article', { name: 'Putting it all together How I feel', exact: true });
  const englishToMaori = firstReview.getByRole('button', { name: /English → Māori/ });
  const maoriToEnglish = firstReview.getByRole('button', { name: /Māori → English/ });
  await expect(englishToMaori).toBeDisabled();
  await expect(firstReview).toContainText('Pass this group in both directions');
  await expect(firstReview).toContainText('Optional practice');
  await expect(firstReview).toContainText('10 sentences');
  const headings = [...maoriChapters[0].groups.flatMap(group => [group.title, 'Putting it all together']), 'Chapter final'];
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(headings);

  const [firstGroup] = maoriChapters[0].groups;
  const passed = { '1.1:en-mi': true, '1.1:mi-en': true };
  await page.evaluate(({ key, passed }) => localStorage.setItem(key, JSON.stringify({ version: 1, passed })),
    { key: maoriStorageKey, passed });
  await context.setOffline(true);
  await page.reload();
  await expect(nextChapter).toBeDisabled();
  await chapter.click();
  const secondGroup = page.locator('article.group').filter({ has: page.getByRole('heading', { name: 'How I feel', exact: true }) });
  await expect(secondGroup.getByRole('button', { name: 'English → Māori' })).toBeEnabled();
  await expect(secondReview.getByRole('button').first()).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  async function finish(answers: string[]) {
    for (const [index, answerText] of answers.entries()) {
      await page.getByRole('textbox', { name: 'Translation' }).fill(answerText);
      await button(page, 'Check answer').click();
      await button(page, index === answers.length - 1 ? 'See result' : 'Next sentence').click();
    }
  }

  const items = chooseMaoriGroupSentences(firstGroup.id, first).map(item => item.word);
  await englishToMaori.click();
  await expect(page.locator('.translation')).toHaveText(items[0].english);
  await finish(items.map((item, index) => index === 0 ? '' : item.maori));
  await expect(page.getByRole('heading', { name: '9 of 10 correct' })).toBeFocused();
  await button(page, 'Try again').click();
  await finish(items.map(item => item.maori));
  await expect(page.getByRole('heading', { name: '10 of 10 correct' })).toBeVisible();
  await button(page, 'Back to chapter').click();
  await expect(englishToMaori).toBeFocused();
  await expect(englishToMaori).toHaveAccessibleName(/completed/);
  await maoriToEnglish.click();
  await expect(page.locator('.translation')).toHaveText(items[0].maori);
  const translation = page.getByRole('textbox', { name: 'Translation' });
  const hint = page.locator('#prompt button').first();
  const definition = page.locator('#prompt [aria-live="polite"]');
  await expect(hint).toHaveAttribute('aria-pressed', 'false');
  await translation.fill('sentence draft');
  await hint.click();
  await expect(hint).toHaveAttribute('aria-pressed', 'true');
  await expect(definition).toHaveText(items[0].sentenceHints![0][1]);
  await expect(translation).toBeFocused();
  await expect(translation).toHaveValue('sentence draft');
  await translation.press('Escape');
  await expect(definition).toBeEmpty();
  await hint.click();
  await hint.click();
  await expect(hint).toHaveAttribute('aria-pressed', 'false');
  await hint.click();
  await translation.fill(items[0].english);
  await button(page, 'Check answer').click();
  await button(page, 'Next sentence').click();
  await expect(definition).toBeEmpty();
  await finish(items.slice(1).map(item => item.english));
  await button(page, 'Back to chapter').click();
  await page.reload();
  await chapter.click();
  await expect(englishToMaori).toHaveAccessibleName(/completed/);
  await expect(maoriToEnglish).toHaveAccessibleName(/completed/);
});

test('a pending Māori answer survives Back with IndexedDB delayed on the quiz page', async ({ page, context }) => {
  await page.addInitScript(() => {
    if (!location.pathname.endsWith('/maori.html')) return;
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (...args) => {
      const request = open(...args);
      request.addEventListener('success', event => {
        request.result.close();
        event.stopImmediatePropagation();
      });
      return request;
    };
  });
  await page.goto('./');
  await launch(page, 'maori');
  await openMaoriGroup(page);
  await answerMaori(page);
  await page.goBack();
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(2026, 11, 21, 12));
  await other.goto('./');
  await Promise.all([expectCount(page, 'maori', 1), expectCount(other, 'maori', 1)]);
  await page.reload();
  await expectCount(page, 'maori', 1);
  await expect.poll(() => page.evaluate(prefix => Object.keys(localStorage).filter(key => key.startsWith(prefix)), prefix)).toEqual([]);
});

test('replaying an answer whose IndexedDB write already committed keeps one credit', async ({ page }) => {
  await page.addInitScript(prefix => {
    if (!location.pathname.endsWith('/maori.html')) return;
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (key.startsWith(prefix)) throw new Error('Simulated interruption after IndexedDB commit');
      remove.call(this, key);
    };
  }, prefix);
  await page.goto('./');
  await expectCount(page, 'maori', 0);
  await seedActivity(page, 'maori', 9);
  await launch(page, 'maori');
  await gradeFirstAnswer.maori(page);
  await expect(page.getByTestId('quiz-goal-toast')).toContainText('10 correct today');
  expect(await page.evaluate(prefix => Object.keys(localStorage).some(key => key.startsWith(prefix)), prefix)).toBe(true);
  await page.goBack();
  await expectCount(page, 'maori', 10);
  await expect(page.getByTestId('quiz-goal-toast')).toBeEmpty();
});

test('hiding the menu does not start an activity transaction', async ({ page }) => {
  await page.goto('./');
  await expectCount(page, 'maori', 0);
  await seedActivity(page, 'maori', 0);
  const reads = await page.evaluate(async () => {
    const original = IDBDatabase.prototype.transaction;
    let activityReads = 0;
    IDBDatabase.prototype.transaction = function (...args) {
      if (this.name === 'quiz-activity') activityReads++;
      return original.apply(this, args);
    };
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(resolve => setTimeout(resolve, 100));
    return activityReads;
  });
  expect(reads).toBe(0);
});

test('a selected activity day opens a bottom sheet with a continuously scrolling badge row', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.evaluate(date => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('quiz-activity', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('days', 'readwrite');
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('days').put({
        date,
        correct: {
          'world-flags': { direct: 10, random: 0, daily: 0 },
          'world-countries': { direct: 0, random: 8, daily: 0 },
          'world-capitals': { direct: 0, random: 0, daily: 10 },
          'new-zealand': { direct: 7, random: 0, daily: 0 },
          'country-finder': { direct: 10, random: 0, daily: 0 },
          population: { direct: 5, random: 0, daily: 0 },
          presidents: { direct: 4, random: 0, daily: 0 },
          headlines: { direct: 10, random: 0, daily: 0 },
          timeline: { direct: 2, random: 0, daily: 0 },
          maori: { direct: 10, random: 0, daily: 0 },
        },
        dailyComplete: true,
      });
    };
  }), '2026-12-18');
  await page.reload();

  await button(page, 'Activity').click();
  const dayButton = page.getByRole('button', { name: /December 18, 2026, \d+ correct, goal met/ });
  await dayButton.click();

  const sheet = page.getByRole('dialog', { name: 'December 18, 2026' });
  const rail = sheet.getByRole('region', { name: 'Earned badges' });
  await expect(sheet.getByRole('heading', { name: 'Badges earned 6' })).toBeVisible();
  await expect(sheet.locator('.badge-card')).toHaveCount(6);
  await expect(sheet.locator('.progress-item')).toHaveCount(5);
  await expect(sheet.getByRole('button')).toHaveCount(1);

  const initial = await rail.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const cards = [...element.querySelectorAll('.badge-card')].map(card => card.getBoundingClientRect());
    return {
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      fullyVisible: cards.filter(card => card.left >= bounds.left - 1 && card.right <= bounds.right + 1).length,
      firstProgressTop: element.closest('.sheet-content')?.querySelector('.progress-section')?.getBoundingClientRect().top,
    };
  });
  expect(initial.scrollWidth).toBeGreaterThan(initial.clientWidth);
  expect(initial.fullyVisible).toBe(3);

  await rail.hover();
  await page.mouse.wheel(120, 0);
  await expect.poll(() => rail.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  const afterSwipe = await rail.evaluate(element => ({
    scrollLeft: element.scrollLeft,
    progressTop: element.closest('.sheet-content')?.querySelector('.progress-section')?.getBoundingClientRect().top,
  }));
  expect(afterSwipe.progressTop).toBe(initial.firstProgressTop);

  await page.keyboard.press('Escape');
  await expect(sheet).not.toBeVisible();
  await expect(dayButton).toBeFocused();
});

test('All quizzes does not award a patch by combining different quizzes', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(date => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('quiz-activity', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('days', 'readwrite');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
      tx.objectStore('days').put({
        date,
        correct: {
          'world-flags': { direct: 7, random: 0, daily: 0 },
          'country-finder': { direct: 1, random: 0, daily: 2 },
          presidents: { direct: 4, random: 0, daily: 1 },
          maori: { direct: 0, random: 0, daily: 1 },
        },
        dailyComplete: false,
      });
    };
  }), date);
  await page.reload();
  await button(page, 'Activity').click();
  const activity = page.getByRole('dialog', { name: 'Activity' });
  const day = activity.getByRole('button', { name: /, 16 correct$/ });
  await expect(day.locator('.patch')).toHaveCount(0);
  await expect(day.getByText('7/10', { exact: true })).toBeVisible();
  await expect(activity.locator('dl dd')).toHaveText(['16', '0', '0']);
});
