import { useNavigate } from 'react-router-dom';
import type { Roadmap as RoadmapData } from 'shared';
import { Async, PageHead, Panel, Stat, t } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

const STATUS = { done: 'Done', 'in-progress': 'In progress', locked: 'Locked' } as const;

/** M4 Roadmap: weeks in prerequisite order, free resources, milestones. */
export default function Roadmap() {
  const state = useApi<RoadmapData>('/roadmaps/me');
  const { lang } = useAuth();
  const navigate = useNavigate();
  const startMilestone = async (n: number) => {
    await post(`/roadmaps/me/weeks/${n}/milestone`);
    navigate('/learner/challenge');
  };
  return (
    <div className="page">
      <Async state={state}>{(r) => (
        <>
          <PageHead kicker={`Roadmap // ${r.roleTitle}`} title={`Your ${r.totalWeeks}-week plan`}>
            <button className="btn" onClick={() => void post('/roadmaps/me/rebuild').then(state.reload)}>Rebuild</button>
          </PageHead>
          <div className="grid g3">
            <Stat label="Required" value={r.counts.required} />
            <Stat label="Proven" value={r.counts.proven} />
            <Stat inverse label="Gap" value={r.counts.gap} />
          </div>
          <p className="small muted">Sorted so prerequisites come first. Every resource is free. Low-data links are marked. {r.hoursPerWeek} hrs / week.</p>
          {r.gaps.map((g) => <div key={g.skillId} className="notice small" style={{ marginBottom: 8 }}><b>{g.skillId}:</b> {g.reason}</div>)}
          <div className="stack">
            {r.weeks.map((w) => (
              <Panel key={w.n} title={`Week ${String(w.n).padStart(2, '0')}`} aside={STATUS[w.status]} className={w.status === 'locked' ? 'locked' : ''}>
                <div className="panel-body stack" style={{ opacity: w.status === 'locked' ? 0.6 : 1 }}>
                  {w.skills.map((s) => (
                    <div key={s.skillId} className="between"><b>{t(s.name, lang)}</b><span className="mono">{s.fromLabel} &gt; {s.toLabel}</span></div>
                  ))}
                  {w.resources.map((res) => (
                    <div key={res.id} className="row small">
                      <span>{res.title}</span>
                      <span className="mono muted">{res.type} // {res.minutes} min // {res.lang.toUpperCase()}</span>
                      {res.dataLight && <span className="badge">Data-light</span>}
                    </div>
                  ))}
                  {w.resources.length === 0 && <span className="small muted">No free resource in the kit for this skill yet.</span>}
                  <div className="between">
                    <span className="mono">{w.milestone.state === 'passed' ? 'Milestone passed' : w.milestone.state === 'ready' ? 'Milestone ready' : (w.unlockRule ?? 'Locked')}</span>
                    {w.milestone.state === 'ready' && <button className="btn primary" onClick={() => void startMilestone(w.n)}>Start milestone</button>}
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        </>
      )}</Async>
    </div>
  );
}
