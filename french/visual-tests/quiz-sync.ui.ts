import { expect, test, type Page } from '@playwright/test';
import { worldFlagQuestions } from '../src/quiz/questions';
import { createDailySession } from '../src/quiz/daily-session';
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
  let loseNextPostResponse = false;

  async function handle(request: MockRequest): Promise<MockResponse> {
    requestCount++;
    const url = new URL(request.url);
    if (url.pathname !== '/kanban/api/quiz-progress') {
      return { status: 404, json: { error: 'not_found' } };
    }
    if (request.method.toUpperCase() === 'POST') {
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
    const page = rows.filter(row => row.seq > after).slice(0, 100);
    return {
      status: 200,
      json: { version: 1, rows: page, more: rows.filter(row => row.seq > after).length > page.length },
    };
  }

  async function attach(page: Page) {
    await page.exposeFunction('__quizProgressRequest', (request: MockRequest) => handle(request));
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
    loseNextPostResponse() { loseNextPostResponse = true; },
    get requestCount() { return requestCount; },
  };
}

async function seedLegacyProgress(page: import('@playwright/test').Page) {
  const date = '2026-12-23';
  const daily = { ...createDailySession(date), phase: 'finished' as const, firstResults: Array(30).fill(true), resultAt: 123 };
  await page.evaluate(({ date, questionIds, daily }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('quiz-activity', 1);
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

async function pendingFlagRemovals(page: import('@playwright/test').Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('quiz-owner-sync-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return new Promise<string[]>((resolve, reject) => {
      const request = db.transaction('entries').objectStore('entries').getAll();
      request.onsuccess = () => resolve(request.result
        .filter((row: { change: { kind: string; enabled?: boolean }; pending: boolean }) =>
          row.change.kind === 'flag' && row.change.enabled === false && row.pending)
        .map((row: { change: { questionId: string } }) => row.change.questionId));
      request.onerror = () => reject(request.error);
    });
  });
}

test('imports one owner browser, restores another, syncs flags and Māori unlocks, and leaves guests local', async ({ browser }) => {
  test.setTimeout(60_000);
  const backend = sharedBackend();
  const sourceContext = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const source = await sourceContext.newPage();
  await backend.attach(source);
  await source.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await source.addInitScript(() => { Math.random = () => 0; });
  await source.goto('./');
  await seedLegacyProgress(source);
  await source.goto('./?connect=import');
  await expect(source.getByRole('status')).toContainText('Quiz progress synced');
  expect(backend.rows.some(row => row.change.kind === 'seedCount')).toBe(true);
  expect(backend.rows.some(row => row.change.kind === 'flag' && row.change.enabled === true)).toBe(true);
  expect(backend.rows.filter(row => row.change.kind === 'pass')).toHaveLength(2);
  expect(backend.rows.find(row => row.change.kind === 'dailyResult')?.change.at).toBe(123);
  await sourceContext.close();

  const restoreContext = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const restore = await restoreContext.newPage();
  await backend.attach(restore);
  await restore.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await restore.addInitScript(() => { Math.random = () => 0; });
  await restore.goto('./');
  await restore.goto('./?connect=restore');
  await expect(restore.getByRole('status')).toContainText('Quiz progress synced');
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
  await expect.poll(() => pendingFlagRemovals(restore)).not.toHaveLength(0);
  await restoreContext.setOffline(false);
  await restore.goto('./');
  await expect(restore.getByRole('status')).toContainText('Quiz progress synced');
  expect(backend.rows.filter(row => row.change.kind === 'flag').at(-1)?.change.enabled).toBe(false);

  const requestsBeforeGuest = backend.requestCount;
  const rowsBeforeGuest = backend.rows.length;
  const guestContext = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const guest = await guestContext.newPage();
  await backend.attach(guest);
  await guest.goto('./');
  expect(backend.requestCount).toBe(requestsBeforeGuest);
  await guest.getByRole('button', { name: 'Flags', exact: true }).click();
  await expect(guest.getByRole('button', { name: 'Flag for revision', exact: true })).toBeVisible();
  expect(backend.requestCount).toBe(requestsBeforeGuest);
  expect(backend.rows).toHaveLength(rowsBeforeGuest);
  await Promise.all([restoreContext.close(), guestContext.close()]);
});

test('retries an upload after its response is lost without duplicating the change', async ({ browser }) => {
  const backend = sharedBackend();
  backend.loseNextPostResponse();
  const context = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  const page = await context.newPage();
  await backend.attach(page);
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await page.goto('./');
  await page.evaluate(questionId => localStorage.setItem('quiz.flags.v1', JSON.stringify([questionId])), worldFlagQuestions[0]!.id);
  await page.goto('./?connect=import');
  await expect(page.getByRole('status')).toContainText('Quiz progress synced', { timeout: 10_000 });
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
  await page.goto('./');
  const startedAt = Date.now();
  await page.goto('./?connect=restore');
  await expect(page.getByRole('status')).toContainText('Quiz progress synced', { timeout: 120_000 });
  const elapsedMs = Date.now() - startedAt;
  expect(backend.requestCount).toBe(101);
  console.log(`10,000-change restore: ${elapsedMs} ms, ${backend.requestCount} requests`);
  await testInfo.attach('10k quiz restore', {
    body: JSON.stringify({ elapsedMs, requests: backend.requestCount, changes: backend.rows.length }),
    contentType: 'application/json',
  });
  await context.close();
});
