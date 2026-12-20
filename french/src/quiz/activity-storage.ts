import { emptyCounts, localDate, type ActivityDay, type AnswerSource, type QuizId } from './activity';

const storeName = 'days';
let database: Promise<IDBDatabase> | undefined;
let channel: BroadcastChannel | undefined;
const listeners = new Set<() => void>();
const inMemory = new Map<string, ActivityDay>();
let unavailable = false;

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('quiz-activity', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'date' });
    request.onsuccess = () => {
      const db = request.result;
      if (unavailable) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Quiz activity database is blocked'));
  });
  return database;
}

function notify() {
  for (const listener of listeners) listener();
}

function updatesChannel() {
  if (!channel && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('quiz-activity');
    channel.onmessage = notify;
  }
  return channel;
}

export function subscribeToActivity(listener: () => void) {
  listeners.add(listener);
  updatesChannel();
  return () => {
    listeners.delete(listener);
  };
}

export async function readActivity() {
  if (!unavailable) {
    try {
      const db = await openDatabase();
      const days = await new Promise<ActivityDay[]>((resolve, reject) => {
        const request = db.transaction(storeName).objectStore(storeName).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return { days: new Map(days.map(day => [day.date, day])), unavailable: false };
    } catch {
      unavailable = true;
    }
  }
  return { days: new Map(inMemory), unavailable: true };
}

async function updateDay(date: string, change: (day: ActivityDay) => void) {
  const emptyDay = (): ActivityDay => ({ date, correct: {}, dailyComplete: false });

  if (!unavailable) {
    let saved = false;
    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        // Read and write inside the same transaction so concurrent tabs do not lose answers.
        const transaction = db.transaction(storeName, 'readwrite');
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
        const store = transaction.objectStore(storeName);
        const request = store.get(date);
        request.onsuccess = () => {
          const day: ActivityDay = request.result ?? emptyDay();
          change(day);
          store.put(day);
        };
      });
      saved = true;
    } catch {
      unavailable = true;
    }
    if (saved) {
      updatesChannel()?.postMessage(date);
      notify();
      return;
    }
  }

  const day = inMemory.get(date) ?? emptyDay();
  change(day);
  inMemory.set(date, day);
  notify();
}

export function recordQuizActivity(
  quiz: QuizId,
  source: AnswerSource,
  { correct = true, dailyComplete = false } = {},
) {
  if (!correct && !dailyComplete) return;
  void updateDay(localDate(), day => {
    if (correct) {
      const counts = day.correct[quiz] ??= { ...emptyCounts };
      counts[source]++;
    }
    if (dailyComplete) day.dailyComplete = true;
  });
}
