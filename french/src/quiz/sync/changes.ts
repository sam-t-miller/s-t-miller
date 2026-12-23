import type { AnswerSource, QuizId } from '../activity';
import type { MaoriDirection } from '../maori-course';

export interface ChangeBase {
  id: string;
  at: number;
}

export type QuizProgressChange = ChangeBase & (
  | { kind: 'credit'; date: string; quiz: QuizId; source: AnswerSource }
  | { kind: 'dailyComplete'; day: string }
  | { kind: 'dailyResult'; day: string; attemptId: string; first: number; final: number; total: number }
  | { kind: 'answer'; questionId: string; correct: boolean; practice: boolean }
  | { kind: 'pass'; scope: string; direction: MaoriDirection }
  | { kind: 'flag'; questionId: string; enabled: boolean }
  | { kind: 'seedCount'; date: string; quiz: QuizId; source: AnswerSource; count: number }
  | { kind: 'seedHistory'; questionId: string; outcomes: boolean[]; lastAnsweredAt: number }
);

export interface QuizProgressChangePage {
  version: 1;
  rows: { seq: number; change: QuizProgressChange }[];
  more: boolean;
  reset?: true;
}

export interface QuizProgressChangeBatch {
  version: 1;
  changes: QuizProgressChange[];
}

export function validateQuizProgressChange(value: unknown): value is QuizProgressChange {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  try {
    if (new TextEncoder().encode(JSON.stringify(value)).byteLength > 2 * 1024) return false;
  } catch { return false; }
  const change = value as Record<string, unknown>;
  if (typeof change.id !== 'string' || !change.id || change.id.length > 128
    || !/^[\da-z][\da-z:._-]{0,127}$/i.test(change.id)
    || !Number.isSafeInteger(change.at) || (change.at as number) < 0) return false;

  switch (change.kind) {
    case 'credit':
      return hasKeys(change, ['id', 'at', 'kind', 'date', 'quiz', 'source'])
        && isDate(change.date) && isQuiz(change.quiz) && isSource(change.source);
    case 'dailyComplete':
      return hasKeys(change, ['id', 'at', 'kind', 'day']) && isDate(change.day);
    case 'dailyResult':
      return hasKeys(change, ['id', 'at', 'kind', 'day', 'attemptId', 'first', 'final', 'total'])
        && isDate(change.day) && typeof change.attemptId === 'string' && change.attemptId.length <= 128
        && Number.isSafeInteger(change.first) && Number.isSafeInteger(change.final)
        && Number.isSafeInteger(change.total) && (change.first as number) >= 0
        && (change.first as number) <= (change.final as number)
        && (change.final as number) <= (change.total as number) && (change.total as number) <= 100;
    case 'answer':
      return hasKeys(change, ['id', 'at', 'kind', 'questionId', 'correct', 'practice'])
        && isQuestionId(change.questionId) && typeof change.correct === 'boolean' && typeof change.practice === 'boolean';
    case 'pass':
      return hasKeys(change, ['id', 'at', 'kind', 'scope', 'direction'])
        && isScope(change.scope) && (change.direction === 'en-mi' || change.direction === 'mi-en');
    case 'flag':
      return hasKeys(change, ['id', 'at', 'kind', 'questionId', 'enabled'])
        && isQuestionId(change.questionId) && typeof change.enabled === 'boolean';
    case 'seedCount':
      return hasKeys(change, ['id', 'at', 'kind', 'date', 'quiz', 'source', 'count'])
        && isDate(change.date) && isQuiz(change.quiz) && isSource(change.source)
        && Number.isSafeInteger(change.count) && (change.count as number) >= 0 && (change.count as number) <= 1_000_000;
    case 'seedHistory':
      return hasKeys(change, ['id', 'at', 'kind', 'questionId', 'outcomes', 'lastAnsweredAt'])
        && isQuestionId(change.questionId) && Array.isArray(change.outcomes) && change.outcomes.length <= 5
        && change.outcomes.every(outcome => typeof outcome === 'boolean')
        && Number.isSafeInteger(change.lastAnsweredAt) && (change.lastAnsweredAt as number) >= 0;
    default:
      return false;
  }
}

function hasKeys(value: Record<string, unknown>, expected: string[]) {
  const actual = Object.keys(value).sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected.slice().sort()[index]);
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function isQuiz(value: unknown): value is QuizId {
  return value === 'world-flags' || value === 'world-countries' || value === 'world-capitals'
    || value === 'new-zealand' || value === 'country-finder' || value === 'population'
    || value === 'presidents' || value === 'headlines' || value === 'timeline' || value === 'maori';
}

function isSource(value: unknown): value is AnswerSource {
  return value === 'direct' || value === 'random' || value === 'daily';
}

function isQuestionId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 256;
}

function isScope(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9:._-]{0,127}$/i.test(value);
}
