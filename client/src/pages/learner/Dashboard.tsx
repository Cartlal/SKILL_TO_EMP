import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Dashboard as DashboardData } from 'shared';
import { LineChart, Radar } from '../../components/charts';
import { Async, Bar, LevelBadge, PageHead, Panel, pickLang, shortDate, SourceLabel, Stat } from '../../components/ui';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

interface PendingSpotChecks {
  items: { id: string; skillId: string; createdAt: string }[];
}

/** W1 Learner dashboard (M6 on phones). */
export default function Dashboard() {
  const { t: tr } = useTranslation();
  const state = useApi<DashboardData>('/learners/me/dashboard');
  const pendingSpots = useApi<PendingSpotChecks>('/spot-checks/pending');
  const { lang } = useAuth();
  return (
    <div className="page">
      <Async state={state}>{(d) => (
        <>
          <PageHead kicker={tr('dashboard.kicker', { role: d.learner.role.title, day: d.learner.day })} title={tr('dashboard.title')}>
            {d.offlinePack.saved > 0 && <span className="badge">{tr('dashboard.offlineReady')}</span>}
            <Link className="btn primary" to="/learner/challenge">{tr('dashboard.takeChallenge')}</Link>
          </PageHead>

          {pendingSpots.data && pendingSpots.data.items.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <Panel
                title={tr('spotCheck.pendingTitle')}
                aside={tr('spotCheck.pendingAside', { count: pendingSpots.data.items.length })}
              >
                {pendingSpots.data.items.map((item) => (
                  <div key={item.id} className="list-row between" style={{ flexWrap: 'wrap' }}>
                    <span className="small">
                      {tr('spotCheck.pendingItem', { skill: item.skillId, date: shortDate(item.createdAt) })}
                    </span>
                    <Link className="btn primary" to={`/learner/spot-check/${encodeURIComponent(item.id)}`}>
                      {tr('spotCheck.openFollowUp')}
                    </Link>
                  </div>
                ))}
              </Panel>
            </div>
          )}

          <div className="grid g4">
            <Stat
              inverse
              label={tr('dashboard.jobReadiness')}
              value={`${Math.round(d.readiness.percent)}%`}
              sub={tr('dashboard.skillsProven', { proven: d.readiness.provenCount, required: d.readiness.requiredCount })}
            >
              <Bar value={d.readiness.percent} />
            </Stat>
            <Stat
              label={tr('dashboard.verifiedSkillsNow')}
              value={d.verified.total}
              sub={tr('dashboard.challengeProjectSub', { challenge: d.verified.challenge, project: d.verified.project })}
            />
            <Stat
              label={tr('dashboard.nextMilestone')}
              value={d.nextMilestone ? tr('dashboard.weekBadge', { week: d.nextMilestone.week }) : '-'}
              sub={d.nextMilestone?.title ?? tr('dashboard.allMilestonesDone')}
            />
            <Stat
              label={tr('dashboard.activeCredential')}
              value={d.activeCredential ? 1 : 0}
              sub={
                d.activeCredential
                  ? `${d.activeCredential.status === 'active' ? tr('dashboard.valid') : tr('dashboard.revoked')} // ${d.activeCredential.id}`
                  : tr('dashboard.notIssuedYet')
              }
            />
          </div>

          <div className="grid g3" style={{ marginTop: 16 }}>
            <Stat label={tr('dashboard.answered')} value={d.practice.answered} sub={tr('dashboard.practiceSub', { today: d.practice.today })} />
            <Stat label={tr('dashboard.correctAnswers')} value={d.practice.correct} sub={tr('dashboard.accuracy', { percent: d.practice.accuracy })} />
            <Stat label={tr('dashboard.practiceToday')} value={d.practice.today} sub={tr('dashboard.practiceNote')} />
          </div>

          <div className="grid g2" style={{ marginTop: 16 }}>
            <Panel title={tr('dashboard.gapMapTitle')} aside={tr('dashboard.roleSkillsCount', { count: d.gapMap.length })}>
              <div className="panel-body" style={{ display: 'grid', placeItems: 'center' }}>
                <Radar axes={d.gapMap.map((g) => ({ label: pickLang(g.name, lang), required: g.required, proven: g.proven }))} />
                <div className="row mono small">
                  <span>{tr('dashboard.requiredByJob')}</span>
                  <span>■ {tr('dashboard.provenByYou')}</span>
                </div>
              </div>
            </Panel>
            <Panel title={tr('dashboard.skillLevelsTitle')} aside={tr('dashboard.sourceAside')}>
              {d.skills.length === 0 && <div className="panel-body small muted">{tr('dashboard.emptySkills')}</div>}
              {d.skills.map((s) => (
                <div key={s.skillId} className="list-row stack" style={{ opacity: s.level === 0 ? 0.65 : 1 }}>
                  <div className="between" style={{ flexWrap: 'wrap' }}>
                    <span className="row">
                      <b>{pickLang(s.name, lang)}</b>
                      {s.topic && <span className="small muted">{s.topic}</span>}
                      <LevelBadge level={s.level} />
                    </span>
                    <SourceLabel source={s.source} />
                  </div>
                  <Bar value={s.score ?? 0} />
                </div>
              ))}
              <div className="panel-body"><Link className="btn" to="/learner/result">{tr('dashboard.openWhyCard')}</Link></div>
            </Panel>
          </div>

          <div className="grid g2" style={{ marginTop: 16 }}>
            <Panel title={tr('dashboard.roadmapNextTitle')} aside={tr('dashboard.hrsPerWeek', { hours: d.learner.hoursPerWeek })}>
              {d.roadmapNext.length === 0 && <div className="panel-body small muted">{tr('roadmap.emptyWeeks')}</div>}
              {d.roadmapNext.map((w) => (
                <div key={w.n} className="list-row between" style={{ opacity: w.status === 'locked' ? 0.65 : 1 }}>
                  <span className="row">
                    <span className="display h2">{tr('dashboard.weekBadge', { week: w.n })}</span>
                    <span>
                      <b>{w.title}</b>
                      <br />
                      <span className="mono muted">{tr('dashboard.freeResourcesHint')}</span>
                    </span>
                  </span>
                  <span className={`badge ${w.status === 'in-progress' ? 'fill' : ''}`.trim()}>
                    {tr(`dashboard.weekStatus.${w.status}`, { defaultValue: w.status })}
                  </span>
                </div>
              ))}
            </Panel>
            <Panel title={tr('dashboard.growthTitle')} aside={tr('dashboard.snapshotsCount', { count: d.growth.length })}>
              <div className="panel-body">
                <LineChart
                  labels={d.growth.map((g) => tr('charts.weekShort', { week: g.week }))}
                  series={[{
                    name: tr('dashboard.avgLevel'),
                    values: d.growth.map((g) => {
                      const vals = Object.values(g.levels);
                      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
                    })
                  }]}
                />
                <div className="mono muted">{tr('dashboard.hashChainNote')}</div>
              </div>
            </Panel>
          </div>
        </>
      )}</Async>
    </div>
  );
}
