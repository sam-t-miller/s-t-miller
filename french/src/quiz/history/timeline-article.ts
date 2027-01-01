import type { TimelineEvent } from './timeline';

const wikipedia = 'https://en.wikipedia.org';

interface WikipediaResponse {
  error?: unknown;
  query?: {
    pages?: {
      pageid?: number;
      title: string;
      extract?: string;
      pageprops?: { disambiguation?: string };
    }[];
  };
}

// Resolve ambiguous headlines directly when Wikipedia search favours another topic.
const articleTitles = new Map([
  ['Armstrong and Aldrin walk on Moon', 'Apollo 11'],
  ['Beethoven’s First Symphony debuts in Vienna', 'Symphony No. 1 (Beethoven)'],
  ['Britain returns Menorca to Spain', 'Treaty of Amiens'],
  ['John Adams moves into the White House', 'White House'],
  ['Napoleon beats Austria at Marengo', 'Battle of Marengo'],
  ['Rum Rebellion ousts Governor Bligh in Sydney', 'Rum Rebellion'],
  ['Russia gains Finland from Sweden', 'Finnish War'],
]);

const searchQuery = (event: TimelineEvent) => `${event.title} ${event.year}`;

export function timelineArticleSearch(event: TimelineEvent) {
  return `${wikipedia}/w/index.php?${new URLSearchParams({ search: searchQuery(event) })}`;
}

export async function fetchTimelineArticle(event: TimelineEvent, signal: AbortSignal) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    prop: 'extracts|pageprops',
    ppprop: 'disambiguation',
    explaintext: '1',
    exsentences: '10',
    exsectionformat: 'plain',
  });
  const title = articleTitles.get(event.title);
  if (title) {
    params.set('titles', title);
    params.set('redirects', '1');
  } else {
    params.set('generator', 'search');
    params.set('gsrsearch', searchQuery(event));
    params.set('gsrlimit', '1');
  }
  const response = await fetch(`${wikipedia}/w/api.php?${params}`, {
    cache: 'no-store',
    credentials: 'omit',
    headers: { 'Api-User-Agent': 'TimelineQuiz/1.0 (https://stmiller.me/quiz/)' },
    signal,
  });
  if (!response.ok) throw new Error('Wikipedia request failed');
  const data: WikipediaResponse = await response.json();
  if (data.error) throw new Error('Wikipedia returned an API error');
  const page = data.query?.pages?.[0];
  const excerpt = page?.extract?.trim();
  if (!page?.pageid || !excerpt || page.pageprops?.disambiguation !== undefined) return null;
  return {
    title: page.title,
    excerpt,
    url: `${wikipedia}/?curid=${page.pageid}`,
  };
}
