import { Bars, Heatmap } from '../../components/charts';
import { Async, PageHead, Panel, Stat, t } from '../../components/ui';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type L = { en: string; kn?: string; hi?: string };
interface Overview { cohortLabel: string; students: number; credentialsIssued: number; avgReadiness: number; topGap: { skillId: string; name: L } | null; namesHidden: boolean }
interface Heat { sections: string[]; rows: { skillId: string; name: L; values: number[] }[] }
interface Gaps { items: { rank: number; skillId: string; name: L; percentBelowWorking: number }[] }
interface Timeline { weeks: { week: number; label: string; cumulative: number }[] }

/** W5 Institution dashboard: aggregates only, no student rows. */
export default function Institution() {
  const { lang } = useAuth();
  const overview = useApi<Overview>('/institution/overview');
  const heat = useApi<Heat>('/institution/heatmap');
  const gaps = useApi<Gaps>('/institution/gaps');
  const timeline = useApi<Timeline>('/institution/credentials-timeline');
  return (
    <div className="page">
      <Async state={overview}>{(o) => (
        <>
          <PageHead kicker={`${o.cohortLabel} // ${o.namesHidden ? 'Names hidden' : 'Names shown'}`} title="Cohort readiness">
            <a className="btn primary" href="/api/institution/report.csv">Download report</a>
          </PageHead>
          <div className="grid g4">
            <Stat label="Students" value={o.students} />
            <Stat label="Credentials issued" value={o.credentialsIssued} />
            <Stat inverse label="Average readiness" value={`${Math.round(o.avgReadiness)}%`} />
            <Stat label="Top gap" value={o.topGap?.skillId ?? '-'} sub={o.topGap ? t(o.topGap.name, lang) : 'None'} />
          </div>
        </>
      )}</Async>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <Panel title="Skill heat map" aside="% at Working or above">
          <Async state={heat}>{(h) => <Heatmap columns={h.sections} rows={h.rows.map((r) => ({ label: t(r.name, lang), values: r.values }))} />}</Async>
        </Panel>
        <div className="stack">
          <Panel title="Top gaps to teach next">
            <Async state={gaps}>{(g) => <>{g.items.map((i) => (
              <div key={i.skillId} className="list-row between"><span className="row"><span className="display h2">{i.rank}</span><b>{t(i.name, lang)}</b></span><span className="mono">{i.percentBelowWorking}% below Working</span></div>
            ))}</>}</Async>
          </Panel>
          <Panel title="Credentials issued" aside="Cumulative per week">
            <div className="panel-body"><Async state={timeline}>{(tl) => <Bars items={tl.weeks.map((w) => ({ label: w.label, value: w.cumulative }))} />}</Async></div>
          </Panel>
        </div>
      </div>
      <p className="small muted">Only group numbers are shown. Groups under 5 students are merged so no one can be singled out.</p>
    </div>
  );
}
