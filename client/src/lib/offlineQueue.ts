import type { ChallengeItem } from 'shared';
import { ApiError, get, post } from './api';
import type { Lang } from './auth';
import { submitAttempt, type SubmitAttemptPayload } from './learnerApi';

export type OfflinePackItem = Omit<ChallengeItem, 'attemptId' | 'assessmentId'> & {
  variantSeed: number;
};

export interface StoredOfflinePack {
  id: 'latest';
  packToken: string;
  expiresAt: string;
  savedAt: string;
  items: OfflinePackItem[];
}

export type QueuedStatus = 'waiting' | 'syncing' | 'synced' | 'rejected';

export interface QueuedSubmission {
  clientAttemptId: string;
  kind: 'pack' | 'live';
  status: QueuedStatus;
  skillId: string;
  topic: string;
  title: { en: string; kn?: string; hi?: string };
  packToken?: string;
  challengeId: string;
  variantSeed?: number;
  liveAttemptId?: string;
  code?: string;
  answer?: string;
  explanation?: { text: string; lang: Lang; inputMode: 'voice' | 'typed' };
  signals?: SubmitAttemptPayload['signals'];
  startedAt: string;
  finishedAt: string;
  resultAttemptId: string | null;
  reason: string | null;
}

interface SyncApiResult {
  accepted: { clientAttemptId: string; attemptId: string }[];
  duplicates: string[];
  rejected: { clientAttemptId: string; reason: string }[];
}

const DB_NAME = 'skillemp_offline';
const DB_VERSION = 1;
const PACK_STORE = 'packs';
const QUEUE_STORE = 'queue';
export const QUEUE_EVENT = 'skillemp:queue-updated';

function emitQueueChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUEUE_EVENT));
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PACK_STORE)) {
        db.createObjectStore(PACK_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'clientAttemptId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  op: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const req = op(tx.objectStore(storeName));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB transaction failed'));
    tx.oncomplete = () => db.close();
  });
}

export function newUuid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (c) c.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Downloads up to 3 offline challenge items from GET /api/challenges/offline-pack and stores them in IndexedDB. */
export async function downloadAndSaveOfflinePack(): Promise<StoredOfflinePack> {
  const pack = await get<{ packToken: string; expiresAt: string; items: OfflinePackItem[] }>('/challenges/offline-pack');
  const record: StoredOfflinePack = {
    id: 'latest',
    packToken: pack.packToken,
    expiresAt: pack.expiresAt,
    savedAt: new Date().toISOString(),
    items: pack.items
  };
  await runTx(PACK_STORE, 'readwrite', (s) => s.put(record));
  emitQueueChange();
  return record;
}

export async function readOfflinePack(): Promise<StoredOfflinePack | null> {
  try {
    const res = await runTx<StoredOfflinePack | undefined>(PACK_STORE, 'readonly', (s) => s.get('latest'));
    return res ?? null;
  } catch {
    return null;
  }
}

export async function listQueuedSubmissions(): Promise<QueuedSubmission[]> {
  try {
    const all = await runTx<QueuedSubmission[]>(QUEUE_STORE, 'readonly', (s) => s.getAll());
    return [...all].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  } catch {
    return [];
  }
}

export async function putQueuedSubmission(entry: QueuedSubmission): Promise<void> {
  await runTx(QUEUE_STORE, 'readwrite', (s) => s.put(entry));
  emitQueueChange();
}

let activeSyncPromise: Promise<void> | null = null;

/**
 * Uploads all `waiting` submissions when online.
 * Pack submissions call `POST /api/attempts/sync`; interrupted live attempts replay `POST /api/attempts/:id/submit`.
 * Rejected entries record their server reason and are never retried.
 */
export async function syncWaitingSubmissions(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const all = await listQueuedSubmissions();
    const waiting = all.filter((item) => item.status === 'waiting');
    if (waiting.length === 0) return;

    const packBatch = waiting.filter((i) => i.kind === 'pack' && i.packToken && i.variantSeed !== undefined);
    if (packBatch.length > 0) {
      await syncPackBatch(packBatch);
    }

    const liveBatch = waiting.filter((i) => i.kind === 'live' && i.liveAttemptId);
    for (const entry of liveBatch) {
      await syncLiveEntry(entry);
    }
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

async function syncPackBatch(batch: QueuedSubmission[]): Promise<void> {
  const attempts = batch.slice(0, 20).map((item) => ({
    clientAttemptId: item.clientAttemptId,
    packToken: item.packToken ?? '',
    challengeId: item.challengeId,
    variantSeed: item.variantSeed ?? 0,
    ...(item.code !== undefined && { code: item.code }),
    ...(item.answer !== undefined && { answer: item.answer }),
    ...(item.explanation && { explanation: item.explanation }),
    startedAt: item.startedAt,
    finishedAt: item.finishedAt
  }));

  try {
    const res = await post<SyncApiResult>('/attempts/sync', { attempts });
    const acceptedMap = new Map(res.accepted.map((a) => [a.clientAttemptId, a.attemptId]));
    const dupSet = new Set(res.duplicates);
    const rejectedMap = new Map(res.rejected.map((r) => [r.clientAttemptId, r.reason]));

    for (const item of batch.slice(0, 20)) {
      const acceptedId = acceptedMap.get(item.clientAttemptId);
      const rejectReason = rejectedMap.get(item.clientAttemptId);
      if (acceptedId) {
        await putQueuedSubmission({ ...item, status: 'synced', resultAttemptId: acceptedId, reason: null });
      } else if (dupSet.has(item.clientAttemptId)) {
        await putQueuedSubmission({ ...item, status: 'synced', reason: null });
      } else if (rejectReason) {
        await putQueuedSubmission({ ...item, status: 'rejected', reason: rejectReason });
      }
    }
  } catch (err) {
    if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
      for (const item of batch.slice(0, 20)) {
        await putQueuedSubmission({ ...item, status: 'rejected', reason: err.message });
      }
    }
  }
}

async function syncLiveEntry(entry: QueuedSubmission): Promise<void> {
  if (!entry.liveAttemptId) return;
  try {
    const res = await submitAttempt(entry.liveAttemptId, {
      ...(entry.code !== undefined && { code: entry.code }),
      ...(entry.answer !== undefined && { answer: entry.answer }),
      ...(entry.explanation && { explanation: entry.explanation }),
      ...(entry.signals && { signals: entry.signals })
    });
    await putQueuedSubmission({ ...entry, status: 'synced', resultAttemptId: res.attemptId, reason: null });
  } catch (err) {
    if (err instanceof ApiError && err.status === 409) {
      await putQueuedSubmission({ ...entry, status: 'synced', resultAttemptId: entry.liveAttemptId, reason: null });
    } else if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
      await putQueuedSubmission({ ...entry, status: 'rejected', reason: err.message });
    }
  }
}
