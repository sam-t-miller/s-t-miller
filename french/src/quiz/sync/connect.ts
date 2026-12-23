import { readActivity, saveSyncedDailyReceipts } from '../activity-storage';
import type { QuizId } from '../activity';
import { parseDailySession, scoreOf } from '../daily-session';
import { dailyLength } from '../random-questions';
import { readFlags } from '../flag-storage';
import { maoriStorageKey, readMaoriProgress } from '../maori-course';
import { progressKey } from '../progress';
import { readStoredAnswers } from '../answer-history';
import { enrollQuizSync, initializeQuizSync, queueImportedQuizProgressChanges, syncQuizProgress } from './store';
import { validateQuizProgressChange, type QuizProgressChange } from './changes';

const frozenImportKey = 'quiz.sync.import.batch.v1';
const importCompleteKey = 'quiz.sync.import.completed.v1';

interface FrozenImport {
  changes: QuizProgressChange[];
  receipts: string[];
}

export async function finishQuizSyncConnection(importCurrentBrowser: boolean) {
  const response = await fetch('/kanban/api/quiz-progress?after=0', {
    credentials: 'same-origin', cache: 'no-store', redirect: 'manual',
  });
  if (!response.ok || response.type === 'opaqueredirect'
    || !(response.headers.get('content-type') ?? '').includes('application/json')) return false;
  if (localStorage.getItem(importCompleteKey) !== '1') {
    let frozen = readFrozenImport();
    if (!frozen && importCurrentBrowser) {
      frozen = await createFrozenImport();
      try { localStorage.setItem(frozenImportKey, JSON.stringify(frozen)); }
      catch { return false; }
    }
    if (frozen && !saveSyncedDailyReceipts(frozen.receipts)) return false;
    if (frozen && !(await queueImportedQuizProgressChanges(frozen.changes))) return false;
    if (!enrollQuizSync()) return false;
    await initializeQuizSync();
    try {
      localStorage.setItem(importCompleteKey, '1');
      localStorage.removeItem(frozenImportKey);
    } catch { return false; }
  } else if (!enrollQuizSync()) return false;
  await syncQuizProgress();
  return true;
}

function readFrozenImport(): FrozenImport | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(frozenImportKey) ?? 'null');
    if (!value || typeof value !== 'object' || !('changes' in value) || !Array.isArray(value.changes)
      || !value.changes.every(validateQuizProgressChange) || !('receipts' in value)
      || !Array.isArray(value.receipts) || !value.receipts.every(id => typeof id === 'string')) return;
    return value as FrozenImport;
  } catch { return; }
}

async function createFrozenImport(): Promise<FrozenImport> {
  const changes: QuizProgressChange[] = [];
  const receipts: string[] = [];
  const activity = await readActivity(new AbortController().signal);
  for (const [date, day] of activity?.days ?? []) {
    for (const [quiz, counts] of Object.entries(day.correct)) {
      if (!counts) continue;
      for (const source of ['direct', 'random', 'daily'] as const) {
        const count = counts[source];
        if (count > 0) changes.push({
          id: legacyId(`count-${date}-${quiz}-${source}`), kind: 'seedCount', at: 0,
          date, quiz: quiz as QuizId,
          source, count,
        } as QuizProgressChange);
      }
    }
    if (day.dailyComplete) changes.push({ id: legacyId(`daily-complete-${date}`), kind: 'dailyComplete', at: 0, day: date });
    const effects = (day as typeof day & { dailyEffects?: string[] }).dailyEffects ?? [];
    receipts.push(...effects);
  }

  const attempts = readBooleanRecord(progressKey);
  const recent = readStoredAnswers();
  for (const [questionId, outcomes] of Object.entries(attempts)) {
    changes.push({
      id: legacyId(`history-${questionId}`), kind: 'seedHistory', at: 0, questionId, outcomes,
      lastAnsweredAt: recent[questionId]?.answeredAt ?? 0,
    });
  }
  for (const [questionId, answer] of Object.entries(recent)) {
    if (Number.isSafeInteger(answer.answeredAt) && answer.answeredAt >= 0) changes.push({
      id: legacyId(`recent-${questionId}-${answer.answeredAt}`), kind: 'answer', at: answer.answeredAt,
      questionId, correct: answer.correct, practice: false,
    });
  }

  const passes = readMaoriProgress()?.passed ?? readPassFallback();
  for (const [key, passed] of Object.entries(passes)) {
    const separator = key.lastIndexOf(':');
    const direction = key.slice(separator + 1);
    if (passed && separator > 0 && (direction === 'en-mi' || direction === 'mi-en')) changes.push({
      id: legacyId(`pass-${key}`), kind: 'pass', at: 0, scope: key.slice(0, separator), direction,
    });
  }

  for (const questionId of readFlags()) changes.push({
    id: legacyId(`flag-${questionId}`), kind: 'flag', at: 0, questionId, enabled: true,
  });

  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith('quiz.daily.')) continue;
    const day = key.slice('quiz.daily.'.length);
    try {
      const session = parseDailySession(JSON.parse(localStorage.getItem(key) ?? 'null'), day);
      if (session?.phase === 'finished') changes.push({
        id: `daily-result-${session.attemptId}`, kind: 'dailyResult', at: session.resultAt ?? 0,
        day, attemptId: session.attemptId, first: scoreOf(session.firstResults),
        final: scoreOf(session.firstResults) + scoreOf(session.retryResults), total: dailyLength,
      });
    } catch { /* Preserve malformed local records for the existing recovery UI. */ }
  }
  return { changes, receipts: [...new Set(receipts)] };
}

function readBooleanRecord(key: string): Record<string, boolean[]> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const entries = Object.entries(value).filter(([, outcomes]) =>
      Array.isArray(outcomes) && outcomes.length <= 5 && outcomes.every(item => typeof item === 'boolean'));
    return entries as unknown as Record<string, boolean[]>;
  } catch { return {}; }
}

function readPassFallback() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(maoriStorageKey) ?? 'null');
    return value && typeof value === 'object' && 'passed' in value && value.passed && typeof value.passed === 'object'
      ? value.passed as Record<string, boolean> : {};
  } catch { return {}; }
}

function legacyId(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return `legacy-${(hash >>> 0).toString(16)}-${crypto.randomUUID()}`;
}
