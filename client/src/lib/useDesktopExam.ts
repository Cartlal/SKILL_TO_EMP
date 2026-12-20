import { useCallback, useEffect, useRef, useState } from 'react';
import type { SignedReport } from 'shared';
import {
  endExam,
  isDesktop,
  onExamCloseAttempt,
  onExamFocus,
  onExamScan,
  scanEnvironment,
  startExam,
  type BlockedProcess,
  type UnlistenFn
} from './desktop';

export function useDesktopExam() {
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [scanFailed, setScanFailed] = useState(false);
  const [blocked, setBlocked] = useState<BlockedProcess[]>([]);
  const [checking, setChecking] = useState(false);
  const [examActive, setExamActive] = useState(false);
  const [secureSession, setSecureSession] = useState(false);
  const [blockedWarning, setBlockedWarning] = useState<string[]>([]);
  const [focusLost, setFocusLost] = useState(false);
  const [closePromptOpen, setClosePromptOpen] = useState(false);

  const examActiveRef = useRef(false);
  examActiveRef.current = examActive;
  const pendingStartRef = useRef<((secure: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!isDesktop()) return undefined;
    let cancelled = false;
    const unlisteners: UnlistenFn[] = [];

    void Promise.all([
      onExamScan((scan) => {
        // Every scan replaces the warning, so it disappears once the program is closed.
        if (!cancelled) setBlockedWarning([...new Set(scan.blocked.map((b) => b.name))]);
      }),
      onExamFocus((focused) => {
        if (!cancelled && !focused) setFocusLost(true);
      }),
      onExamCloseAttempt(() => {
        if (!cancelled) setClosePromptOpen(true);
      })
    ]).then((fns) => {
      if (cancelled) fns.forEach((fn) => fn());
      else unlisteners.push(...fns);
    });

    return () => {
      cancelled = true;
      unlisteners.forEach((fn) => fn());
      if (examActiveRef.current) {
        void endExam().catch(() => undefined);
      }
    };
  }, []);

  const prepareStart = useCallback(async (onProceed: (secure: boolean) => Promise<void>) => {
    if (!isDesktop()) {
      setSecureSession(false);
      await onProceed(false);
      return;
    }
    pendingStartRef.current = onProceed;
    setChecking(true);
    try {
      const scan = await scanEnvironment();
      if (scan.blocked.length === 0) {
        setChecklistOpen(false);
        setScanFailed(false);
        setBlocked([]);
        setSecureSession(true);
        await onProceed(true);
      } else {
        setBlocked(scan.blocked);
        setScanFailed(false);
        setChecklistOpen(true);
      }
    } catch {
      setBlocked([]);
      setScanFailed(true);
      setChecklistOpen(true);
    } finally {
      setChecking(false);
    }
  }, []);

  const recheckAndStart = useCallback(async () => {
    const proceed = pendingStartRef.current;
    if (!proceed) return;
    setChecking(true);
    try {
      const scan = await scanEnvironment();
      setBlocked(scan.blocked);
      setScanFailed(false);
      if (scan.blocked.length === 0) {
        setChecklistOpen(false);
        setSecureSession(true);
        await proceed(true);
      }
    } catch {
      setScanFailed(true);
    } finally {
      setChecking(false);
    }
  }, []);

  const continueAtStandard = useCallback(async () => {
    const proceed = pendingStartRef.current;
    setChecklistOpen(false);
    setSecureSession(false);
    if (proceed) await proceed(false);
  }, []);

  const cancelChecklist = useCallback(() => {
    pendingStartRef.current = null;
    setChecklistOpen(false);
  }, []);

  const enterAttempt = useCallback(async (attemptId: string, useSecure: boolean) => {
    setBlockedWarning([]);
    setFocusLost(false);
    setClosePromptOpen(false);
    if (!isDesktop()) {
      setExamActive(false);
      return;
    }
    try {
      // The standard tier is watched too, only without the lock, so a blocked program is still seen and recorded.
      const first = await startExam(attemptId, useSecure);
      setExamActive(true);
      if (first.blocked.length > 0) {
        setBlockedWarning([...new Set(first.blocked.map((b) => b.name))]);
      }
    } catch {
      setExamActive(false);
      setSecureSession(false);
    }
  }, []);

  const finishAttempt = useCallback(async (): Promise<SignedReport | undefined> => {
    if (!isDesktop() || !examActiveRef.current) return undefined;
    setExamActive(false);
    setClosePromptOpen(false);
    try {
      return await endExam();
    } catch {
      return undefined;
    }
  }, []);

  const leaveExam = useCallback(async (onAfterLeave: () => void) => {
    if (isDesktop() && examActiveRef.current) {
      await endExam().catch(() => undefined);
    }
    setExamActive(false);
    setSecureSession(false);
    setClosePromptOpen(false);
    setBlockedWarning([]);
    setFocusLost(false);
    onAfterLeave();
  }, []);

  return {
    checklistOpen,
    scanFailed,
    blocked,
    checking,
    examActive,
    secureSession,
    blockedWarning,
    focusLost,
    closePromptOpen,
    setClosePromptOpen,
    prepareStart,
    recheckAndStart,
    continueAtStandard,
    cancelChecklist,
    enterAttempt,
    finishAttempt,
    leaveExam
  };
}
