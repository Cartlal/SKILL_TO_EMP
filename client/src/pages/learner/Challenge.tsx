import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ChallengeItem, Dashboard } from 'shared';
import { DesktopExamBanner, DesktopExamChecklist } from '../../components/ExamModeUI';
import { ErrorBox, PageHead, Panel, pickLang, shortDate } from '../../components/ui';
import { ApiError, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  fetchNextAssessmentItem,
  runPracticeTests,
  startAssessment,
  submitAttempt,
  type PracticeRunResult
} from '../../lib/learnerApi';
import { newUuid, type OfflinePackItem, type QueuedSubmission } from '../../lib/offlineQueue';
import {
  clearStoredSignals,
  exitExamFullscreen,
  ignoreEditorDragDrop,
  ignoreExamContextMenu,
  loadChallengeDraft,
  requestExamFullscreen,
  saveChallengeDraft,
  useAttemptSignals
} from '../../lib/useAttemptSignals';
import { isDesktop } from '../../lib/desktop';
import { clearStoredGuard, useExamGuard } from '../../lib/useExamGuard';
import { useDesktopExam } from '../../lib/useDesktopExam';
import { useOfflineQueue } from '../../lib/useOfflineQueue';
import { useVoiceInput } from '../../lib/useVoiceInput';

function buildSessionKey(
  liveItem: ChallengeItem | null,
  offlineItem: OfflinePackItem | null,
  packToken: string | null
): string | null {
  if (liveItem) return `attempt:${liveItem.attemptId}`;
  if (offlineItem && packToken) return `pack:${packToken}:${offlineItem.challengeId}:${offlineItem.variantSeed}`;
  return null;
}

