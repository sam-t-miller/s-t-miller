import assert from 'node:assert/strict';

export const reader = '/kanban/api/blogs';
const rss = 'https://publisher.example/feed';
let offline = false;
let unlocked = false;

export async function publisher(request) {
  assert.equal(request.headers.get('cookie'), null);
  assert.equal(request.headers.get('authorization'), null);
  switch (request.url) {
    case rss:
      if (offline) return new Response(null, { status: 503 });
      return new Response(`<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
        <channel><title>Letters</title><item><title>First</title><guid>one</guid>
        <link>https://publisher.example/first</link><pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>
        <description>Short</description><content:encoded>
          <![CDATA[<p>Full ]]><![CDATA[story</p>]]></content:encoded>
        <enclosure type="image/jpeg" url="/cover.jpg?a=1&amp;b=2"/>
        <enclosure type="image/jpeg" url="/duplicate.jpg"/>
        </item></channel></rss>`);
    case 'https://publisher.example/atom':
      return new Response(`<feed xmlns="http://www.w3.org/2005/Atom"><title>Notes</title>
        <entry><title>Second</title><link rel="self" href="/xml"/><link href="/second"/>
        <link rel="enclosure" type="video/mp4" href="https://video.example/clip.mp4"/>
        <updated>2026-12-02T00:00:00Z</updated><content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>Newer</p></div></content></entry></feed>`);
    case 'https://stratechery.com/feed/':
      return new Response(`<rss><channel><title>Example</title>
        <item><title>Update</title><link>/update</link><category>Daily Update</category>
          <description>Teaser.</description><content><![CDATA[<p>Teaser.</p>${unlocked ? '<p>Full post.</p>' : ''}]]></content></item>
        <item><title>Public video</title><link>/video</link><category>Daily Update</category>
          <description>Preview.</description><content>Public video and full text.</content></item>
        <item><title>Short free article</title><link>/free</link><category>Articles</category>
          <description>One line.</description></item>
      </channel></rss>`);
    case 'https://publisher.example/access':
      return new Response(`<feed xmlns="http://www.w3.org/2005/Atom">
        <entry><title>Category</title><link href="/paid"/><category term="Paid"/></entry>
        <entry><title>Metadata</title><link href="/premium"/><isAccessibleForFree>false</isAccessibleForFree></entry>
        <entry><title>Notice</title><link href="/excerpt"/><summary>This post is for paid subscribers only.</summary></entry>
        <entry><title>Unrelated</title><link href="/update"/><category term="Daily Update"/><description>Subscribe to our newsletter.</description></entry>
      </feed>`);
    case 'https://publisher.example/redirect':
      return Response.redirect('https://127.0.0.1/private');
    case 'https://publisher.example/denied':
      return new Response(null, { status: 403 });
    default:
      return new Response('<html/>');
  }
}

export async function verifyBlogs(requireStatus, ownerWrite) {
  const list = () => requireStatus(200, reader);
  const write = (data, status = 200) => requireStatus(status, reader, ownerWrite('POST', data));
  const subscribe = (url, status) => write({ action: 'subscribe', url }, status);
  assert.deepEqual(await list(), { feeds: [], articles: [] });
  await requireStatus(403, reader, { method: 'POST' });
  for (const url of ['file:///feed', 'http://publisher.example/feed', 'https://localhost/', 'https://127.0.0.1', 'https://user:pass@publisher.example/']) {
    await subscribe(url, 400);
  }
  await subscribe('https://publisher.example/redirect', 422);
  await subscribe('https://publisher.example/', 422);
  const denied = await subscribe('https://publisher.example/denied', 422);
  assert.equal(denied.message, 'The publisher denied access to this feed.');
  assert.deepEqual(await list(), { feeds: [], articles: [] });
  const { id } = await subscribe(rss);
  await subscribe(rss + '#fragment', 409);
  await subscribe('https://publisher.example/atom');
  const { articles, feeds } = await list();
  assert.equal(feeds.length, 2);
  assert.deepEqual(articles.map(item => item.title), ['Second', 'First']);
  assert.equal(articles[0].link, 'https://publisher.example/second');
  assert.match(articles[0].preview, /<p>Newer<\/p>/);
  assert.ok(articles[0].preview.includes('<video src="https://video.example/clip.mp4"></video>'));
  assert.equal(articles[1].published, Date.UTC(2026, 11, 1, 8));
  assert.equal(articles[1].read, 0);
  const article = articles[1].id;
  assert.deepEqual(await requireStatus(200, reader + '/' + article), {
    body: '<p>Full story</p><img src="https://publisher.example/cover.jpg?a=1&amp;b=2" alt="">',
  });
  await write({ action: 'read', id: article, read: true });
  await write({ action: 'refresh', id });
  offline = true;
  await write({ action: 'refresh', id }, 422);
  assert.equal((await list()).articles[1].read, 1);
  await write({ action: 'read', id: article, read: false });
  assert.equal((await list()).articles[1].read, 0);
  await write({ action: 'remove', id });
  await requireStatus(404, reader + '/' + article);
  await write({ action: 'refresh', id }, 404);
  assert.equal((await list()).articles.length, 1);
  const publication = await subscribe('https://stratechery.com/feed/');
  await subscribe('https://publisher.example/access');
  const posts = (await list()).articles;
  assert.deepEqual(posts.filter(item => item.paid).map(item => item.title).sort(),
    ['Category', 'Metadata', 'Notice', 'Update']);
  const update = posts.find(item => item.title === 'Update');
  await write({ action: 'read', id: update.id, read: true });
  unlocked = true;
  await write({ action: 'refresh', id: publication.id });
  const changed = (await list()).articles.find(item => item.id === update.id);
  assert.equal(changed.paid, 0);
  assert.equal(changed.read, 1);
  console.log('PASS: paid previews, public articles, access metadata and unlocking on refresh.');
  console.log('PASS: owner RSS and Atom subscriptions, refresh, chronology, read status and removal.');
}
