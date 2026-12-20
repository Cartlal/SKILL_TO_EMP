import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ConfirmModal, localDateTime } from '../../components/RecruiterShared';
import { Async, ErrorBox, PageHead, Panel, shortDate } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import {
  fetchMyInterviews,
  fetchMyOffers,
  respondToOffer,
  type LearnerInterviewItem,
  type LearnerOfferItem
} from '../../lib/hiringApi';

interface App {
  id: string;
  jobTitle: string;
  company: string;
  stage: string;
  source: 'applied' | 'recruiter';
  consent: string;
  reason: string;
  jobOpen: boolean;
  appliedAt: string;
  updatedAt: string;
  history: { stage: string; at: string }[];
}

const TONE: Record<string, string> = {
  applied: 'ghost',
  review: 'ghost',
  shortlisted: 'soft',
  invited: 'soft',
  interviewing: 'soft',
  interview_done: 'soft',
  selected: 'ok',
  offered: 'ok',
  hired: 'ok',
  rejected: 'bad'
};

/** Learner applications (/learner/applications): all 10 stages, scheduled interviews, and incoming job offers. */
export default function Applications() {
  const { t: tr } = useTranslation();
  const state = useApi<{ items: App[] }>('/applications/me');
  const [interviews, setInterviews] = useState<LearnerInterviewItem[]>([]);
  const [offers, setOffers] = useState<LearnerOfferItem[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingOffer, setPendingOffer] = useState<{ offer: LearnerOfferItem; accept: boolean } | null>(null);

  const loadExtras = useCallback(async () => {
    const [ivRes, ofRes] = await Promise.allSettled([fetchMyInterviews(), fetchMyOffers()]);
    if (ivRes.status === 'fulfilled') setInterviews(ivRes.value.items);
    if (ofRes.status === 'fulfilled') setOffers(ofRes.value.items);
  }, []);

  useEffect(() => {
    void loadExtras();
  }, [loadExtras]);

  const withdraw = async (id: string) => {
    setError(null);
    try {
      state.setData(await post(`/applications/${id}/withdraw`));
    } catch (e) {
      setError(e as Error);
    }
  };

  const confirmOfferResponse = async () => {
    if (!pendingOffer) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await respondToOffer(pendingOffer.offer.id, pendingOffer.accept);
      setOffers(updated.items);
      setPendingOffer(null);
      state.reload();
    } catch (e) {
      setPendingOffer(null);
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  };

  const stageLabel = (s: string) =>
    tr(`applications.stage.${s}`, { defaultValue: tr(`hiring.stages.${s}`, { defaultValue: s }) });

  return (
    <div className="page">
      <PageHead kicker={tr('jobsBoard.kicker')} title={tr('applications.title')}>
        <Link className="btn" to="/learner/jobs">{tr('applications.browse')}</Link>
      </PageHead>
      <ErrorBox error={error} />

      {offers.length > 0 && (
        <Panel title={tr('applications.offersTitle')} aside={`${offers.length}`} className="mt-16">
          <div className="panel-body stack">
            {offers.map((o) => (
              <div key={o.id} className="notice stack">
                <div className="between" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <b>{o.designation}</b> · {o.company} ({o.jobTitle})
                  </div>
                  <span className={`badge ${o.status === 'accepted' ? 'ok' : o.status === 'declined' ? 'bad' : 'soft'}`}>
                    {o.status}
                  </span>
                </div>
                <div className="small">
                  <b>{o.currency} {o.salary.toLocaleString()} / {o.period}</b>
                  {' · '}
                  {tr('applications.joiningDate', { date: shortDate(o.joiningDate) })}
                  {o.validUntil ? ` · ${tr('applications.validUntil', { date: shortDate(o.validUntil) })}` : ''}
                </div>
                {o.conditions && <div className="small muted">{o.conditions}</div>}
                {o.status === 'sent' && (
                  <div className="row">
                    <button
                      type="button"
                      className="btn primary"
                      disabled={busy}
                      onClick={() => setPendingOffer({ offer: o, accept: true })}
                    >
                      {tr('applications.acceptOffer')}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => setPendingOffer({ offer: o, accept: false })}
                    >
                      {tr('applications.declineOffer')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {interviews.length > 0 && (
        <Panel title={tr('applications.interviewsTitle')} aside={`${interviews.length}`} className="mt-16">
          <div className="panel-body stack">
            {interviews.map((iv) => (
              <div key={iv.id} className="list-row stack small">
                <div className="between" style={{ flexWrap: 'wrap' }}>
                  <b>{iv.jobTitle}</b>
                  <span className="badge soft">{iv.status}</span>
                </div>
                <div>
                  {localDateTime(iv.scheduledAt)} · {iv.mode} ({iv.durationMin} min)
                  {iv.location ? ` · ${iv.location}` : ''}
                </div>
                {iv.instructions && <div className="muted">{iv.instructions}</div>}
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="mt-16">
        <Async state={state}>{(d) => d.items.length === 0 ? (
          <Panel title={tr('applications.title')}><div className="panel-body small muted">{tr('applications.none')}</div></Panel>
        ) : (
          <div className="stack">
            {d.items.map((a) => (
              <Panel key={a.id} title={`${a.jobTitle} · ${a.company}`} aside={shortDate(a.updatedAt)}>
                <div className="panel-body stack">
                  <div className="row">
                    <span className={`badge ${TONE[a.stage] ?? 'ghost'}`}>{stageLabel(a.stage)}</span>
                    <span className="badge ghost">{a.source === 'applied' ? tr('applications.youApplied') : tr('applications.theyFound')}</span>
                    {!a.jobOpen && <span className="badge ghost">{tr('applications.jobClosed')}</span>}
                  </div>
                  {a.stage === 'rejected' && a.reason && <div className="notice">{tr('applications.reason')}: {a.reason}</div>}
                  <ol className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                    {a.history.map((h, i) => <li key={i}>{stageLabel(h.stage)} · {shortDate(h.at)}</li>)}
                  </ol>
                  {a.stage !== 'rejected' && a.stage !== 'hired' && (
                    <div>
                      <button type="button" className="btn" onClick={() => void withdraw(a.id)}>
                        {tr('applications.withdraw')}
                      </button>
                    </div>
                  )}
                </div>
              </Panel>
            ))}
          </div>
        )}</Async>
      </div>

      <ConfirmModal
        open={Boolean(pendingOffer)}
        title={
          pendingOffer?.accept
            ? tr('applications.acceptConfirmTitle')
            : tr('applications.declineConfirmTitle')
        }
        body={
          pendingOffer
            ? tr(
                pendingOffer.accept
                  ? 'applications.acceptConfirmBody'
                  : 'applications.declineConfirmBody',
                { designation: pendingOffer.offer.designation, company: pendingOffer.offer.company }
              )
            : ''
        }
        confirmLabel={pendingOffer?.accept ? tr('applications.acceptOffer') : tr('applications.declineOffer')}
        busy={busy}
        onConfirm={() => void confirmOfferResponse()}
        onCancel={() => setPendingOffer(null)}
      />
    </div>
  );
}
