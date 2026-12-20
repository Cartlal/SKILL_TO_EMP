import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async, PageHead, Panel, pickLang, shortDate } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type Name = { en: string; kn?: string; hi?: string };
interface Invite { id: string; jobTitle: string; from: string; roleTitle: string; message: string; skills: { name: Name; minLevel: number; must: boolean }[]; openings: number; status: 'pending' | 'accepted' | 'declined'; willShare: string[]; sentAt: string; respondedAt: string | null }

/** Invites from recruiters. Nothing about the learner is shared unless they accept. */
export default function Invites() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const state = useApi<{ items: Invite[]; pending: number }>('/invites/me');
  const [error, setError] = useState('');
  const answer = async (id: string, accept: boolean) => {
    setError('');
    try { state.setData(await post(`/invites/${id}/respond`, { accept })); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <div className="page">
      <PageHead kicker={tr('invites.kicker')} title={tr('invites.title')} />
      <p className="small muted" style={{ margin: '0 0 12px' }}>{tr('invites.help')}</p>
      {error && <div className="small" role="alert">{error}</div>}
      <Async state={state}>{(d) => d.items.length === 0 ? (
        <Panel title={tr('invites.title')}><div className="panel-body small muted">{tr('invites.none')}</div></Panel>
      ) : (
        <div className="stack">
          {d.items.map((i) => (
            <Panel key={i.id} title={i.jobTitle} aside={shortDate(i.sentAt)}>
              <div className="panel-body stack">
                <div className="small">{tr('invites.from', { from: i.from })} // {i.roleTitle} // {tr('invites.openings', { count: i.openings })}</div>
                <div>“{i.message}”</div>
                <div className="row small">{i.skills.map((s, k) => <span key={k} className={`badge ${s.must ? 'fill' : 'ghost'}`}>{pickLang(s.name, lang)} {s.minLevel}+</span>)}</div>
                {i.status === 'pending' ? (
                  <>
                    <div className="small">{tr('invites.share', { what: i.willShare.map((w) => tr(`invites.${w}`)).join(' + ') })}</div>
                    <div className="row">
                      <button type="button" className="btn primary" onClick={() => void answer(i.id, true)}>{tr('invites.accept')}</button>
                      <button type="button" className="btn" onClick={() => void answer(i.id, false)}>{tr('invites.decline')}</button>
                    </div>
                  </>
                ) : (
                  <span className={`badge ${i.status === 'accepted' ? 'fill' : 'ghost'}`}>{i.status === 'accepted' ? tr('invites.acceptedOn', { date: shortDate(i.respondedAt ?? i.sentAt) }) : tr('invites.declined')}</span>
                )}
              </div>
            </Panel>
          ))}
        </div>
      )}</Async>
    </div>
  );
}
