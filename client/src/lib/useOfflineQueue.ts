import { useCallback, useEffect, useState } from 'react';
import {
  downloadAndSaveOfflinePack,
  listQueuedSubmissions,
  putQueuedSubmission,
  QUEUE_EVENT,
  readOfflinePack,
  syncWaitingSubmissions,
  type QueuedSubmission,
  type StoredOfflinePack
} from './offlineQueue';

export function useOfflineQueue() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [pack, setPack] = useState<StoredOfflinePack | null>(null);
  const [items, setItems] = useState<QueuedSubmission[]>([]);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    const [storedPack, queued] = await Promise.all([readOfflinePack(), listQueuedSubmissions()]);
    setPack(storedPack);
    setItems(queued);
  }, []);

  const syncNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    setSyncing(true);
    try {
      await syncWaitingSubmissions();
      await refresh();
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  useEffect(() => {
    void refresh();
    const onOnline = () => {
      setOnline(true);
      void syncNow();
    };
    const onOffline = () => setOnline(false);
    const onQueue = () => {
      void refresh();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(QUEUE_EVENT, onQueue);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(QUEUE_EVENT, onQueue);
    };
  }, [refresh, syncNow]);

  const savePack = useCallback(async () => {
    const saved = await downloadAndSaveOfflinePack();
    setPack(saved);
    return saved;
  }, []);

  const enqueue = useCallback(
    async (submission: QueuedSubmission) => {
      await putQueuedSubmission(submission);
      await refresh();
      if (typeof navigator === 'undefined' || navigator.onLine) {
        await syncNow();
      }
    },
    [refresh, syncNow]
  );

  const waitingCount = items.filter((i) => i.status === 'waiting').length;

  return {
    online,
    pack,
    items,
    waitingCount,
    syncing,
    savePack,
    enqueue,
    syncNow,
    refresh
  };
}
