import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { SpotCheck as SpotCheckData } from 'shared';
import { Async, ErrorBox, PageHead, Panel } from '../../components/ui';
import { ApiError, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { answerSpotCheck, type SpotCheckAnswerResult } from '../../lib/learnerApi';
import { useVoiceInput } from '../../lib/useVoiceInput';

/** D-05 Follow-up question screen (spot check) on a line of the learner's own submitted code. */
export default function SpotCheck() {
  const { t: tr } = useTranslation();
  const { id = '' } = useParams();
  const [searchParams] = useSearchParams();
  const attemptParam = searchParams.get('attempt');
  const { lang } = useAuth();

  const state = useApi<SpotCheckData>(id ? `/spot-checks/${encodeURIComponent(id)}` : null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'voice' | 'typed'>('typed');
  const [result, setResult] = useState<SpotCheckAnswerResult | null>(null);
  const [alreadyAnswered, setAlreadyAnswered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const onTranscript = useCallback((chunk: string) => {
    setText((prev) => (prev.trim() ? `${prev.trim()} ${chunk}` : chunk));
    setMode('voice');
  }, []);

  const voice = useVoiceInput(lang, onTranscript);

  const submit = async () => {
    if (!id || !text.trim()) return;
    voice.stop();
    setBusy(true);
    setError(null);
    try {
      const res = await answerSpotCheck(id, { text: text.trim(), lang, inputMode: mode });
      setResult(res);
      await state.reload();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setAlreadyAnswered(true);
        await state.reload();
      } else {
        setError(err as Error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <Async state={state}>{(sc) => {
        const effectiveStatus = result?.status ?? sc.status;
        const isResolved = effectiveStatus !== 'pending' || alreadyAnswered;
        const reviewPath = attemptParam
          ? `/learner/result/${encodeURIComponent(attemptParam)}`
          : `/learner/result?skill=${encodeURIComponent(sc.skillId)}`;

        return (
          <>
            <PageHead kicker={tr('spotCheck.kicker', { skill: sc.skillId })} title={tr('spotCheck.title')}>
              <span className={`badge ${effectiveStatus === 'passed' ? 'fill' : ''}`.trim()}>
                {tr(`spotCheck.status.${effectiveStatus}`)}
              </span>
            </PageHead>

            <div className="grid g2">
              <div className="stack">
                <Panel title={tr('spotCheck.codeTitle')} aside={sc.skillId}>
                  <div className="panel-body stack" style={{ gap: 4 }}>
                    {sc.excerpt.map((line) => (
                      <div
                        key={line.no}
                        className="between"
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          padding: '6px 8px',
                          background: line.asked ? 'var(--surface-alt)' : 'transparent',
                          borderLeft: line.asked ? '3px solid var(--line-strong)' : '3px solid transparent',
                          fontWeight: line.asked ? 700 : 400
                        }}
                      >
                        <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                          <span className="muted" style={{ marginRight: 10 }}>
                            {line.asked ? '>>' : '  '} {String(line.no).padStart(2, '0')}
                          </span>
                          {line.text}
                        </span>
                        {line.asked && <span className="badge fill">{tr('spotCheck.askedLineBadge')}</span>}
                      </div>
                    ))}
                  </div>
                </Panel>
                <Panel title={tr('spotCheck.questionTitle')}>
                  <div className="panel-body"><b>{sc.question}</b></div>
                </Panel>
              </div>

              <div className="stack">
                {!isResolved ? (
                  <Panel
                    title={tr('spotCheck.answerTitle')}
                    aside={mode === 'voice' ? tr('challenge.modeVoice') : tr('challenge.modeTyped')}
                  >
                    <div className="panel-body stack">
                      <textarea
                        className="input"
                        rows={6}
                        value={text}
                        onChange={(e) => {
                          setText(e.target.value);
                          if (!voice.listening) setMode('typed');
                        }}
                        placeholder={tr('spotCheck.placeholder')}
                        aria-label={tr('spotCheck.answerTitle')}
                      />
                      {voice.supported && (
                        <div className="stack" style={{ gap: 8 }}>
                          <button
                            type="button"
                            className={`btn ${voice.listening ? 'primary' : ''}`.trim()}
                            onClick={() => voice.toggle('spot-check')}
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
                        onClick={() => void submit()}
                        disabled={busy || !text.trim()}
                      >
                        {busy ? tr('spotCheck.submitting') : tr('spotCheck.submit')}
                      </button>
                      <p className="small muted">{tr('challenge.languageFairnessNote')}</p>
                      <ErrorBox error={error} />
                    </div>
                  </Panel>
                ) : (
                  <Panel title={tr('spotCheck.answerTitle')} aside={tr(`spotCheck.status.${effectiveStatus}`)}>
                    <div className="panel-body stack">
                      <div className="notice" role="status">
                        {result ? result.message : tr('spotCheck.alreadyAnswered')}
                      </div>
                      {result && result.ticks.length > 0 && (
                        <div className="row">
                          {result.ticks.map((tick) => (
                            <span
                              key={tick.criterion}
                              className={`badge ${tick.met === 'yes' ? 'fill' : tick.met === 'no' ? 'ghost' : ''}`.trim()}
                            >
                              {tick.criterion}: {tr(`result.met.${tick.met}`)}
                            </span>
                          ))}
                        </div>
                      )}
                      {effectiveStatus === 'failed' && (
                        <div className="notice small">{tr('spotCheck.levelUnchangedNote')}</div>
                      )}
                      <div className="row">
                        {effectiveStatus === 'failed' ? (
                          <Link className="btn primary" to={reviewPath}>{tr('spotCheck.requestReviewLink')}</Link>
                        ) : (
                          <Link className="btn primary" to={reviewPath}>{tr('challenge.openResult')}</Link>
                        )}
                        <Link className="btn" to="/learner">{tr('spotCheck.backToDashboard')}</Link>
                      </div>
                    </div>
                  </Panel>
                )}
              </div>
            </div>
          </>
        );
      }}</Async>
    </div>
  );
}
