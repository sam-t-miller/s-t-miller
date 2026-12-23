import { getQuizProgress, isSyncEnrolled, recordQuizProgressChange } from './sync/store';

export const flagsKey = 'quiz.flags.v1';

export function readFlags(): string[] {
  if (isSyncEnrolled()) return [...getQuizProgress().flags];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(flagsKey) ?? '[]');
    return Array.isArray(value) && value.every(id => typeof id === 'string') ? value : [];
  } catch {
    return [];
  }
}

export function writeFlags(ids: readonly string[]): void {
  try { localStorage.setItem(flagsKey, JSON.stringify([...new Set(ids)])); } catch { /* flags remain session-local */ }
}

export function toggleFlag(id: string): string[] {
  const flags = readFlags();
  const next = flags.includes(id) ? flags.filter(item => item !== id) : [...flags, id];
  writeFlags(next);
  if (isSyncEnrolled()) recordQuizProgressChange({
    id: crypto.randomUUID(), kind: 'flag', at: Date.now(), questionId: id, enabled: !flags.includes(id),
  });
  return next;
}
