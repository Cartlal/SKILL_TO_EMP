import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project as ProjectData } from 'shared';
import { ErrorBox, LevelBadge, PageHead, Panel, pickLang } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import {
  rescanProjectRepo,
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
    <div className="page">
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
                onClick={() => void act(() => submitProjectRepo(url))}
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
            <Panel title={tr('project.liveTitle')} aside={tr('project.stepAside', { num: '04' })}>
              <div className="panel-body stack">
                <b>{p.liveChange.task}</b>
                <p className="small muted">{tr('project.liveHint')}</p>
                <div className="between">
                  <span className="display h2">{p.liveChange.minutes}:00</span>
                  <span className="badge">{tr(`project.stepStates.${p.liveChange.state}`, { defaultValue: p.liveChange.state })}</span>
                </div>
              </div>
            </Panel>
            <div className="notice small">{tr('project.notice')}</div>
          </div>
        )}
      </div>
      <ErrorBox error={error} />
    </div>
  );
}