/** M2 Challenge runner: adaptive items, desktop exam mode, browser/phone signals, voice/typed explanation, offline queue. */
export default function Challenge() {
  const { t: tr } = useTranslation();
  const dash = useApi<Dashboard>('/learners/me/dashboard');
  const available = useApi<{ skillIds: string[] }>('/assessments/skills');
  const { lang } = useAuth();
  const offline = useOfflineQueue();
  const desktopExam = useDesktopExam();

  const initialDraft = useRef(loadChallengeDraft());
  const [skillId, setSkillId] = useState('S02');
  const [item, setItem] = useState<ChallengeItem | null>(() => initialDraft.current?.item ?? null);
  const [offlineIndex, setOfflineIndex] = useState<number | null>(() => initialDraft.current?.offlineIndex ?? null);
  const [code, setCode] = useState(() => initialDraft.current?.code ?? '');
  const [answer, setAnswer] = useState(() => initialDraft.current?.answer ?? '');
  const [explain, setExplain] = useState(() => initialDraft.current?.explain ?? '');
  const [mode, setMode] = useState<'voice' | 'typed'>(() => initialDraft.current?.mode ?? 'typed');
  const [run, setRun] = useState<PracticeRunResult | null>(null);
  const [lastAttempt, setLastAttempt] = useState<string | null>(null);
  const [spotCheckId, setSpotCheckId] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [queuedNotice, setQueuedNotice] = useState(false);
  const [tally, setTally] = useState<boolean[]>([]);
  const [outcome, setOutcome] = useState<{ correct: boolean; passed: number | null; total: number | null } | null>(null);
  const [savingPack, setSavingPack] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const startedIso = useRef(initialDraft.current?.startedIso ?? new Date().toISOString());

  const loadedOfflineItem = offlineIndex !== null ? offline.pack?.items[offlineIndex] ?? null : null;
  const restoredOfflineItem =
    offlineIndex !== null && !offline.pack ? initialDraft.current?.offlineItem ?? null : null;
  const activeOfflineItem =
    loadedOfflineItem &&
    initialDraft.current?.variantSeed !== null &&
    initialDraft.current?.variantSeed !== undefined &&
    initialDraft.current.offlineIndex === offlineIndex &&
    loadedOfflineItem.variantSeed !== initialDraft.current.variantSeed
      ? loadedOfflineItem
      : (loadedOfflineItem ?? restoredOfflineItem);

  const activePackToken = offline.pack?.packToken ?? initialDraft.current?.packToken ?? null;
  const sessionKey = buildSessionKey(item, activeOfflineItem, activePackToken);
  const signals = useAttemptSignals(sessionKey);
  // Focus mode and camera check. The desktop app has its own full-screen exam mode, so only the camera check applies there. Offline packs may skip the camera.
  const guard = useExamGuard(sessionKey, { enabled: true, cameraRequired: activeOfflineItem === null, fullscreen: !isDesktop() });
  const collectSignals = () => ({ ...signals.snapshot(), ...guard.snapshot() });

  useEffect(() => () => exitExamFullscreen(), []);

  useEffect(() => {
    if (
      loadedOfflineItem &&
      initialDraft.current?.variantSeed !== null &&
      initialDraft.current?.variantSeed !== undefined &&
      loadedOfflineItem.variantSeed !== initialDraft.current.variantSeed
    ) {
      initialDraft.current = null;
      setCode(loadedOfflineItem.starterCode ?? '');
      setAnswer('');
      setExplain('');
    }
  }, [loadedOfflineItem]);

  useEffect(() => {
    if (!sessionKey) {
      saveChallengeDraft(null);
      return;
    }
    saveChallengeDraft({
      sessionKey,
      item,
      offlineItem: activeOfflineItem,
      offlineIndex,
      packToken: activePackToken,
      variantSeed: activeOfflineItem?.variantSeed ?? null,
      code,
      answer,
      explain,
      mode,
      lang,
      startedIso: startedIso.current
    });
  }, [activeOfflineItem, activePackToken, answer, code, explain, item, lang, mode, offlineIndex, sessionKey]);

  const handleVoiceTranscript = useCallback((transcript: string) => {
    setExplain((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
    setMode('voice');
  }, []);

  const voice = useVoiceInput(lang, handleVoiceTranscript);

  const resetInputs = (starter: string | null) => {
    voice.stop();
    setCode(starter ?? '');
    setAnswer('');
    setExplain('');
    setMode('typed');
    setRun(null);
    startedIso.current = new Date().toISOString();
  };

  const showLive = async (next: ChallengeItem | null, useSecure = desktopExam.secureSession) => {
    setOfflineIndex(null);
    setItem(next);
    resetInputs(next?.starterCode ?? null);
    if (next) {
      requestExamFullscreen();
      await desktopExam.enterAttempt(next.attemptId, useSecure);
    } else {
      saveChallengeDraft(null);
      exitExamFullscreen();
    }
  };

  const showOfflineItem = (idx: number | null, packItems: OfflinePackItem[]) => {
    setItem(null);
    if (idx === null || !packItems[idx]) {
      setOfflineIndex(null);
      resetInputs(null);
      saveChallengeDraft(null);
      exitExamFullscreen();
      return;
    }
    requestExamFullscreen();
    setOfflineIndex(idx);
    resetInputs(packItems[idx]?.starterCode ?? null);
  };

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  };

  const launchAssessment = (useSecure: boolean) => act(async () => {
    setDone(false);
    setSpotCheckId(null);
    setQueuedNotice(false);
    setOutcome(null);
    setTally([]);
    const d = await startAssessment(skillId);
    await showLive(d.item, useSecure);
  });

  const handleStartClick = () => {
    void desktopExam.prepareStart(launchAssessment);
  };

  const handleDownloadPack = async () => {
    setSavingPack(true);
    setError(null);
    try {
      await offline.savePack();
    } catch (err) {
      setError(err as Error);
    } finally {
      setSavingPack(false);
    }
  };

  const startOffline = () => {
    if (!offline.pack || offline.pack.items.length === 0) return;
    setDone(false);
    setSpotCheckId(null);
    setQueuedNotice(false);
    setError(null);
    showOfflineItem(0, offline.pack.items);
  };

  const practice = () => act(async () => {
    if (item) setRun(await runPracticeTests(item.attemptId, code));
  });

  const submitOffline = () => act(async () => {
    if (offlineIndex === null || !offline.pack) return;
    const packItem = offline.pack.items[offlineIndex];
    if (!packItem) return;
    voice.stop();
    const currentKey = sessionKey;
    const trimmed = explain.trim();
    const entry: QueuedSubmission = {
      clientAttemptId: newUuid(),
      kind: 'pack',
      status: 'waiting',
      skillId: packItem.skillId,
      topic: packItem.topic,
      title: packItem.title,
      packToken: offline.pack.packToken,
      challengeId: packItem.challengeId,
      variantSeed: packItem.variantSeed,
      ...(packItem.type === 'code' ? { code } : { answer }),
      ...(trimmed && { explanation: { text: trimmed, lang, inputMode: mode } }),
      signals: collectSignals(),
      startedAt: startedIso.current,
      finishedAt: new Date().toISOString(),
      resultAttemptId: null,
      reason: null
    };
    await offline.enqueue(entry);
    clearStoredSignals(currentKey);
    clearStoredGuard(currentKey);
    const nextIdx = offlineIndex + 1;
    if (nextIdx < offline.pack.items.length) {
      showOfflineItem(nextIdx, offline.pack.items);
    } else {
      showOfflineItem(null, []);
      setQueuedNotice(true);
    }
  });

  const submitLive = () => act(async () => {
    if (!item) return;
    voice.stop();
    const currentKey = sessionKey;
    const trimmedExplanation = explain.trim();
    const collectedSignals = collectSignals();
    const deviceReport = await desktopExam.finishAttempt();

    const queueFallback = async () => {
      await offline.enqueue({
        clientAttemptId: newUuid(),
        kind: 'live',
        status: 'waiting',
        skillId: item.skillId,
        topic: item.topic,
        title: item.title,
        challengeId: item.challengeId,
        liveAttemptId: item.attemptId,
        ...(item.type === 'code' ? { code } : { answer }),
        ...(trimmedExplanation && { explanation: { text: trimmedExplanation, lang, inputMode: mode } }),
        signals: collectedSignals,
        startedAt: startedIso.current,
        finishedAt: new Date().toISOString(),
        resultAttemptId: null,
        reason: null
      });
      clearStoredSignals(currentKey);
      clearStoredGuard(currentKey);
      setQueuedNotice(true);
      await showLive(null, false);
    };

    if (!offline.online) {
      await queueFallback();
      return;
    }

    try {
      const res = await submitAttempt(item.attemptId, {
        ...(item.type === 'code' ? { code } : { answer }),
        ...(trimmedExplanation && { explanation: { text: trimmedExplanation, lang, inputMode: mode } }),
        signals: collectedSignals,
        ...(deviceReport && { deviceReport })
      });
      clearStoredSignals(currentKey);
      clearStoredGuard(currentKey);
      setLastAttempt(item.attemptId);
      if (typeof res.correct === 'boolean') setTally((t) => [...t, res.correct as boolean]);
      setOutcome(typeof res.correct === 'boolean' ? { correct: res.correct, passed: res.testsPassed ?? null, total: res.testsTotal ?? null } : null);
      if (res.spotCheckId) setSpotCheckId(res.spotCheckId);
      if (!res.hasNext) {
        setDone(true);
        await showLive(null, false);
        return;
      }
      const next = await fetchNextAssessmentItem(item.assessmentId);
      if (next.done) {
        setDone(true);
        await showLive(null, false);
      } else {
        await showLive(next.item, desktopExam.secureSession);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        await queueFallback();
        return;
      }
      throw err;
    }
  });

  useEffect(() => {
    const ready = available.data ? new Set(available.data.skillIds) : null;
    const skills = (dash.data?.skills ?? []).filter((x) => !ready || ready.has(x.skillId));
    const s = skills.find((x) => x.level < x.requiredLevel) ?? skills[0];
    if (s) setSkillId(s.skillId);
    else if (ready && ready.size > 0 && !ready.has(skillId)) setSkillId([...ready][0]!);
  }, [dash.data, available.data]);

  const activeItem = item ?? activeOfflineItem;
  const isOfflineRun = activeOfflineItem !== null;

  if (!activeItem) {
    return (
      <div className="page">
        <PageHead kicker={tr('challenge.kicker')} title={tr('challenge.title')} />
        {done && spotCheckId ? (
          <Panel title={tr('spotCheck.offerTitle')} aside={skillId} className="mt-16">
            <div className="panel-body stack" style={{ marginBottom: 4 }}>
              <p className="small">{tr('spotCheck.offerHint')}</p>
              <div className="row">
                <Link
                  className="btn primary"
                  to={`/learner/spot-check/${encodeURIComponent(spotCheckId)}${lastAttempt ? `?attempt=${encodeURIComponent(lastAttempt)}` : ''}`}
                >
                  {tr('spotCheck.answerNow')}
                </Link>
                {lastAttempt && (
                  <Link className="btn" to={`/learner/result/${lastAttempt}`}>{tr('spotCheck.skipForNow')}</Link>
                )}
              </div>
            </div>
          </Panel>
        ) : done ? (
          <div className="notice row" style={{ marginBottom: 16 }}>
            <b>{tr('challenge.runComplete')}</b>
            <span>{tr('challenge.levelUpdated')}</span>
            {lastAttempt && <Link className="btn primary" to={`/learner/result/${lastAttempt}`}>{tr('challenge.seeWhy')}</Link>}
          </div>
        ) : null}
        {outcome && (
          <div className="notice row" style={{ marginBottom: 16 }} role="status">
            <span className={`badge ${outcome.correct ? 'ok' : 'warn'}`}>{outcome.correct ? tr('challenge.lastCorrect') : tr('challenge.lastNotCorrect')}</span>
            {outcome.total !== null && outcome.total > 0 && <span className="small">{tr('challenge.lastTests', { passed: outcome.passed ?? 0, total: outcome.total })}</span>}
            <span className="small muted">{tr('challenge.tally', { right: tally.filter(Boolean).length, count: tally.length })}</span>
          </div>
        )}
        {queuedNotice && (
          <div className="notice row" style={{ marginBottom: 16 }} role="status">
            <span className="badge fill">{tr('common.offline.waitingToSync')}</span>
            <span>{tr('challenge.queuedSavedNotice')}</span>
          </div>
        )}
        {desktopExam.checklistOpen && (
          <div style={{ marginBottom: 16 }}>
            <DesktopExamChecklist
              blocked={desktopExam.blocked}
              scanFailed={desktopExam.scanFailed}
              checking={desktopExam.checking || busy}
              onRecheck={() => void desktopExam.recheckAndStart()}
              onContinueStandard={() => void desktopExam.continueAtStandard()}
              onCancel={desktopExam.cancelChecklist}
            />
          </div>
        )}
        <div className="grid g2">
          <Panel title={tr('challenge.chooseSkill')} aside={tr('challenge.chooseAside')}>
            <div className="panel-body stack">
              <select className="select" value={skillId} onChange={(e) => setSkillId(e.target.value)} aria-label={tr('challenge.skillAria')}>
                {(dash.data?.skills ?? [{ skillId: 'S02', name: { en: 'JavaScript' }, requiredLevel: 2, level: 0 }]).map((s) => (
                  <option key={s.skillId} value={s.skillId} disabled={available.data ? !available.data.skillIds.includes(s.skillId) : false}>
                    {pickLang(s.name, lang)} ({s.skillId}){available.data && !available.data.skillIds.includes(s.skillId) ? ` - ${tr('challenge.noneYet')}` : ''}
                  </option>
                ))}
              </select>
              <p className="small muted">{tr('challenge.adaptiveHint')}</p>
              <p className="small muted">{tr('integrity.signalsDisclosure')}</p>
              <button
                type="button"
                className="btn primary"
                onClick={handleStartClick}
                disabled={busy || desktopExam.checking || !offline.online}
              >
                {busy || desktopExam.checking ? tr('challenge.starting') : tr('challenge.start')}
              </button>
              <ErrorBox error={error} />
            </div>
          </Panel>

          <Panel
            title={tr('challenge.offlinePackTitle')}
            aside={tr('challenge.offlinePackAside', { count: offline.pack?.items.length ?? 0 })}
          >
            <div className="panel-body stack">
              <p className="small muted">{tr('challenge.offlinePackHint')}</p>
              {offline.pack && (
                <span className="mono muted">{tr('challenge.packExpires', { date: shortDate(offline.pack.expiresAt) })}</span>
              )}
              <div className="row">
                <button type="button" className="btn" onClick={() => void handleDownloadPack()} disabled={savingPack || !offline.online}>
                  {savingPack ? tr('challenge.downloadingPack') : tr('challenge.downloadPack')}
                </button>
                {offline.pack && offline.pack.items.length > 0 && (
                  <button type="button" className="btn primary" onClick={startOffline}>
                    {tr('challenge.startOfflinePack')}
                  </button>
                )}
              </div>
            </div>
          </Panel>
        </div>

        <Panel
          title={tr('challenge.queuePanelTitle')}
          aside={offline.waitingCount > 0 ? tr('common.offline.queuedCount', { count: offline.waitingCount }) : undefined}
          className="mt-16"
        >
          {offline.items.length === 0 ? (
            <div className="panel-body small muted">{tr('challenge.queueEmpty')}</div>
          ) : (
            offline.items.map((q) => (
              <div key={q.clientAttemptId} className="list-row between" style={{ flexWrap: 'wrap' }}>
                <div className="stack" style={{ gap: 4 }}>
                  <span className="row">
                    <b>{pickLang(q.title, lang)}</b>
                    <span className="mono muted">{q.skillId} // {shortDate(q.finishedAt)}</span>
                  </span>
                  {q.status === 'rejected' && q.reason && (
                    <span className="small muted">{tr('common.offline.rejected', { reason: q.reason })}</span>
                  )}
                </div>
                <div className="row">
                  {q.status === 'waiting' && <span className="badge fill">{tr('common.offline.waitingToSync')}</span>}
                  {q.status === 'syncing' && <span className="badge">{tr('common.offline.syncing')}</span>}
                  {q.status === 'synced' && <span className="badge">{tr('common.offline.synced')}</span>}
                  {q.status === 'rejected' && <span className="badge ghost">{tr('common.offline.rejected', { reason: q.reason ?? '-' })}</span>}
                  {q.resultAttemptId && (
                    <Link className="btn" to={`/learner/result/${q.resultAttemptId}`}>{tr('challenge.openResult')}</Link>
                  )}
                </div>
              </div>
            ))
          )}
        </Panel>
      </div>
    );
  }

  const itemIndex = isOfflineRun ? (offlineIndex ?? 0) + 1 : activeItem.index;
  const itemTotal = isOfflineRun ? (offline.pack?.items.length ?? 1) : activeItem.total;

  return (
    <div className="page" onContextMenu={ignoreExamContextMenu}>
      {guard.overlay}
      <DesktopExamBanner
        examActive={desktopExam.examActive}
        secure={desktopExam.secureSession}
        blockedWarning={desktopExam.blockedWarning}
        focusLost={desktopExam.focusLost}
        closePromptOpen={desktopExam.closePromptOpen}
        onStay={() => desktopExam.setClosePromptOpen(false)}
        onLeave={() =>
          void desktopExam.leaveExam(() => {
            clearStoredSignals(sessionKey);
            clearStoredGuard(sessionKey);
            void showLive(null, false);
          })
        }
      />
      {outcome && (
        <div className="notice row" style={{ marginBottom: 16 }} role="status">
          <span className={`badge ${outcome.correct ? 'ok' : 'warn'}`}>{outcome.correct ? tr('challenge.lastCorrect') : tr('challenge.lastNotCorrect')}</span>
          {outcome.total !== null && outcome.total > 0 && <span className="small">{tr('challenge.lastTests', { passed: outcome.passed ?? 0, total: outcome.total })}</span>}
          <span className="small muted">{tr('challenge.tally', { right: tally.filter(Boolean).length, count: tally.length })}</span>
        </div>
      )}
      <PageHead
        kicker={tr(isOfflineRun ? 'challenge.offlineItemKicker' : 'challenge.itemKicker', {
          index: String(itemIndex).padStart(2, '0'),
          total: String(itemTotal).padStart(2, '0')
        })}
        title={pickLang(activeItem.title, lang)}
      >
        {activeItem.untimed && <span className="badge">{tr('challenge.untimed')}</span>}
        <span className="badge fill">{tr('challenge.difficultyBadge', { level: activeItem.difficulty })}</span>
      </PageHead>
      <div className="grid g2">
        <div className="stack">
          <Panel
            title={tr('challenge.taskPanel', { topic: activeItem.topic })}
            aside={[activeItem.prompt.en && 'EN', activeItem.prompt.kn && 'KN', activeItem.prompt.hi && 'HI'].filter(Boolean).join(' | ')}
          >
            <div className="panel-body">{pickLang(activeItem.prompt, lang)}</div>
          </Panel>
          {activeItem.type === 'code' ? (
            <Panel title={activeItem.fileName ?? 'solution.js'} aside={isOfflineRun ? tr('challenge.offlineCodeAside') : tr('challenge.hiddenTestsAside')}>
              <textarea
                className="input code"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={signals.onEditorKeyDown}
                onPaste={signals.onEditorPaste}
                onDrop={ignoreEditorDragDrop}
                onDragOver={ignoreEditorDragDrop}
                aria-label={tr('challenge.yourCodeAria')}
              />
              {!isOfflineRun && (
                <div className="panel-body between" style={{ flexWrap: 'wrap' }}>
                  <button type="button" className="btn" onClick={() => void practice()} disabled={busy || !offline.online}>{tr('challenge.runTests')}</button>
                  {run && (
                    <span className="mono">
                      <b>{tr('challenge.testsPassed', { passed: run.passed, total: run.total })}</b>
                      {run.failed > 0 && ` // ${tr('challenge.testsFailed', { failed: run.failed })}`}
                    </span>
                  )}
                </div>
              )}
            </Panel>
          ) : (
            <Panel title={tr('challenge.yourAnswer')}>
              <div className="panel-body">
                <input
                  className="input"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  onKeyDown={signals.onEditorKeyDown}
                  onPaste={signals.onEditorPaste}
                  onDrop={ignoreEditorDragDrop}
                  onDragOver={ignoreEditorDragDrop}
                  aria-label={tr('challenge.yourAnswer')}
                />
              </div>
            </Panel>
          )}
        </div>
        <Panel title={tr('challenge.explainTitle')} aside={mode === 'voice' ? tr('challenge.modeVoice') : tr('challenge.modeTyped')}>
          <div className="panel-body stack">
            <textarea
              className="input"
              rows={7}
              value={explain}
              onChange={(e) => {
                setExplain(e.target.value);
                if (!voice.listening) setMode('typed');
              }}
              placeholder={tr('challenge.explainPlaceholder')}
              aria-label={tr('challenge.explainAria')}
            />
            {voice.supported && (
              <div className="stack" style={{ gap: 8 }}>
                <button
                  type="button"
                  className={`btn ${voice.listening ? 'primary' : ''}`.trim()}
                  onClick={() => voice.toggle('challenge-explain')}
                  aria-pressed={voice.listening}
                >
                  {voice.listening ? tr('challenge.micStop') : tr('challenge.micSpeak', { lang: lang.toUpperCase() })}
                </button>
                {(voice.listening || voice.interimTranscript) && (
                  <div className="notice small" role="status" aria-live="polite">
                    <span className="mono">{tr('challenge.liveTranscriptLabel')}: </span>
                    <span>{voice.interimTranscript || tr('challenge.micListening', { lang: lang.toUpperCase() })}</span>
                  </div>
                )}
                {voice.voiceError && <div className="notice small" role="status">{voice.voiceError}</div>}
              </div>
            )}
            <button
              type="button"
              className="btn primary block"
              onClick={() => void (isOfflineRun ? submitOffline() : submitLive())}
              disabled={busy || (!isOfflineRun && item?.type === 'code' ? code.trim().length === 0 : !isOfflineRun && item ? answer.trim().length === 0 : false)}
            >
              {busy
                ? tr('challenge.grading')
                : isOfflineRun || !offline.online
                  ? tr('challenge.queueOffline')
                  : tr('challenge.submitAttempt')}
            </button>
            <p className="small muted">{tr('challenge.languageFairnessNote')}</p>
            <ErrorBox error={error} />
          </div>
        </Panel>
      </div>
    </div>
  );
}
