import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBox, LevelBadge, LEVELS, Loading, PageHead, Panel, t } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

interface Role { id: string; title: string; openPosts: number; required: { skillId: string; minLevel: number; name: { en: string } | null }[] }
interface Card { rank: number; pseudonym: string; credentialStatus: string; unproctored: boolean; chips: { skillId: string; name: { en: string }; level: number }[]; evidenceSources: string[]; fit: number }
interface Result { total: number; blind: boolean; cards: Card[]; parsedNeed: null | { skills: { skillId: string; minLevel: number }[]; unmatched: string[] } }

/** W3 Recruiter search: filter by proven level, blind by default, ranked by fit. */
export default function Search() {
  const roles = useApi<{ roles: Role[] }>('/roles');
  const { lang } = useAuth();
  const [roleId, setRoleId] = useState('J02');
  const [filters, setFilters] = useState<{ skillId: string; minLevel: number; name: string }[]>([]);
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [blind, setBlind] = useState(true);
  const [includeProject, setIncludeProject] = useState(true);
  const [need, setNeed] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [shortlisted, setShortlisted] = useState<Set<string>>(new Set());
  const role = roles.data?.roles.find((r) => r.id === roleId);

  useEffect(() => {
    if (role) setFilters(role.required.map((q) => ({ skillId: q.skillId, minLevel: q.minLevel, name: q.name?.en ?? q.skillId })));
  }, [role]);

  const search = async () => {
    setError(null);
    try {
      setRes(await post<Result>('/recruiter/search', { roleId, skills: filters.map(({ skillId, minLevel }) => ({ skillId, minLevel })), verifiedOnly, includeProject, blind, ...(need.trim() && { need: need.trim() }) }));
    } catch (err) { setError(err as Error); }
  };
  useEffect(() => { if (role) void search(); }, [role]); // eslint-disable-line react-hooks/exhaustive-deps

  const shortlist = async (pseudonym: string) => {
    await post('/recruiter/shortlist', { roleId, pseudonym });
    setShortlisted(new Set([...shortlisted, pseudonym]));
  };

  return (
    <div className="page">
      <PageHead kicker={`${role?.title ?? 'Role'} // ${role?.openPosts ?? 0} open posts`} title="Candidate search">
        {blind && <span className="badge fill">Blind mode on</span>}
        <a className="btn" href="/api/recruiter/shortlist/export.csv">Export shortlist</a>
      </PageHead>
      <div className="grid g-side">
        <Panel title="Filters" aside={<button className="btn" style={{ padding: '3px 8px' }} onClick={() => role && setFilters(role.required.map((q) => ({ skillId: q.skillId, minLevel: q.minLevel, name: q.name?.en ?? q.skillId })))}>Reset</button>}>
          <div className="panel-body stack">
            <label className="field"><span className="mono">Role</span>
              <select className="select" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.data?.roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            </label>
            <label className="field"><span className="mono">Describe the need (optional)</span>
              <input className="input" value={need} onChange={(e) => setNeed(e.target.value)} placeholder="JS developer who speaks Kannada" />
            </label>
            <span className="mono">Proven skill, minimum level</span>
            {filters.map((f, i) => (
              <div key={f.skillId} className="between">
                <span className="small">{f.name}</span>
                <select className="select" style={{ width: 130 }} value={f.minLevel} onChange={(e) => setFilters(filters.map((x, j) => (j === i ? { ...x, minLevel: Number(e.target.value) } : x)))}>
                  {LEVELS.map((l, n) => <option key={l} value={n}>&gt;= {n === 0 ? 'Any' : l}</option>)}
                </select>
              </div>
            ))}
            <label className="check"><input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} /><span><b>Verified only</b><br /><span className="small muted">Signed credential required</span></span></label>
            <label className="check"><input type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} /><span><b>Blind mode</b><br /><span className="small muted">Hides name, college, gender</span></span></label>
            <label className="check"><input type="checkbox" checked={includeProject} onChange={(e) => setIncludeProject(e.target.checked)} /><span><b>Project-verified</b><br /><span className="small muted">Include submitted projects</span></span></label>
            <button className="btn primary block" onClick={() => void search()}>Apply filters</button>
          </div>
        </Panel>
        <div className="stack">
          <ErrorBox error={error} />
          {!res ? <Loading /> : (
            <>
              <div className="between"><span><span className="display h2">{res.total}</span> <span className="mono">candidates // ranked by fit to job description</span></span><span className="mono">Sort: Fit score</span></div>
              {res.parsedNeed && res.parsedNeed.unmatched.length > 0 && <div className="notice small">Could not match: {res.parsedNeed.unmatched.join(', ')}</div>}
              {res.cards.map((c) => (
                <section key={c.pseudonym} className="panel">
                  <div className="panel-body between">
                    <div className="stack" style={{ minWidth: 0 }}>
                      <div className="row"><span className="mono muted">{String(c.rank).padStart(2, '0')}</span><b>{c.pseudonym}</b>
                        <span className={`badge ${c.credentialStatus === 'valid' ? 'fill' : ''}`}>{c.credentialStatus}</span>
                        {c.unproctored && <span className="badge ghost">Unproctored</span>}
                      </div>
                      <div className="row">{c.chips.map((ch) => <span key={ch.skillId} className="row small">{t(ch.name, lang)} <LevelBadge level={ch.level} /></span>)}</div>
                      <span className="mono muted">Evidence: {c.evidenceSources.map((s) => s.replace('-verified', '')).join(' + ')} // college hidden</span>
                    </div>
                    <div className="stack" style={{ textAlign: 'right' }}>
                      <div><span className="big">{c.fit}</span><div className="mono">Fit score</div></div>
                      <Link className="btn" to={`/recruiter/candidates/${encodeURIComponent(c.pseudonym)}`}>View evidence</Link>
                      <button className="btn" onClick={() => void shortlist(c.pseudonym)} disabled={shortlisted.has(c.pseudonym)}>{shortlisted.has(c.pseudonym) ? 'Shortlisted' : 'Shortlist'}</button>
                    </div>
                  </div>
                </section>
              ))}
              <p className="small muted">Blind mode is on by default. Integrity signals are shown as context and never reject anyone automatically.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
