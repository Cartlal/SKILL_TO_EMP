import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { LineChart } from '../../components/charts';
import { Async, ErrorBox, LevelBadge, PageHead, Panel, pickLang, shortDate, SourceLabel } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type LocalizedName = { en: string; kn?: string; hi?: string };
interface Detail {
  pseudonym: string;
  roleId: string;
  credential: null | { id: string; status: string; issuedAt: string; signatureValid: boolean };
  skills: { skillId: string; name: LocalizedName; level: number; source: string; evidence: string }[];
  growth: { snapshots: { week: number; levels: Record<string, number> }[]; chainIntact: boolean };
  fit: { score: number; rows: { skillId: string; name: LocalizedName; requiredLevel: number; level: number; state: string }[] };
  integrity: {
    unproctored: boolean;
    tier?: 'standard' | 'secure';
    flags?: string[];
    pasteEvents: number;
    spotCheck: string;
    chainIntact: boolean;
  };
  auditNote: string;
}

/** W4 Candidate detail: evidence, growth, fit and integrity. Each view is written to the audit log. */
export default function Candidate() {
  const { t: tr } = useTranslation();
  const { pseudonym = '' } = useParams();
  const state = useApi<Detail>(`/recruiter/candidates/${encodeURIComponent(pseudonym)}`);
  const { lang } = useAuth();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const shortlist = async (roleId: string, name: string) => {
    try {
      setError(null);
      await post('/recruiter/shortlist', { roleId, pseudonym: name });
      setSaved(true);
    } catch (err) {
      setError(err as Error);
    }
  };

  return (
    <div className="page">
      <Async state={state}>{(d) => {
        const ids = d.skills.slice(0, 2).map((s) => s.skillId);
        const tier = d.integrity.tier ?? 'standard';
        const flags = d.integrity.flags ?? [];
        return (
          <>
            <PageHead kicker={tr('recruiterCandidate.kicker')} title={d.pseudonym}>
              <span className={`badge ${tier === 'secure' ? 'fill' : ''}`.trim()}>
                {tier === 'secure' ? tr('integrity.tierSecure') : tr('integrity.tierStandard')}
              </span>
              {d.credential && (
                <span className="badge fill">
                  {d.credential.status === 'active' ? tr('recruiterCandidate.validCredential') : tr('recruiterCandidate.revoked')}
                </span>
              )}
              {d.credential && <Link className="btn" to={`/verify/${d.credential.id}`}>{tr('recruiterCandidate.verifyLink')}</Link>}
              <button type="button" className="btn primary" disabled={saved} onClick={() => void shortlist(d.roleId, d.pseudonym)}>
                {saved ? tr('recruiterCandidate.shortlisted') : tr('recruiterCandidate.shortlist')}
              </button>
            </PageHead>
            <ErrorBox error={error} />
            <div className="grid g2">
              <Panel title={tr('recruiterCandidate.skillEvidenceTitle')} aside={tr('recruiterCandidate.skillEvidenceAside')}>
                <div className="table-wrap">
                  <table className="t">
                    <thead>
                      <tr>
                        <th>{tr('recruiterCandidate.colSkill')}</th>
                        <th>{tr('recruiterCandidate.colLevel')}</th>
                        <th>{tr('recruiterCandidate.colSource')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.skills.map((s) => (
                        <tr key={s.skillId}>
                          <td>
                            <b>{pickLang(s.name, lang)}</b>
                            <div className="small muted">{s.evidence}</div>
                          </td>
                          <td><LevelBadge level={s.level} /></td>
                          <td><SourceLabel source={s.source} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
              <Panel title={tr('recruiterCandidate.fitTitle')} aside={`${d.fit.score} / 100`}>
                {d.fit.rows.map((r) => (
                  <div key={r.skillId} className="list-row between" style={{ flexWrap: 'wrap' }}>
                    <span>
                      <b>{pickLang(r.name, lang)}</b>{' '}
                      <span className="small muted">
                        {tr('recruiterCandidate.needsLevel', { level: tr(`common.levels.${r.requiredLevel}`) })}
                      </span>
                    </span>
                    <span className={`badge ${r.state === 'gap' ? 'ghost' : r.state === 'above' ? 'fill' : ''}`.trim()}>
                      {tr(`recruiterCandidate.fitStates.${r.state}`, { defaultValue: r.state })}
                    </span>
                  </div>
                ))}
              </Panel>
              <Panel
                title={tr('recruiterCandidate.growthTitle')}
                aside={tr('recruiterCandidate.growthAside', {
                  count: d.growth.snapshots.length,
                  chain: d.growth.chainIntact ? tr('recruiterCandidate.chainIntact') : tr('recruiterCandidate.chainBroken')
                })}
              >
                <div className="panel-body">
                  <LineChart
                    labels={d.growth.snapshots.map((s) => tr('charts.weekShort', { week: s.week }))}
                    series={ids.map((id, i) => ({ name: id, dashed: i > 0, values: d.growth.snapshots.map((s) => s.levels[id] ?? 0) }))}
                  />
                  {ids[0] && (
                    <div className="mono muted">
                      {tr('recruiterCandidate.solidDashed', { first: ids[0], second: ids[1] ?? '-' })}
                    </div>
                  )}
                </div>
              </Panel>
              <div className="stack">
                {d.credential && (
                  <Panel title={tr('recruiterCandidate.credentialTitle')} aside={d.credential.id}>
                    <div className="panel-body stack">
                      <b>{d.credential.signatureValid ? tr('recruiterCandidate.sigValid') : tr('recruiterCandidate.sigInvalid')}</b>
                      <span className="mono muted">
                        {tr('recruiterCandidate.issuedMeta', {
                          date: shortDate(d.credential.issuedAt),
                          state: d.credential.status === 'active' ? tr('recruiterCandidate.notRevoked') : tr('recruiterCandidate.revoked')
                        })}
                      </span>
                    </div>
                  </Panel>
                )}
                <Panel title={tr('recruiterCandidate.integrityTitle')} aside={tr('recruiterCandidate.integrityAside')}>
                  <div className="list-row between">
                    <span>{tr('integrity.tierLabel')}</span>
                    <span className={`badge ${tier === 'secure' ? 'fill' : ''}`.trim()}>
                      {tier === 'secure' ? tr('integrity.tierSecure') : tr('integrity.tierStandard')}
                    </span>
                  </div>
                  {[
                    [tr('recruiterCandidate.takenUnproctored'), d.integrity.unproctored ? tr('recruiterCandidate.noted') : tr('recruiterCandidate.no')],
                    [tr('recruiterCandidate.pasteEvents'), String(d.integrity.pasteEvents)],
                    [tr('recruiterCandidate.spotCheck'), d.integrity.spotCheck],
                    [tr('recruiterCandidate.hashChain'), d.integrity.chainIntact ? tr('recruiterCandidate.intact') : tr('recruiterCandidate.broken')]
                  ].map(([k, v]) => (
                    <div key={k} className="list-row between">
                      <span>{k}</span>
                      <span className="mono">{v}</span>
                    </div>
                  ))}
                  <div className="list-row stack" style={{ gap: 6 }}>
                    <span className="between">
                      <span>{tr('integrity.flagsLabel')}</span>
                      {flags.length === 0 && <span className="mono muted">{tr('integrity.noFlags')}</span>}
                    </span>
                    {flags.map((flag, idx) => (
                      <div key={`${idx}:${flag}`} className="notice small">{flag}</div>
                    ))}
                    <span className="small muted">{tr('integrity.signalsNeverRank')}</span>
                  </div>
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
