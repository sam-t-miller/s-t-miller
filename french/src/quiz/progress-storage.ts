import { err, ok, type Result } from 'neverthrow';
import { appError, type AppError } from '../shared/app-error';
import { logger } from '../shared/logger';
import { recordRecentAnswer } from './answer-history';
import { getQuizProgress, isQuizOwner } from './sync/store';
import { attemptLimit, progressKey, type Attempts } from './progress';

function load(): Result<Attempts, AppError> {
  let raw: string | null;
  try {
    raw = localStorage.getItem(progressKey);
  } catch {
    return err(appError('STORAGE_UNAVAILABLE', 'Cannot read quiz progress'));
  }
  if (raw === null) return ok({});
  try {
    const saved = JSON.parse(raw);
    if (saved && typeof saved === 'object' && !Array.isArray(saved) &&
        Object.values(saved).every(row => Array.isArray(row) && row.length <= attemptLimit &&
          row.every(value => typeof value === 'boolean'))) {
      return ok(saved);
    }
  } catch {
    // Leave malformed data intact and use in-memory progress.
  }
  return err(appError('STORAGE_INVALID', 'Invalid quiz progress'));
}

export function createQuizProgress() {
  let attempts: Attempts = {};
  let inMemory = false;

  function useMemory(error: AppError) {
    inMemory = true;
    logger.warn('quiz', 'progress-in-memory', { code: error.code });
  }

  // Refresh before each round and answer so other quiz tabs can share progress.
  function read(): Attempts {
    if (isQuizOwner()) {
      attempts = getQuizProgress().attempts;
      return attempts;
    }
    if (!inMemory) {
      const saved = load();
      if (saved.isOk()) attempts = saved.value;
      else useMemory(saved.error);
    }
    return attempts;
  }

  function record(id: string, correct: boolean) {
    if (isQuizOwner()) {
      recordRecentAnswer(id, correct, Date.now(), true);
      return;
    }
    const previous = read()[id] ?? [];
    attempts = { ...attempts, [id]: [...previous, correct].slice(-attemptLimit) };
    if (inMemory) return;
    try {
      localStorage.setItem(progressKey, JSON.stringify(attempts));
      recordRecentAnswer(id, correct, Date.now(), true);
    } catch {
      useMemory(appError('STORAGE_UNAVAILABLE', 'Cannot save quiz progress'));
    }
  }

  return { read, record };
}
