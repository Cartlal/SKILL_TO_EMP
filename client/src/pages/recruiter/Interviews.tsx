import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  ActionNotice,
  candidateDisplayName,
  ConfirmModal,
  explainError,
  localDateTime
} from '../../components/RecruiterShared';
import { ErrorBox, Loading, PageHead, Panel } from '../../components/ui';
import type { ApiError } from '../../lib/api';
import {
  createInterview,
  fetchRecruiterApplications,
  fetchRecruiterInterviews,
  submitInterviewFeedback,
  updateInterview,
  type ApplicationRow,
  type InterviewItem
} from '../../lib/hiringApi';
import { useRecruiterMe } from '../../lib/recruiterMe';

function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(monthKey: string, delta: number): string {
  const parts = monthKey.split('-');
  const y = Number(parts[0] ?? 2026);
  const m = Number(parts[1] ?? 1);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildCalendarDays(monthKey: string): { dateStr: string; day: number; inMonth: boolean }[] {
  const parts = monthKey.split('-');
  const year = Number(parts[0] ?? 2026);
  const month = Number(parts[1] ?? 1) - 1;
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday = 0
  const cells: { dateStr: string; day: number; inMonth: boolean }[] = [];
  for (let i = -startOffset; i < 42 - startOffset; i += 1) {
    const d = new Date(year, month, 1 + i);
    const pad = (n: number) => String(n).padStart(2, '0');
    cells.push({
      dateStr: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      day: d.getDate(),
      inMonth: d.getMonth() === month
    });
  }
  return cells;
}

/** N-06 Interviews (/recruiter/interviews): month calendar, phone list, scheduling, rescheduling, and feedback. */
export default function Interviews() {
  const { t: tr } = useTranslation();
  const { can } = useRecruiterMe();
  const [searchParams] = useSearchParams();
  const prefillAppId = searchParams.get('applicationId') ?? '';

  const [month, setMonth] = useState(currentMonthKey);
  const [items, setItems] = useState<InterviewItem[]>([]);
  const [candidates, setCandidates] = useState<ApplicationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(Boolean(prefillAppId));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [applicationId, setApplicationId] = useState(prefillAppId);
  const [dtLocal, setDtLocal] = useState('');
  const [durationMin, setDurationMin] = useState(45);
  const [mode, setMode] = useState<'online' | 'offline' | 'telephone'>('online');
  const [location, setLocation] = useState('');
  const [interviewers, setInterviewers] = useState<string[]>([]);
  const [chipDraft, setChipDraft] = useState('');
  const [instructions, setInstructions] = useState('');

  const [cancelTarget, setCancelTarget] = useState<InterviewItem | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<InterviewItem | null>(null);
  const [fbRating, setFbRating] = useState(4);
  const [fbRecommend, setFbRecommend] = useState<'yes' | 'maybe' | 'no'>('yes');
  const [fbNotes, setFbNotes] = useState('');

  const canWrite = can('interviews.write');
  const canFeedback = can('interviews.feedback');

  useEffect(() => {
    void fetchRecruiterApplications({ pageSize: 100, page: 1 })
      .then((res) => setCandidates(res.items.filter((a) => a.consent === 'accepted')))
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRecruiterInterviews(month);
      setItems(res.items);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const openScheduleNew = () => {
    setEditingId(null);
    setApplicationId(prefillAppId || candidates[0]?.id || '');
    setDtLocal('');
    setDurationMin(45);
    setMode('online');
    setLocation('');
    setInterviewers([]);
    setChipDraft('');
    setInstructions('');
    setFormOpen(true);
  };

  const openReschedule = (iv: InterviewItem) => {
    setEditingId(iv.id);
    setApplicationId(iv.applicationId);
    setDtLocal(toLocalInputValue(iv.scheduledAt));
    setDurationMin(iv.durationMin);
    setMode(iv.mode);
    setLocation(iv.location);
    setInterviewers(iv.interviewers);
    setChipDraft('');
    setInstructions(iv.instructions);
    setFormOpen(true);
  };

  const addChip = () => {
    const clean = chipDraft.trim();
    if (!clean || interviewers.length >= 8 || interviewers.includes(clean)) return;
    setInterviewers([...interviewers, clean]);
    setChipDraft('');
  };

  const saveForm = async () => {
    if ((!editingId && !applicationId) || !dtLocal) return;
    const iso = new Date(dtLocal).toISOString();
    setBusy(true);
    setNotice(null);
    try {
      if (editingId) {
        await updateInterview(editingId, {
          scheduledAt: iso,
          durationMin: Math.max(10, Math.min(480, durationMin)),
          mode,
          location: location.trim(),
          interviewers,
          instructions: instructions.trim()
        });
        setNotice({ kind: 'ok', text: 'Interview rescheduled.' });
      } else {
        await createInterview({
          applicationId,
          scheduledAt: iso,
          durationMin: Math.max(10, Math.min(480, durationMin)),
          mode,
          location: location.trim(),
          interviewers,
          instructions: instructions.trim()
        });
        setNotice({ kind: 'ok', text: 'Interview scheduled.' });
      }
      setFormOpen(false);
      setEditingId(null);
      await load();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelInterview = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      await updateInterview(cancelTarget.id, { status: 'cancelled' });
      setCancelTarget(null);
      setNotice({ kind: 'ok', text: 'Interview cancelled.' });
      await load();
    } catch (err) {
      setCancelTarget(null);
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFeedback = async () => {
    if (!feedbackTarget) return;
    setBusy(true);
    try {
      await submitInterviewFeedback(feedbackTarget.id, {
        rating: fbRating,
        recommend: fbRecommend,
        notes: fbNotes.trim()
      });
      setFeedbackTarget(null);
      setNotice({ kind: 'ok', text: 'Interview feedback saved.' });
      await load();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const calendarCells = useMemo(() => buildCalendarDays(month), [month]);
  const byDate = useMemo(() => {
    const map = new Map<string, InterviewItem[]>();
    items.forEach((iv) => {
      const d = new Date(iv.scheduledAt);
      const pad = (n: number) => String(n).padStart(2, '0');
      const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const list = map.get(key) ?? [];
      list.push(iv);
      map.set(key, list);
    });
    return map;
  }, [items]);

  return (
    <div className="page">
      <PageHead kicker={tr('hiring.interviews.kicker')} title={tr('hiring.interviews.title')}>
        <div className="row">
          <button type="button" className="btn" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
            {tr('hiring.interviews.prevMonth')}
          </button>
          <b className="code-text">{month}</b>
          <button type="button" className="btn" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
            {tr('hiring.interviews.nextMonth')}
          </button>
        </div>
        {canWrite && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              if (formOpen) setFormOpen(false);
              else openScheduleNew();
            }}
          >
            {formOpen ? tr('jobs.cancel') : tr('hiring.interviews.scheduleBtn')}
          </button>
        )}
      </PageHead>

      <ActionNotice notice={notice} onClear={() => setNotice(null)} />

      {formOpen && canWrite && (
        <Panel title={editingId ? tr('hiring.interviews.reschedule') : tr('hiring.interviews.scheduleBtn')} className="mt-16">
          <div className="panel-body stack">
            {!editingId && (
              <label className="field">
                <span className="field-label">{tr('hiring.interviews.candidate')} *</span>
                {candidates.length === 0 ? (
                  <div className="notice small">{tr('hiring.interviews.noAcceptedCandidates')}</div>
                ) : (
                  <select className="select" value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
                    <option value="">Select candidate...</option>
                    {candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {candidateDisplayName(c.pseudonym, c.contact)} - {c.jobTitle}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            )}

            <div className="grid g3">
              <label className="field">
                <span className="field-label">{tr('hiring.interviews.dateTime')} *</span>
                <input className="input" type="datetime-local" value={dtLocal} onChange={(e) => setDtLocal(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.interviews.duration')}</span>
                <input className="input" type="number" min={10} max={480} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value) || 45)} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.interviews.mode')}</span>
                <select className="select" value={mode} onChange={(e) => setMode(e.target.value as 'online' | 'offline' | 'telephone')}>
                  <option value="online">Online</option>
                  <option value="offline">Offline (in-person)</option>
                  <option value="telephone">Telephone</option>
                </select>
              </label>
            </div>

            <label className="field">
              <span className="field-label">
                {mode === 'offline' ? tr('hiring.interviews.locationOffline') : tr('hiring.interviews.locationOnline')}
              </span>
              <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
            </label>

            <div className="field">
              <span className="field-label">{tr('hiring.interviews.interviewers')}</span>
              <div className="chip-input-row" style={{ marginBottom: 8 }}>
                {interviewers.map((person) => (
                  <span key={person} className="badge soft">
                    {person}{' '}
                    <button
                      type="button"
                      aria-label={`Remove ${person}`}
                      style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', marginLeft: 4 }}
                      onClick={() => setInterviewers(interviewers.filter((x) => x !== person))}
                    >
                      x
                    </button>
                  </span>
                ))}
              </div>
              <div className="row">
                <input
                  className="input"
                  style={{ flex: 1 }}
                  value={chipDraft}
                  onChange={(e) => setChipDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addChip();
                    }
                  }}
                  placeholder="Panel member name or role"
                />
                <button type="button" className="btn" onClick={addChip}>{tr('hiring.interviews.addInterviewer')}</button>
              </div>
            </div>

            <label className="field">
              <span className="field-label">{tr('hiring.interviews.instructions')}</span>
              <textarea className="input" rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            </label>

            <div className="row">
              <button
                type="button"
                className="btn primary"
                disabled={busy || !dtLocal || (!editingId && !applicationId)}
                onClick={() => void saveForm()}
              >
                {tr('hiring.interviews.saveSchedule')}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => setFormOpen(false)}>
                {tr('jobs.cancel')}
              </button>
            </div>
          </div>
        </Panel>
      )}

      <div className="mt-16 stack">
        {error ? (
          <ErrorBox error={error} onRetry={() => void load()} />
        ) : loading ? (
          <Loading />
        ) : (
          <>
            <Panel title={`Calendar · ${month}`} className="cal-desktop-only">
              <div className="panel-body">
                <div className="cal-grid" style={{ marginBottom: 6 }}>
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                    <div key={d} className="mono muted" style={{ textAlign: 'center' }}>{d}</div>
                  ))}
                </div>
                <div className="cal-grid">
                  {calendarCells.map((cell) => {
                    const dayItems = byDate.get(cell.dateStr) ?? [];
                    return (
                      <div key={cell.dateStr} className={`cal-cell ${cell.inMonth ? '' : 'muted-day'}`.trim()}>
                        <span className="small muted">{cell.day}</span>
                        {dayItems.map((iv) => (
                          <button
                            type="button"
                            key={iv.id}
                            className="cal-pill"
                            onClick={() => {
                              if (canWrite && iv.status !== 'cancelled') openReschedule(iv);
                            }}
                            title={`${candidateDisplayName(iv.pseudonym, iv.contact)} - ${iv.jobTitle}`}
                          >
                            {new Date(iv.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{' '}
                            {candidateDisplayName(iv.pseudonym, iv.contact)}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </Panel>

            <Panel title={tr('hiring.interviews.title')} aside={`${items.length}`}>
              {items.length === 0 ? (
                <div className="panel-body small muted">{tr('hiring.interviews.emptyMonth')}</div>
              ) : (
                items.map((iv) => (
                  <div key={iv.id} className="list-row stack">
                    <div className="between" style={{ flexWrap: 'wrap' }}>
                      <div>
                        <b>{candidateDisplayName(iv.pseudonym, iv.contact)}</b> · <span>{iv.jobTitle}</span>
                        <div className="small muted">
                          {localDateTime(iv.scheduledAt)} · {iv.durationMin} min · {iv.mode}
                          {iv.location ? ` · ${iv.location}` : ''}
                        </div>
                      </div>
                      <span className={`badge ${iv.status === 'cancelled' ? 'bad' : iv.feedback ? 'ok' : 'soft'}`}>
                        {iv.status}
                      </span>
                    </div>
                    {iv.interviewers.length > 0 && (
                      <div className="row small">
                        <span className="muted">Panel:</span>
                        {iv.interviewers.map((p) => <span key={p} className="badge ghost">{p}</span>)}
                      </div>
                    )}
                    {iv.instructions && <div className="small">{iv.instructions}</div>}
                    {iv.feedback && (
                      <div className="notice small">
                        <b>Feedback:</b> {iv.feedback.rating}/5 · Recommend: {iv.feedback.recommend}
                        {iv.feedback.notes ? ` - ${iv.feedback.notes}` : ''}
                      </div>
                    )}
                    {iv.history.length > 0 && (
                      <div className="small muted">
                        {tr('hiring.interviews.historyLabel')}:{' '}
                        {iv.history.map((h) => `${h.action ?? h.status ?? 'updated'} (${localDateTime(h.at)})`).join(' -> ')}
                      </div>
                    )}
                    <div className="row">
                      {canWrite && iv.status !== 'cancelled' && (
                        <>
                          <button type="button" className="btn" onClick={() => openReschedule(iv)}>
                            {tr('hiring.interviews.reschedule')}
                          </button>
                          <button type="button" className="btn" onClick={() => setCancelTarget(iv)}>
                            {tr('hiring.interviews.cancelBtn')}
                          </button>
                        </>
                      )}
                      {canFeedback && iv.status !== 'cancelled' && (
                        <button
                          type="button"
                          className="btn primary"
                          onClick={() => {
                            setFeedbackTarget(iv);
                            setFbRating(iv.feedback?.rating ?? 4);
                            setFbRecommend(iv.feedback?.recommend ?? 'yes');
                            setFbNotes(iv.feedback?.notes ?? '');
                          }}
                        >
                          {tr('hiring.interviews.feedbackBtn')}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </Panel>
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={tr('hiring.interviews.cancelConfirmTitle')}
        body={tr('hiring.interviews.cancelConfirmBody', {
          target: cancelTarget ? candidateDisplayName(cancelTarget.pseudonym, cancelTarget.contact) : ''
        })}
        confirmLabel={tr('hiring.interviews.cancelBtn')}
        busy={busy}
        onConfirm={() => void handleCancelInterview()}
        onCancel={() => setCancelTarget(null)}
      />

      {feedbackTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={tr('hiring.interviews.feedbackTitle')}>
          <div className="modal-card">
            <h2 className="display h2">
              {tr('hiring.interviews.feedbackTitle')}: {candidateDisplayName(feedbackTarget.pseudonym, feedbackTarget.contact)}
            </h2>
            <div className="row">
              <span className="field-label">Rating:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  key={n}
                  className={`btn ${fbRating === n ? 'accent' : ''}`.trim()}
                  onClick={() => setFbRating(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <label className="field">
              <span className="field-label">{tr('hiring.interviews.recommendLabel')}</span>
              <select className="select" value={fbRecommend} onChange={(e) => setFbRecommend(e.target.value as 'yes' | 'maybe' | 'no')}>
                <option value="yes">{tr('hiring.interviews.recommend.yes')}</option>
                <option value="maybe">{tr('hiring.interviews.recommend.maybe')}</option>
                <option value="no">{tr('hiring.interviews.recommend.no')}</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Notes</span>
              <textarea className="input" rows={3} value={fbNotes} onChange={(e) => setFbNotes(e.target.value)} />
            </label>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" disabled={busy} onClick={() => setFeedbackTarget(null)}>
                {tr('hiring.confirmCancel')}
              </button>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void handleSaveFeedback()}>
                {tr('hiring.interviews.saveFeedback')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
