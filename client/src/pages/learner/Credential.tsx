import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart } from '../../components/charts';
import { Async, ErrorBox, LevelBadge, PageHead, Panel, shortDate, SourceLabel, t } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

interface MyCredential {
  credential: null | {
    id: string; status: 'active' | 'revoked'; issuedAt: string; shareUrl: string; pdfUrl: string; qrUrl: string;
    payload: { holder: { pseudonym: string }; role: { title: string }; skills: { skillId: string; name: { en: string }; level: number; source: string }[] };
  };
  proven: { count: number; required: number };
  growth: { week: number; levels: Record<string, number> }[];
  canIssue: { ok: boolean; reason: string | null };
}

/** M5 Profile and credential. */
export default function Credential() {
  const state = useApi<MyCredential>('/credentials/me');
  const { lang } = useAuth();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const issue = async () => {
    try { await post('/credentials'); await state.reload(); } catch (err) { setError(err as Error); }
  };
  const share = async (url: string) => {
    await navigator.clipboard.writeText(new URL(url, location.origin).toString());
    setCopied(true);
  };

  return (
    <div className="page">
      <Async state={state}>{(d) => {
        const c = d.credential;
        const skillIds = [...new Set(d.growth.flatMap((g) => Object.keys(g.levels)))];
        return (
          <>
            <PageHead kicker="Credential // Signed with Ed25519" title={c?.payload.holder.pseudonym ?? 'No credential yet'}>
              {c && <span className={`badge ${c.status === 'active' ? 'fill' : ''}`}>{c.status === 'active' ? 'Valid' : 'Revoked'}</span>}
              {!c && <button className="btn primary" onClick={() => void issue()} disabled={!d.canIssue.ok}>Issue credential</button>}
            </PageHead>
            {!d.canIssue.ok && d.canIssue.reason && <div className="notice small">{d.canIssue.reason}</div>}
            {c && (
              <div className="grid g2">
                <Panel title="Show to employer" aside={c.id}>
                  <div className="panel-body stack">
                    <div><b>{c.payload.role.title}</b> <span className="mono muted">// Issued {shortDate(c.issuedAt)}</span></div>
                    <p className="small muted">Opens without login. Shows Valid, Tampered or Revoked in under 10 seconds.</p>
                    <div className="row">
                      <button className="btn primary" onClick={() => void share(c.shareUrl)}>{copied ? 'Link copied' : 'Share link'}</button>
                      <Link className="btn" to={`/verify/${c.id}${c.shareUrl.includes('#') ? c.shareUrl.slice(c.shareUrl.indexOf('#')) : ''}`}>Open verify page</Link>
                      <a className="btn" href={c.pdfUrl}>PDF card</a>
                    </div>
                  </div>
                </Panel>
                <Panel title="Proven skills" aside={`${d.proven.count} of ${d.proven.required}`}>
                  {c.payload.skills.map((s) => (
                    <div key={s.skillId} className="list-row between"><span className="row"><b>{t(s.name, lang)}</b><LevelBadge level={s.level} /></span><SourceLabel source={s.source} /></div>
                  ))}
                </Panel>
              </div>
            )}
            <Panel title="Growth timeline" aside={`${d.growth.length} snapshots`} className="">
              <div className="panel-body">
                <LineChart labels={d.growth.map((g) => `Wk ${g.week}`)} series={skillIds.slice(0, 3).map((id, i) => ({ name: id, dashed: i > 0, values: d.growth.map((g) => g.levels[id] ?? 0) }))} />
                <div className="mono muted">Each retest is hash-chained, so history cannot be rewritten.</div>
              </div>
            </Panel>
            <p className="small muted">Issued under unproctored conditions. No college name or marks appear on this credential.</p>
            <ErrorBox error={error} />
          </>
        );
      }}</Async>
    </div>
  );
}
