import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const url = 'http://127.0.0.1:' + (process.env.PLAYWRIGHT_BLOGS_PORT ?? '4175') + '/kanban/blogs/';

test('touch swipe reveals the read action before a wide release dismisses the article', async ({ page }) => {
  const feed = { id: 'swipes', title: 'Reading list', updated: Date.now() };
  const articles = ['Partial swipe', 'Full swipe'].map(title => ({
    id: title, feed: feed.id, title, published: Date.now(),
    preview: 'Article preview', read: 0, paid: 0, link: 'https://example.org/article',
  }));
  const dismissed: string[] = [];
  await page.route('**/kanban/api/blogs', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { feeds: [feed], articles: articles.filter(item => !dismissed.includes(item.id)) } });
    }
    const { action, id } = route.request().postDataJSON();
    if (action === 'read') dismissed.push(id);
    await route.fulfill({ json: { ok: true } });
  });

  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const start = async (title: string) => {
    const row = page.getByRole('group', { name: 'Article ' + title });
    await expect(row).toBeVisible();
    const bounds = (await row.boundingBox())!;
    const x = bounds.x + bounds.width - 55;
    const y = bounds.y + bounds.height / 2;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    return {
      row,
      width: bounds.width,
      move: (distance: number) => touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: x - distance, y }],
      }),
    };
  };
  const release = () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await page.goto(url);
  let gesture = await start(articles[0].title);
  await gesture.move(25);
  await release();
  await expect(gesture.row).not.toHaveClass(/revealed/);

  gesture = await start(articles[0].title);
  await gesture.move(105);
  await expect(gesture.row.locator('.row-content')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, -105, 0)');
  await gesture.move(260);
  await expect(gesture.row).toHaveClass(/armed/);
  expect(dismissed).toEqual([]);
  await gesture.move(105);
  await release();
  await expect(gesture.row).toHaveClass(/revealed/);
  expect(dismissed).toEqual([]);

  gesture = await start(articles[0].title);
  await gesture.move(-70);
  await release();
  await expect(gesture.row).not.toHaveClass(/revealed/);

  gesture = await start(articles[0].title);
  await gesture.move(105);
  await release();
  await expect(gesture.row).toHaveClass(/revealed/);
  const action = gesture.row.getByRole('button', { name: 'Mark as read · ' + articles[0].title });
  await action.click();
  await expect(gesture.row).toHaveCount(0);

  gesture = await start(articles[1].title);
  await gesture.move(105);
  await expect(gesture.row).toHaveClass(/dragging/);
  await gesture.move(Math.round(gesture.width * 0.635));
  await expect(gesture.row).toHaveClass(/armed/);
  expect(dismissed).toEqual([articles[0].id]);
  await release();
  await expect(gesture.row).toHaveCount(0);
  await page.getByRole('button', { name: 'Refresh feeds' }).click();
  await expect(page.getByText('You’re all caught up.')).toBeVisible();
  expect(dismissed).toEqual(articles.map(item => item.id));
});

test('one tap adds and refreshes a public feed when Worker syndication fails', async ({ page }) => {
  const publisher = 'https://publisher.example/feed.xml';
  const feed = { id: 'daily', title: 'Daily publication', updated: Date.now() };
  const uploads: (string | undefined)[] = [];
  const atom = '<feed><title>Daily publication</title></feed>';
  await page.route('https://api.rss2json.com/**', async route => {
    const request = route.request();
    expect(new URL(request.url()).searchParams.get('rss_url')).toBe(publisher);
    expect(request.headers().referer).toBeUndefined();
    await route.fulfill({ contentType: 'application/atom+xml', body: atom });
  });
  await page.route('**/kanban/api/blogs**', async route => {
    const req = route.request();
    if (req.method() === 'GET') {
      return route.fulfill({ json: { feeds: uploads.length ? [feed] : [], articles: [] } });
    }
    if (req.url().endsWith('/syndicated')) {
      expect(req.headers()['x-feed-url']).toBe(publisher);
      expect(req.postData()).toBe(atom);
      uploads.push(req.headers()['x-feed-id']);
      return route.fulfill({ json: { id: feed.id } });
    }
    return route.fulfill({ status: 422, json: { error: 'syndication_error', feed_url: publisher } });
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'Add your first feed' }).click();
  await page.getByLabel('RSS or Atom feed URL').fill(publisher);
  await page.getByRole('dialog').getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('heading', { name: feed.title })).toBeVisible();
  await page.getByRole('button', { name: 'Refresh feeds' }).click();
  await expect.poll(() => uploads).toEqual([undefined, feed.id]);
  await expect(page.getByRole('alert')).toBeHidden();
});

