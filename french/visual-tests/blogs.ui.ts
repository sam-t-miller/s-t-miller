import { expect, test } from '@playwright/test';

const url = 'http://127.0.0.1:' + (process.env.PLAYWRIGHT_BLOGS_PORT ?? '4175') + '/kanban/blogs/';

for (const width of [390, 1200]) {
  test('read, filter and manage a private feed at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    let following = false;
    let refreshes = 0;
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
        return route.fulfill({ json: following ? { feeds: [feed], articles } : { feeds: [], articles: [] } });
      }
      const data = req.postDataJSON();
      if (data.action === 'subscribe') {
        if (data.url !== 'https://example.org/feed') {
          return route.fulfill({ status: 422, json: { message: 'Check the feed URL.' } });
        }
        following = true;
        return route.fulfill({ json: { id: feed.id } });
      }
      if (data.action === 'read') articles[Number(data.id)].read = Number(data.read);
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
    await expect(page.locator('.entry')).toHaveCount(2);
    await page.screenshot({ path: 'visual-snapshots/blogs-list-' + width + '.png' });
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
    await button('Show paid articles').click();
    await expect(page.locator('.entry')).toHaveCount(1);
    await expect(page.locator('.entry')).toContainText(articles[0].title);
    await button('Unread').click();
    await button('Mark as unread · ' + articles[1].title).click();
    await page.getByText(articles[0].title, { exact: true }).click();
    await expect(page.getByText('Paid', { exact: true })).toBeVisible();
    await expect(button('Mark as unread')).toBeEnabled();
    await expect(page.locator('.story')).toHaveText('Somewhere over the Pacific. Another paragraph.');
    await expect(page.getByRole('link', { name: 'Open original' })).toHaveAttribute('href', articles[0].link);
    expect(external).toEqual([]);
    expect(articles[0].read).toBe(1);
    await page.screenshot({ path: 'visual-snapshots/blogs-story-' + width + '.png' });
    if (width === 390) await page.goBack();
    else await button('Back').click();
    await button('Mark as read · ' + articles[1].title).click();
    await expect(button('Mark as unread · ' + articles[1].title)).toBeEnabled();
    await page.reload();
    await button('Unread').click();
    await expect(page.getByText('You’re all caught up.')).toBeVisible();
    await button('Unread').click();
    await button('Mark as unread · ' + articles[1].title).click();
    await expect(button('Mark as read · ' + articles[1].title)).toBeEnabled();
    await page.getByRole('navigation').getByText(feed.title).click();
    await button('Remove feed').click();
    await button('Remove').click();
    await expect(button('Add your first feed')).toBeEnabled();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
  });
}
