import { expect, test, type BrowserContext, type Route } from '@playwright/test';
import { worldFlagQuestions } from '../src/quiz/questions';
import { createDailySession } from '../src/quiz/daily-session';
import { expectTodaySourceSummary } from './activity-helpers';

const baseURL = `http://127.0.0.1:${process.env.PLAYWRIGHT_QUIZ_PORT ?? '4174'}/quiz/`;
test.use({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });

type Change = Record<string, unknown> & { id: string; kind: string };

function sharedBackend() {
  const rows: { seq: number; change: Change }[] = [];
  const byId = new Map<string, Change>();
  let requestCount = 0;
  let loseNextPostResponse = false;

  async function handle(route: Route) {
    requestCount++;
    const url = new URL(route.request().url());
    if (url.pathname === '/kanban/api/quiz-progress/connect') {
      const mode = url.searchParams.get('mode') === 'restore' ? 'restore' : 'import';
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        headers: { 'Cache-Control': 'no-store' },
        body: `<!doctype html><meta charset="utf-8"><script>location.replace('/quiz/?connect=${mode}')</script>`,
      });
      return;
    }
    if (url.pathname !== '/kanban/api/quiz-progress') {
      await route.fulfill({ status: 404 });
      return;
    }
    if (route.request().method() === 'POST') {
      const batch = route.request().postDataJSON() as { version: number; changes: Change[] };
      if (batch.version !== 1 || !Array.isArray(batch.changes) || !batch.changes.length || batch.changes.length > 50) {
        await route.fulfill({ status: 400, json: { error: 'invalid_batch' } });
        return;
      }
      for (const change of batch.changes) {
        const previous = byId.get(change.id);
        if (previous && JSON.stringify(previous) !== JSON.stringify(change)) {
          await route.fulfill({ status: 409, json: { error: 'change_conflict' } });
          return;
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
        await route.abort('connectionreset');
        return;
      }
      await route.fulfill({ status: 200, json: { accepted }, headers: { 'Cache-Control': 'no-store' } });
      return;
    }
    const after = Number(url.searchParams.get('after'));
    const page = rows.filter(row => row.seq > after).slice(0, 100);
    await route.fulfill({
      status: 200,
      json: { version: 1, rows: page, more: rows.filter(row => row.seq > after).length > page.length },
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  async function attach(context: BrowserContext) {
    await context.route('**/kanban/api/quiz-progress**', handle);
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
  await backend.attach(sourceContext);
  const source = await sourceContext.newPage();
  await source.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await source.addInitScript(() => { Math.random = () => 0; });
  await source.goto('./');
  await seedLegacyProgress(source);
  await source.getByRole('link', { name: 'Sign in and sync this browser' }).click();
  await expect(source.getByRole('status')).toContainText('Quiz progress synced');
  expect(backend.rows.some(row => row.change.kind === 'seedCount')).toBe(true);
  expect(backend.rows.some(row => row.change.kind === 'flag' && row.change.enabled === true)).toBe(true);
  expect(backend.rows.filter(row => row.change.kind === 'pass')).toHaveLength(2);
  expect(backend.rows.find(row => row.change.kind === 'dailyResult')?.change.at).toBe(123);
  await sourceContext.close();

  const restoreContext = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland', locale: 'en-US' });
  await backend.attach(restoreContext);
  const restore = await restoreContext.newPage();
  await restore.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await restore.addInitScript(() => { Math.random = () => 0; });
  await restore.goto('./');
  await restore.getByRole('link', { name: 'Sign in and restore saved progress' }).click();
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
  await backend.attach(guestContext);
  const guest = await guestContext.newPage();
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
  await backend.attach(context);
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await page.goto('./');
  await page.evaluate(questionId => localStorage.setItem('quiz.flags.v1', JSON.stringify([questionId])), worldFlagQuestions[0]!.id);
  await page.getByRole('link', { name: 'Sign in and sync this browser' }).click();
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
  await backend.attach(context);
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00+13:00'));
  await page.goto('./');
  const startedAt = Date.now();
  await page.getByRole('link', { name: 'Sign in and restore saved progress' }).click();
  await expect(page.getByRole('status')).toContainText('Quiz progress synced', { timeout: 120_000 });
  const elapsedMs = Date.now() - startedAt;
  expect(backend.requestCount).toBe(102);
  console.log(`10,000-change restore: ${elapsedMs} ms, ${backend.requestCount} requests`);
  await testInfo.attach('10k quiz restore', {
    body: JSON.stringify({ elapsedMs, requests: backend.requestCount, changes: backend.rows.length }),
    contentType: 'application/json',
  });
  await context.close();
});
