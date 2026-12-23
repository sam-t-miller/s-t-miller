import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test as base, type Page } from '@playwright/test';

const frenchRoot = fileURLToPath(new URL('..', import.meta.url));
const home = join(frenchRoot, 'home');
const apps = ['french', 'quiz'] as const;
const oldVersion = '1111111111111111';
const newVersion = '2222222222222222';

const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');

function writeDeployment(root: string, version: string, builtFrench: boolean) {
  mkdirSync(root, { recursive: true });
  for (const file of ['index.html', 'home.css', 'refresh.js', 'deployment-update.js']) {
    copyFileSync(join(home, file), join(root, file));
  }

  for (const app of apps) {
    const directory = join(root, app);
    const base = `/${app}/`;
    const script = `assets/app-${version}.js`;
    const cachePrefix = app === 'quiz' ? 'quiz-offline-' : 'french-vocabulary-';
    const css = `assets/app-${version}.css`;
    let files: string[];
    if (builtFrench && app === 'french') {
      cpSync(join(frenchRoot, 'dist'), directory, { recursive: true });
      files = JSON.parse(readFileSync(join(directory, 'offline-manifest.json'), 'utf8')).files;
      const index = join(directory, 'index.html');
      writeFileSync(index, readFileSync(index, 'utf8').replace(
        /data-offline-version="[^"]*"/, `data-offline-version="${version}"`,
      ));
    } else {
      files = ['index.html', script, css].map(file => base + file);
      mkdirSync(join(directory, 'assets'), { recursive: true });
      writeFileSync(join(directory, 'index.html'), `<!doctype html><h1>${app} HTML ${version}</h1><link rel="stylesheet" href="${base + css}"><script type="module" src="${base + script}"></script>`);
      writeFileSync(join(directory, css), `h1 { color: ${version === oldVersion ? 'blue' : 'green'}; }`);
      writeFileSync(join(directory, script), `
        document.body.dataset.scriptVersion = '${version}';
        navigator.serviceWorker.register('${base}sw.js', { updateViaCache: 'none' });
      `);
    }
    const integrity = Object.fromEntries(files.map(path => [path, digest(readFileSync(join(root, path)))]));
    const manifest = JSON.stringify({ version, files, integrity });
    writeFileSync(join(directory, 'offline-manifest.json'), manifest);
    writeFileSync(join(directory, 'sw.js'), `const OFFLINE_RELEASE = ${JSON.stringify({
      base, version, cachePrefix, manifestDigest: digest(manifest),
    })};\n` + readFileSync(join(frenchRoot, 'offline-worker.js'), 'utf8'));
  }

  execFileSync(process.execPath, [join(home, 'stamp-deployment.mjs'), root, version]);
}

const test = base.extend<{
  builtFrench: boolean;
  legacyWorker: boolean;
  site: { url: string; publish: (unavailable?: string, stale?: string) => void };
}>({
  builtFrench: false,
  legacyWorker: false,
  site: async ({ builtFrench, legacyWorker }, use, testInfo) => {
    const oldRoot = testInfo.outputPath('old');
    const newRoot = testInfo.outputPath('new');
    writeDeployment(oldRoot, oldVersion, builtFrench);
    writeDeployment(newRoot, newVersion, builtFrench);
    if (legacyWorker) {
      const workerFile = join(oldRoot, 'quiz/sw.js');
      writeFileSync(workerFile, readFileSync(workerFile, 'utf8').replace(
        "event.data?.type === 'offline-version'", 'false',
      ));
    }
    let active = oldRoot;
    let unavailable: string | undefined;
    let stale: string | undefined;
    const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
    const server = createServer((request, response) => {
      const { pathname, search } = new URL(request.url!, 'http://localhost');
      if (pathname === unavailable) {
        response.writeHead(503).end();
        return;
      }
      if (pathname.endsWith('/index.html')) {
        response.writeHead(302, { Location: pathname.slice(0, -'index.html'.length) + search }).end();
        return;
      }
      const file = join(active, pathname.endsWith('/') ? pathname + 'index.html' : pathname);
      try {
        const body = stale && file.endsWith(stale)
          ? readFileSync(file.replace(newRoot, oldRoot).replace(newVersion, oldVersion))
          : readFileSync(file);
        response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'max-age=3600' }).end(body);
      } catch {
        response.writeHead(404).end();
      }
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test server address');
    try {
      await use({
        url: `http://127.0.0.1:${address.port}`,
        publish(missingFile, staleFile) {
          unavailable = missingFile;
          stale = staleFile;
          active = newRoot;
        },
      });
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  },
});

async function openOfflineApp(page: Page, url: string, app: typeof apps[number]) {
  await page.goto(`${url}/${app}/`);
  await expect(page.getByRole('heading')).toHaveText(`${app} HTML ${oldVersion}`);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 10000 });
  await page.evaluate(name => localStorage.setItem(name + '-progress', 'saved'), app);
}

