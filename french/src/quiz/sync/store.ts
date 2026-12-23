import { reduceQuizProgress, type ReducedQuizProgress } from './reduce';
import { validateQuizProgressChange, type QuizProgressChange, type QuizProgressChangePage } from './changes';

const databaseName = 'quiz-owner-sync-v2';
const databaseVersion = 1;
const journalPrefix = 'quiz.owner-sync.pending:';
const ownerCacheKey = 'quiz.owner-sync.verified.v1';
const entryStore = 'entries';
const metadataStore = 'metadata';
const batchSize = 50;
const maxBatchBytes = 64 * 1024;
const progressEndpoint = '/kanban/api/quiz-progress';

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

let database: Promise<IDBDatabase> | undefined;
const emptyProgress = reduceQuizProgress([]);
let state = emptyProgress;
let changes = new Map<string, QuizProgressChange>();
let pending = new Map<string, QuizProgressChange>();
let cursor = 0;
let enrolled = false;
let syncRun: Promise<void> | undefined;
let syncTimer: ReturnType<typeof setTimeout> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryCount = 0;
let initialized = false;
let channel: BroadcastChannel | undefined;
const listeners = new Set<() => void>();

export const getQuizProgress = () => enrolled ? state : emptyProgress;
export const isQuizOwner = () => enrolled;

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

export function recordQuizProgressChange(change: QuizProgressChange) {
  if (!enrolled || !validateQuizProgressChange(change)) return false;
  const previous = changes.get(change.id);
  if (previous) return stableChangeJson(previous) === stableChangeJson(change);
  try {
    localStorage.setItem(journalPrefix + change.id, JSON.stringify(change));
  } catch {
    return false;
  }
  changes.set(change.id, change);
  pending.set(change.id, change);
  state = reduceQuizProgress([...changes.values()]);
  notify();
  void persistChange(change).catch(() => {}).finally(scheduleSync);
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
      void persistChange(change).catch(() => {});
    }
  } catch { /* Keep changes in memory and try again on the next launch. */ }
}

export function startQuizSync() {
  if (!initialized) {
    initialized = true;
    window.addEventListener('online', scheduleSync);
    window.addEventListener('focus', scheduleSync);
    window.addEventListener('pageshow', scheduleSync);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') scheduleSync();
    });
  }
  return syncQuizProgress();
}

function scheduleSync() {
  if (!navigator.onLine) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = undefined;
    void syncQuizProgress();
  }, 300);
}

function syncQuizProgress() {
  if (syncRun) return syncRun;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = undefined;
  syncRun = performSync().finally(() => { syncRun = undefined; });
  return syncRun;
}

async function performSync() {
  let hasOwnerCache = enrolled;
  try { hasOwnerCache ||= localStorage.getItem(ownerCacheKey) === '1'; }
  catch { /* Owner authentication does not depend on browser storage. */ }
  try {
    if (hasOwnerCache) await reloadStoredState();
    if (!navigator.onLine) {
      setOwnerMode(hasOwnerCache);
      return;
    }

    // The first authenticated page establishes owner mode and the current server state.
    // Pull before writing so this browser cannot replay pending changes without Access.
    await pullPages();
    while (pending.size) {
      const batch = nextUploadBatch();
      const response = await requestProgress(progressEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, changes: batch }),
      });
      if (!hasAcceptedIds(await response.json(), batch)) throw new Error('Invalid quiz sync upload response');
      await pullPages();
      if (batch.some(change => pending.has(change.id))) {
        throw new Error('Accepted quiz changes were not returned by the progress feed');
      }
    }
    retryCount = 0;
  } catch (error) {
    if (error instanceof AccessUnavailable) {
      setOwnerMode(false);
      return;
    }
    if (error instanceof RetryableSyncError || error instanceof TypeError
      || (error instanceof DOMException && error.name === 'TimeoutError')) {
      if (hasOwnerCache) setOwnerMode(true);
      if (enrolled && navigator.onLine) scheduleRetry();
    }
  }
}

function setOwnerMode(owner: boolean) {
  const changed = enrolled !== owner;
  enrolled = owner;
  try {
    if (owner) localStorage.setItem(ownerCacheKey, '1');
    else localStorage.removeItem(ownerCacheKey);
  } catch { /* The cache is optional when browser storage is unavailable. */ }
  if (owner) setupChannel();
  else {
    channel?.close();
    channel = undefined;
    state = emptyProgress;
    changes.clear();
    pending.clear();
    cursor = 0;
  }
  if (changed) notify();
}

