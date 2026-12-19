import { useTranslation } from 'react-i18next';
import { Bars, Heatmap } from '../../components/charts';
import { Async, PageHead, Panel, pickLang, Stat } from '../../components/ui';
import { useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type L = { en: string; kn?: string; hi?: string };
interface Overview {
  cohortLabel: string;
  students: number;
  credentialsIssued: number;
  avgReadiness: number;
  topGap: { skillId: string; name: L } | null;
  namesHidden: boolean;
}
interface Heat { sections: string[]; rows: { skillId: string; name: L; values: number[] }[] }
interface Gaps { items: { rank: number; skillId: string; name: L; percentBelowWorking: number }[] }
interface Timeline { weeks: { week: number; label: string; cumulative: number }[] }

/** W5 Institution dashboard: aggregates only, no student rows. */
export default function Institution() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const overview = useApi<Overview>('/institution/overview');
  const heat = useApi<Heat>('/institution/heatmap');
  const gaps = useApi<Gaps>('/institution/gaps');
  const timeline = useApi<Timeline>('/institution/credentials-timeline');
  return (
    <div className="page">
      <Async state={overview}>{(o) => (
        <>
          <PageHead
            kicker={`${o.cohortLabel} // ${o.namesHidden ? tr('institution.namesHidden') : tr('institution.namesShown')}`}
            title={tr('institution.title')}
          >
            <a className="btn primary" href="/api/institution/report.csv">{tr('institution.downloadReport')}</a>
          </PageHead>
          <div className="grid g4">
            <Stat label={tr('institution.students')} value={o.students} />
            <Stat label={tr('institution.credentialsIssued')} value={o.credentialsIssued} />
            <Stat inverse label={tr('institution.avgReadiness')} value={`${Math.round(o.avgReadiness)}%`} />
            <Stat
              label={tr('institution.topGap')}
              value={o.topGap?.skillId ?? '-'}
              sub={o.topGap ? pickLang(o.topGap.name, lang) : tr('institution.none')}
            />
          </div>
        </>
      )}</Async>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <Panel title={tr('institution.heatmapTitle')} aside={tr('institution.heatmapAside')}>
          <Async state={heat}>{(h) => (
            <Heatmap columns={h.sections} rows={h.rows.map((r) => ({ label: pickLang(r.name, lang), values: r.values }))} />
          )}</Async>
        </Panel>
        <div className="stack">
          <Panel title={tr('institution.topGapsTitle')}>
            <Async state={gaps}>{(g) => (
              <>
                {g.items.length === 0 && <div className="panel-body small muted">{tr('institution.emptyGaps')}</div>}
                {g.items.map((i) => (
                  <div key={i.skillId} className="list-row between" style={{ flexWrap: 'wrap' }}>
                    <span className="row">
                      <span className="display h2">{i.rank}</span>
                      <b>{pickLang(i.name, lang)}</b>
                    </span>
                    <span className="mono">{tr('institution.belowWorking', { pct: i.percentBelowWorking })}</span>
                  </div>
                ))}
              </>
            )}</Async>
          </Panel>
          <Panel title={tr('institution.timelineTitle')} aside={tr('institution.timelineAside')}>
            <div className="panel-body">
              <Async state={timeline}>{(tl) => (
                <Bars items={tl.weeks.map((w) => ({ label: w.label, value: w.cumulative }))} />
              )}</Async>
            </div>
          </Panel>
        </div>
      </div>
      <p className="small muted">{tr('institution.privacyNote')}</p>
    </div>
  );
}
