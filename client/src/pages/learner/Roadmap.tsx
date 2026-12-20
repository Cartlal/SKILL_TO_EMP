import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { Roadmap as RoadmapData } from 'shared';
import { Async, ErrorBox, PageHead, Panel, pickLang, Stat } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import RoadmapPath from './RoadmapPath';

/** M4 Roadmap: weeks in prerequisite order, free resources, milestones. */
export default function Roadmap() {
  const { t: tr } = useTranslation();
  const state = useApi<RoadmapData>('/roadmaps/me');
  const { lang } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<Error | null>(null);
  const [view, setView] = useState<'path' | 'list'>('path');

  const startMilestone = async (n: number) => {
    try {
      setError(null);
      await post(`/roadmaps/me/weeks/${n}/milestone`);
      navigate('/learner/challenge');
    } catch (err) {
      setError(err as Error);
    }
  };

  const rebuild = async () => {
    try {
      setError(null);
      await post('/roadmaps/me/rebuild');
      await state.reload();
    } catch (err) {
      setError(err as Error);
    }
  };

  return (
    <div className="page">
      <Async state={state}>{(r) => (
        <>
          <PageHead kicker={tr('roadmap.kicker', { role: r.roleTitle })} title={tr('roadmap.title', { weeks: r.totalWeeks })}>
            <button type="button" className="btn" onClick={() => void rebuild()}>{tr('roadmap.rebuild')}</button>
          </PageHead>
          <ErrorBox error={error} />
          <div className="grid g3">
            <Stat label={tr('roadmap.required')} value={r.counts.required} />
            <Stat label={tr('roadmap.proven')} value={r.counts.proven} />
            <Stat inverse label={tr('roadmap.gap')} value={r.counts.gap} />
          </div>
          <p className="small muted">{tr('roadmap.summary', { hours: r.hoursPerWeek })}</p>
          {r.reference && (
            <div className="notice stack" style={{ gap: 6 }}>
              <b>{tr('roadmap.reference.title')}</b>
              <span className="small muted">{tr('roadmap.reference.note')}</span>
              <a className="btn" href={r.reference.url} target="_blank" rel="noopener noreferrer">
                {tr('roadmap.reference.open', { title: r.reference.title })}
              </a>
            </div>
          )}
          {r.gaps.map((g) => (
            <div key={g.skillId} className="notice small" style={{ marginBottom: 8 }}>
              <b>{g.skillId}:</b> {g.reason}
            </div>
          ))}
          {r.weeks.length === 0 && <div className="notice small">{tr('roadmap.emptyWeeks')}</div>}
          {r.weeks.length > 0 && (
            <div className="view-toggle" role="group" aria-label={tr('roadmap.path.viewPath') + ' / ' + tr('roadmap.path.viewList')}>
              <button type="button" className={`btn ${view === 'path' ? 'primary' : ''}`} aria-pressed={view === 'path'} onClick={() => setView('path')}>{tr('roadmap.path.viewPath')}</button>
              <button type="button" className={`btn ${view === 'list' ? 'primary' : ''}`} aria-pressed={view === 'list'} onClick={() => setView('list')}>{tr('roadmap.path.viewList')}</button>
            </div>
          )}
          {view === 'path' && r.weeks.length > 0 && <RoadmapPath roadmap={r} lang={lang} onStartMilestone={(n) => void startMilestone(n)} />}
          {(view === 'list' || r.weeks.length === 0) && (
          <div className="stack">
            {r.weeks.map((w) => (
              <Panel
                key={w.n}
                title={tr('roadmap.weekTitle', { week: String(w.n).padStart(2, '0') })}
                aside={tr(`roadmap.status.${w.status}`)}
                className={w.status === 'locked' ? 'locked' : ''}
              >
                <div className="panel-body stack" style={{ opacity: w.status === 'locked' ? 0.65 : 1 }}>
                  {w.skills.map((s) => (
                    <div key={s.skillId} className="between" style={{ flexWrap: 'wrap' }}>
                      <b>{pickLang(s.name, lang)}</b>
                      <span className="mono">{s.fromLabel} &gt; {s.toLabel}</span>
                      {s.reference && (
                        <a className="small" href={s.reference.url} target="_blank" rel="noopener noreferrer">
                          {tr('roadmap.reference.skill')}
                        </a>
                      )}
                    </div>
                  ))}
                  {w.resources.map((res) => (
                    <div key={res.id} className="row small">
                      <span>{res.title}</span>
                      <span className="mono muted">
                        {tr('roadmap.resourceMeta', { type: res.type, minutes: res.minutes, lang: res.lang.toUpperCase() })}
                      </span>
                      {res.dataLight && <span className="badge">{tr('roadmap.dataLight')}</span>}
                    </div>
                  ))}
                  {w.resources.length === 0 && <span className="small muted">{tr('roadmap.noResource')}</span>}
                  <div className="between" style={{ flexWrap: 'wrap' }}>
                    <span className="mono">
                      {w.milestone.state === 'passed'
                        ? tr('roadmap.milestonePassed')
                        : w.milestone.state === 'ready'
                          ? tr('roadmap.milestoneReady')
                          : (w.unlockRule ?? tr('roadmap.locked'))}
                    </span>
                    {w.milestone.state === 'ready' && (
                      <button type="button" className="btn primary" onClick={() => void startMilestone(w.n)}>
                        {tr('roadmap.startMilestone')}
                      </button>
                    )}
                  </div>
                </div>
              </Panel>
            ))}
          </div>
          )}
        </>
      )}</Async>
    </div>
  );
}
