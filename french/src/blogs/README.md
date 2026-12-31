# Blogs

The homepage links to `/kanban/blogs/` so the reader uses the site's existing
Cloudflare Access policy. Only the account configured in
`KANBAN_AGENT_ADMIN_EMAIL` can use `/kanban/api/blogs`. The Worker uses a
separate SQLite Durable Object named `personal-blogs` in the existing BOARD
binding. It needs no new routes, secrets or namespace migrations. The agent
API has no reader access.

Add a direct HTTPS RSS 2.0 or Atom URL. For a public Substack publication
this is usually `https://publication.substack.com/feed`. The Worker fetches
the supplied URL without the reader's cookies. It accepts UTF-8 XML up to
5 MiB, follows up to four HTTPS redirects and times out after 15 seconds.
It doesn't discover feeds, scrape pages or sign into publishers.

When a publisher requires browser verification, the reader automatically
tries RSS2JSON for standard public paths such as `/feed.xml`, `/rss` and
`/atom.xml`. Custom paths and URLs containing a query require **Add via
RSS2JSON** before sharing the URL. The reader remembers that choice for
refreshes. If the Worker can't retrieve the syndicated feed, the browser
requests it directly and sends the XML to the same authenticated importer.
RSS2JSON caches entries and may limit how many entries or requests it returns.

Opening the list or returning to its tab loads saved articles and checks
feeds last refreshed at least 15 minutes ago. Refresh checks all feeds
immediately. There is no scheduled polling while the reader is closed.
Each feed keeps the newest 100 unread articles, up to 400,000 characters of
feed content each. Read entries are identified by the feed's GUID, Atom ID or
article URL. Removing a feed also removes its articles.

Marking an article read deletes its saved content from the server. The server
keeps only its derived entry ID so feed refreshes do not download that article
again. The reader cannot restore a deleted article as unread.

Previews stay text-only. When opening a story, the reader builds new elements
for supported formatting, links, images, tables and media. It ignores feed
scripts, styles, event handlers and unsupported frames. Same-story continuation
links open in the current tab; other publisher links open in a new tab. HTTPS
images load lazily without a referrer. This skips common tracking
pixels, but publishers can still observe requests for images.

YouTube, Vimeo, VideoPress and Spotify episode embeds load only on request.
The reader constructs sandboxed players from recognised IDs. Direct video
files use browser playback controls. The importer also picks up an image or
video from feed attachments when missing inline. **Open original** remains
available for unsupported embeds, excerpts and publisher sign-in.

The reader opens with **Unread** and **Hide paid** enabled, so the list starts
with unread posts that are not labelled **Paid**. The paid filter preference is
saved per browser; both filters can be changed without affecting read status.
**Hide paid** also filters the unread counts. The
importer checks item access metadata, paid categories and explicit payment
notices. For Stratechery, it also recognises Daily Update and Interviews
entries that only repeat the description. Refreshing a feed can update the
label. Unlabelled entries may still require payment when publishers omit
those signals.

## Local checks

- In `french/kanban/worker`, run `npm ci`, `npm run dry-run` and
  `npm run verify:agent`. The Miniflare suite uses a simulated publisher,
  authenticated and unauthenticated identities and temporary databases.
- In `french`, run `pnpm build` then `pnpm exec playwright test visual-tests/blogs.ui.ts`.
  These tests use a simulated reader API. The standalone Vite server doesn't
  provide a Cloudflare identity. Use the signed-in PR preview for a live feed
  check and keep private feed URLs out of test fixtures.
