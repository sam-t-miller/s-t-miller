export type Feed = { id: string; title: string; updated: number };
export type Article = {
  id: string;
  feed: string;
  title: string;
  published: number;
  link: string;
  preview: string;
  read: number;
  paid: number;
};
export type Library = { feeds: Feed[]; articles: Article[] };

export class ReaderError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly feedUrl?: string,
    readonly retryAfter?: string,
  ) {
    super(message);
  }
}

export async function request<T>(data?: object, path = ''): Promise<T> {
  const response = await fetch('/kanban/api/blogs' + path, {
    ...(data && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
    cache: 'no-store',
    redirect: 'error',
  });
  return readResult<T>(response);
}

async function readResult<T>(response: Response): Promise<T> {
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The reader is unavailable. Reload to check your sign-in.');
  }
  const result = await response.json();
  if (!response.ok) {
    throw new ReaderError(result.message || 'Couldn’t sync. Try refreshing.',
      result.error, result.feed_url, response.headers.get('Retry-After') ?? undefined);
  }
  return result;
}

type FeedAction =
  | { action: 'subscribe'; url: string; allow_syndication: boolean }
  | { action: 'refresh'; id: string };

function retryDelay(retryAfter: string | undefined, backoff: number) {
  if (!retryAfter) return backoff;
  const delay = /^\d+$/.test(retryAfter)
    ? Number(retryAfter) * 1000
    : Date.parse(retryAfter) - Date.now();
  return Number.isNaN(delay) ? backoff : Math.max(backoff, delay);
}

export async function importFeed(action: FeedAction) {
  for (let retry = 0; ; retry++) {
    try {
      return await importFeedOnce(action);
    } catch (error) {
      if (!(error instanceof ReaderError) || error.code !== 'feed_unavailable' || retry >= 2) throw error;
      const delay = retryDelay(error.retryAfter, 500 * 2 ** retry);
      // Leave feeds with a longer Retry-After for a later refresh.
      if (delay > 10_000) throw error;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

async function importFeedOnce(action: FeedAction) {
  try {
    return await request<{ id: string }>(action);
  } catch (error) {
    if (!(error instanceof ReaderError) || error.code !== 'syndication_error' || !error.feedUrl) throw error;
    const endpoint = new URL('https://api.rss2json.com/v1/api.json');
    endpoint.searchParams.set('rss_url', error.feedUrl);
    endpoint.searchParams.set('format', 'xml');
    const response = await fetch(endpoint, {
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 408 || response.status === 429 || response.status >= 500) {
      const retryAfter = response.headers.get('Retry-After') ?? (response.status === 429 ? '5' : undefined);
      throw new ReaderError(error.message, 'feed_unavailable', undefined, retryAfter);
    }
    if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('xml')) throw error;

    // Enforce the same decoded size limit as the Worker, even for compressed responses.
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 5 * 1024 * 1024) {
        await reader.cancel();
        throw new Error('This feed exceeds the 5 MB limit.');
      }
      chunks.push(value);
    }
    const headers = new Headers({ 'X-Feed-Url': error.feedUrl });
    if (action.action === 'refresh') headers.set('X-Feed-Id', action.id);
    const saved = await fetch('/kanban/api/blogs/syndicated', {
      method: 'POST', headers, body: new Blob(chunks, { type: 'application/atom+xml' }), redirect: 'error',
    });
    return readResult<{ id: string }>(saved);
  }
}

const blocks = 'p,div,li,h1,h2,h3,h4,h5,h6,blockquote,pre,tr,br,hr,section,article,figure';

// Keep list previews text-only so scrolling never loads third-party media.
export function feedText(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const content = template.content;
  for (const node of content.querySelectorAll('script,style,svg,iframe,object,form,noscript,template')) {
    node.remove();
  }
  for (const node of content.querySelectorAll(blocks)) {
    node.before('\n\n');
    if (node.localName === 'li') node.prepend('• ');
    node.after('\n\n');
  }
  return (content.textContent ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ')
    .replace(/\n[\s\n]*\n/g, '\n\n').trim();
}

export function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message : 'Couldn’t connect. Check your connection or reload to sign in again.';
}

export function dateLabel(timestamp: number) {
  if (!timestamp) return 'Undated';
  const date = new Date(timestamp);
  return date.toLocaleDateString('en-NZ', {
    day: 'numeric', month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}
