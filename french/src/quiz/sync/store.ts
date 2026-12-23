import { reduceQuizProgress, type ReducedQuizProgress } from './reduce';
import { validateQuizProgressChange, type QuizProgressChange } from './changes';

const databaseName = 'quiz-owner-sync-v1';
const databaseVersion = 1;
const journalPrefix = 'quiz.sync.pending:';
const enrollmentKey = 'quiz.sync.enrolled.v1';
const entryStore = 'entries';
const metadataStore = 'metadata';
const batchSize = 50;
const maxBatchBytes = 64 * 1024;
const pageSize = 100;

interface StoredEntry {
  id: string;
  change: QuizProgressChange;
  pending: boolean;
  seq?: number;
}

interface MetadataRecord {
  key: string;
  value: string | number;
}

export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'offline' | 'sign-in' | 'failed';

let database: Promise<IDBDatabase> | undefined;
let state = reduceQuizProgress([]);
let changes = new Map<string, QuizProgressChange>();
let pending = new Map<string, QuizProgressChange>();
let cursor = 0;
let enrolled = false;
let status: SyncStatus = 'guest';
let lastSuccess: number | undefined;
let syncRun: Promise<void> | undefined;
let syncTimer: ReturnType<typeof setTimeout> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryCount = 0;
let started = false;
let channel: BroadcastChannel | undefined;
const listeners = new Set<() => void>();

export const getQuizProgress = () => state;
export const isSyncEnrolled = () => enrolled;
export const getSyncStatus = () => status;
export const getLastSyncAt = () => lastSuccess;

export function subscribeToQuizProgress(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
}

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(entryStore, { keyPath: 'id' });
      request.result.createObjectStore(metadataStore, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Quiz sync database could not be opened'));
    request.onblocked = () => reject(new Error('Quiz sync database upgrade is blocked'));
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

export async function initializeQuizSync() {
  if (typeof localStorage === 'undefined' || typeof indexedDB === 'undefined') return;
  enrolled = localStorage.getItem(enrollmentKey) === '1';
  if (!enrolled) {
    status = 'guest';
    notify();
    return;
  }
  try {
    const db = await openDatabase();
    const transaction = db.transaction([entryStore, metadataStore], 'readonly');
    const done = transactionDone(transaction);
    const records = await requestValue<StoredEntry[]>(transaction.objectStore(entryStore).getAll());
    const cursorRecord = await requestValue<MetadataRecord | undefined>(transaction.objectStore(metadataStore).get('cursor'));
    const lastRecord = await requestValue<MetadataRecord | undefined>(transaction.objectStore(metadataStore).get('lastSuccess'));
    await done;
    changes = new Map(records.map(record => [record.id, record.change]));
    pending = new Map(records.filter(record => record.pending).map(record => [record.id, record.change]));
    cursor = typeof cursorRecord?.value === 'number' ? cursorRecord.value : 0;
    lastSuccess = typeof lastRecord?.value === 'number' ? lastRecord.value : undefined;
    restoreJournal();
    state = reduceQuizProgress([...changes.values()]);
    setupChannel();
  } catch {
    status = 'failed';
  }
  notify();
}

export function recordQuizProgressChange(change: QuizProgressChange) {
  if (!enrolled || !validateQuizProgressChange(change)) return false;
  const previous = changes.get(change.id);
  if (previous) {
    if (stableChangeJson(previous) === stableChangeJson(change)) return true;
    status = 'failed';
    notify();
    return false;
  }
  changes.set(change.id, change);
  pending.set(change.id, change);
  state = reduceQuizProgress([...changes.values()]);
  try {
    localStorage.setItem(journalPrefix + change.id, JSON.stringify(change));
  } catch {
    status = 'failed';
    notify();
    return false;
  }
  notify();
  void persistChange(change).catch(() => {
    status = 'failed';
    notify();
  });
  return true;
}

async function persistChange(change: QuizProgressChange) {
  const db = await openDatabase();
  const transaction = db.transaction(entryStore, 'readwrite');
  const done = transactionDone(transaction);
  const store = transaction.objectStore(entryStore);
  const current = await requestValue<StoredEntry | undefined>(store.get(change.id));
  if (!current) store.put({ id: change.id, change, pending: true } satisfies StoredEntry);
  await done;
  try { localStorage.removeItem(journalPrefix + change.id); } catch { /* Recovery checks the stored ID. */ }
  channel?.postMessage({ type: 'changed' });
  notify();
}

function restoreJournal() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(journalPrefix)) continue;
      const value = localStorage.getItem(key);
      if (!value) continue;
      const change: unknown = JSON.parse(value);
      if (!validateQuizProgressChange(change) || changes.has(change.id)) {
        localStorage.removeItem(key);
        continue;
      }
      changes.set(change.id, change);
      pending.set(change.id, change);
      void persistChange(change);
    }
  } catch { /* Keep changes in memory and try again on the next launch. */ }
}

