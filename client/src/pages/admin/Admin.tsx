import { useState } from 'react';
import { Async, ErrorBox, LEVELS, PageHead, Panel, shortDate, Stat, t } from '../../components/ui';
import { patch, post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type L = { en: string; kn?: string; hi?: string };
interface Fairness {
  at: string; sampleSize: number; overallPassRate: number;
  headline: { languageRatio: { value: number; flag: boolean }; deviceRatio: { value: number; flag: boolean }; languageScoreGap: number };
  groups: { dimension: string; group: string; learners: number; passRate: number; ratio: number; flag: boolean }[];
  counterfactual: { sample: string; enScore: number; knScore: number; gap: number }[];
  probeInvariance: { setId: string; scores: number[]; identical: boolean }[];
  limits: string[];
}

/** The API sends rates as percents (57); accept fractions (0.57) too. */
const pct = (n: number) => `${Math.round(n > 1 ? n : n * 100)}%`;

/** W7 Fairness audit: four-fifths rule by group, EN vs KN counterfactual, probe invariance. */
export default function Admin() {
  const state = useApi<Fairness>('/admin/fairness/latest');
  const [error, setError] = useState<Error | null>(null);
  const run = async () => {
    try { state.setData(await post<Fairness>('/admin/fairness/run')); } catch (err) { setError(err as Error); }
  };
  return (
    <div className="page">
      <Async state={state}>{(f) => (
        <>
          <PageHead kicker={`Last run ${shortDate(f.at)} // ${f.sampleSize} learners`} title="Fairness audit">
            <button className="btn primary" onClick={() => void run()}>Run audit now</button>
          </PageHead>
          <ErrorBox error={error} />
          <div className="grid g4">
            <Stat label="Overall pass rate" value={pct(f.overallPassRate)} />
            <Stat inverse={f.headline.languageRatio.flag} label="Language ratio (KN / EN)" value={f.headline.languageRatio.value.toFixed(2)} sub={f.headline.languageRatio.flag ? 'Below 0.80: flagged' : '0.80 rule: passes'} />
            <Stat inverse={f.headline.deviceRatio.flag} label="Device ratio (phone / laptop)" value={f.headline.deviceRatio.value.toFixed(2)} sub={f.headline.deviceRatio.flag ? 'Below 0.80: flagged' : '0.80 rule: passes'} />
            <Stat label="EN vs KN score gap" value={f.headline.languageScoreGap.toFixed(1)} sub="Same answer, two languages" />
          </div>
          <div className="grid g2" style={{ marginTop: 16 }}>
            <Panel title="Pass rate by group" aside="Ratio to best group">
              <table className="t">
                <thead><tr><th>Dimension</th><th>Group</th><th>Learners</th><th>Pass</th><th>Ratio</th></tr></thead>
                <tbody>{f.groups.map((g) => (
                  <tr key={g.dimension + g.group} style={{ fontWeight: g.flag ? 700 : 400 }}>
                    <td className="mono">{g.dimension}</td><td>{g.group}</td><td>{g.learners}</td><td>{pct(g.passRate)}</td>
                    <td>{g.ratio.toFixed(2)} {g.flag && <span className="badge fill">Flag</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </Panel>
            <div className="stack">
              <Panel title="Counterfactual // same answer, EN and KN">
                <table className="t">
                  <thead><tr><th>Sample</th><th>EN</th><th>KN</th><th>Gap</th></tr></thead>
                  <tbody>{f.counterfactual.map((c) => <tr key={c.sample}><td>{c.sample}</td><td>{c.enScore}</td><td>{c.knScore}</td><td>{c.gap}</td></tr>)}</tbody>
                </table>
              </Panel>
              <Panel title="Probe invariance // names and colleges swapped">
                {f.probeInvariance.map((p) => (
                  <div key={p.setId} className="list-row between"><span className="mono">{p.setId}</span><span>{p.scores.join(' / ')}</span><span className={`badge ${p.identical ? 'fill' : ''}`}>{p.identical ? 'Identical' : 'Differs'}</span></div>
                ))}
              </Panel>
            </div>
          </div>
          <Panel title="Limits of this audit" className="" ><ul className="small">{f.limits.map((l) => <li key={l}>{l}</li>)}</ul></Panel>
        </>
      )}</Async>
    </div>
  );
}

interface Items { items: { challengeId: string; title: string; skillId: string; skillName: L; difficulty: number; attempts: number; passRate: number; flag: string }[] }

export function ItemBank() {
  const state = useApi<Items>('/admin/items/stats');
  const { lang } = useAuth();
  return (
    <div className="page">
      <PageHead kicker="Admin // Calibration" title="Item bank" />
      <Async state={state}>{(d) => (
        <Panel title="Challenges" aside={`${d.items.length} items`}>
          <table className="t">
            <thead><tr><th>Item</th><th>Skill</th><th>Difficulty</th><th>Attempts</th><th>Pass</th><th>Flag</th></tr></thead>
            <tbody>{d.items.map((i) => (
              <tr key={i.challengeId}><td><b>{i.title}</b><div className="mono muted">{i.challengeId}</div></td><td>{t(i.skillName, lang)}</td><td>{i.difficulty} / 5</td><td>{i.attempts}</td><td>{pct(i.passRate)}</td><td><span className={`badge ${i.flag === 'ok' ? 'ghost' : 'fill'}`}>{i.flag}</span></td></tr>
            ))}</tbody>
          </table>
        </Panel>
      )}</Async>
    </div>
  );
}

interface Reviews { items: { id: string; pseudonym: string; skillId: string; currentLevel: number; reason: string; status: string; createdAt: string }[] }

export function Reviews() {
  const state = useApi<Reviews>('/admin/reviews');
  const resolve = async (id: string) => {
    await patch(`/admin/reviews/${id}`, { resolution: 'Checked by a reviewer; level confirmed.' });
    await state.reload();
  };
  return (
    <div className="page">
      <PageHead kicker="Admin // Human review" title="Review requests" />
      <Async state={state}>{(d) => (
        <Panel title="Queue" aside={`${d.items.filter((i) => i.status === 'open').length} open`}>
          <table className="t">
            <thead><tr><th>Learner</th><th>Skill</th><th>Level</th><th>Reason</th><th>Opened</th><th /></tr></thead>
            <tbody>{d.items.map((i) => (
              <tr key={i.id}><td>{i.pseudonym}</td><td className="mono">{i.skillId}</td><td>{LEVELS[i.currentLevel]}</td><td className="small">{i.reason}</td><td className="mono">{shortDate(i.createdAt)}</td>
                <td>{i.status === 'open' ? <button className="btn" onClick={() => void resolve(i.id)}>Confirm level</button> : <span className="badge ghost">Resolved</span>}</td></tr>
            ))}</tbody>
          </table>
        </Panel>
      )}</Async>
    </div>
  );
}

interface Audit { total: number; items: { at: string; actor: string; action: string; target: string }[] }

export function AuditLog() {
  const state = useApi<Audit>('/admin/audit-log');
  return (
    <div className="page">
      <PageHead kicker="Admin // Who saw what" title="Audit log" />
      <Async state={state}>{(d) => (
        <Panel title="Events" aside={`${d.total} total`}>
          <table className="t">
            <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th></tr></thead>
            <tbody>{d.items.map((i, n) => <tr key={n}><td className="mono">{new Date(i.at).toLocaleString('en-GB')}</td><td>{i.actor}</td><td className="mono">{i.action}</td><td>{i.target}</td></tr>)}</tbody>
          </table>
        </Panel>
      )}</Async>
    </div>
  );
}
