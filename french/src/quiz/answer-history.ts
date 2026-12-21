export interface RecentAnswer {
  correct: boolean;
  answeredAt: number;
}

const key = 'quiz.recent-answers.v1';
const memory = new Map<string, RecentAnswer>();

function readStoredAnswers(): Record<string, RecentAnswer> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, answer]) =>
      answer && typeof answer === 'object'
      && typeof answer.correct === 'boolean'
      && typeof answer.answeredAt === 'number'));
  } catch {
    return {};
  }
}

export function recordRecentAnswer(id: string, correct: boolean, answeredAt = Date.now()) {
  const answer = { correct, answeredAt };
  memory.set(id, answer);
  try {
    const saved = readStoredAnswers();
    saved[id] = answer;
    localStorage.setItem(key, JSON.stringify(saved));
  } catch {
    // Quiz progress remains usable for this tab when local storage is unavailable.
  }
}

export function recentAnswerIds(limit = 100): string[] {
  const saved = { ...readStoredAnswers(), ...Object.fromEntries(memory) };
  return Object.entries(saved)
    .sort(([, a], [, b]) => b.answeredAt - a.answeredAt)
    .slice(0, limit)
    .map(([id]) => id);
}
