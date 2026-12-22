import { saveDailyActivity } from './activity-storage';
import { isDateKey } from './daily-date';
import { parseDailySession, type DailySession } from './daily-session';

const prefix = 'quiz.daily.';
export const isDailyStorageKey = (key: string | null) => key === null || key.startsWith(prefix);
export type SavedDailySession =
  | { status: 'missing' | 'invalid' | 'unavailable' }
  | { status: 'saved'; session: DailySession };

export function readDailySession(day: string): SavedDailySession {
  let raw: string | null;
  try { raw = localStorage.getItem(prefix + day); }
  catch { return { status: 'unavailable' }; }
  if (raw === null) return { status: 'missing' };
  try {
    const session = parseDailySession(JSON.parse(raw), day);
    if (session) return { status: 'saved', session };
  } catch { /* Keep the original record until the player explicitly resets it. */ }
  return { status: 'invalid' };
}

export function writeDailySession(session: DailySession) {
  try {
    localStorage.setItem(prefix + session.day, JSON.stringify(session));
    return true;
  } catch { return false; }
}

export function handOffDailyActivity(session: DailySession): DailySession {
  if (!session.pendingActivity.length) return session;
  const pendingActivity = session.pendingActivity.filter(effect => !saveDailyActivity(effect));
  return pendingActivity.length === session.pendingActivity.length ? session : { ...session, pendingActivity };
}

export function refreshSavedDailySessions(today: string, yesterday: string, activeDay?: string) {
  // A tab can leave immediately after the saved grade and before the journal write.
  // Use the same receipt here, without editing an attempt another tab may own.
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const day = key.slice(prefix.length);
      if (!isDateKey(day) || day === activeDay) continue;
      const saved = readDailySession(day);
      if (saved.status !== 'saved') continue;
      const handedOff = handOffDailyActivity(saved.session);
      // Retain the dated record until its activity has been handed off.
      if (day < yesterday && day < today && !handedOff.pendingActivity.length) {
        if (navigator.locks) void navigator.locks.request(key, { ifAvailable: true }, lock => {
          if (!lock || localStorage.getItem(key) !== JSON.stringify(saved.session)) return;
          localStorage.removeItem(key);
        }).catch(() => {});
      }
    }
  } catch { /* The quiz is still playable when storage is denied. */ }
}

export function requestDailyLock(day: string, acquired: (release: () => void) => void, busy: () => void) {
  if (!navigator.locks) {
    acquired(() => {});
    return;
  }
  void navigator.locks.request(prefix + day, { ifAvailable: true }, lock => {
    if (!lock) {
      busy();
      return;
    }
    return new Promise<void>(resolve => acquired(resolve));
  }).catch(busy);
}
