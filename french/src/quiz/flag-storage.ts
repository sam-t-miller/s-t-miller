import { getQuizProgress, isQuizOwner, recordQuizProgressChange } from './sync/store';

export const flagsKey = 'quiz.flags.v1';

export function readFlags(): string[] {
  if (isQuizOwner()) return [...getQuizProgress().flags];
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
  const elementDirection = /^(element-\d+)-(?:symbol-to-name|name-to-symbol)$/u.exec(id);
  const questionIds = elementDirection
    ? [`${elementDirection[1]}-symbol-to-name`, `${elementDirection[1]}-name-to-symbol`]
    : [id];
  const enabled = !flags.includes(id);
  const next = enabled
    ? [...new Set([...flags, ...questionIds])]
    : flags.filter(item => !questionIds.includes(item));
  if (isQuizOwner()) {
    const at = Date.now();
    for (const questionId of questionIds) recordQuizProgressChange({
      id: crypto.randomUUID(), kind: 'flag', at, questionId, enabled,
    });
  } else writeFlags(next);
  return next;
}
