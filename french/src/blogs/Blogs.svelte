<script lang="ts">
  import illustration from '../../home/home-art/blogs.svg';
  import HomeLink from '../shared/HomeLink.svelte';
  import { renderStory } from './story';
  import { onMount, tick } from 'svelte';
  import { dateLabel, feedText, importFeed, message, ReaderError, request, type Article, type Feed, type Library } from './reader';

  let library = $state<Library>({ feeds: [], articles: [] });
  let loaded = $state(false);
  let syncing = $state(false);
  let refreshing = $state(false);
  let saving = $state(false);
  let error = $state('');
  let feedId = $state('');
  let unreadOnly = $state(true);
  let hidePaid = $state(true);
  const paidPreference = 'blogs.hidePaid';
  function togglePaid() {
    hidePaid = !hidePaid;
    try { localStorage.setItem(paidPreference, String(hidePaid)); } catch { /* Storage may be disabled. */ }
  }
  let selected = $derived(library.feeds.find(feed => feed.id === feedId));
  let matching = $derived(library.articles.filter(item =>
    (!selected || item.feed === selected.id) && (!unreadOnly || !item.read)));
  let articles = $derived(hidePaid ? matching.filter(item => !item.paid) : matching);
  let sources = $derived(new Map(library.feeds.map(feed => [feed.id, feed.title])));
  let counts = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const article of library.articles) {
      if (article.read || (hidePaid && article.paid)) continue;
      for (const key of ['', article.feed]) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  });

  let current = $state<Article>();
  let articleOrder = $state<string[]>([]);
  let currentIndex = $derived(current ? articleOrder.indexOf(current.id) : -1);
  let story = $state<string>();
  let pending = $state<string[]>([]);
  let swipedId = $state('');
  let listDrag = $state<{ articleId: string; offset: number; armed: boolean }>();
  let dialog: HTMLDialogElement;
  let removing = $state<Feed>();
  let url = $state('');
  let formError = $state('');
  let challengedUrl = $state('');
  let scroll = 0;
  let swipeStart: { x: number; y: number; id: number } | undefined;
  let listSwipeStart: {
    x: number; y: number; pointerId: number; startOffset: number;
    actionWidth: number; rowWidth: number; dismissAt: number;
  } | undefined;
  let swipe = $state<{ offset: number; progress: number; direction: -1 | 1 }>();
  let slide = $state<{ article: Article; direction: -1 | 1; offset: number; started: boolean }>();
  const swipeThreshold = 120;

  function choose(id: string) {
    swipedId = '';
    feedId = id;
    window.scrollTo(0, 0);
  }

  // Prevent stale or refreshed snapshots from restoring articles deleted as read.
  const dismissed = new Set<string>();
  const snapshots = new Set<Set<string>>();
  let nextSnapshot = 0;
  let appliedSnapshot = 0;
  async function loadLibrary() {
    const version = ++nextSnapshot;
    const deletedDuringRequest = new Set<string>();
    snapshots.add(deletedDuringRequest);
    try {
      const snapshot = await request<Library>();
      if (version < appliedSnapshot) return;
      snapshot.articles = snapshot.articles.filter(item =>
        !dismissed.has(item.id) && !deletedDuringRequest.has(item.id));
      appliedSnapshot = version;
      library = snapshot;
      if (!selected) feedId = '';
    } finally {
      snapshots.delete(deletedDuringRequest);
    }
  }

  async function sync(force = false) {
    if (syncing) return;
    syncing = true;
    error = '';
    try {
      await loadLibrary();
      if (!loaded) {
        loaded = true;
        if (history.state?.article && !current) void navigate();
      }
      const due = library.feeds.filter(feed => force || Date.now() - feed.updated > 15 * 60_000);
      if (!due.length) return;

      refreshing = true;
      const failures: Feed[] = [];
      async function refresh() {
        while (due.length) {
          const feed = due.shift()!;
          if (!library.feeds.some(item => item.id === feed.id)) continue;
          try {
            await importFeed({ action: 'refresh', id: feed.id });
          } catch {
            failures.push(feed);
          }
        }
      }
      await Promise.all([refresh(), refresh(), refresh()]);
      await loadLibrary();
      const failedTitles = failures.filter(feed => library.feeds.some(item => item.id === feed.id))
        .map(feed => feed.title);
      if (failedTitles.length) error = 'Couldn’t refresh ' + failedTitles.join(', ') + '. Showing saved articles.';
    } catch (cause) {
      error = message(cause);
    } finally {
      refreshing = false;
      syncing = false;
    }
  }

  function openForm(remove = false) {
    removing = remove ? selected : undefined;
    formError = url = challengedUrl = '';
    dialog.showModal();
    tick().then(() => dialog.querySelector('input')?.focus());
  }

  async function save(allowSyndication = false) {
    if (saving) return;
    const feedUrl = url.trim();
    if (!allowSyndication) challengedUrl = '';
    saving = true;
    formError = '';
    try {
      const result = removing
        ? await request<{ id?: string }>({ action: 'remove', id: removing.id })
        : await importFeed({ action: 'subscribe', url: feedUrl, allow_syndication: allowSyndication });
      try {
        await loadLibrary();
        choose(result.id ?? '');
      } catch (cause) {
        error = message(cause);
      }
      dialog.close();
    } catch (cause) {
      formError = message(cause);
      if (cause instanceof ReaderError && cause.code === 'feed_challenge') challengedUrl = feedUrl;
    } finally {
      saving = false;
    }
  }

  async function mark(article: Article) {
    if (pending.includes(article.id)) return;
    pending.push(article.id);
    try {
      await request({ action: 'read', id: article.id, read: true });
      article.read = 1;
      dismissed.add(article.id);
      for (const deletedDuringRequest of snapshots) deletedDuringRequest.add(article.id);
      library.articles = library.articles.filter(item => item.id !== article.id);
      if (swipedId === article.id) swipedId = '';
    } catch (cause) {
      error = 'Couldn’t save read status. ' + message(cause);
    } finally {
      pending = pending.filter(id => id !== article.id);
    }
  }

  async function open(article: Article, push = true) {
    if (push && !current) {
      articleOrder = articles.map(item => item.id);
    } else if (!articleOrder.includes(article.id)) {
      articleOrder = [...articles.map(item => item.id).filter(id => id !== article.id), article.id];
    }
    if (push) {
      if (current) history.replaceState({ article: article.id }, '');
      else history.pushState({ article: article.id }, '');
    }
    if (push && !current) scroll = window.scrollY;
    current = article;
    story = undefined;
    window.scrollTo(0, 0);
    await tick();
    document.querySelector<HTMLElement>('article h1')?.focus();
    try {
      const { body } = await request<{ body: string }>(undefined, '/' + article.id);
      if (current?.id !== article.id) return;
      story = body;
      if (!article.read) await mark(article);
    } catch (cause) {
      if (current?.id === article.id) {
        story = 'The saved text couldn’t be loaded. You can still open the original.';
        error = message(cause);
      }
    }
  }

  function moveArticle(direction: -1 | 1, offset: number) {
    if (currentIndex < 0) return;
    const id = articleOrder[currentIndex + direction];
    const article = library.articles.find(item => item.id === id);
    if (!article) return;
    slide = { article, direction, offset, started: false };
    void tick().then(() => {
      requestAnimationFrame(() => {
        if (slide?.article.id !== article.id) return;
        slide = { ...slide, started: true };
        window.setTimeout(finishSlide, 360);
      });
    });
  }

  function finishSlide(event?: TransitionEvent) {
    if (event && (event.propertyName !== 'transform' || event.target !== event.currentTarget)) return;
    if (!slide?.started) return;
    const article = slide.article;
    slide = undefined;
    void open(article);
  }

  function startSwipe(event: TouchEvent) {
    if (slide) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const target = event.target;
    if (target instanceof Element && target.closest('a, button, input, select, textarea, video, iframe, table, pre, [contenteditable="true"]')) {
      swipeStart = undefined;
      return;
    }
    swipe = undefined;
    swipeStart = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
  }

  function trackSwipe(event: TouchEvent) {
    const start = swipeStart;
    const touch = start && Array.from(event.changedTouches).find(item => item.identifier === start.id);
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaY) > Math.abs(deltaX) * 1.1) {
      swipe = undefined;
      return;
    }
    if (Math.abs(deltaX) < 8) return;
    const direction = deltaX < 0 ? 1 : -1;
    if (!articleOrder[currentIndex + direction]) {
      swipe = undefined;
      return;
    }
    swipe = {
      offset: Math.max(-150, Math.min(150, deltaX * 0.8)),
      progress: Math.min(Math.abs(deltaX) / swipeThreshold, 1),
      direction,
    };
  }

  function startListSwipe(event: PointerEvent & { currentTarget: HTMLDivElement }, article: Article) {
    if (event.pointerType !== 'touch' || !event.isPrimary || pending.includes(article.id)) return;
    const row = event.currentTarget;
    const actionWidth = row.querySelector<HTMLElement>('.swipe-action')!.offsetWidth;
    const rowWidth = row.clientWidth;
    listSwipeStart = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      startOffset: swipedId === article.id ? actionWidth : 0,
      actionWidth,
      rowWidth,
      dismissAt: Math.max(actionWidth + 48, rowWidth * 0.62),
    };
  }

  function trackListSwipe(event: PointerEvent & { currentTarget: HTMLDivElement }, articleId: string) {
    const start = listSwipeStart;
    if (!start || event.pointerId !== start.pointerId) return;
    const distance = start.x - event.clientX;
    if (!listDrag) {
      const vertical = Math.abs(event.clientY - start.y);
      if (vertical >= 8 && vertical >= Math.abs(distance)) {
        cancelListSwipe(event);
        return;
      }
      if (Math.abs(distance) < 8 || Math.abs(distance) < vertical * 1.25) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      if (swipedId !== articleId) swipedId = '';
    }
    const offset = Math.min(start.rowWidth, Math.max(0, start.startOffset + distance));
    listDrag = { articleId, offset, armed: offset >= start.dismissAt };
  }

  function finishListSwipe(event: PointerEvent, article: Article) {
    const start = listSwipeStart;
    if (!start || event.pointerId !== start.pointerId) return;
    const dragged = listDrag?.articleId === article.id;
    cancelListSwipe(event);
    if (!dragged) return;

    const offset = start.startOffset + start.x - event.clientX;
    swipedId = offset >= start.actionWidth / 2 ? article.id : '';
    if (offset >= start.dismissAt) void mark(article);
  }

  function cancelListSwipe(event: PointerEvent) {
    if (event.pointerId !== listSwipeStart?.pointerId) return;
    listSwipeStart = undefined;
    listDrag = undefined;
  }

  function finishSwipe(event: TouchEvent) {
    const start = swipeStart;
    swipeStart = undefined;
    const touch = start && Array.from(event.changedTouches).find(item => item.identifier === start.id);
    if (!start || !touch || window.getSelection()?.toString()) {
      swipe = undefined;
      return;
    }
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const direction = deltaX < 0 ? 1 : -1;
    const shouldMove = Math.abs(deltaX) >= swipeThreshold && Math.abs(deltaX) >= Math.abs(deltaY) * 1.25;
    const offset = swipe?.offset ?? Math.max(-150, Math.min(150, deltaX * 0.8));
    swipe = undefined;
    if (shouldMove) moveArticle(direction, offset);
  }

  function cancelSwipe() {
    swipeStart = undefined;
    swipe = undefined;
  }

  async function navigate() {
    const article = library.articles.find(item => item.id === history.state?.article);
    if (article) return open(article, false);
    current = undefined;
    await tick();
    window.scrollTo(0, scroll);
  }

  onMount(() => {
    try {
      const preference = localStorage.getItem(paidPreference);
      if (preference !== null) hidePaid = preference === 'true';
    } catch { /* Use the default. */ }
    history.scrollRestoration = 'manual';
    void sync();
  });
