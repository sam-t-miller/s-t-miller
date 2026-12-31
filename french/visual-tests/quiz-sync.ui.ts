import { expect, test, type Page } from '@playwright/test';
import { worldFlagQuestions } from '../src/quiz/questions';
import { createDailySession } from '../src/quiz/daily-session';
import { chooseMaoriChapterSentences, maoriChapters } from '../src/quiz/maori-course';
import { expectTodaySourceSummary } from './activity-helpers';

const baseURL = `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/`;
test.use({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });

type Change = Record<string, unknown> & { id: string; kind: string };
type MockRequest = { url: string; method: string; body?: string };
type MockResponse = { status: number; json: unknown } | { connectionLost: true };

function sharedBackend() {
  const rows: { seq: number; change: Change }[] = [];
  const byId = new Map<string, Change>();
  let requestCount = 0;
  let postCount = 0;
  let loseNextPostResponse = false;

  async function handle(request: MockRequest, hasAccess: () => boolean): Promise<MockResponse> {
    requestCount++;
    if (!hasAccess()) return { status: 403, json: { error: 'sign_in_required' } };
    const url = new URL(request.url);
    if (url.pathname !== '/kanban/api/quiz-progress') {
      return { status: 404, json: { error: 'not_found' } };
    }
    if (request.method.toUpperCase() === 'POST') {
      postCount++;
      let batch: { version: number; changes: Change[] };
      try { batch = JSON.parse(request.body ?? '') as typeof batch; }
      catch { return { status: 400, json: { error: 'invalid_batch' } }; }
      if (batch.version !== 1 || !Array.isArray(batch.changes) || !batch.changes.length || batch.changes.length > 50) {
        return { status: 400, json: { error: 'invalid_batch' } };
      }
      for (const change of batch.changes) {
        const previous = byId.get(change.id);
        if (previous && JSON.stringify(previous) !== JSON.stringify(change)) {
          return { status: 409, json: { error: 'change_conflict' } };
        }
      }
      const accepted: string[] = [];
      for (const change of batch.changes) {
        if (!byId.has(change.id)) {
          byId.set(change.id, change);
          rows.push({ seq: rows.length + 1, change });
        }
        accepted.push(change.id);
      }
      if (loseNextPostResponse) {
        loseNextPostResponse = false;
        return { connectionLost: true };
      }
      return { status: 200, json: { accepted } };
    }
    const after = Number(url.searchParams.get('after'));
    if (after > rows.length) return { status: 200, json: { version: 1, rows: [], more: false, reset: true } };
    const page = rows.slice(after, after + 100);
    return {
      status: 200,
      json: { version: 1, rows: page, more: rows.length > after + page.length },
    };
  }

  async function attach(page: Page, hasAccess = () => true) {
    await page.exposeFunction('__quizProgressRequest', (request: MockRequest) => handle(request, hasAccess));
    await page.addInitScript(() => {
      const originalFetch = window.fetch.bind(window);
      const bridge = window as Window & {
        __quizProgressRequest: (request: { url: string; method: string; body?: string }) => Promise<
          { status: number; json: unknown } | { connectionLost: true }
        >;
      };
      window.fetch = async (input, init) => {
        const requestUrl = new URL(input instanceof Request ? input.url : input.toString(), location.href);
        if (requestUrl.origin !== location.origin || requestUrl.pathname !== '/kanban/api/quiz-progress') {
          return originalFetch(input, init);
        }
        const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
        const requestBody = init?.body ?? (input instanceof Request ? await input.clone().text() : undefined);
        const response = await bridge.__quizProgressRequest({
          url: requestUrl.href,
          method,
          body: typeof requestBody === 'string' ? requestBody : undefined,
        });
        if ('connectionLost' in response) throw new TypeError('Failed to fetch');
        return new Response(JSON.stringify(response.json), {
          status: response.status,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      };
    });
  }

  function seed(changes: Change[]) {
    for (const change of changes) {
      byId.set(change.id, change);
      rows.push({ seq: rows.length + 1, change });
    }
  }

  return {
    attach,
    rows,
    seed,
    clear() { rows.length = 0; byId.clear(); },
    get postCount() { return postCount; },
    loseNextPostResponse() { loseNextPostResponse = true; },
    get requestCount() { return requestCount; },
  };
}

async function seedLegacyProgress(page: Page) {
  const date = '2026-12-23';
  const daily = { ...createDailySession(date), phase: 'finished' as const, firstResults: Array(30).fill(true), resultAt: 123 };
  await page.evaluate(({ date, questionIds, daily }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('quiz-activity', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('days', { keyPath: 'date' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('days', 'readwrite');
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('days').put({
        date,
        correct: { 'world-flags': { direct: 3, random: 0, daily: 0 } },
        dailyComplete: false,
      });
      localStorage.setItem('quiz.flags.v1', JSON.stringify(questionIds));
      localStorage.setItem('quiz.maori.progress.v1', JSON.stringify({
        version: 1,
        passed: { '1.1:en-mi': true, '1.1:mi-en': true },
      }));
      localStorage.setItem(`quiz.daily.${date}`, JSON.stringify(daily));
    };
  }), { date, questionIds: worldFlagQuestions.map(question => question.id), daily });
}

async function pendingFlags(page: Page, enabled: boolean) {
  return page.evaluate(async enabled => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('quiz-owner-sync-v2', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return new Promise<string[]>((resolve, reject) => {
      const request = db.transaction('entries').objectStore('entries').getAll();
      request.onsuccess = () => resolve(request.result
        .filter((row: { change: { kind: string; enabled?: boolean }; pending: boolean }) =>
          row.change.kind === 'flag' && row.change.enabled === enabled && row.pending)
        .map((row: { change: { questionId: string } }) => row.change.questionId));
      request.onerror = () => reject(request.error);
    });
  }, enabled);
}

test('automatically uses an empty owner backend and keeps guest progress separate', async ({ browser }) => {
  const backend = sharedBackend();
  let authorized = false;
  const context = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const page = await context.newPage();
  await backend.attach(page, () => authorized);
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Choose a quiz' })).toBeVisible();
  await seedLegacyProgress(page);
  await page.reload();
  await page.getByRole('button', { name: 'Flags', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove revision flag' })).toBeVisible();

  authorized = true;
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Daily quiz 30 questions' })).toBeVisible();
  await expect(page.getByText('Quiz progress stays on this device')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Sign in and (sync|restore)/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Flags', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Flag for revision', exact: true })).toBeVisible();
  expect(backend.postCount).toBe(0);

  await page.getByRole('button', { name: 'Flag for revision', exact: true }).click();
  await expect.poll(() => backend.rows.map(row => row.change.kind)).toEqual(['flag']);
  await page.goto('./');
  await page.getByRole('button', { name: 'Flags', exact: true }).press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Practise flagged 1 saved' })).toBeEnabled();
  await page.getByRole('button', { name: 'Close quiz options' }).click();
  backend.clear();
  await page.goto('./');
  await page.getByRole('button', { name: 'Flags', exact: true }).press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Practise flagged No saved questions' })).toBeDisabled();
  expect(backend.rows).toHaveLength(0);
  await context.close();
});

test('syncs completed Māori chapter sentence practice to another browser context', async ({ page, browser }) => {
  const backend = sharedBackend();
  const [chapter] = maoriChapters;
  const items = chooseMaoriChapterSentences(chapter, () => 0);
  backend.seed([...chapter.groups.map(group => group.id), `${chapter.id}:final`].flatMap(scope => ['en-mi', 'mi-en'].map(direction => ({
    id: `pass-${scope}-${direction}`, kind: 'pass', at: 0, scope, direction,
  }))));
  await backend.attach(page);
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('maori.html');
  await page.getByRole('button', { name: /Chapter 1 People and descriptions/ }).click();
  await page.getByRole('button', { name: 'Māori → English sentence practice', exact: true }).click();
  for (const [index, { word }] of items.entries()) {
    await expect(page.locator('.translation')).toHaveText(word.maori);
    await page.getByRole('textbox', { name: 'Translation' }).fill(word.english);
    await page.getByRole('button', { name: 'Check answer' }).click();
    await page.getByRole('button', { name: index === items.length - 1 ? 'See result' : 'Next sentence' }).click();
  }
  await expect.poll(() => backend.rows.map(row => row.change)).toContainEqual(
    expect.objectContaining({ kind: 'pass', scope: `${chapter.id}:sentences`, direction: 'mi-en' }),
  );

  const otherContext = await browser.newContext({ baseURL });
  try {
    const otherPage = await otherContext.newPage();
    await backend.attach(otherPage);
    await otherPage.goto('maori.html');
    await otherPage.getByRole('button', { name: /Chapter 1 People and descriptions/ }).click();
    await expect(otherPage.getByRole('button', { name: 'Māori → English sentence practice, completed', exact: true }))
      .toBeEnabled();
  } finally {
    await otherContext.close();
  }
});

test('automatically restores owner progress and syncs a flag removal after reconnecting', async ({ browser }) => {
  test.setTimeout(60_000);
  const backend = sharedBackend();
  const date = '2026-12-23';
  backend.seed([
    ...Array.from({ length: 3 }, (_, index) => ({
      id: `credit-${index}`, kind: 'credit', at: index, date, quiz: 'world-flags', source: 'direct',
    })),
    ...worldFlagQuestions.map((question, index) => ({
      id: `flag-${index}`, kind: 'flag', at: index, questionId: question.id, enabled: true,
    })),
    ...['en-mi', 'mi-en'].map(direction => ({ id: `pass-${direction}`, kind: 'pass', at: 0, scope: '1.1', direction })),
    { id: 'daily-result', kind: 'dailyResult', at: 123, day: date, attemptId: 'finished-daily', first: 30, final: 30, total: 30 },
  ]);
  const restoreContext = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const restore = await restoreContext.newPage();
  await backend.attach(restore);
  await restore.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await restore.addInitScript(() => { Math.random = () => 0; });
  await restore.goto('./');
  await expect(restore.getByText('Completed elsewhere · first pass 30/30, with retries 30/30')).toBeVisible();

  await restore.getByRole('button', { name: 'Activity' }).click();
  const activity = restore.getByRole('dialog', { name: 'Activity' });
  await activity.getByRole('button', { name: 'Flags', exact: true }).click();
  await expectTodaySourceSummary(restore, 'Direct 3 · Random 0 · Daily 0');
  await activity.getByRole('button', { name: 'Close activity' }).click();

  await restore.getByRole('button', { name: 'Flags', exact: true }).click();
  await expect(restore.getByRole('button', { name: 'Remove revision flag', exact: true })).toBeVisible();
  await restore.goto('./');
  await restore.getByRole('link', { name: 'Māori', exact: true }).click();
  await restore.getByRole('button', { name: /Chapter 1 People and descriptions/ }).click();
  const nextGroup = restore.locator('article.group').filter({ has: restore.getByRole('heading', { name: 'How I feel' }) });
  await expect(nextGroup.getByRole('button', { name: 'English → Māori' })).toBeEnabled();

  await restore.goto('./');
  await restore.waitForFunction(() => !!navigator.serviceWorker.controller);
  await restore.getByRole('button', { name: 'Flags', exact: true }).click();
  await expect(restore.getByRole('button', { name: 'Remove revision flag', exact: true })).toBeVisible();
  await restoreContext.setOffline(true);
  await restore.getByRole('button', { name: 'Remove revision flag', exact: true }).click();
  await expect(restore.getByRole('button', { name: 'Flag for revision', exact: true })).toBeVisible();
  await restore.reload();
  await expect(restore.getByRole('button', { name: 'Flags', exact: true })).toBeVisible();
  await expect.poll(() => pendingFlags(restore, false)).not.toHaveLength(0);
  await restoreContext.setOffline(false);
  await restore.goto('./');
  await expect.poll(() => backend.rows.filter(row => row.change.kind === 'flag').at(-1)?.change.enabled).toBe(false);
  await restoreContext.close();
});

test('retries an upload after its response is lost without duplicating the change', async ({ browser }) => {
  const backend = sharedBackend();
  backend.loseNextPostResponse();
  const context = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const page = await context.newPage();
  await backend.attach(page);
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto('./');
  await page.getByRole('button', { name: 'Flags', exact: true }).click();
  await page.getByRole('button', { name: 'Flag for revision', exact: true }).click();
  await expect.poll(() => backend.rows.length).toBe(1);
  await expect.poll(() => pendingFlags(page, true)).toHaveLength(0);
  await page.goto('./');
  await page.getByRole('button', { name: 'Flags', exact: true }).press('ArrowDown');
  await page.getByRole('button', { name: 'Practise flagged 1 saved' }).click();
  await expect(page.getByRole('button', { name: 'Remove revision flag', exact: true })).toBeVisible();
  expect(backend.rows).toHaveLength(1);
  await context.close();
});

test('restores 10,000 changes in bounded pages', async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const backend = sharedBackend();
  backend.seed(Array.from({ length: 10_000 }, (_, index) => ({
    id: `restore-${index}`,
    kind: 'credit',
    at: index,
    date: '2026-12-23',
    quiz: 'world-flags',
    source: 'direct',
  })));
  const context = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const page = await context.newPage();
  await backend.attach(page);
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  const startedAt = Date.now();
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Choose a quiz' })).toBeVisible({ timeout: 120_000 });
  const elapsedMs = Date.now() - startedAt;
  expect(backend.requestCount).toBeGreaterThanOrEqual(100);
  console.log(`10,000-change restore: ${elapsedMs} ms, ${backend.requestCount} requests`);
  await testInfo.attach('10k quiz restore', {
    body: JSON.stringify({ elapsedMs, requests: backend.requestCount, changes: backend.rows.length }),
    contentType: 'application/json',
  });
  await context.close();
});