export function enrollQuizSync() {
  try {
    localStorage.setItem(enrollmentKey, '1');
    enrolled = true;
    status = 'syncing';
    setupChannel();
    notify();
    scheduleSync();
    return true;
  } catch {
    status = 'failed';
    notify();
    return false;
  }
}

export async function queueImportedQuizProgressChanges(imported: readonly QuizProgressChange[]) {
  if (!imported.every(validateQuizProgressChange)) return false;
  const db = await openDatabase();
  const transaction = db.transaction([entryStore, metadataStore], 'readwrite');
  const done = transactionDone(transaction);
  const metadata = transaction.objectStore(metadataStore);
  const completed = await requestValue<MetadataRecord | undefined>(metadata.get('importComplete'));
  const stored = transaction.objectStore(entryStore);
  if (completed?.value !== 1) {
    for (const change of imported) {
      stored.put({ id: change.id, change, pending: true } satisfies StoredEntry);
    }
    metadata.put({ key: 'importComplete', value: 1 } satisfies MetadataRecord);
  }
  await done;
  if (completed?.value !== 1) {
    for (const change of imported) {
      changes.set(change.id, change);
      pending.set(change.id, change);
      try { localStorage.removeItem(journalPrefix + change.id); } catch { /* The import transaction is durable. */ }
    }
    state = reduceQuizProgress([...changes.values()]);
  }
  notify();
  scheduleSync();
  return true;
}

export function startQuizSync() {
  if (started || typeof window === 'undefined') return;
  started = true;
  void initializeQuizSync().then(() => {
    if (enrolled) void syncQuizProgress();
  });
  window.addEventListener('online', scheduleSync);
  window.addEventListener('focus', scheduleSync);
  window.addEventListener('pageshow', scheduleSync);
  document.addEventListener('visibilitychange', scheduleSync);
}

function scheduleSync() {
  if (!enrolled || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    if (enrolled) {
      status = 'offline';
      notify();
    }
    return;
  }
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = undefined;
    void syncQuizProgress();
  }, 300);
}

export async function syncQuizProgress() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = undefined;
  if (!enrolled || syncRun) return syncRun;
  syncRun = performSync().finally(() => { syncRun = undefined; });
  return syncRun;
}

async function performSync() {
  status = 'syncing';
  notify();
  try {
    await initializeQuizSync();
    if ((status as SyncStatus) === 'failed') return;
    while (true) {
      const uploaded = new Set<string>();
      while (true) {
        const batch: QuizProgressChange[] = [];
        for (const change of pending.values()) {
          if (uploaded.has(change.id)) continue;
          const candidate = [...batch, change];
          if (candidate.length > batchSize
            || new TextEncoder().encode(JSON.stringify({ version: 1, changes: candidate })).byteLength > maxBatchBytes) break;
          batch.push(change);
        }
        if (!batch.length) break;
        const body = JSON.stringify({ version: 1, changes: batch });
        const response = await fetch('/kanban/api/quiz-progress', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
        if (response.status === 401 || response.status === 403 || response.redirected) {
          status = 'sign-in';
          notify();
          return;
        }
        if (response.status >= 500) throw new RetryableSyncError('Quiz sync upload is temporarily unavailable');
        if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) throw new Error('Quiz sync upload failed');
        const acceptedBody: unknown = await response.json();
        if (!hasAcceptedIds(acceptedBody, batch)) throw new Error('Quiz sync upload response was invalid');
        for (const change of batch) uploaded.add(change.id);
      }
      let more = true;
      while (more) {
        const response = await fetch(`/kanban/api/quiz-progress?after=${cursor}`, {
          credentials: 'same-origin', cache: 'no-store',
        });
        if (response.status === 401 || response.status === 403 || response.redirected) {
          status = 'sign-in';
          notify();
          return;
        }
        if (response.status >= 500) throw new RetryableSyncError('Quiz sync download is temporarily unavailable');
        if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) throw new Error('Quiz sync download failed');
        const page: unknown = await response.json();
        more = await applyPage(page);
      }
      if ([...pending.keys()].some(id => uploaded.has(id))) {
        throw new Error('Accepted quiz changes were not returned by the progress feed');
      }
      if (!pending.size) break;
    }
    lastSuccess = Date.now();
    await saveMetadata('lastSuccess', lastSuccess);
    if (pending.size) {
      scheduleSync();
      return;
    }
    retryCount = 0;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = undefined;
    status = 'synced';
    notify();
  } catch (error) {
    status = error instanceof TypeError ? 'offline' : 'failed';
    notify();
    if ((error instanceof TypeError || error instanceof RetryableSyncError)
      && !(typeof navigator !== 'undefined' && !navigator.onLine)) scheduleRetry();
  }
}

function scheduleRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  const delay = Math.min(60_000, 1_000 * (2 ** Math.min(retryCount, 6)));
  retryCount++;
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    void syncQuizProgress();
  }, delay);
}

async function applyPage(value: unknown): Promise<boolean> {
  if (!isPage(value)) throw new Error('Quiz sync page was invalid');
  if (value.rows.length && value.rows[0]!.seq <= cursor) return true;
  const db = await openDatabase();
  const transaction = db.transaction([entryStore, metadataStore], 'readwrite');
  const done = transactionDone(transaction);
  const metadata = transaction.objectStore(metadataStore);
  const currentCursor = await requestValue<MetadataRecord | undefined>(metadata.get('cursor'));
  const savedCursor = typeof currentCursor?.value === 'number' ? currentCursor.value : 0;
  if (savedCursor !== cursor) {
    transaction.abort();
    try { await done; } catch { /* Another tab committed a page. */ }
    await reloadStoredState();
    return true;
  }
  const store = transaction.objectStore(entryStore);
  for (const row of value.rows) store.put({ id: row.change.id, change: row.change, pending: false, seq: row.seq } satisfies StoredEntry);
  if (value.rows.length) {
    cursor = value.rows.at(-1)!.seq;
    metadata.put({ key: 'cursor', value: cursor } satisfies MetadataRecord);
  }
  await done;
  for (const row of value.rows) {
    changes.set(row.change.id, row.change);
    pending.delete(row.change.id);
    try { localStorage.removeItem(journalPrefix + row.change.id); } catch { /* The stored row is the durable receipt. */ }
  }
  state = reduceQuizProgress([...changes.values()]);
  channel?.postMessage({ type: 'changed' });
  notify();
  return value.more;
}

async function reloadStoredState() {
  const db = await openDatabase();
  const transaction = db.transaction([entryStore, metadataStore], 'readonly');
  const done = transactionDone(transaction);
  const records = await requestValue<StoredEntry[]>(transaction.objectStore(entryStore).getAll());
  const cursorRecord = await requestValue<MetadataRecord | undefined>(transaction.objectStore(metadataStore).get('cursor'));
  await done;
  changes = new Map(records.map(record => [record.id, record.change]));
  pending = new Map(records.filter(record => record.pending).map(record => [record.id, record.change]));
  cursor = typeof cursorRecord?.value === 'number' ? cursorRecord.value : 0;
  state = reduceQuizProgress([...changes.values()]);
}

async function saveMetadata(key: string, value: string | number) {
  const db = await openDatabase();
  const transaction = db.transaction(metadataStore, 'readwrite');
  transaction.objectStore(metadataStore).put({ key, value } satisfies MetadataRecord);
  await transactionDone(transaction);
}

function hasAcceptedIds(value: unknown, batch: QuizProgressChange[]): value is { accepted: string[] } {
  if (!value || typeof value !== 'object' || !('accepted' in value) || !Array.isArray(value.accepted)) return false;
  const accepted = value.accepted;
  return accepted.length === batch.length && batch.every(change => accepted.includes(change.id));
}

function stableChangeJson(change: QuizProgressChange) {
  return JSON.stringify(change, Object.keys(change).sort());
}

function isPage(value: unknown): value is { version: 1; rows: { seq: number; change: QuizProgressChange }[]; more: boolean } {
  return !!value && typeof value === 'object' && 'version' in value && value.version === 1
    && 'rows' in value && Array.isArray(value.rows) && 'more' in value && typeof value.more === 'boolean'
    && value.rows.every(row => !!row && typeof row === 'object' && 'seq' in row && Number.isSafeInteger(row.seq)
      && (row.seq as number) > 0 && 'change' in row && validateQuizProgressChange(row.change));
}

function setupChannel() {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  channel = new BroadcastChannel('quiz-owner-sync-v1');
  channel.onmessage = () => { void reloadStoredState().then(notify); };
}

function requestValue<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Quiz sync database request failed'));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Quiz sync transaction was cancelled'));
    transaction.onerror = () => reject(transaction.error ?? new Error('Quiz sync transaction failed'));
  });
}

class RetryableSyncError extends Error {}
