import { Link, useParams } from 'react-router-dom';
import { LineChart } from '../../components/charts';
import { Async, LEVELS, LevelBadge, PageHead, Panel, shortDate, SourceLabel, t } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

interface Detail {
  pseudonym: string; roleId: string;
  credential: null | { id: string; status: string; issuedAt: string; signatureValid: boolean };
  skills: { skillId: string; name: { en: string }; level: number; source: string; evidence: string }[];
  growth: { snapshots: { week: number; levels: Record<string, number> }[]; chainIntact: boolean };
  fit: { score: number; rows: { skillId: string; name: { en: string }; requiredLevel: number; level: number; state: string }[] };
  integrity: { unproctored: boolean; pasteEvents: number; spotCheck: string; chainIntact: boolean };
  auditNote: string;
}

/** W4 Candidate detail: evidence, growth, fit and integrity. Each view is written to the audit log. */
export default function Candidate() {
  const { pseudonym = '' } = useParams();
  const state = useApi<Detail>(`/recruiter/candidates/${encodeURIComponent(pseudonym)}`);
  const { lang } = useAuth();
  return (
    <div className="page">
      <Async state={state}>{(d) => {
        const ids = d.skills.slice(0, 2).map((s) => s.skillId);
        return (
          <>
            <PageHead kicker="Evidence view // College and gender hidden" title={d.pseudonym}>
              {d.credential && <span className="badge fill">{d.credential.status === 'active' ? 'Valid credential' : 'Revoked'}</span>}
              {d.credential && <Link className="btn" to={`/verify/${d.credential.id}`}>Verify link</Link>}
              <button className="btn primary" onClick={() => void post('/recruiter/shortlist', { roleId: d.roleId, pseudonym: d.pseudonym })}>Shortlist</button>
            </PageHead>
            <div className="grid g2">
              <Panel title="Skill evidence" aside="Source // Why this level">
                <table className="t">
                  <thead><tr><th>Skill</th><th>Level</th><th>Source</th></tr></thead>
                  <tbody>{d.skills.map((s) => (
                    <tr key={s.skillId}><td><b>{t(s.name, lang)}</b><div className="small muted">{s.evidence}</div></td><td><LevelBadge level={s.level} /></td><td><SourceLabel source={s.source} /></td></tr>
                  ))}</tbody>
                </table>
              </Panel>
              <Panel title="Fit to job description" aside={`${d.fit.score} / 100`}>
                {d.fit.rows.map((r) => (
                  <div key={r.skillId} className="list-row between">
                    <span><b>{t(r.name, lang)}</b> <span className="small muted">Needs {LEVELS[r.requiredLevel]}</span></span>
                    <span className={`badge ${r.state === 'gap' ? 'ghost' : r.state === 'above' ? 'fill' : ''}`}>{r.state}</span>
                  </div>
                ))}
              </Panel>
              <Panel title="Growth over time" aside={`${d.growth.snapshots.length} snapshots // hash-chain ${d.growth.chainIntact ? 'intact' : 'broken'}`}>
                <div className="panel-body">
                  <LineChart labels={d.growth.snapshots.map((s) => `Wk ${s.week}`)} series={ids.map((id, i) => ({ name: id, dashed: i > 0, values: d.growth.snapshots.map((s) => s.levels[id] ?? 0) }))} />
                  <div className="mono muted">Solid: {ids[0]} // Dashed: {ids[1]}</div>
                </div>
              </Panel>
              <div className="stack">
                {d.credential && (
                  <Panel title="Credential" aside={d.credential.id}>
                    <div className="panel-body stack">
                      <b>{d.credential.signatureValid ? 'Signature valid' : 'Signature invalid'}</b>
                      <span className="mono muted">Issued {shortDate(d.credential.issuedAt)} // Ed25519 // {d.credential.status === 'active' ? 'Not revoked' : 'Revoked'}</span>
                    </div>
                  </Panel>
                )}
                <Panel title="Integrity signals" aside="Context only">
                  {[['Taken unproctored', d.integrity.unproctored ? 'Noted' : 'No'], ['Paste events', String(d.integrity.pasteEvents)], ['Spot-check retest', d.integrity.spotCheck], ['Hash-chain', d.integrity.chainIntact ? 'Intact' : 'Broken']].map(([k, v]) => (
                    <div key={k} className="list-row between"><span>{k}</span><span className="mono">{v}</span></div>
                  ))}
                </Panel>
              </div>
            </div>
            <p className="small muted">{d.auditNote}</p>
          </>
        );
      }}</Async>
    </div>
  );
}
