import { recentAnswerIds } from './answer-history';

const memory = new Map<string, string[]>();
export const orderingHistorySize = 50;

function readRecent(key: string): string[] {
  const fallback = memory.get(key);
  if (fallback) return fallback;
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(ids) && ids.every(id => typeof id === 'string')) return ids;
  } catch {
    // The next round can still start with an empty history.
  }
  return [];
}

export function drawQuizRound<T>(
  mode: string, select: (recent: ReadonlySet<string>) => T[], ids: (item: T) => readonly string[],
  historySize?: number,
): T[] {
  const key = `quiz.recent-round.v1.${mode}`;
  const recent = [...new Set([...readRecent(key), ...recentAnswerIds()])];
  const round = select(new Set(recent));
  const drawn = round.flatMap(ids);
  if (!drawn.length) return round;

  const shown = historySize === undefined
    ? [...new Set(drawn)]
    : [...new Set([...drawn, ...recent])].slice(0, historySize);
  try {
    localStorage.setItem(key, JSON.stringify(shown));
    memory.delete(key);
  } catch {
    memory.set(key, shown);
  }
  return round;
}
