import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { IntegritySignals, Project as ProjectData } from 'shared';
import { DesktopExamBanner, DesktopExamChecklist } from '../../components/ExamModeUI';
import { ignoreExamContextMenu } from '../../lib/useAttemptSignals';
import { isDesktop } from '../../lib/desktop';
import { clearStoredGuard, useExamGuard } from '../../lib/useExamGuard';
import { useDesktopExam } from '../../lib/useDesktopExam';
import { ErrorBox, LevelBadge, PageHead, Panel, pickLang } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import {
  getProject,
  rescanProjectRepo,
  startLiveChange,
  submitLiveChange,
  skipProjectQuestion,
  submitProjectAnswer,
  submitProjectRepo
} from '../../lib/learnerApi';
import { useVoiceInput } from '../../lib/useVoiceInput';

const STEP_KEYS = ['submit', 'skills', 'explain', 'live'] as const;

interface VivaDraft {
  text: string;
  inputMode: 'voice' | 'typed';
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Step 4. Locked until the code questions are done, then: start (the server sets the deadline), write the change
 * in the editor, submit, and read the result. The clock is computed from the server deadline, so a refresh keeps it.
 */
function LiveChange({ p, onChange, getSignals }: { p: ProjectData; onChange: (next: ProjectData) => void; getSignals: () => Partial<IntegritySignals> }) {
  const { t: tr } = useTranslation();
  const [starter, setStarter] = useState('');
  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const state = p.liveChange.state;
  const deadline = p.liveChange.deadline;

  // After a refresh the task is still running on the server: ask for it again (starting again keeps the same deadline).
  useEffect(() => {
    if (state !== 'running' || starter) return;
    void startLiveChange(p.id).then((t) => { setStarter(t.starterCode); setCode((c) => c || t.starterCode); }).catch((err) => setError(err as Error));
  }, [state, starter, p.id]);

  useEffect(() => {
    if (state !== 'running' || !deadline) { setSecondsLeft(null); return; }
    const tick = () => setSecondsLeft(Math.max(0, Math.round((new Date(deadline).getTime() - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [state, deadline]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); onChange(await getProject(p.id)); } catch (err) { setError(err as Error); } finally { setBusy(false); }
  };

  return (
    <Panel title={tr('project.liveTitle')} aside={tr('project.stepAside', { num: '04' })}>
      <div className="panel-body stack">
        <b>{p.liveChange.task}</b>
        <p className="small muted">{tr('project.liveHint')}</p>
        <ErrorBox error={error} />
        {state === 'locked' && <div className="notice small">{tr('project.liveLocked')}</div>}
        {state === 'ready' && (
          <div className="stack">
            <div className="between">
              <span className="display h2">{p.liveChange.minutes}:00</span>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void run(async () => { const t = await startLiveChange(p.id); setStarter(t.starterCode); setCode(t.starterCode); })}>
                {tr('project.liveStart')}
              </button>
            </div>
            <div className="small muted">{tr('project.liveStartNote', { minutes: p.liveChange.minutes })}</div>
          </div>
        )}
        {state === 'running' && (
          <div className="stack">
            <div className="between">
              <span className="display h2" role="timer" aria-live="off">{secondsLeft === null ? '--:--' : `${pad(Math.floor(secondsLeft / 60))}:${pad(secondsLeft % 60)}`}</span>
              {secondsLeft === 0 && <span className="badge fill">{tr('project.liveLate')}</span>}
            </div>
            <label className="stack">
              <span className="mono muted">{tr('project.liveEditor')}</span>
              <textarea className="input code" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <div>
              <button type="button" className="btn primary" disabled={busy || !code.trim()} onClick={() => void run(async () => { await submitLiveChange(p.id, code, getSignals()); })}>
                {busy ? tr('project.liveChecking') : tr('project.liveSubmit')}
              </button>
            </div>
          </div>
        )}
        {state === 'done' && p.result && (
          <div className="stack">
            <div className="row" style={{ gap: 24, flexWrap: 'wrap' }}>
              <span><span className="mono muted">{tr('project.resultTests')}</span> <b>{p.result.passed} / {p.result.total}</b></span>
            </div>
            {p.result.credited.length > 0 ? (
              <div className="stack">
                <b>{tr('project.resultCredited')}</b>
                {p.result.credited.map((c) => (
                  <div key={c.skillId} className="between"><span>{c.name.en} <span className="mono muted">{c.skillId}</span></span><LevelBadge level={c.level} /></div>
                ))}
              </div>
            ) : (
              <div className="notice stack">
                <b>{tr('project.resultNone')}</b>
                {p.result.reasons.map((r) => <div key={r} className="small">{r}</div>)}
              </div>
            )}
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <Link className="btn primary" to="/learner">{tr('project.resultDashboard')}</Link>
              <Link className="btn" to="/learner/credential">{tr('project.resultCredential')}</Link>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

/** W2 Prove your project: the second route in, for work the learner already built. */
export default function Project() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const [url, setUrl] = useState('https://github.com/asha-demo/shop-inventory');
  const [p, setP] = useState<ProjectData | null>(null);
  const [drafts, setDrafts] = useState<Record<string, VivaDraft>>({});
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  const handleVivaTranscript = useCallback((transcript: string, key: string) => {
    setDrafts((prev) => {
      const existing = prev[key]?.text.trim() ?? '';
      return {
        ...prev,
        [key]: {
          text: existing ? `${existing} ${transcript}` : transcript,
          inputMode: 'voice'
        }
      };
    });
  }, []);

  const voice = useVoiceInput(lang, handleVivaTranscript);
  const desktopExam = useDesktopExam();

  // Focus mode and camera check cover the whole project proof, from reading the repo to the end of the live change.
  const guardKey = p && p.steps.live !== 'done' ? `project:${p.id}` : null;
  const guard = useExamGuard(guardKey, { enabled: true, cameraRequired: true, fullscreen: !isDesktop() });
  useEffect(() => {
    if (p?.steps.live === 'done') clearStoredGuard(`project:${p.id}`);
  }, [p?.id, p?.steps.live]);

  // The secure session covers the whole project proof: from reading the repo to the end of the live change.
  useEffect(() => {
    if (p?.steps.live === 'done' && desktopExam.examActive) void desktopExam.finishAttempt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.steps.live, desktopExam.examActive]);

  const readRepo = () =>
    void desktopExam.prepareStart(async (secure) => {
      setBusy(true);
      setError(null);
      try {
        const r = await submitProjectRepo(url);
        setP(r);
        await desktopExam.enterAttempt(r.id, secure);
      } catch (err) {
        setError(err as Error);
      } finally {
        setBusy(false);
      }
    });

  const act = async (fn: () => Promise<ProjectData | void>) => {
    setBusy(true);
    setError(null);
    voice.stop();
    try {
      const r = await fn();
      if (r) setP(r);
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  };

  const q = p?.questions.find((x) => x.state === 'open');
  const qKey = q ? `q_${q.n}` : 'q_0';
  const currentDraft = drafts[qKey] ?? { text: '', inputMode: 'typed' as const };
  const isThisQuestionListening = voice.listening && voice.activeKey === qKey;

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
        onLeave={() => void desktopExam.leaveExam(() => undefined)}
      />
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
      <PageHead kicker={tr('project.kicker')} title={tr('project.title')}>
        <span className="badge">{tr('project.readOnly')}</span>
        {p && (
          <button type="button" className="btn" onClick={() => void act(() => rescanProjectRepo(p.id))}>
            {tr('project.rescan')}
          </button>
        )}
      </PageHead>

      {p && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          {STEP_KEYS.map((key, i) => (
            <section key={key} className={`panel stat ${p.steps[key] === 'active' ? 'inverse' : ''}`.trim()} style={{ minHeight: 0 }}>
              <span className="display h2">{String(i + 1).padStart(2, '0')}</span>
              <b>{tr(`project.steps.${key}`)}</b>
              <span className="mono">{tr(`project.stepStates.${p.steps[key]}`, { defaultValue: p.steps[key] })}</span>
            </section>
          ))}
        </div>
      )}

      <div className="grid g2">
        <div className="stack">
          <Panel title={tr('project.repoTitle')} aside={tr('project.stepAside', { num: '01' })}>
            <div className="panel-body stack">
              <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} aria-label={tr('project.githubAria')} />
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={readRepo}
              >
                {tr('project.readRepo')}
              </button>
              {p?.stats && (
                <div className="row">
                  {[
                    [tr('project.statsFiles'), p.stats.files],
                    [tr('project.statsLines'), p.stats.lines.toLocaleString()],
                    [tr('project.statsJs'), `${p.stats.jsPercent}%`]
                  ].map(([l, v]) => (
                    <div key={String(l)}>
                      <div className="display h2">{v}</div>
                      <div className="mono muted">{l}</div>
                    </div>
                  ))}
                </div>
              )}
              <p className="small muted">{tr('project.publicOnlyHint')}</p>
            </div>
          </Panel>
          {p && (
            <Panel title={tr('project.skillsFoundTitle')} aside={tr('project.stepAside', { num: '02' })}>
              {p.detected.length === 0 && <div className="panel-body small muted">{tr('dashboard.emptySkills')}</div>}
              {p.detected.map((d) => (
                <div key={`${d.file}:${d.line}`} className="list-row between" style={{ flexWrap: 'wrap' }}>
                  <span className="row">
                    <b>{d.topic}</b>
                    <span className="small muted">{pickLang(d.name, lang)}</span>
                    <LevelBadge level={d.level} />
                  </span>
                  <span className="mono">{d.file}:{d.line}</span>
                </div>
              ))}
            </Panel>
          )}
        </div>
        {p && (
          <div className="stack">
            {q && (
              <Panel
                title={tr('project.questionTitle', { n: q.n, total: p.questions.length })}
                aside={`${tr('project.stepAside', { num: '03' })} // ${
                  currentDraft.inputMode === 'voice' ? tr('challenge.modeVoice') : tr('challenge.modeTyped')
                }`}
              >
                <div className="panel-body stack">
                  <div className="mono muted">{q.file}</div>
                  <pre className="codeblock">{q.code}</pre>
                  <b>{q.prompt}</b>
                  <textarea
                    className="input"
                    rows={4}
                    value={currentDraft.text}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [qKey]: {
                          text: e.target.value,
                          inputMode: isThisQuestionListening ? 'voice' : 'typed'
                        }
                      }))
                    }
                    placeholder={tr('project.answerPlaceholder')}
                    aria-label={tr('project.answerAria')}
                  />
                  {voice.supported && (
                    <div className="stack" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className={`btn ${isThisQuestionListening ? 'primary' : ''}`.trim()}
                        onClick={() => voice.toggle(qKey)}
                        aria-pressed={isThisQuestionListening}
                      >
                        {isThisQuestionListening ? tr('challenge.micStop') : tr('challenge.micSpeak', { lang: lang.toUpperCase() })}
                      </button>
                      {(isThisQuestionListening || (voice.activeKey === qKey && voice.interimTranscript)) && (
                        <div className="notice small" role="status" aria-live="polite">
                          <span className="mono">{tr('challenge.liveTranscriptLabel')}: </span>
                          <span>{voice.interimTranscript || tr('challenge.micListening', { lang: lang.toUpperCase() })}</span>
                        </div>
                      )}
                      {voice.voiceError && <div className="notice small" role="status">{voice.voiceError}</div>}
                    </div>
                  )}
                  <div className="row">
                    {q.criteria.map((c) => (
                      <span key={c.key} className={`badge ${c.met ? 'fill' : 'ghost'}`}>{c.label}</span>
                    ))}
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => void act(() => skipProjectQuestion(p.id, q.n))}
                    >
                      {tr('project.skip')}
                    </button>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!currentDraft.text.trim() || busy}
                      onClick={() =>
                        void act(() =>
                          submitProjectAnswer(p.id, q.n, {
                            text: currentDraft.text.trim(),
                            lang,
                            inputMode: currentDraft.inputMode
                          })
                        )
                      }
                    >
                      {tr('project.submitAnswer')}
                    </button>
                  </div>
                </div>
              </Panel>
            )}
            {p.questions.some((x) => x.state !== 'open') && (
              <Panel title={tr('project.answersTitle')}>
                <div className="panel-body stack">
                  {p.questions.filter((x) => x.state !== 'open').map((x) => (
                    <div key={x.n} className="notice stack">
                      <div className="small">{x.prompt}</div>
                      {x.state === 'skipped' ? (
                        <span className="badge ghost">{tr('project.skippedLabel')}</span>
                      ) : (
                        <div className="row" style={{ flexWrap: 'wrap' }}>
                          {x.criteria.map((c) => <span key={c.key} className={`badge ${c.met ? 'fill' : 'ghost'}`}>{c.label}</span>)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Panel>
            )}
            <LiveChange p={p} onChange={setP} getSignals={guard.snapshot} />
            <div className="notice small">{tr('project.notice')}</div>
          </div>
        )}
      </div>
      <ErrorBox error={error} />
    </div>
  );
}
