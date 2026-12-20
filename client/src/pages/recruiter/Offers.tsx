import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  ActionNotice,
  candidateDisplayName,
  ConfirmModal,
  explainError
} from '../../components/RecruiterShared';
import { ErrorBox, Loading, PageHead, Panel, shortDate } from '../../components/ui';
import type { ApiError } from '../../lib/api';
import {
  createOffer,
  fetchRecruiterApplications,
  fetchRecruiterOffers,
  triggerOfferAction,
  type ApplicationRow,
  type OfferItem,
  type OfferStatus
} from '../../lib/hiringApi';
import { useRecruiterMe } from '../../lib/recruiterMe';

const OFFER_TONE: Record<OfferStatus, string> = {
  draft: 'ghost',
  sent: 'soft',
  accepted: 'ok',
  declined: 'bad',
  expired: 'ghost',
  withdrawn: 'ghost'
};

/** Lean MVP Offers workspace (/recruiter/offers): draft, send in-app, and withdraw offers with confirmation. */
export default function Offers() {
  const { t: tr } = useTranslation();
  const { can } = useRecruiterMe();
  const [searchParams] = useSearchParams();
  const prefillAppId = searchParams.get('applicationId') ?? '';

  const canRead = can('offers.read');
  const canWrite = can('offers.write');
  const canSend = can('offers.send');

  const [items, setItems] = useState<OfferItem[]>([]);
  const [candidates, setCandidates] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(Boolean(prefillAppId));
  const [applicationId, setApplicationId] = useState(prefillAppId);
  const [designation, setDesignation] = useState('');
  const [salary, setSalary] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [period, setPeriod] = useState<'year' | 'month'>('year');
  const [joiningDate, setJoiningDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [conditions, setConditions] = useState('');

  const [pendingAction, setPendingAction] = useState<{ offer: OfferItem; action: 'send' | 'withdraw' } | null>(null);

  const load = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [offersRes, appsRes] = await Promise.all([
        fetchRecruiterOffers(),
        fetchRecruiterApplications({ pageSize: 100, page: 1 })
      ]);
      setItems(offersRes.items);
      setCandidates(
        appsRes.items.filter(
          (a) => a.consent === 'accepted' && ['interview_done', 'selected', 'offered'].includes(a.stage)
        )
      );
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void load();
  }, [load]);

  const contactByApp = useMemo(() => {
    const map = new Map<string, ApplicationRow['contact']>();
    candidates.forEach((c) => map.set(c.id, c.contact));
    return map;
  }, [candidates]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const numericSalary = Number(salary);
    if (!applicationId || designation.trim().length < 2 || Number.isNaN(numericSalary) || numericSalary < 0 || !joiningDate) {
      setNotice({ kind: 'err', text: 'Select a candidate, enter a designation (2+ characters), valid compensation, and joining date.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await createOffer({
        applicationId,
        designation: designation.trim(),
        salary: numericSalary,
        currency: currency.trim().toUpperCase() || 'INR',
        period,
        joiningDate,
        ...(validUntil ? { validUntil } : {}),
        conditions: conditions.trim()
      });
      setFormOpen(false);
      setDesignation('');
      setSalary('');
      setJoiningDate('');
      setValidUntil('');
      setConditions('');
      setNotice({ kind: 'ok', text: tr('hiring.offers.createdNotice') });
      await load();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setBusy(true);
    setNotice(null);
    try {
      await triggerOfferAction(pendingAction.offer.id, pendingAction.action);
      const kindText = pendingAction.action === 'send' ? tr('hiring.offers.sentNotice') : tr('hiring.offers.withdrawnNotice');
      setPendingAction(null);
      setNotice({ kind: 'ok', text: kindText });
      await load();
    } catch (err) {
      setPendingAction(null);
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  if (!canRead) {
    return (
      <div className="page">
        <PageHead kicker={tr('hiring.offers.kicker')} title={tr('hiring.offers.title')} />
        <Panel title={tr('hiring.offers.title')}>
          <div className="panel-body small muted">Your team role does not have permission to view offers.</div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHead kicker={tr('hiring.offers.kicker')} title={tr('hiring.offers.title')}>
        {canWrite && (
          <button type="button" className="btn primary" onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? tr('hiring.cancelBtn') : tr('hiring.offers.newBtn')}
          </button>
        )}
      </PageHead>

      <div className="notice small" style={{ marginBottom: 16 }}>
        {tr('hiring.offers.confidentialNote')}
      </div>

      <ActionNotice notice={notice} onClear={() => setNotice(null)} />

      {formOpen && canWrite && (
        <Panel title={tr('hiring.offers.newBtn')} className="mt-16">
          <form className="panel-body stack" onSubmit={(e) => void handleCreate(e)}>
            {candidates.length === 0 ? (
              <div className="notice small">{tr('hiring.offers.noCandidates')}</div>
            ) : (
              <label className="stack small" style={{ gap: 4 }}>
                <b>{tr('hiring.offers.candidate')}</b>
                <select className="select" value={applicationId} onChange={(e) => setApplicationId(e.target.value)} required>
                  <option value="">Select candidate...</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {candidateDisplayName(c.pseudonym, c.contact)} - {c.jobTitle} ({tr(`hiring.stages.${c.stage}`)})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="grid g2">
              <label className="stack small" style={{ gap: 4 }}>
                <b>{tr('hiring.offers.designation')}</b>
                <input className="input" value={designation} onChange={(e) => setDesignation(e.target.value)} minLength={2} maxLength={100} required />
              </label>
              <label className="stack small" style={{ gap: 4 }}>
                <b>{tr('hiring.offers.salary')}</b>
                <input className="input" type="number" min={0} step="1" value={salary} onChange={(e) => setSalary(e.target.value)} required />
              </label>
            </div>
            <div className="grid g4">
              <label className="stack small" style={{ gap: 4 }}>
                <b>{tr('hiring.offers.currency')}</b>
                <input className="input" value={currency} maxLength={3} onChange={(e) => setCurrency(e.target.value.toUpperCase())} required />
              </label>
              <label className="stack small" style={{ gap: 4 }}>
                <b>{tr('hiring.offers.period')}</b>
                <select className="select" value={period} onChange={(e) => setPeriod(e.target.value as 'year' | 'month')}>
                  <option value="year">{tr('hiring.offers.periodYear')}</option>
                  <option value="month">{tr('hiring.offers.periodMonth')}</option>
                </select>
              </label>
              <label className="stack small" style={{ gap: 4 }}>
                <b>{tr('hiring.offers.joiningDate')}</b>
                <input className="input" type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} required />
              </label>
              <label className="stack small" style={{ gap: 4 }}>
                <b>{tr('hiring.offers.validUntil')}</b>
                <input className="input" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </label>
            </div>
            <label className="stack small" style={{ gap: 4 }}>
              <b>{tr('hiring.offers.conditions')}</b>
              <textarea className="input" rows={2} maxLength={1000} value={conditions} onChange={(e) => setConditions(e.target.value)} />
            </label>
            <div className="row">
              <button type="submit" className="btn primary" disabled={busy || candidates.length === 0}>
                {tr('hiring.offers.saveDraft')}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => setFormOpen(false)}>
                {tr('hiring.cancelBtn')}
              </button>
            </div>
          </form>
        </Panel>
      )}

      <div className="mt-16">
        {error ? (
          <ErrorBox error={error} onRetry={() => void load()} />
        ) : loading ? (
          <Loading />
        ) : items.length === 0 ? (
          <Panel title={tr('hiring.offers.title')}>
            <div className="panel-body small muted">{tr('hiring.offers.empty')}</div>
          </Panel>
        ) : (
          <Panel title={tr('hiring.offers.title')} aside={`${items.length}`}>
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>{tr('hiring.applications.colCandidate')}</th>
                    <th>{tr('hiring.applications.colJob')}</th>
                    <th>{tr('hiring.offers.designation')}</th>
                    <th>{tr('hiring.offers.salary')}</th>
                    <th>{tr('hiring.offers.joiningDate')}</th>
                    <th>{tr('hiring.applications.colStage')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((o) => {
                    const display = candidateDisplayName(o.pseudonym, contactByApp.get(o.applicationId) ?? null);
                    return (
                      <tr key={o.id}>
                        <td><b>{display}</b></td>
                        <td>{o.jobTitle}</td>
                        <td>{o.designation}</td>
                        <td>
                          {o.currency} {o.salary.toLocaleString()} / {o.period}
                        </td>
                        <td className="small muted">{shortDate(o.joiningDate)}</td>
                        <td><span className={`badge ${OFFER_TONE[o.status]}`}>{o.status}</span></td>
                        <td>
                          <div className="row" style={{ gap: 6 }}>
                            {o.status === 'draft' && canSend && (
                              <button
                                type="button"
                                className="btn primary"
                                disabled={busy}
                                onClick={() => setPendingAction({ offer: o, action: 'send' })}
                              >
                                {tr('hiring.offers.sendBtn')}
                              </button>
                            )}
                            {(o.status === 'draft' || o.status === 'sent') && canWrite && (
                              <button
                                type="button"
                                className="btn"
                                disabled={busy}
                                onClick={() => setPendingAction({ offer: o, action: 'withdraw' })}
                              >
                                {tr('hiring.offers.withdrawBtn')}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>

      <ConfirmModal
        open={Boolean(pendingAction)}
        title={
          pendingAction?.action === 'send'
            ? tr('hiring.offers.sendConfirmTitle')
            : tr('hiring.offers.withdrawConfirmTitle')
        }
        body={
          pendingAction
            ? tr(
                pendingAction.action === 'send'
                  ? 'hiring.offers.sendConfirmBody'
                  : 'hiring.offers.withdrawConfirmBody',
                {
                  designation: pendingAction.offer.designation,
                  target: candidateDisplayName(
                    pendingAction.offer.pseudonym,
                    contactByApp.get(pendingAction.offer.applicationId) ?? null
                  )
                }
              )
            : ''
        }
        confirmLabel={pendingAction?.action === 'send' ? tr('hiring.offers.sendBtn') : tr('hiring.offers.withdrawBtn')}
        busy={busy}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
