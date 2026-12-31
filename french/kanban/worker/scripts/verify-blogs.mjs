import assert from 'node:assert/strict';

export const reader = '/kanban/api/blogs';
const rss = 'https://publisher.example/feed';
const challengedRss = 'https://another-publisher.example/feed.xml?edition=daily';
const publicRss = 'https://public.example/feed.xml';
let offline = false;
let unlocked = false;
let syndicationOffline = false;
let syndicationRequests = 0;

export async function publisher(request) {
  assert.equal(request.headers.get('cookie'), null);
  assert.equal(request.headers.get('authorization'), null);
  const url = new URL(request.url);
  if (url.origin === 'https://api.rss2json.com') {
    assert.equal(url.pathname, '/v1/api.json');
    assert.ok([publicRss, challengedRss].includes(url.searchParams.get('rss_url')));
    assert.equal(url.searchParams.get('format'), 'xml');
    syndicationRequests++;
    if (syndicationOffline) return new Response(null, { status: 503 });
    return new Response(`<feed xmlns="http://www.w3.org/2005/Atom"><title>Edition</title>
      <entry><id>story-1</id><title>Original story</title><link href="/stories/one"/>
      <published>2026-12-01T08:00:00Z</published><content type="html">&lt;p&gt;From the original feed.&lt;/p&gt;</content>
      </entry></feed>`);
  }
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
    case publicRss:
    case challengedRss:
      return new Response('<html/>', { status: 403, headers: { 'cf-mitigated': 'challenge' } });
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
  assert.equal(denied.error, 'feed_error');
  assert.equal(denied.message, 'The publisher denied access to this feed.');
  await write({ action: 'subscribe', url: 'https://publisher.example/denied', allow_syndication: true }, 422);
  const challenge = await subscribe(challengedRss, 422);
  assert.equal(challenge.error, 'feed_challenge');
  assert.equal(syndicationRequests, 0);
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
  assert.equal((await list()).articles.some(item => item.id === article), false);
  await requireStatus(404, reader + '/' + article);
  await write({ action: 'refresh', id });
  offline = true;
  const temporary = await write({ action: 'refresh', id }, 422);
  assert.equal(temporary.error, 'feed_unavailable');
  assert.equal((await list()).articles.some(item => item.id === article), false);
  offline = false;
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
  unlocked = true;
  await write({ action: 'refresh', id: publication.id });
  const changed = (await list()).articles.find(item => item.id === update.id);
  assert.equal(changed.paid, 0);

  const { id: syndicated } = await write({ action: 'subscribe', url: challengedRss + '#feed', allow_syndication: true });
  const imported = (await list()).articles.find(item => item.feed === syndicated);
  assert.equal(imported.title, 'Original story');
  assert.equal(imported.link, 'https://another-publisher.example/stories/one');
  assert.equal(imported.preview, '<p>From the original feed.</p>');
  await write({ action: 'read', id: imported.id, read: true });
  assert.equal((await list()).articles.some(item => item.id === imported.id), false);
  await write({ action: 'refresh', id: syndicated });
  assert.equal(syndicationRequests, 2);
  assert.equal((await list()).articles.some(item => item.id === imported.id), false);
  syndicationOffline = true;
  const unavailable = await write({ action: 'refresh', id: syndicated }, 422);
  assert.equal(unavailable.error, 'syndication_error');
  const saved = (await list()).articles.filter(item => item.feed === syndicated);
  assert.equal(saved.length, 0);
  const fallback = await subscribe(publicRss + '#fragment', 422);
  assert.equal(fallback.error, 'syndication_error');
  assert.equal(fallback.feed_url, publicRss);
  const upload = (url, body, status, id) => requireStatus(status, reader + '/syndicated', {
    method: 'POST', body, headers: {
      ...ownerWrite('POST', {}).headers, 'Content-Type': 'application/atom+xml',
      'X-Feed-Url': url, ...(id && { 'X-Feed-Id': id }),
    },
  });
  const atom = '<feed><title>Public</title><entry><id>1</id><link href="/one"/></entry></feed>';
  await upload('https://127.0.0.1/feed', atom, 400);
  await upload(publicRss, '<html/>', 422);
  const browserFeed = await upload(publicRss, atom, 200);
  await upload(publicRss, atom, 409);
  await upload(publicRss, atom, 404, syndicated);
  await upload(publicRss, atom, 200, browserFeed.id);
  const browserPosts = (await list()).articles.filter(item => item.feed === browserFeed.id);
  assert.equal(browserPosts.length, 1);
  assert.equal(browserPosts[0].link, 'https://public.example/one');
  await write({ action: 'remove', id: browserFeed.id });
  await upload(publicRss, atom, 404, browserFeed.id);
  syndicationOffline = false;
  await subscribe(publicRss);
  console.log('PASS: browser challenges, opt-in syndication, refresh and read article deletion.');
  console.log('PASS: paid previews, public articles, access metadata and unlocking on refresh.');
  console.log('PASS: owner RSS and Atom subscriptions, refresh, chronology, read deletion and removal.');
}
