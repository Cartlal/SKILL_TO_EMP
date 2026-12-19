import { Link } from 'react-router-dom';
import type { Dashboard as DashboardData } from 'shared';
import { LineChart, Radar } from '../../components/charts';
import { Async, Bar, LevelBadge, PageHead, Panel, SourceLabel, Stat, t } from '../../components/ui';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

/** W1 Learner dashboard (M6 on phones). */
export default function Dashboard() {
  const state = useApi<DashboardData>('/learners/me/dashboard');
  const { lang } = useAuth();
  return (
    <div className="page">
      <Async state={state}>{(d) => (
        <>
          <PageHead kicker={`${d.learner.role.title} // Day ${d.learner.day}`} title="Mission dashboard">
            {d.offlinePack.saved > 0 && <span className="badge">Offline ready</span>}
            <Link className="btn primary" to="/learner/challenge">Take a challenge</Link>
          </PageHead>

          <div className="grid g4">
            <Stat inverse label="Job readiness" value={`${Math.round(d.readiness.percent)}%`} sub={`${d.readiness.provenCount} of ${d.readiness.requiredCount} skills proven`}>
              <Bar value={d.readiness.percent} />
            </Stat>
            <Stat label="Verified skills now" value={d.verified.total} sub={`Challenge ${d.verified.challenge} // Project ${d.verified.project}`} />
            <Stat label="Next milestone" value={d.nextMilestone ? `W${d.nextMilestone.week}` : '-'} sub={d.nextMilestone?.title ?? 'All milestones done'} />
            <Stat label="Active credential" value={d.activeCredential ? 1 : 0} sub={d.activeCredential ? `${d.activeCredential.status === 'active' ? 'Valid' : 'Revoked'} // ${d.activeCredential.id}` : 'Not issued yet'} />
          </div>

          <div className="grid g2" style={{ marginTop: 16 }}>
            <Panel title="Gap map // required vs proven" aside={`${d.gapMap.length} role skills`}>
              <div className="panel-body" style={{ display: 'grid', placeItems: 'center' }}>
                <Radar axes={d.gapMap.map((g) => ({ label: t(g.name, lang), required: g.required, proven: g.proven }))} />
                <div className="row mono small"><span>- - Required by job</span><span>■ Proven by you</span></div>
              </div>
            </Panel>
            <Panel title="Skill levels // why this level" aside="Source">
              {d.skills.map((s) => (
                <div key={s.skillId} className="list-row stack" style={{ opacity: s.level === 0 ? 0.6 : 1 }}>
                  <div className="between">
                    <span className="row"><b>{t(s.name, lang)}</b>{s.topic && <span className="small muted">{s.topic}</span>}<LevelBadge level={s.level} /></span>
                    <SourceLabel source={s.source} />
                  </div>
                  <Bar value={s.score ?? 0} />
                </div>
              ))}
              <div className="panel-body"><Link className="btn" to="/learner/result">Open why-this-level card</Link></div>
            </Panel>
          </div>

          <div className="grid g2" style={{ marginTop: 16 }}>
            <Panel title="Roadmap // next 3 weeks" aside={`${d.learner.hoursPerWeek} hrs / week`}>
              {d.roadmapNext.map((w) => (
                <div key={w.n} className="list-row between" style={{ opacity: w.status === 'locked' ? 0.6 : 1 }}>
                  <span className="row"><span className="display h2">W{w.n}</span><span><b>{w.title}</b><br /><span className="mono muted">Free resources // low-data links first</span></span></span>
                  <span className={`badge ${w.status === 'in-progress' ? 'fill' : ''}`}>{w.status.replace('-', ' ')}</span>
                </div>
              ))}
            </Panel>
            <Panel title="Growth timeline" aside={`${d.growth.length} snapshots`}>
              <div className="panel-body">
                <LineChart
                  labels={d.growth.map((g) => `Wk ${g.week}`)}
                  series={[{ name: 'Average level', values: d.growth.map((g) => { const v = Object.values(g.levels); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; }) }]}
                />
                <div className="mono muted">Each retest is hash-chained. History cannot be rewritten.</div>
              </div>
            </Panel>
          </div>
        </>
      )}</Async>
    </div>
  );
}
