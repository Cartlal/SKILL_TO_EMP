import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActionNotice,
  candidateDisplayName,
  ConfirmModal,
  explainError,
  PIPELINE_STAGES,
  type PipelineStage
} from '../../components/RecruiterShared';
import { ErrorBox, Loading, PageHead } from '../../components/ui';
import { ApiError } from '../../lib/api';
import {
  fetchMyJobs,
  fetchRecruiterApplications,
  moveApplicationStage,
  type ApplicationRow,
  type MyJobRow
} from '../../lib/hiringApi';
import { useRecruiterMe } from '../../lib/recruiterMe';
import { ApplicationDrawer } from './ApplicationDrawer';

const NON_DROP_STAGES = new Set<string>(['applied', 'invited']);

/** N-05 Pipeline board (/recruiter/pipeline): 10 columns, HTML5 drag & drop, and accessible Move-to menu. */
export default function PipelineBoard() {
  const { t: tr } = useTranslation();
  const { can } = useRecruiterMe();
  const canWrite = can('apps.write');

  const [jobId, setJobId] = useState('');
  const [jobs, setJobs] = useState<MyJobRow[]>([]);
  const [items, setItems] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    row: ApplicationRow;
    targetStage: PipelineStage;
    kind: 'reject' | 'offer';
  } | null>(null);

  useEffect(() => {
    void fetchMyJobs().then((d) => setJobs(d.items)).catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRecruiterApplications({
        jobId: jobId || undefined,
        pageSize: 100,
        page: 1
      });
      setItems(res.items);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    void load();
  }, [load]);

  const performMove = async (row: ApplicationRow, targetStage: PipelineStage, reason?: string, confirm?: boolean) => {
    if (NON_DROP_STAGES.has(targetStage)) {
      setNotice({ kind: 'err', text: tr('hiring.pipeline.notDropTarget') });
      return;
    }
    if (row.stage === targetStage) return;

    const prevStage = row.stage;
    setItems((curr) => curr.map((i) => (i.id === row.id ? { ...i, stage: targetStage } : i)));
    setBusy(true);
    setNotice(null);

    try {
      await moveApplicationStage(row.id, {
        stage: targetStage,
        ...(reason ? { reason } : {}),
        ...(confirm ? { confirm: true } : {})
      });
      setPendingConfirm(null);
      setNotice({
        kind: 'ok',
        text: `${candidateDisplayName(row.pseudonym, row.contact)} moved to ${tr(`hiring.stages.${targetStage}`)}.`
      });
    } catch (err) {
      setItems((curr) => curr.map((i) => (i.id === row.id ? { ...i, stage: prevStage } : i)));
      const details = err instanceof ApiError ? (err.details as { needsConfirm?: 'reject' | 'offer' } | undefined) : undefined;
      if (err instanceof ApiError && err.status === 409 && details?.needsConfirm) {
        setPendingConfirm({ row, targetStage, kind: details.needsConfirm });
      } else {
        setPendingConfirm(null);
        setNotice({ kind: 'err', text: explainError(err, tr) });
      }
    } finally {
      setBusy(false);
    }
  };

  const requestMove = (row: ApplicationRow, targetStage: PipelineStage) => {
    if (NON_DROP_STAGES.has(targetStage)) {
      setNotice({ kind: 'err', text: tr('hiring.pipeline.notDropTarget') });
      return;
    }
    if (targetStage === 'rejected') {
      setPendingConfirm({ row, targetStage: 'rejected', kind: 'reject' });
      return;
    }
    if (targetStage === 'offered') {
      setPendingConfirm({ row, targetStage: 'offered', kind: 'offer' });
      return;
    }
    void performMove(row, targetStage);
  };

  return (
    <div className="page" style={{ maxWidth: 1600 }}>
      <PageHead kicker={tr('hiring.pipeline.kicker')} title={tr('hiring.pipeline.title')}>
        <select
          className="select"
          style={{ width: 220 }}
          value={jobId}
          aria-label={tr('hiring.overview.allJobs')}
          onChange={(e) => setJobId(e.target.value)}
        >
          <option value="">{tr('hiring.overview.allJobs')}</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
      </PageHead>

      <p className="small muted" style={{ marginTop: -8, marginBottom: 14 }}>{tr('hiring.pipeline.hint')}</p>
      <ActionNotice notice={notice} onClear={() => setNotice(null)} />

      {error ? (
        <ErrorBox error={error} onRetry={() => void load()} />
      ) : loading ? (
        <Loading />
      ) : (
        <div className="pipe-board" role="region" aria-label={tr('hiring.pipeline.title')}>
          {PIPELINE_STAGES.map((stage) => {
            const colItems = items.filter((i) => i.stage === stage);
            const dropAllowed = canWrite && !NON_DROP_STAGES.has(stage);
            return (
              <section
                key={stage}
                className={`pipe-col ${overStage === stage && dropAllowed ? 'drop-over' : ''}`.trim()}
                onDragOver={(e) => {
                  if (!dropAllowed) return;
                  e.preventDefault();
                  if (overStage !== stage) setOverStage(stage);
                }}
                onDragLeave={() => {
                  if (overStage === stage) setOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setOverStage(null);
                  const id = e.dataTransfer.getData('text/plain') || dragId;
                  setDragId(null);
                  if (!dropAllowed || !id) return;
                  const row = items.find((i) => i.id === id);
                  if (row) requestMove(row, stage);
                }}
              >
                <div className="between">
                  <b className="small">{tr(`hiring.stages.${stage}`)}</b>
                  <span className="badge ghost">{colItems.length}</span>
                </div>
                {colItems.length === 0 ? (
                  <div className="small muted" style={{ padding: '12px 4px' }}>{tr('hiring.pipeline.emptyCol')}</div>
                ) : (
                  colItems.map((card) => {
                    const locked = card.stage === 'hired' || card.stage === 'rejected';
                    return (
                      <article
                        key={card.id}
                        className="pipe-card"
                        draggable={canWrite && !locked}
                        onDragStart={(e) => {
                          setDragId(card.id);
                          e.dataTransfer.setData('text/plain', card.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDragId(null);
                          setOverStage(null);
                        }}
                      >
                        <div className="between" style={{ gap: 6 }}>
                          <button
                            type="button"
                            style={{ background: 'none', border: 0, padding: 0, fontWeight: 700, cursor: 'pointer', textAlign: 'left' }}
                            onClick={() => setActiveId(card.id)}
                          >
                            {candidateDisplayName(card.pseudonym, card.contact)}
                          </button>
                          <span className="badge ghost">Fit {card.fit}</span>
                        </div>
                        <div className="small muted">{card.jobTitle}</div>
                        <div className="row small muted" style={{ gap: 8 }}>
                          <span>{new Date(card.appliedAt).toLocaleDateString()}</span>
                          {card.rating && <span>Rating {card.rating}/5</span>}
                          <span>{tr('hiring.pipeline.notesCount', { count: card.notesCount })}</span>
                        </div>
                        {canWrite && !locked && (
                          <select
                            className="select"
                            style={{ minHeight: 36, padding: '4px 8px', fontSize: 12 }}
                            value=""
                            disabled={busy}
                            aria-label={`${tr('hiring.pipeline.moveTo')} ${card.pseudonym}`}
                            onChange={(e) => {
                              const next = e.target.value as PipelineStage;
                              if (next) requestMove(card, next);
                            }}
                          >
                            <option value="">{tr('hiring.pipeline.moveTo')}</option>
                            {PIPELINE_STAGES.filter((s) => !NON_DROP_STAGES.has(s) && s !== card.stage).map((s) => (
                              <option key={s} value={s}>{tr(`hiring.stages.${s}`)}</option>
                            ))}
                          </select>
                        )}
                      </article>
                    );
                  })
                )}
              </section>
            );
          })}
        </div>
      )}

      <ApplicationDrawer
        applicationId={activeId}
        onClose={() => setActiveId(null)}
        onChanged={() => void load()}
      />

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={
          pendingConfirm?.kind === 'reject'
            ? `${tr('hiring.rejectConfirmTitle')}: ${pendingConfirm ? candidateDisplayName(pendingConfirm.row.pseudonym, pendingConfirm.row.contact) : ''}`
            : `${tr('hiring.offerConfirmTitle')}: ${pendingConfirm ? candidateDisplayName(pendingConfirm.row.pseudonym, pendingConfirm.row.contact) : ''}`
        }
        body={
          pendingConfirm
            ? `Move ${candidateDisplayName(pendingConfirm.row.pseudonym, pendingConfirm.row.contact)} to ${tr(`hiring.stages.${pendingConfirm.targetStage}`)}?`
            : ''
        }
        requireReason={pendingConfirm?.kind === 'reject'}
        busy={busy}
        onConfirm={(reason) => {
          if (pendingConfirm) void performMove(pendingConfirm.row, pendingConfirm.targetStage, reason, true);
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