test('refreshes the launcher and the offline HTML and JavaScript together', async ({ page, context, site }) => {
  const openQuiz = await context.newPage();
  await openOfflineApp(openQuiz, site.url, 'quiz');
  await openOfflineApp(page, site.url, 'french');
  await page.goto(site.url);
  const button = page.getByRole('button', { name: 'Refresh app content' });
  await button.click();
  await expect(page.getByRole('status')).toHaveText('Up to date');

  site.publish();
  await button.click();
  await expect(page.getByRole('status')).toHaveText('Updated');
  await expect(page.locator('html')).toHaveAttribute('data-deployment', newVersion);
  await expect(page).toHaveURL(site.url + '/');
  // The other tab stays open and the update does not reload it mid-session.
  await expect(openQuiz.getByRole('heading')).toHaveText(`quiz HTML ${oldVersion}`);

  const appLinks = [
    ['french', 'French Vocabulary'],
    ['quiz', 'Quizzes'],
  ] as const;
  for (const [app, label] of appLinks) {
    const link = page.getByRole('link', { name: label, exact: true });
    await expect(link).toHaveAttribute('href', `/${app}/?v=${newVersion}`);
    await context.setOffline(true);
    try {
      await link.click();
      await expect(page.getByRole('heading')).toHaveText(`${app} HTML ${newVersion}`);
      await expect(page.locator('body')).toHaveAttribute('data-script-version', newVersion);
      await expect(page.getByRole('heading')).toHaveCSS('color', 'rgb(0, 128, 0)');
      expect(await page.evaluate(name => localStorage.getItem(name + '-progress'), app)).toBe('saved');
    } finally {
      await context.setOffline(false);
    }
    await page.goto(site.url);
  }
});

