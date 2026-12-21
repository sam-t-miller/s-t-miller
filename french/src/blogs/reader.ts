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
  constructor(message: string, readonly code?: string) {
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
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The reader is unavailable. Reload to check your sign-in.');
  }
  const result = await response.json();
  if (!response.ok) throw new ReaderError(result.message || 'Couldn’t sync. Try refreshing.', result.error);
  return result;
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