</script>

{#snippet icon(path: string, size = 19)}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
{/snippet}

{#snippet lock()}
  {@render icon('M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2', 15)}
{/snippet}

{#snippet byline(item: Article)}
  <span class="byline">
    {sources.get(item.feed)} <span>{dateLabel(item.published)}</span>
    {#if item.paid}<small class="paid">{@render lock()} Paid</small>{/if}
  </span>
{/snippet}

<svelte:window
  onkeydown={event => { if (current && event.key === 'Escape') history.back(); }}
  ontouchend={finishSwipe}
  ontouchcancel={cancelSwipe}
  onpopstate={navigate}
/>
<svelte:document onvisibilitychange={() => {
  if (!document.hidden && !current && !dialog.open) void sync();
}} />

<header>
  <div class="bar">
    <HomeLink />
    <a class="brand" href="/kanban/blogs/" onclick={event => {
      if (current) {
        event.preventDefault();
        history.back();
      }
    }}>
      <span class="logo">{@render icon('M5 5a14 14 0 0 1 14 14M5 11a8 8 0 0 1 8 8M6 18h.01', 26)}</span>
      Blogs
    </a>
    {#if !current}
      <button class="refresh" title="Refresh feeds" aria-label="Refresh feeds" class:refreshing disabled={syncing} onclick={() => sync(true)}>
        {@render icon('M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-15-2M4 14a8 8 0 0 0 15 2')}
      </button>
      <button class="primary" disabled={!loaded || saving} onclick={() => openForm()}>
        {@render icon('M12 5v14M5 12h14')} Add feed
      </button>
    {/if}
  </div>
</header>

<main>
  <span class="refresh-status" role="status">{refreshing ? 'Refreshing feeds…' : ''}</span>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if current}
    {@const item = current}
    <div class="reader">
      {#if swipe}
        <div class="swipe-cue" class:previous={swipe.direction < 0}>
          {@render icon(swipe.direction < 0 ? 'M14 5 7 12l7 7M8 12h12' : 'M10 5l7 7-7 7m6-7H4', 22)}
          <span>{swipe.direction < 0 ? 'Previous' : 'Next'}</span>
          <span class="swipe-meter" role="progressbar"
            aria-label={`Swipe progress to ${swipe.direction < 0 ? 'previous' : 'next'} article`}
            aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(swipe.progress * 100)}>
            <span style={`transform: scaleX(${swipe.progress})`}></span>
          </span>
          <small>{Math.round(swipe.progress * 100)}%</small>
        </div>
      {/if}
      {#key item.id}
      <article class:swiping={!!swipe}
        style={`--swipe-offset: ${slide ? slide.started ? (slide.direction === 1 ? -1 : 1) * window.innerWidth : slide.offset : swipe?.offset ?? 0}px`}
        ontouchstart={startSwipe} ontouchmove={trackSwipe} ontransitionend={finishSlide}>
        <div class="tools">
          <button onclick={() => history.back()}>{@render icon('M20 12H4m7-7-7 7 7 7')} Back</button>
          <button disabled={story === undefined || !!item.read || pending.includes(item.id)} onclick={() => mark(item)}>
            {item.read ? 'Marked as read' : 'Mark as read'}
          </button>
        </div>
        {@render byline(item)}
        <h1 tabindex="-1">{item.title}</h1>
        <a class="original" href={item.link} target="_blank" rel="noopener noreferrer">
          Open original {@render icon('M6 18 18 6M7 6h11v11', 16)}
        </a>
        {#if story === undefined}
          <div class="story" role="status">Loading article…</div>
        {:else}
          {#key item.id}
            <div class="story" use:renderStory={{ body: story, link: item.link }}></div>
          {/key}
        {/if}
        {#if story && story.length > 700}
          <a class="original" href={item.link} target="_blank" rel="noopener noreferrer">
            Continue on the original site {@render icon('M6 18 18 6M7 6h11v11', 16)}
          </a>
        {/if}
      </article>
      {/key}
      {#if slide}
        {@const incoming = slide.article}
        <article class="reader-next" class:slide-started={slide.started} aria-hidden="true"
          style={`--slide-offset: ${slide.started ? 0 : (slide.direction === 1 ? 1 : -1) * window.innerWidth}px`}>
          {@render byline(incoming)}
          <h1>{incoming.title}</h1>
          <a class="original" href={incoming.link} tabindex="-1">
            Open original {@render icon('M6 18 18 6M7 6h11v11', 16)}
          </a>
          <div class="story" role="presentation">Loading article…</div>
        </article>
      {/if}
    </div>
  {:else if !loaded}
    {#if syncing}<p class="center" role="status">Loading feeds…</p>{/if}
  {:else if !library.feeds.length}
    <section class="empty">
      <img src={illustration} alt="" width="220" height="185" />
      <h1>Your reading list starts here</h1>
      <p>Add an RSS or Atom feed to see the latest articles from your favourite writers.</p>
      <button class="primary" disabled={saving} onclick={() => openForm()}>Add your first feed {@render icon('M4 12h16m-7-7 7 7-7 7')}</button>
    </section>
  {:else}
    <div class="layout">
      <nav aria-label="Feeds">
        <h2>Feeds</h2>
        {#each [{ id: '', title: 'All feeds' }, ...library.feeds] as feed (feed.id)}
          <button aria-pressed={feedId === feed.id} onclick={() => choose(feed.id)}>
            {#if !feed.id}
              {@render icon('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', 17)}
            {:else}
              <span class="initial" aria-hidden="true">{feed.title.slice(0, 1)}</span>
            {/if}
            <span class="name">{feed.title}</span>
            {#if counts.get(feed.id)}<span class="count">{counts.get(feed.id)}</span>{/if}
          </button>
        {/each}
      </nav>
      <section class="list">
        <div class="tools">
          <h1>{selected?.title ?? 'All articles'}</h1>
          <div class="filters">
            <button class="filter" aria-pressed={unreadOnly} onclick={() => unreadOnly = !unreadOnly}>
              <span class="dot"></span> Unread
            </button>
            <button class="filter" aria-pressed={hidePaid} onclick={togglePaid}>
              {@render lock()} Hide paid
            </button>
          </div>
        </div>
        {#each articles as item (item.id)}
          {@const drag = listDrag?.articleId === item.id ? listDrag : undefined}
          {@const revealed = swipedId === item.id}
          <div class="row" class:read={!!item.read} role="group" aria-label={'Article ' + item.title}
            class:revealed class:dragging={!!drag} class:armed={drag?.armed}
            style:--drag-offset={drag ? `-${drag.offset}px` : null}
            onpointerdown={event => startListSwipe(event, item)}
            onpointermove={event => trackListSwipe(event, item.id)}
            onpointerup={event => finishListSwipe(event, item)}
            onpointercancel={cancelListSwipe}
            onlostpointercapture={event => { if (event.target === event.currentTarget) cancelListSwipe(event); }}>
            <div class="swipe-action" inert={!revealed || !!drag} aria-hidden={!revealed || !!drag}>
              <button aria-label={'Mark as read · ' + item.title} disabled={pending.includes(item.id)}
                onclick={() => mark(item)}>Mark as read</button>
            </div>
            <div class="row-content">
              <button class="entry" onclick={() => open(item)}>
                {@render byline(item)}
                <strong>{item.title}</strong>
                <span class="preview">{feedText(item.preview)}</span>
              </button>
              <button class="mark" aria-label={'Mark as read · ' + item.title} title="Mark as read" disabled={pending.includes(item.id)}
                onclick={() => mark(item)}>
                <span class="dot"></span>
              </button>
            </div>
          </div>
        {:else}
          {#if matching.length}
            <p class="center">Only paid articles match. <button class="show-paid" onclick={togglePaid}>Show paid articles</button></p>
          {:else}
            <p class="center">{unreadOnly ? 'You’re all caught up.' : 'No articles in this feed yet.'}</p>
          {/if}
        {/each}
        {#if selected}
          <button class="remove" disabled={saving} onclick={() => openForm(true)}>Remove feed</button>
        {/if}
      </section>
    </div>
  {/if}
</main>

<dialog bind:this={dialog} aria-labelledby="form-title" oncancel={event => { if (saving) event.preventDefault(); }}>
  <form onsubmit={event => { event.preventDefault(); void save(); }}>
    <h2 id="form-title">{removing ? 'Remove feed?' : 'Add a feed'}</h2>
    {#if removing}
      <p>Remove {removing.title} and its saved articles from all your devices?</p>
    {:else}
      <label for="url">RSS or Atom feed URL</label>
      <input id="url" type="url" required readonly={saving} maxlength="2048" placeholder="https://example.substack.com/feed" bind:value={url} />
    {/if}
    {#if formError}<p class="error" role="alert">{formError}</p>{/if}
    {#if !removing && challengedUrl && url.trim() === challengedUrl}
      <p id="syndication-help" class="feed-help">For public feeds, RSS2JSON can supply the feed when the publisher challenges direct requests. RSS2JSON will receive this feed URL.</p>
      <button class="feed-alternative" type="button" disabled={saving} aria-describedby="syndication-help" onclick={() => save(true)}>Add via RSS2JSON</button>
    {/if}
    <div class="actions">
      <button type="button" disabled={saving} onclick={() => dialog.close()}>Cancel</button>
      <button class="primary" disabled={saving}>{saving ? 'Saving…' : removing ? 'Remove' : 'Add feed'}</button>
    </div>
  </form>
</dialog>