test('keeps the working quiz when a release download fails and allows a retry', async ({ page, context, site }) => {
  await openOfflineApp(page, site.url, 'quiz');
  await page.goto(site.url);
  site.publish(`/quiz/assets/app-${newVersion}.js`);

  const refresh = page.getByRole('button', { name: 'Refresh app content' });
  await refresh.click();
  await expect(page.getByRole('status')).toHaveText('Couldn’t refresh. Try again.');
  await expect(page.locator('html')).toHaveAttribute('data-deployment', oldVersion);
  await expect(page.getByRole('link', { name: 'Quizzes' })).toHaveAttribute('href', `/quiz/?v=${oldVersion}`);

  await context.setOffline(true);
  try {
    await page.getByRole('link', { name: 'Quizzes' }).click();
    await expect(page.getByRole('heading')).toHaveText(`quiz HTML ${oldVersion}`);
    await expect(page.locator('body')).toHaveAttribute('data-script-version', oldVersion);
  } finally {
    await context.setOffline(false);
  }

  // Back retains the original launcher document so its retry still exercises
  // the transition from the old deployment, including the failed worker.
  await page.goBack();
  site.publish();
  await refresh.click();
  await expect(page.getByRole('status')).toHaveText(/Updated|Up to date/);
  await page.getByRole('link', { name: 'Quizzes' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-script-version', newVersion);
});

for (const stale of ['/quiz/index.html', `assets/app-${newVersion}.css`, `assets/app-${newVersion}.js`]) {
  test(`rejects a successful HTTP response with stale ${stale}`, async ({ page, site }) => {
    await openOfflineApp(page, site.url, 'quiz');
    await page.goto(site.url);
    const refresh = page.getByRole('button', { name: 'Refresh app content' });
    await expect(refresh).toBeVisible();

    site.publish(undefined, stale);
    await refresh.click();
    await expect(page.getByRole('status')).toHaveText('Couldn’t refresh. Try again.');
    await expect(page.locator('html')).toHaveAttribute('data-deployment', oldVersion);

    site.publish();
    await refresh.click();
    await expect(page.getByRole('status')).toHaveText('Updated');
    await page.getByRole('link', { name: 'Quizzes' }).click();
    await expect(page.getByRole('heading')).toHaveText(`quiz HTML ${newVersion}`);
    await expect(page.locator('body')).toHaveAttribute('data-script-version', newVersion);
    await expect(page.getByRole('heading')).toHaveCSS('color', 'rgb(0, 128, 0)');
  });
}

test('repairs missing and stale files in the current release without discarding progress', async ({ page, context, site }) => {
  await openOfflineApp(page, site.url, 'quiz');
  await page.evaluate(async version => {
    const cache = await caches.open('quiz-offline-' + version);
    await cache.put('/quiz/index.html', new Response('<h1>Stale</h1>', { headers: { 'Content-Type': 'text/html' } }));
    await cache.delete(`/quiz/assets/app-${version}.js`);
  }, oldVersion);
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Refresh app content' }).click();
  await expect(page.getByRole('status')).toHaveText('Updated');

  await context.setOffline(true);
  await page.getByRole('link', { name: 'Quizzes' }).click();
  await expect(page.getByRole('heading')).toHaveText(`quiz HTML ${oldVersion}`);
  await expect(page.locator('body')).toHaveAttribute('data-script-version', oldVersion);
  expect(await page.evaluate(() => localStorage.getItem('quiz-progress'))).toBe('saved');
});

test('checks for a release when returning to the launcher', async ({ page, site }) => {
  await openOfflineApp(page, site.url, 'quiz');
  await page.goto(site.url);
  const refresh = page.getByRole('button', { name: 'Refresh app content' });
  await refresh.click();
  await expect(page.getByRole('status')).toHaveText('Up to date');

  site.publish();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.locator('html')).toHaveAttribute('data-deployment', newVersion);
  await page.getByRole('link', { name: 'Quizzes' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-script-version', newVersion);
});

test.describe('upgrade from a legacy worker', () => {
  test.use({ legacyWorker: true });

  test('automatically updates workers that cannot report a version', async ({ page, context, site }) => {
    await openOfflineApp(page, site.url, 'quiz');
    site.publish();
    await page.goto(site.url);
    await expect.poll(() => page.evaluate(async () => {
      const worker = (await navigator.serviceWorker.getRegistration('/quiz/'))?.active;
      if (worker?.state !== 'activated') return;
      return new Promise(resolve => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => { channel.port1.close(); resolve(undefined); }, 250);
        channel.port1.onmessage = event => {
          clearTimeout(timer);
          channel.port1.close();
          resolve(event.data);
        };
        worker.postMessage({ type: 'offline-version' }, [channel.port2]);
      });
    }), { timeout: 10000 }).toBe(newVersion);
    const link = page.getByRole('link', { name: 'Quizzes' });
    await expect(link).toHaveAttribute('href', `/quiz/?v=${newVersion}`);
    await context.setOffline(true);
    await link.click();
    await expect(page.locator('body')).toHaveAttribute('data-script-version', newVersion);
  });
});

test.describe('installed French app', () => {
  test.use({ builtFrench: true });

  test('defers an automatic update during practice and applies it on return to setup', async ({ page, site }) => {
    await page.goto(site.url + '/french/');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 10000 });
    const refresh = page.getByRole('button', { name: 'Refresh app' });
    await refresh.click();
    await expect(page.getByText('Up to date', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /start.*quiz/i }).first().click();
    site.publish();
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(page.getByText(/Update ready/)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-offline-version', oldVersion);
    for (let index = 0; index < 10; index++) {
      await page.locator('.answer-option').first().click();
      await page.getByRole('button', { name: /Next question|See your score/ }).click();
    }
    await page.getByRole('button', { name: 'Back to quiz setup' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-offline-version', newVersion);
  });
});