test('opt in to syndication for a custom URL after a browser challenge', async ({ page }) => {
  const publisher = 'https://publisher.example/feed.xml?edition=daily';
  const feed = { id: 'daily', title: 'Daily publication', updated: Date.now() };
  const submitted: { url: string; allow_syndication: boolean }[] = [];
  await page.route('**/kanban/api/blogs', async route => {
    const req = route.request();
    if (req.method() === 'GET') {
      return route.fulfill({ json: { feeds: submitted.length === 2 ? [feed] : [], articles: [] } });
    }
    const data = req.postDataJSON();
    submitted.push({ url: data.url, allow_syndication: data.allow_syndication });
    if (!data.allow_syndication) {
      return route.fulfill({ status: 422, json: {
        error: 'feed_challenge', message: 'The publisher requires browser verification for this feed.',
      } });
    }
    return route.fulfill({ json: { id: feed.id } });
  });

  await page.goto(url);
  await page.getByRole('button', { name: 'Add your first feed' }).click();
  const field = page.getByLabel('RSS or Atom feed URL');
  const alternative = page.getByRole('button', { name: 'Add via RSS2JSON' });
  await field.fill(publisher);
  await expect(alternative).toBeHidden();
  await field.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('The publisher requires browser verification for this feed.');
  await expect(alternative).toBeVisible();
  await field.fill('https://another-publisher.example/feed.xml');
  await expect(alternative).toBeHidden();
  await field.fill(publisher);
  expect(submitted).toEqual([{ url: publisher, allow_syndication: false }]);
  await alternative.click();
  await expect(page.getByRole('heading', { name: feed.title })).toBeVisible();
  expect(submitted[1]).toEqual({ url: publisher, allow_syndication: true });
});

