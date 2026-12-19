import { useCallback, useEffect, useRef, type ClipboardEvent, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { ChallengeItem, IntegritySignals } from 'shared';
import type { Lang } from './auth';
import { isDesktop } from './desktop';
import type { OfflinePackItem } from './offlineQueue';

interface StoredSignals {
  pasteCount: number;
  largestPaste: number;
  tabSwitches: number;
  blurMs: number;
  baseTimeMs: number;
  keystrokes: number;
  corrections: number;
  longestPauseMs: number;
  pauseCount: number;
  lastKeyAt: number | null;
}

export interface PersistedChallengeDraft {
  sessionKey: string;
  item: ChallengeItem | null;
  offlineItem: OfflinePackItem | null;
  offlineIndex: number | null;
  packToken: string | null;
  variantSeed: number | null;
  code: string;
  answer: string;
  explain: string;
  mode: 'voice' | 'typed';
  lang: Lang;
  startedIso: string;
}

const DRAFT_STORAGE_KEY = 'skillemp:active-challenge-draft';
const PAUSE_THRESHOLD_MS = 5000;

const emptySignals = (): StoredSignals => ({
  pasteCount: 0,
  largestPaste: 0,
  tabSwitches: 0,
  blurMs: 0,
  baseTimeMs: 0,
  keystrokes: 0,
  corrections: 0,
  longestPauseMs: 0,
  pauseCount: 0,
  lastKeyAt: null
});

function signalStorageKey(sessionKey: string): string {
  return `skillemp:signals:${sessionKey}`;
}

function readSignals(sessionKey: string): StoredSignals {
  try {
    const raw = sessionStorage.getItem(signalStorageKey(sessionKey));
    if (!raw) return emptySignals();
    return { ...emptySignals(), ...(JSON.parse(raw) as Partial<StoredSignals>) };
  } catch {
    return emptySignals();
  }
}

function writeSignals(sessionKey: string, value: StoredSignals): void {
  try {
    sessionStorage.setItem(signalStorageKey(sessionKey), JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

export function clearStoredSignals(sessionKey: string | null): void {
  if (!sessionKey) return;
  try {
    sessionStorage.removeItem(signalStorageKey(sessionKey));
  } catch {
    // Ignore storage errors.
  }
}

export function saveChallengeDraft(draft: PersistedChallengeDraft | null): void {
  try {
    if (!draft) sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    else sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage errors.
  }
}

export function loadChallengeDraft(): PersistedChallengeDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedChallengeDraft) : null;
  } catch {
    return null;
  }
}

/** Requests browser fullscreen where permitted, degrading silently on iOS Safari or blocked contexts. */
export function requestExamFullscreen(): void {
  if (isDesktop() || typeof document === 'undefined' || document.fullscreenElement) return;
  const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
  if (typeof el.requestFullscreen === 'function') {
    void el.requestFullscreen().catch(() => undefined);
  }
}

/** Exits browser fullscreen cleanly when leaving the challenge runner. */
export function exitExamFullscreen(): void {
  if (isDesktop() || typeof document === 'undefined' || !document.fullscreenElement) return;
  if (typeof document.exitFullscreen === 'function') {
    void document.exitFullscreen().catch(() => undefined);
  }
}

export const ignoreExamContextMenu = (e: MouseEvent) => {
  e.preventDefault();
};

export const ignoreEditorDragDrop = (e: DragEvent) => {
  e.preventDefault();
};

/**
 * Collects standard-tier integrity signals for an active attempt, keyed by `attemptId` or `packToken+variantSeed`.
 * Persists counters to `sessionStorage` so a mid-challenge page reload keeps every counter intact.
 */
export function useAttemptSignals(sessionKey: string | null) {
  const stateRef = useRef<StoredSignals>(emptySignals());
  const segmentStartRef = useRef<number>(Date.now());
  const blurredSinceRef = useRef<number | null>(null);
  const keyRef = useRef<string | null>(sessionKey);

  useEffect(() => {
    keyRef.current = sessionKey;
    blurredSinceRef.current = null;
    segmentStartRef.current = Date.now();
    if (!sessionKey) {
      stateRef.current = emptySignals();
      return undefined;
    }
    stateRef.current = readSignals(sessionKey);

    const flush = () => {
      if (!keyRef.current) return;
      const now = Date.now();
      const extraBlur = blurredSinceRef.current !== null ? now - blurredSinceRef.current : 0;
      if (blurredSinceRef.current !== null) blurredSinceRef.current = now;
      stateRef.current = {
        ...stateRef.current,
        blurMs: stateRef.current.blurMs + Math.max(0, extraBlur),
        baseTimeMs: stateRef.current.baseTimeMs + Math.max(0, now - segmentStartRef.current)
      };
      segmentStartRef.current = now;
      writeSignals(keyRef.current, stateRef.current);
    };

    const handleLeaveFocus = () => {
      if (blurredSinceRef.current !== null) return;
      blurredSinceRef.current = Date.now();
      stateRef.current.tabSwitches += 1;
      flush();
    };

    const handleRegainFocus = () => {
      if (blurredSinceRef.current === null) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const elapsed = Math.max(0, Date.now() - blurredSinceRef.current);
      blurredSinceRef.current = null;
      stateRef.current.blurMs += elapsed;
      flush();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') handleLeaveFocus();
      else handleRegainFocus();
    };

    window.addEventListener('blur', handleLeaveFocus);
    window.addEventListener('focus', handleRegainFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', flush);

    return () => {
      flush();
      window.removeEventListener('blur', handleLeaveFocus);
      window.removeEventListener('focus', handleRegainFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', flush);
    };
  }, [sessionKey]);

  const onEditorPaste = useCallback((e: ClipboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    const k = keyRef.current;
    if (!k) return;
    const pastedLen = e.clipboardData?.getData('text')?.length ?? 0;
    stateRef.current.pasteCount += 1;
    stateRef.current.largestPaste = Math.max(stateRef.current.largestPaste, pastedLen);
    writeSignals(k, stateRef.current);
  }, []);

  const onEditorKeyDown = useCallback((e: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    const k = keyRef.current;
    if (!k) return;
    const isCorrection = e.key === 'Backspace' || e.key === 'Delete';
    const isInsert = !e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || e.key === 'Enter' || e.key === 'Tab');
    if (!isCorrection && !isInsert) return;

    const now = Date.now();
    if (stateRef.current.lastKeyAt !== null) {
      const gap = Math.max(0, now - stateRef.current.lastKeyAt);
      stateRef.current.longestPauseMs = Math.max(stateRef.current.longestPauseMs, gap);
      if (gap >= PAUSE_THRESHOLD_MS) stateRef.current.pauseCount += 1;
    }
    stateRef.current.lastKeyAt = now;
    if (isCorrection) stateRef.current.corrections += 1;
    else stateRef.current.keystrokes += 1;
    writeSignals(k, stateRef.current);
  }, []);

  const snapshot = useCallback((): IntegritySignals => {
    const now = Date.now();
    const s = stateRef.current;
    const openBlur = blurredSinceRef.current !== null ? Math.max(0, now - blurredSinceRef.current) : 0;
    const totalTime = s.baseTimeMs + Math.max(0, now - segmentStartRef.current);
    return {
      pasteCount: s.pasteCount,
      largestPaste: s.largestPaste,
      tabSwitches: s.tabSwitches,
      blurMs: Math.round(s.blurMs + openBlur),
      timeMs: Math.round(totalTime),
      keystrokes: s.keystrokes,
      corrections: s.corrections,
      longestPauseMs: Math.round(s.longestPauseMs),
      pauseCount: s.pauseCount
    };
  }, []);

  return {
    onEditorPaste,
    onEditorKeyDown,
    snapshot
  };
}