async function requestProgress(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init, credentials: 'same-origin', cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(5000),
  });
  if (response.status === 401 || response.status === 403 || response.type === 'opaqueredirect'
    || response.redirected || (response.status >= 300 && response.status < 400)) throw new AccessUnavailable();
  if (response.status >= 500) throw new RetryableSyncError();
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) {
    throw new Error('Quiz progress API is unavailable');
  }
  return response;
}

async function pullPages() {
  let loadedCache = enrolled;
  let more = true;
  while (more) {
    const response = await requestProgress(`${progressEndpoint}?after=${cursor}`);
    const page: unknown = await response.json();
    if (!isPage(page)) throw new Error('Invalid quiz progress page');
    // A previously signed-out owner may still have pending records in IndexedDB.
    if (!loadedCache) {
      const requestedCursor = cursor;
      await reloadStoredState();
      loadedCache = true;
      if (cursor !== requestedCursor) continue;
    }
    more = await applyPage(page);
    if (!more) setOwnerMode(true);
  }
}

function nextUploadBatch() {
  const batch: QuizProgressChange[] = [];
  for (const change of pending.values()) {
    const candidate = [...batch, change];
    if (candidate.length > batchSize
      || new TextEncoder().encode(JSON.stringify({ version: 1, changes: candidate })).byteLength > maxBatchBytes) break;
    batch.push(change);
  }
  return batch;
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

async function applyPage(value: QuizProgressChangePage): Promise<boolean> {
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
  if (value.reset) {
    for (const id of changes.keys()) {
      if (!pending.has(id)) store.delete(id);
    }
    metadata.put({ key: 'cursor', value: 0 } satisfies MetadataRecord);
  }
  for (const row of value.rows) store.put({ id: row.change.id, change: row.change, pending: false, seq: row.seq } satisfies StoredEntry);
  const nextCursor = value.rows.at(-1)?.seq ?? (value.reset ? 0 : cursor);
  if (value.rows.length) metadata.put({ key: 'cursor', value: nextCursor } satisfies MetadataRecord);
  await done;
  cursor = nextCursor;
  if (value.reset) {
    for (const id of changes.keys()) {
      if (!pending.has(id)) changes.delete(id);
    }
  }
  for (const row of value.rows) {
    changes.set(row.change.id, row.change);
    pending.delete(row.change.id);
    try { localStorage.removeItem(journalPrefix + row.change.id); } catch { /* The stored row is the durable receipt. */ }
  }
  state = reduceQuizProgress([...changes.values()]);
  channel?.postMessage({ type: 'changed' });
  notify();
  return value.more || !!value.reset;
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
  restoreJournal();
  state = reduceQuizProgress([...changes.values()]);
}

function hasAcceptedIds(value: unknown, batch: QuizProgressChange[]): value is { accepted: string[] } {
  if (!value || typeof value !== 'object' || !('accepted' in value) || !Array.isArray(value.accepted)) return false;
  const accepted = value.accepted;
  return accepted.length === batch.length && batch.every(change => accepted.includes(change.id));
}

function stableChangeJson(change: QuizProgressChange) {
  return JSON.stringify(change, Object.keys(change).sort());
}

function isPage(value: unknown): value is QuizProgressChangePage {
  return !!value && typeof value === 'object' && 'version' in value && value.version === 1
    && 'rows' in value && Array.isArray(value.rows) && 'more' in value && typeof value.more === 'boolean'
    && (!('reset' in value) || (value.reset === true && !value.rows.length && !value.more))
    && value.rows.every(row => !!row && typeof row === 'object' && 'seq' in row && Number.isSafeInteger(row.seq)
      && (row.seq as number) > 0 && 'change' in row && validateQuizProgressChange(row.change));
}

function setupChannel() {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  channel = new BroadcastChannel(databaseName);
  channel.onmessage = () => {
    if (!syncRun) void reloadStoredState().then(notify).catch(() => {});
  };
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

class AccessUnavailable extends Error {}
class RetryableSyncError extends Error {}