for (const width of [390, 1200]) {
  test('read, filter and manage a private feed at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    let following = false;
    let refreshes = 0;
    const dismissed = new Set<string>();
    const feed = { id: 'f', title: 'Letters from afar', updated: Date.now() };
    const body = '<p>Somewhere over the Pacific.</p><script>alert(1)</script><img src="https://tracker.invalid/"><p>Another paragraph.</p>';
    const articles = ['A postcard from the islands', 'The long way home'].map((title, i) => ({
      id: String(i), title, feed: feed.id, published: Date.now() - i * 86400000,
      preview: body, read: 0, paid: Number(i === 0), link: 'https://example.org/' + i,
    }));
    const external: string[] = [];
    page.on('request', request => {
      if (request.url().includes('tracker.invalid')) external.push(request.url());
    });
    await page.route('**/kanban/api/blogs**', async route => {
      const req = route.request();
      if (req.method() === 'GET') {
        if (req.url().endsWith('/0')) return route.fulfill({ json: { body } });
        return route.fulfill({ json: following ? { feeds: [feed], articles: articles.filter(item => !dismissed.has(item.id)) } : { feeds: [], articles: [] } });
      }
      const data = req.postDataJSON();
      if (data.action === 'subscribe') {
        if (data.url !== 'https://example.org/feed') {
          return route.fulfill({ status: 422, json: { message: 'Check the feed URL.' } });
        }
        following = true;
        return route.fulfill({ json: { id: feed.id } });
      }
      if (data.action === 'read' && data.read) dismissed.add(data.id);
      if (data.action === 'remove') following = false;
      if (data.action === 'refresh') refreshes++;
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto(url);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(button('Add your first feed')).toBeEnabled();
    await page.screenshot({ path: 'visual-snapshots/blogs-empty-' + width + '.png' });
    await button('Add your first feed').click();
    const field = page.getByLabel('RSS or Atom feed URL');
    await field.fill('https://example.org/');
    await field.press('Enter');
    await expect(page.getByRole('alert')).toHaveText('Check the feed URL.');
    await field.fill('https://example.org/feed');
    await field.press('Enter');
    await expect(page.getByRole('heading', { name: feed.title })).toBeVisible();
    await button('Refresh feeds').click();
    await expect.poll(() => refreshes).toBe(1);
    await expect(button('Refresh feeds')).toBeEnabled();
    await expect(button('Unread')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('Hide paid')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.entry')).toHaveCount(1);
    await expect(page.locator('.entry')).toContainText(articles[1].title);
    await page.screenshot({ path: 'visual-snapshots/blogs-list-' + width + '.png' });
    await button('Unread').click();
    await button('Hide paid').click();
    await expect(page.locator('.entry')).toHaveCount(2);
    await expect(page.getByText('Paid', { exact: true })).toHaveCount(1);
    await button('Hide paid').click();
    await expect(page.locator('.entry')).toHaveCount(1);
    await expect(page.locator('.entry')).toContainText(articles[1].title);
    await expect(page.locator('.count')).toHaveText(['1', '1']);
    expect(articles[0].read).toBe(0);
    await page.reload();
    await expect(button('Hide paid')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.entry')).toHaveCount(1);
    await button('Unread').click();
    await button('Mark as read · ' + articles[1].title).click();
    await expect(page.locator('.entry')).toHaveCount(0);
    await button('Show paid articles').click();
    await expect(page.locator('.entry')).toHaveCount(1);
    await expect(page.locator('.entry')).toContainText(articles[0].title);
    await button('Refresh feeds').click();
    await expect.poll(() => refreshes).toBe(2);
    await expect(page.locator('.entry')).toHaveCount(1);
    await page.getByText(articles[0].title, { exact: true }).click();
    await expect(page.getByText('Paid', { exact: true })).toBeVisible();
    await expect(button('Marked as read')).toBeDisabled();
    await expect(page.locator('.story p')).toHaveText(['Somewhere over the Pacific.', 'Another paragraph.']);
    await expect(page.getByRole('link', { name: 'Open original' })).toHaveAttribute('href', articles[0].link);
    expect(external).toEqual([]);
    expect(dismissed.has(articles[0].id)).toBe(true);
    await page.screenshot({ path: 'visual-snapshots/blogs-story-' + width + '.png' });
    if (width === 390) await page.goBack();
    else await button('Back').click();
    await page.reload();
    await expect(page.getByText('You’re all caught up.')).toBeVisible();
    await page.getByRole('navigation').getByText(feed.title).click();
    await button('Remove feed').click();
    await button('Remove').click();
    await expect(button('Add your first feed')).toBeEnabled();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
  });
}

for (const width of [320, 1200]) {
  test('rich article content and opt-in players at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const feed = { id: 'travel', title: 'Travel notes', updated: Date.now() };
    const body = `
      <h2 style="position:fixed">On the water</h2>
      <p>A <strong>quiet</strong> bay on the <a href="../map" onclick="alert(1)" ping="https://invalid.test/ping">coast</a>.</p>
      <figure><img src="/photo.webp" width="480" height="480" alt="Travel journal" onload="alert(1)">
      <figcaption>From the journal</figcaption></figure>
      <ol start="3"><li>First stop</li><li>Second stop</li></ol>
      <blockquote>A long way from home.</blockquote>
      <table><tr><th>Port</th><th>Arrival</th><th>Departure</th><th>Destination</th></tr>
      <tr><td>Wellington</td><td>10:00</td><td>11:00</td><td>Picton</td></tr></table>
      <iframe src="https://www.youtube.com/embed/BG-Qv5yVgLs?enablejsapi=1" srcdoc="bad"></iframe>
      <iframe src="//player.vimeo.com/video/123456?h=ab01"></iframe>
      <iframe src="https://videopress.com/embed/4cLTLvfD?cover=1"></iframe>
      <iframe src="https://open.spotify.com/embed/episode/abc123/video?si=1"></iframe>
      <video autoplay src="https://cdn.example/movie.mp4"></video>
      <script>alert(1)</script><style>body{display:none}</style><form><input></form>
      <a href="javascript:alert(1)">Bad link</a><a href="data:text/html,invalid">Data</a>
      <svg onload="alert(1)"></svg><img src="https://bad.example/read" width="1" height="1">
      <img src="https://bad.example/invisible" style="width:1px;height:1px">
      <img src="https://bad.example/pixel.gif"><img src="http://127.0.0.1/private">
      <iframe src="https://www.youtube.com.evil.example/embed/BG-Qv5yVgLs"></iframe>
      <iframe src="https://www.youtube.com/redirect?q=anything"></iframe>`;
    const item = {
      id: 'journal', title: 'Island crossings', feed: feed.id, published: Date.now(),
      preview: body.slice(0, 600), read: 1, paid: 0, link: 'https://news.example/trips/one',
    };
    const requests: string[] = [];
    await page.route('**/*', async route => {
      const req = route.request();
      const target = new URL(req.url());
      if (target.pathname === '/kanban/api/blogs') return route.fulfill({ json: { feeds: [feed], articles: [item] } });
      if (target.pathname === '/kanban/api/blogs/journal') return route.fulfill({ json: { body } });
      if (target.origin === new URL(url).origin) return route.continue();
      requests.push(req.url());
      if (target.pathname === '/photo.webp') {
        expect(req.headers().referer).toBeUndefined();
        return route.fulfill({ contentType: 'image/webp', body: readFileSync(new URL('../home/home-art/french.webp', import.meta.url)) });
      }
      return route.fulfill({ contentType: 'text/html', body: 'Test player' });
    });
    await page.goto(url);
    await page.getByRole('button', { name: 'Unread', exact: true }).click();
    await expect(page.getByText(item.title)).toBeVisible();
    expect(requests).toEqual([]);
    await page.getByText(item.title).click();
    const story = page.locator('.story');
    await expect(story.getByRole('heading', { name: 'On the water' })).toBeVisible();
    await expect(story.locator('strong')).toHaveText('quiet');
    const link = story.getByRole('link');
    await expect(link).toHaveAttribute('href', 'https://news.example/map');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(story.getByRole('img')).toHaveJSProperty('naturalWidth', 480);
    await expect(story.locator('li')).toHaveCount(2);
    await expect(story.locator('table th')).toHaveCount(4);
    await expect(story.locator('video source')).toHaveAttribute('src', 'https://cdn.example/movie.mp4');
    await expect(story.locator('script, style, [style], [ping], [onload], [onclick], form, svg, iframe, [autoplay]')).toHaveCount(0);
    expect(requests).toEqual(['https://news.example/photo.webp']);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    await page.screenshot({ path: 'visual-snapshots/blogs-media-' + width + '.png', fullPage: true });
    await expect(story.getByRole('button')).toHaveCount(4);
    for (const [name, src] of [
      ['YouTube', 'https://www.youtube-nocookie.com/embed/BG-Qv5yVgLs?autoplay=1'],
      ['Vimeo', 'https://player.vimeo.com/video/123456?autoplay=1&dnt=1&h=ab01'],
      ['VideoPress', 'https://videopress.com/embed/4cLTLvfD?autoPlay=1'],
      ['Spotify', 'https://open.spotify.com/embed/episode/abc123/video'],
    ]) {
      await story.getByRole('button', { name: 'Load ' + name + ' player' }).click();
      const frame = story.locator('iframe').last();
      await expect(frame).toHaveAttribute('src', src);
      await expect(frame).not.toHaveAttribute('srcdoc');
      await expect.poll(() => requests.includes(src)).toBe(true);
    }
    expect(requests).toHaveLength(5);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
  });
}

test('retries temporary feed failures and keeps saved articles when refresh fails', async ({ page }) => {
  const feeds = [
    { id: 'recover', title: 'Letters' },
    { id: 'offline', title: 'Offline feed' },
    { id: 'denied', title: 'Private feed' },
    { id: 'limited', title: 'Rate-limited feed' },
  ].map(feed => ({ ...feed, updated: Date.now() }));
  const attempts = new Map<string, number>();
  const article = {
    id: 'saved', feed: 'offline', title: 'Saved article', published: Date.now(),
    preview: 'Saved text', read: 0, paid: 0, link: 'https://example.org/saved',
  };
  await page.route('**/kanban/api/blogs', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { feeds, articles: [article] } });
    }
    const { id } = route.request().postDataJSON();
    const attempt = (attempts.get(id) ?? 0) + 1;
    attempts.set(id, attempt);
    if (id === 'recover' && attempt === 3) return route.fulfill({ json: { id } });
    return route.fulfill({
      status: 422,
      headers: id === 'limited' ? { 'Retry-After': '120' } : {},
      json: { error: id === 'denied' ? 'feed_error' : 'feed_unavailable' },
    });
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'Unread', exact: true }).click();
  await expect(page.getByText(article.title)).toBeVisible();
  await page.getByRole('button', { name: 'Refresh feeds' }).click();
  const alert = page.getByRole('alert');
  for (const feed of feeds.slice(1)) await expect(alert).toContainText(feed.title);
  await expect(alert).not.toContainText('Letters');
  expect(Object.fromEntries(attempts)).toEqual({ recover: 3, offline: 3, denied: 1, limited: 1 });
  await expect(page.getByRole('button', { name: 'Mark as read · Saved article' })).toBeEnabled();
});

