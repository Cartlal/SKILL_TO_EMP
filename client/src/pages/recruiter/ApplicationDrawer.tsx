import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  ActionNotice,
  candidateDisplayName,
  ConfirmModal,
  explainError,
  localDateTime,
  PIPELINE_STAGES,
  ScoreDial,
  StageBadge
} from '../../components/RecruiterShared';
import { ErrorBox, LevelBadge, Loading, Panel, pickLang } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  addApplicationNote,
  fetchApplicationDetail,
  moveApplicationStage,
  rateApplication,
  type ApplicationDetail
} from '../../lib/hiringApi';
import { useRecruiterMe } from '../../lib/recruiterMe';

const MOVABLE_TARGETS = PIPELINE_STAGES.filter((s) => s !== 'applied' && s !== 'invited');

export function ApplicationDrawer({
  applicationId,
  onClose,
  onChanged
}: {
  applicationId: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const { can } = useRecruiterMe();
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<ApiError | Error | null>(null);
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmMove, setConfirmMove] = useState<{ stage: string; kind: 'reject' | 'offer' } | null>(null);

  const load = useCallback(async () => {
    if (!applicationId) return;
    setLoading(true);
    setLoadError(null);
    try {
      setDetail(await fetchApplicationDetail(applicationId));
    } catch (err) {
      setLoadError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!applicationId) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmMove) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [applicationId, confirmMove, onClose]);

  if (!applicationId) return null;

  const executeStageMove = async (stage: string, reason?: string, confirm?: boolean) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await moveApplicationStage(applicationId, {
        stage,
        ...(reason ? { reason } : {}),
        ...(confirm ? { confirm: true } : {})
      });
      setDetail(updated);
      setConfirmMove(null);
      setNotice({ kind: 'ok', text: `Moved to ${tr(`hiring.stages.${stage}`, { defaultValue: stage })}.` });
      onChanged();
    } catch (err) {
      const details = err instanceof ApiError ? (err.details as { needsConfirm?: 'reject' | 'offer' } | undefined) : undefined;
      if (err instanceof ApiError && err.status === 409 && details?.needsConfirm) {
        setConfirmMove({ stage, kind: details.needsConfirm });
      } else {
        setConfirmMove(null);
        setNotice({ kind: 'err', text: explainError(err, tr) });
      }
    } finally {
      setBusy(false);
    }
  };

  const requestStageMove = (stage: string) => {
    if (stage === 'rejected') {
      setConfirmMove({ stage: 'rejected', kind: 'reject' });
      return;
    }
    if (stage === 'offered') {
      setConfirmMove({ stage: 'offered', kind: 'offer' });
      return;
    }
    void executeStageMove(stage);
  };

  const handleRate = async (r: number) => {
    setBusy(true);
    try {
      const updated = await rateApplication(applicationId, r);
      setDetail(updated);
      onChanged();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      const updated = await addApplicationNote(applicationId, noteText.trim());
      setDetail(updated);
      setNoteText('');
      onChanged();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const canWrite = can('apps.write');

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label={tr('hiring.applications.drawerTitle')}>
      <div className="drawer-pane">
        <div className="between">
          <span className="mono">{tr('hiring.applications.drawerTitle')}</span>
          <button type="button" className="btn" onClick={onClose}>{tr('hiring.applications.closeDrawer')}</button>
        </div>

        <ActionNotice notice={notice} onClear={() => setNotice(null)} />

        {loadError ? (
          <ErrorBox error={loadError} onRetry={() => void load()} />
        ) : loading || !detail ? (
          <Loading />
        ) : (
          <div className="stack">
            <div>
              <h2 className="display h1">{candidateDisplayName(detail.pseudonym, detail.contact)}</h2>
              {detail.contact && <div className="small">{detail.contact.email}</div>}
              <div className="row" style={{ marginTop: 8 }}>
                <StageBadge stage={detail.stage} />
                <span className="badge ghost">{detail.jobTitle}</span>
                <span className="badge ghost">{tr('hiring.applications.consentBadge', { state: detail.consent })}</span>
                <span className="badge ghost">
                  {detail.source === 'applied' ? tr('hiring.applications.sourceApplied') : tr('hiring.applications.sourceRecruiter')}
                </span>
              </div>
              {detail.stage === 'rejected' && detail.reason && (
                <div className="notice small" style={{ marginTop: 8 }}>Reason: {detail.reason}</div>
              )}
            </div>

            <div className="row">
              <Link className="btn" to={`/recruiter/candidates/${encodeURIComponent(detail.pseudonym)}`}>
                Evidence profile
              </Link>
              {can('interviews.write') && detail.consent === 'accepted' && (
                <Link className="btn" to={`/recruiter/interviews?applicationId=${encodeURIComponent(detail.id)}`} onClick={onClose}>
                  {tr('hiring.applications.shortcutInterview')}
                </Link>
              )}
              {can('offers.write') && detail.consent === 'accepted' && ['interview_done', 'selected', 'offered'].includes(detail.stage) && (
                <Link className="btn primary" to={`/recruiter/offers?applicationId=${encodeURIComponent(detail.id)}`} onClick={onClose}>
                  {tr('hiring.applications.shortcutOffer')}
                </Link>
              )}
            </div>

            <Panel title={tr('hiring.applications.fitBreakdown')}>
              <div className="panel-body stack">
                <ScoreDial score={detail.fit} label="Skill fit" />
                {detail.explanation?.text && <p className="small">{detail.explanation.text}</p>}
                {detail.explanation?.rows.map((r) => (
                  <div key={r.skillId} className="between small">
                    <span>
                      <b>{pickLang(r.name, lang)}</b>
                      {r.must ? ' (must-have)' : ''}
                    </span>
                    <span className="row" style={{ gap: 6 }}>
                      <LevelBadge level={r.level} />
                      <span className="muted">/ req {r.required}</span>
                      <span className={`badge ${r.state === 'gap' ? 'ghost' : 'ok'}`}>{r.state}</span>
                    </span>
                  </div>
                ))}
              </div>
            </Panel>

            {canWrite && (
              <Panel title={tr('hiring.applications.moveStageLabel')}>
                <div className="panel-body stack">
                  <div className="row">
                    {MOVABLE_TARGETS.filter((s) => s !== detail.stage).map((s) => (
                      <button
                        type="button"
                        key={s}
                        className={`btn ${s === 'rejected' ? '' : ''}`.trim()}
                        disabled={busy || detail.stage === 'hired' || detail.stage === 'rejected'}
                        onClick={() => requestStageMove(s)}
                      >
                        {tr(`hiring.stages.${s}`)}
                      </button>
                    ))}
                  </div>
                  <div className="row">
                    <span className="small"><b>{tr('hiring.applications.ratingLabel')}:</b></span>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        type="button"
                        key={n}
                        className={`btn ${(detail.rating ?? 0) >= n ? 'accent' : ''}`.trim()}
                        style={{ minWidth: 38, padding: '6px 10px' }}
                        disabled={busy}
                        onClick={() => void handleRate(n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </Panel>
            )}

            <Panel title={tr('hiring.applications.notesTitle')} aside={`${detail.notes.length}`}>
              <div className="panel-body stack">
                {canWrite && (
                  <div className="row">
                    <input
                      className="input"
                      style={{ flex: 1 }}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder={tr('hiring.applications.notePlaceholder')}
                      aria-label={tr('hiring.applications.notesTitle')}
                    />
                    <button type="button" className="btn primary" disabled={busy || !noteText.trim()} onClick={() => void handleAddNote()}>
                      {tr('hiring.applications.addNoteBtn')}
                    </button>
                  </div>
                )}
                {detail.notes.length === 0 ? (
                  <span className="small muted">No notes yet.</span>
                ) : (
                  detail.notes.map((n, idx) => (
                    <div key={`${n.at}:${idx}`} className="notice small">
                      <div>{n.text}</div>
                      <div className="muted">{n.by} · {localDateTime(n.at)}</div>
                    </div>
                  ))
                )}
              </div>
            </Panel>

            {detail.offer && can('offers.read') && (
              <Panel title={tr('hiring.applications.offerTitle')}>
                <div className="panel-body between small" style={{ flexWrap: 'wrap' }}>
                  <span><b>{detail.offer.designation}</b> · Joining {detail.offer.joiningDate}</span>
                  <span className="badge soft">{detail.offer.status}</span>
                </div>
              </Panel>
            )}

            {detail.interviews.length > 0 && (
              <Panel title={tr('hiring.applications.interviewsTitle')} aside={`${detail.interviews.length}`}>
                {detail.interviews.map((iv) => (
                  <div key={iv.id} className="list-row between small" style={{ flexWrap: 'wrap' }}>
                    <span><b>{localDateTime(iv.scheduledAt)}</b> · {iv.mode} ({iv.durationMin} min)</span>
                    <span className="badge ghost">{iv.status}</span>
                  </div>
                ))}
              </Panel>
            )}

            {detail.messages.length > 0 && (
              <Panel title={tr('hiring.applications.messagesTitle')} aside={tr('hiring.inAppChannel')}>
                {detail.messages.map((m) => (
                  <div key={m.id} className="list-row stack small">
                    <div className="between">
                      <b>{m.subject}</b>
                      <span className="badge ghost">{tr('hiring.inAppChannel')} · {m.status}</span>
                    </div>
                    <div>{m.body}</div>
                    <span className="muted">{m.sentBy} · {localDateTime(m.at)}</span>
                  </div>
                ))}
              </Panel>
            )}

            <Panel title={tr('hiring.applications.historyTitle')}>
              <div className="panel-body stack small">
                {detail.history.map((h, idx) => (
                  <div key={`${h.at}:${idx}`} className="between" style={{ flexWrap: 'wrap' }}>
                    <span>
                      <StageBadge stage={h.stage} /> {h.by ? `by ${h.by}` : ''}
                      {h.reason ? ` - ${h.reason}` : ''}
                    </span>
                    <span className="muted">{localDateTime(h.at)}</span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        )}

        <ConfirmModal
          open={Boolean(confirmMove)}
          title={
            confirmMove?.kind === 'reject'
              ? `${tr('hiring.rejectConfirmTitle')}: ${detail ? candidateDisplayName(detail.pseudonym, detail.contact) : ''}`
              : `${tr('hiring.offerConfirmTitle')}: ${detail ? candidateDisplayName(detail.pseudonym, detail.contact) : ''}`
          }
          body={
            confirmMove?.kind === 'reject'
              ? `Confirm rejection for ${detail ? candidateDisplayName(detail.pseudonym, detail.contact) : 'this candidate'}.`
              : `Move ${detail ? candidateDisplayName(detail.pseudonym, detail.contact) : 'this candidate'} to Offer sent?`
          }
          requireReason={confirmMove?.kind === 'reject'}
          busy={busy}
          onConfirm={(reason) => {
            if (confirmMove) void executeStageMove(confirmMove.stage, reason, true);
          }}
          onCancel={() => setConfirmMove(null)}
        />
      </div>
    </div>
  );
}
