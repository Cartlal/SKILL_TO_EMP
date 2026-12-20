import type { TFunction } from 'i18next';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { HorizontalBars, localDateTime, TimelineSvg } from '../../components/RecruiterShared';
import { ErrorBox, Loading, PageHead, Panel } from '../../components/ui';
import type { ApiError } from '../../lib/api';
import {
  fetchMyJobs,
  fetchRecruiterActivity,
  fetchRecruiterOverview,
  type ActivityItem,
  type DateRangePreset,
  type KpiEntry,
  type MyJobRow,
  type OverviewPayload
} from '../../lib/hiringApi';

const KPI_META: readonly {
  key: keyof OverviewPayload['kpis'];
  to: string;
  icon: string;
}[] = [
  { key: 'totalJobs', to: '/recruiter/jobs', icon: 'M3 8h18v12H3zM8 8V5h8v3' },
  { key: 'activeJobs', to: '/recruiter/jobs?status=open', icon: 'M12 2v20M2 12h20' },
  { key: 'applications', to: '/recruiter/applications', icon: 'M6 3h9l4 4v14H6zM14 3v5h5' },
  { key: 'shortlisted', to: '/recruiter/applications?stage=shortlisted', icon: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z' },
  { key: 'interviews', to: '/recruiter/interviews', icon: 'M4 5h16v15H4zM8 3v4M16 3v4M4 10h16' },
  { key: 'selected', to: '/recruiter/applications?stage=selected', icon: 'M9 12l2 2 4-4M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z' },
  { key: 'hires', to: '/recruiter/applications?stage=hired', icon: 'M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5z' },
  { key: 'pending', to: '/recruiter/applications?stage=applied', icon: 'M12 6v6l4 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z' }
];

const RANGES: readonly DateRangePreset[] = ['7d', '30d', '90d', '180d', 'custom'];

function formatDelta(kpi: KpiEntry, tr: TFunction) {
  if (kpi.previous === null) return { text: tr('hiring.noEarlierData'), cls: 'muted' };
  const diff = kpi.value - kpi.previous;
  const sign = diff > 0 ? `+${diff}` : `${diff}`;
  return {
    text: tr('hiring.overview.vsPrevious', { delta: sign }),
    cls: diff > 0 ? 'kpi-delta-up' : 'kpi-delta-down'
  };
}

/** N-02 Recruiter overview dashboard (/recruiter). */
export default function Overview() {
  const { t: tr } = useTranslation();
  const navigate = useNavigate();
  const [range, setRange] = useState<DateRangePreset>('30d');
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [jobId, setJobId] = useState('');
  const [jobs, setJobs] = useState<MyJobRow[]>([]);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);

  useEffect(() => {
    void fetchMyJobs().then((d) => setJobs(d.items)).catch(() => undefined);
  }, []);

  const invalidCustom = range === 'custom' && Boolean(from && to && from > to);

  const load = useCallback(async () => {
    if (invalidCustom) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, act] = await Promise.all([
        fetchRecruiterOverview({ range, from, to, jobId: jobId || undefined }),
        fetchRecruiterActivity()
      ]);
      setOverview(ov);
      setActivity(act.items);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [from, invalidCustom, jobId, range, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalSources = overview ? overview.sources.applied + overview.sources.recruiter : 0;
  const appliedPct = totalSources > 0 && overview ? Math.round((overview.sources.applied / totalSources) * 100) : 0;

  return (
    <div className="page">
      <PageHead kicker={tr('hiring.overview.kicker')} title={tr('hiring.overview.title')}>
        <select
          className="select"
          style={{ width: 200 }}
          value={jobId}
          aria-label={tr('hiring.overview.allJobs')}
          onChange={(e) => setJobId(e.target.value)}
        >
          <option value="">{tr('hiring.overview.allJobs')}</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>{j.title}</option>
          ))}
        </select>
        <div className="seg" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button type="button" key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
              {tr(`hiring.overview.ranges.${r}`)}
            </button>
          ))}
        </div>
      </PageHead>

      {range === 'custom' && (
        <div className="row" style={{ marginBottom: 16 }}>
          <label className="row small">
            <span>{tr('hiring.overview.from')}</span>
            <input type="date" className="input" style={{ width: 160 }} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="row small">
            <span>{tr('hiring.overview.to')}</span>
            <input type="date" className="input" style={{ width: 160 }} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          {invalidCustom && <span className="small" style={{ color: 'var(--danger)' }}>{tr('hiring.overview.dateError')}</span>}
        </div>
      )}

      {error ? (
        <ErrorBox error={error} onRetry={() => void load()} />
      ) : loading || !overview ? (
        <Loading />
      ) : (
        <div className="stack" style={{ gap: 18 }}>
          <div className="kpi-grid">
            {KPI_META.map((m) => {
              const entry = overview.kpis[m.key];
              const delta = formatDelta(entry, tr);
              return (
                <button
                  type="button"
                  key={m.key}
                  className="panel stat kpi-card"
                  onClick={() => navigate(m.to)}
                >
                  <div className="between" style={{ width: '100%' }}>
                    <span className="mono muted">{tr(`hiring.overview.kpis.${m.key}`)}</span>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={m.icon} />
                    </svg>
                  </div>
                  <span className="big">{entry.value}</span>
                  <span className={`small ${delta.cls}`}>{delta.text}</span>
                </button>
              );
            })}
          </div>

          <div className="grid g2">
            <Panel title={tr('hiring.overview.timelineTitle')} aside={`${overview.range.from} - ${overview.range.to}`}>
              <div className="panel-body">
                <TimelineSvg
                  points={overview.timeline.map((t) => ({ label: t.date, value: t.applications }))}
                  emptyLabel={tr('hiring.overview.noDataYet')}
                />
              </div>
            </Panel>

            <Panel title={tr('hiring.overview.pipelineTitle')}>
              <div className="panel-body">
                <HorizontalBars
                  rows={overview.pipeline.map((p) => ({
                    label: tr(`hiring.stages.${p.stage}`, { defaultValue: p.stage }),
                    value: p.count
                  }))}
                  emptyLabel={tr('hiring.overview.noDataYet')}
                />
              </div>
            </Panel>

            <Panel title={tr('hiring.overview.byJobTitle')}>
              <div className="panel-body">
                <HorizontalBars
                  rows={overview.byJob.map((j) => ({ label: j.title, value: j.applications }))}
                  emptyLabel={tr('hiring.overview.noDataYet')}
                />
              </div>
            </Panel>

            <div className="stack">
              <Panel title={tr('hiring.overview.interviewsTitle')}>
                <div className="panel-body stack">
                  <div className="grid g3">
                    <div><div className="display h2">{overview.interviews.scheduled}</div><div className="small muted">{tr('hiring.overview.scheduled')}</div></div>
                    <div><div className="display h2">{overview.interviews.completed}</div><div className="small muted">{tr('hiring.overview.completed')}</div></div>
                    <div><div className="display h2">{overview.interviews.cancelled}</div><div className="small muted">{tr('hiring.overview.cancelled')}</div></div>
                  </div>
                  <div className="list-row between" style={{ padding: '8px 0' }}>
                    <span>{tr('hiring.overview.completionRate')}</span>
                    <b>{overview.interviews.completionRate === null ? tr('hiring.overview.noDataYet') : `${Math.round(overview.interviews.completionRate)}%`}</b>
                  </div>
                  <div className="list-row between" style={{ padding: '8px 0' }}>
                    <span>{tr('hiring.overview.hiringSuccessRate')}</span>
                    <b>{overview.hiringSuccessRate === null ? tr('hiring.overview.noDataYet') : `${Math.round(overview.hiringSuccessRate)}%`}</b>
                  </div>
                  <div className="list-row between" style={{ padding: '8px 0' }}>
                    <span>{tr('hiring.overview.avgDaysToHire')}</span>
                    <b>
                      {overview.avgDaysToHire === null
                        ? tr('hiring.overview.noDataYet')
                        : tr('hiring.overview.daysUnit', { days: Math.round(overview.avgDaysToHire) })}
                    </b>
                  </div>
                </div>
              </Panel>

              <Panel title={tr('hiring.overview.sourcesTitle')}>
                <div className="panel-body stack">
                  {totalSources === 0 ? (
                    <div className="small muted">{tr('hiring.overview.noDataYet')}</div>
                  ) : (
                    <>
                      <svg viewBox="0 0 200 12" width="100%" height="12" role="img" aria-label={tr('hiring.overview.sourcesTitle')}>
                        <rect x="0" y="0" width="200" height="12" rx="6" fill="#111111" />
                        <rect x="0" y="0" width={(appliedPct / 100) * 200} height="12" rx="6" fill="#ff9a1f" />
                      </svg>
                      <div className="between small" style={{ flexWrap: 'wrap' }}>
                        <span><b>{tr('hiring.overview.sourceApplied')}:</b> {overview.sources.applied} ({appliedPct}%)</span>
                        <span><b>{tr('hiring.overview.sourceRecruiter')}:</b> {overview.sources.recruiter} ({100 - appliedPct}%)</span>
                      </div>
                    </>
                  )}
                </div>
              </Panel>
            </div>
          </div>

          <Panel title={tr('hiring.overview.activityTitle')} aside={`${activity.length}`}>
            {activity.length === 0 ? (
              <div className="panel-body small muted">
                {tr('hiring.overview.activityEmpty')}{' '}
                <Link to="/recruiter/jobs"><b>{tr('hiring.nav.jobs')}</b></Link>
              </div>
            ) : (
              activity.map((item, idx) => (
                <div key={`${item.at}:${idx}`} className="list-row between" style={{ flexWrap: 'wrap' }}>
                  <div className="row" style={{ gap: 10 }}>
                    <span className="badge ghost">{item.kind}</span>
                    <span>{item.text}</span>
                  </div>
                  <div className="row" style={{ gap: 10 }}>
                    <span className="small muted">{localDateTime(item.at)}</span>
                    {item.link && <Link className="btn" style={{ minHeight: 34, padding: '4px 10px' }} to={item.link}>View</Link>}
                  </div>
                </div>
              ))
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
