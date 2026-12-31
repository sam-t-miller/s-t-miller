import { correctCount, dailyGoal, emptyCounts, localDate, type ActivityDay, type AnswerSource, type QuizId } from './activity';
import { getQuizProgress, isQuizOwner, recordQuizProgressChange, subscribeToQuizProgress } from './sync/store';

const storeName = 'days';
const pendingPrefix = 'quiz-activity:pending:';
const syncedDailyReceiptsKey = 'quiz.sync.daily-receipts.v1';
let database: Promise<IDBDatabase> | undefined;
let channel: BroadcastChannel | undefined;
const listeners = new Set<() => void>();
const goalListeners = new Set<(quiz: QuizId) => void>();
const submissions = new Set<string>();
const pendingInMemory = new Map<string, Submission>();
const writes = new Map<string, Promise<void>>();

subscribeToQuizProgress(() => {
  for (const listener of listeners) listener();
});

interface Submission {
  quiz: QuizId;
  source: AnswerSource;
  date: string;
  credits: number;
  dailyComplete: boolean;
  id?: string;
}

export type DailyActivity = Omit<Submission, 'source' | 'id'> & { id: string; at?: number };

interface StoredDay extends ActivityDay {
  applied?: string[];
  dailyEffects?: string[];
}

interface Goal {
  key: string;
  quiz: QuizId;
  date: string;
}

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('quiz-activity', 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'date' });
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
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
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Quiz activity database is blocked'));
    };
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

function notify(goal?: Goal) {
  if (goal && submissions.delete(goal.key) && goal.date === localDate()) {
    for (const listener of goalListeners) listener(goal.quiz);
  }
  for (const listener of listeners) listener();
}

function updatesChannel() {
  if (!channel && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('quiz-activity');
    channel.onmessage = event => notify(event.data);
  }
  return channel;
}

export function subscribeToActivity(listener: () => void) {
  listeners.add(listener);
  updatesChannel();
  return () => { listeners.delete(listener); };
}

export function subscribeToQuizGoal(listener: (quiz: QuizId) => void) {
  goalListeners.add(listener);
  updatesChannel();
  return () => { goalListeners.delete(listener); };
}

function journalEntries() {
  const entries = new Map(pendingInMemory);
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(pendingPrefix)) continue;
      const value = localStorage.getItem(key);
      if (value) entries.set(key, JSON.parse(value) as Submission);
    }
  } catch {
    // IndexedDB can still be used when the local storage journal is unavailable.
  }
  return entries;
}

function applySubmission(day: ActivityDay, { quiz, source, credits, dailyComplete }: Submission) {
  const before = correctCount(day, quiz);
  if (credits) {
    const counts = day.correct[quiz] ??= { ...emptyCounts };
    counts[source] += credits;
  }
  if (dailyComplete) day.dailyComplete = true;
  return before < dailyGoal && before + credits >= dailyGoal;
}

function emptyDay(date: string): StoredDay {
  return { date, correct: {}, dailyComplete: false };
}

async function persist(key: string, entry: Submission) {
  const db = await openDatabase();
  const { date, quiz } = entry;
  const committed = await new Promise<{ goal?: Goal }>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.get(date);
    let result: { goal?: Goal } = {};
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error);
    request.onsuccess = () => {
      const day: StoredDay = request.result ?? emptyDay(date);
      if (day.applied?.includes(key) || (entry.id && day.dailyEffects?.includes(entry.id))) return;
      try {
        // Check inside the transaction. A different tab may have already replayed
        // this entry and removed its journal key since we collected pending entries.
        if (!pendingInMemory.has(key) && localStorage.getItem(key) === null) return;
        day.applied = day.applied?.filter(id => localStorage.getItem(id) !== null);
      } catch {
        if (!pendingInMemory.has(key)) {
          tx.abort();
          return;
        }
      }
      if (applySubmission(day, entry)) result = { goal: { key, quiz, date } };
      (day.applied ??= []).push(key);
      if (entry.id) (day.dailyEffects ??= []).push(entry.id);
      store.put(day);
    };
  });
  // A reload between the commit and this cleanup can safely replay the key.
  try { localStorage.removeItem(key); } catch { /* Keep the receipt for a later retry. */ }
  pendingInMemory.delete(key);
  return committed.goal;
}

