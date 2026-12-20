import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async, PageHead, Panel, shortDate } from '../../components/ui';
import { post, useApi } from '../../lib/api';

type Status = 'pending' | 'approved' | 'rejected' | 'all';
interface Row { id: string; displayName: string; email: string; company: string; website: string; about: string; status: string; decisionNote: string; submittedAt: string | null; decidedAt: string | null; jobs: number; invitesSent: number }

/** Admin: approve or reject recruiter companies. Only approved recruiters can invite candidates. */
export default function Recruiters() {
  const { t: tr } = useTranslation();
  const [status, setStatus] = useState<Status>('pending');
  const state = useApi<{ items: Row[]; counts: Record<string, number> }>(`/admin/recruiters?status=${status}`);
  const [error, setError] = useState('');

  const decide = async (r: Row, approve: boolean) => {
    let note = '';
    if (!approve) {
      note = (window.prompt(tr('recruiters.rejectWhy', { company: r.company })) ?? '').trim();
      if (note.length < 3) return;
    }
    setError('');
    try { await post(`/admin/recruiters/${r.id}/decision`, { approve, note }); state.reload(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div className="page">
      <PageHead kicker={tr('recruiters.kicker')} title={tr('recruiters.title')} />
      <p className="small muted" style={{ margin: '0 0 12px' }}>{tr('recruiters.help')}</p>
      <div className="seg" role="tablist" style={{ marginBottom: 12 }}>
        {(['pending', 'approved', 'rejected', 'all'] as Status[]).map((s) => (
          <button key={s} type="button" className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
            {tr(`recruiters.${s}`)}{state.data && s !== 'all' ? ` (${state.data.counts[s] ?? 0})` : ''}
          </button>
        ))}
      </div>
      {error && <div className="small" role="alert" style={{ marginBottom: 8 }}>{error}</div>}
      <Async state={state}>{(d) => d.items.length === 0 ? (
        <Panel title={tr('recruiters.title')}><div className="panel-body small muted">{tr('recruiters.none')}</div></Panel>
      ) : (
        <div className="stack">
          {d.items.map((r) => (
            <Panel key={r.id} title={r.company} aside={r.submittedAt ? shortDate(r.submittedAt) : ''}>
              <div className="panel-body stack">
                <div className="small">{r.displayName} // {r.email}{r.website ? ` // ${r.website}` : ''}</div>
                <div>{r.about}</div>
                <div className="row small">
                  <span className={`badge ${r.status === 'approved' ? 'fill' : 'ghost'}`}>{tr(`recruiters.${r.status}`)}</span>
                  <span className="mono muted">{tr('recruiters.activity', { jobs: r.jobs, invites: r.invitesSent })}</span>
                  {r.decisionNote && <span className="muted">{tr('recruiters.note')}: {r.decisionNote}</span>}
                </div>
                <div className="row">
                  {r.status !== 'approved' && <button type="button" className="btn primary" onClick={() => void decide(r, true)}>{tr('recruiters.approve')}</button>}
                  {r.status !== 'rejected' && <button type="button" className="btn" onClick={() => void decide(r, false)}>{tr('recruiters.reject')}</button>}
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}</Async>
    </div>
  );
}
