import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Async, ErrorBox, PageHead, Panel, shortDate } from '../../components/ui';
import { post, useApi } from '../../lib/api';

interface App { id: string; jobTitle: string; company: string; stage: string; source: 'applied' | 'recruiter'; consent: string; reason: string; jobOpen: boolean; appliedAt: string; updatedAt: string; history: { stage: string; at: string }[] }

const TONE: Record<string, string> = { hired: 'ok', offered: 'ok', interviewing: 'soft', invited: 'soft', shortlisted: 'ghost', rejected: 'bad' };

/** Where each application stands. The recruiter's reason is shown after a rejection. */
export default function Applications() {
  const { t: tr } = useTranslation();
  const state = useApi<{ items: App[] }>('/applications/me');
  const [error, setError] = useState<Error | null>(null);
  const withdraw = async (id: string) => {
    setError(null);
    try { state.setData(await post(`/applications/${id}/withdraw`)); } catch (e) { setError(e as Error); }
  };
  return (
    <div className="page">
      <PageHead kicker={tr('jobsBoard.kicker')} title={tr('applications.title')}>
        <Link className="btn" to="/learner/jobs">{tr('applications.browse')}</Link>
      </PageHead>
      <ErrorBox error={error} />
      <Async state={state}>{(d) => d.items.length === 0 ? (
        <Panel title={tr('applications.title')}><div className="panel-body small muted">{tr('applications.none')}</div></Panel>
      ) : (
        <div className="stack">
          {d.items.map((a) => (
            <Panel key={a.id} title={`${a.jobTitle} · ${a.company}`} aside={shortDate(a.updatedAt)}>
              <div className="panel-body stack">
                <div className="row">
                  <span className={`badge ${TONE[a.stage] ?? 'ghost'}`}>{tr(`applications.stage.${a.stage}`)}</span>
                  <span className="badge ghost">{a.source === 'applied' ? tr('applications.youApplied') : tr('applications.theyFound')}</span>
                  {!a.jobOpen && <span className="badge ghost">{tr('applications.jobClosed')}</span>}
                </div>
                {a.stage === 'rejected' && a.reason && <div className="notice">{tr('applications.reason')}: {a.reason}</div>}
                <ol className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                  {a.history.map((h, i) => <li key={i}>{tr(`applications.stage.${h.stage}`)} · {shortDate(h.at)}</li>)}
                </ol>
                {a.stage !== 'rejected' && a.stage !== 'hired' && <div><button type="button" className="btn" onClick={() => void withdraw(a.id)}>{tr('applications.withdraw')}</button></div>}
              </div>
            </Panel>
          ))}
        </div>
      )}</Async>
    </div>
  );
}