function flush(key: string, entry: Submission, announce: boolean) {
  const existingWrite = writes.get(key);
  if (existingWrite) return existingWrite;
  const write = persist(key, entry).then(goal => {
    updatesChannel()?.postMessage(goal);
    if (announce) notify(goal);
  }).finally(() => {
    writes.delete(key);
    submissions.delete(key);
  });
  writes.set(key, write);
  return write;
}

export async function readActivity(signal: AbortSignal) {
  if (isQuizOwner()) {
    return { days: getQuizProgress().activityDays, unavailable: false };
  }
  try {
    const db = await openDatabase();
    if (signal.aborted) return;
    await Promise.all([...journalEntries()].map(([key, entry]) => flush(key, entry, false)));
    if (signal.aborted) return;
    const days = await new Promise<StoredDay[]>((resolve, reject) => {
      const transaction = db.transaction(storeName);
      const cancel = () => {
        try { transaction.abort(); }
        catch { /* The transaction finished before its completion event ran. */ }
      };
      const request = transaction.objectStore(storeName).getAll();
      signal.addEventListener('abort', cancel, { once: true });
      transaction.oncomplete = () => {
        signal.removeEventListener('abort', cancel);
        resolve(request.result);
      };
      transaction.onabort = () => {
        signal.removeEventListener('abort', cancel);
        reject(transaction.error);
      };
    });
    return { days: new Map(days.map(day => [day.date, day])), unavailable: false };
  } catch {
    if (signal.aborted) return;
    const days = new Map<string, ActivityDay>();
    for (const entry of journalEntries().values()) {
      const day = days.get(entry.date) ?? emptyDay(entry.date);
      applySubmission(day, entry);
      days.set(entry.date, day);
    }
    return { days, unavailable: true };
  }
}

export function saveQuizSubmission(entry: Omit<Submission, 'date'>) {
  if (!entry.credits && !entry.dailyComplete) return;
  if (isQuizOwner()) {
    const date = localDate();
    const id = crypto.randomUUID();
    if (entry.credits) {
      const before = correctCount(getQuizProgress().activityDays.get(date), entry.quiz);
      const recorded = recordQuizProgressChange({
        id: `${id}:credit`, kind: 'credit', at: Date.now(), date, quiz: entry.quiz, source: entry.source,
      });
      if (recorded && before < dailyGoal && correctCount(getQuizProgress().activityDays.get(date), entry.quiz) >= dailyGoal) {
        const goal = { key: `${id}:credit`, quiz: entry.quiz, date };
        submissions.add(goal.key);
        updatesChannel()?.postMessage(goal);
        notify(goal);
      }
    }
    if (entry.dailyComplete) recordQuizProgressChange({
      id: `${id}:complete`, kind: 'dailyComplete', at: Date.now(), day: date,
    });
    return;
  }
  enqueueSubmission({ ...entry, date: localDate() });
}

export function saveDailyActivity(entry: DailyActivity) {
  if (isQuizOwner()) {
    const receipts = readSyncedDailyReceipts();
    if (receipts.has(entry.id)) return true;
    const at = entry.at ?? 0;
    let durable = true;
    if (entry.credits) durable = recordQuizProgressChange({
      id: `${entry.id}:credit`, kind: 'credit', at, date: entry.date, quiz: entry.quiz, source: 'daily',
    }) && durable;
    if (entry.dailyComplete) durable = recordQuizProgressChange({
      id: `${entry.id}:complete`, kind: 'dailyComplete', at, day: entry.date,
    }) && durable;
    if (durable) {
      receipts.add(entry.id);
      try { localStorage.setItem(syncedDailyReceiptsKey, JSON.stringify([...receipts])); }
      catch { return false; }
    }
    return durable;
  }
  return enqueueSubmission({ ...entry, source: 'daily' });
}

function readSyncedDailyReceipts() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(syncedDailyReceiptsKey) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set<string>(); }
}

function enqueueSubmission(submission: Submission) {
  const key = pendingPrefix + (submission.id ?? crypto.randomUUID());
  let durable = true;
  // Store the result before returning to the quiz. Navigation can interrupt IndexedDB.
  try { localStorage.setItem(key, JSON.stringify(submission)); }
  catch {
    durable = false;
    pendingInMemory.set(key, submission);
  }
  submissions.add(key);
  void flush(key, submission, true).catch(() => notify());
  return durable;
}