test('manages feeds and keeps unread articles while refresh runs in the background', async ({ page }) => {
  const slow = { id: 'slow', title: 'Slow feed', updated: Date.now() };
  const added = { id: 'added', title: 'New feed', updated: Date.now() };
  let feeds = [slow];
  let due = false;
  let release = () => {};
  const refresh = new Promise<void>(resolve => { release = resolve; });
  const article = {
    id: 'saved', feed: 'slow', title: 'Saved article', published: Date.now(),
    preview: 'Saved text', read: 0, paid: 0, link: 'https://example.org/saved',
  };
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('**/kanban/api/blogs**', async route => {
    const request = route.request();
    if (request.url().endsWith('/saved')) return route.fulfill({ json: { body: 'Saved text' } });
    if (request.method() === 'GET') {
      return route.fulfill({ json: {
        feeds: feeds.map(feed => ({ ...feed, updated: due && feed.id === 'slow' ? 0 : feed.updated })),
        articles: feeds.includes(slow) ? [article] : [],
      } });
    }
    const data = request.postDataJSON();
    if (data.action === 'subscribe') {
      feeds.push(added);
      return route.fulfill({ json: { id: added.id } });
    }
    if (data.action === 'remove') feeds = feeds.filter(feed => feed.id !== data.id);
    if (data.action === 'refresh') {
      await refresh;
      if (!feeds.some(feed => feed.id === data.id)) return route.fulfill({ status: 404, json: { error: 'not_found' } });
    }
    return route.fulfill({ json: { ok: true } });
  });

  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const icon = button('Refresh feeds').locator('svg');
  await page.goto(url);
  due = true;
  await page.reload();
  await expect(page.locator('.entry')).toContainText(article.title);
  await expect(icon).toHaveCSS('animation-name', 'refresh-spin');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(icon).toHaveCSS('animation-name', 'none');

  await button('Add feed').click();
  await page.getByLabel('RSS or Atom feed URL').fill('https://example.org/feed');
  await page.getByRole('dialog').getByRole('button', { name: 'Add feed' }).click();
  await expect(page.getByRole('heading', { name: added.title })).toBeVisible();
  await page.getByRole('navigation').getByText(slow.title).click();
  await button('Unread').click();
  await expect(button('Mark as read · Saved article')).toBeEnabled();
  await button('Remove feed').click();
  await button('Remove').click();
  await expect(page.getByRole('navigation').getByText(slow.title)).toHaveCount(0);
  await expect(page.locator('.entry')).toHaveCount(0);
  await expect(button('Refresh feeds')).toBeDisabled();
  release();
  await expect(button('Refresh feeds')).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('navigation').getByText(added.title)).toBeVisible();
});
