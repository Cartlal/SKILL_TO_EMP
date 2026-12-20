import { useTranslation } from 'react-i18next';
import type { Roadmap as RoadmapData } from 'shared';
import { pickLang } from '../../components/ui';
import type { Lang } from '../../lib/auth';

const MAX_LEVEL = 4;

interface Props {
  roadmap: RoadmapData;
  lang: Lang;
  onStartMilestone: (week: number) => void;
}

/** Level bar: filled segments are levels already held, outlined ones are the climb planned for this week. */
function LevelBar({ from, to, label }: { from: number; to: number; label: string }) {
  return (
    <div className="rp-levels" role="img" aria-label={label}>
      {Array.from({ length: MAX_LEVEL }, (_, i) => {
        const n = i + 1;
        const cls = n <= from ? 'held' : n <= to ? 'planned' : '';
        return <span key={n} className={`rp-seg ${cls}`.trim()} />;
      })}
    </div>
  );
}

/**
 * The plan drawn as one path: today, each week in order, then the job. Everything shown comes from the learner's own
 * roadmap, so a node is only ever marked done by a proven skill or a passed milestone.
 */
export default function RoadmapPath({ roadmap: r, lang, onStartMilestone }: Props) {
  const { t: tr } = useTranslation();
  return (
    <ol className="rp" aria-label={tr('roadmap.path.aria', { role: r.roleTitle })}>
      <li className="rp-item">
        <span className="rp-node start" aria-hidden="true" />
        <div className="rp-card flat">
          <b>{tr('roadmap.path.today')}</b>
          <span className="small muted">{tr('roadmap.path.todaySub', { proven: r.counts.proven, required: r.counts.required })}</span>
        </div>
      </li>

      {r.weeks.map((w) => (
        <li key={w.n} className={`rp-item ${w.status}`} aria-current={w.status === 'in-progress' ? 'step' : undefined}>
          <span className={`rp-node ${w.status}`} aria-hidden="true">{w.status === 'done' ? '\u2713' : w.n}</span>
          <div className="rp-card">
            <div className="between" style={{ flexWrap: 'wrap', gap: 6 }}>
              <span className="mono">{tr('roadmap.weekTitle', { week: String(w.n).padStart(2, '0') })}</span>
              <span className={`badge ${w.status === 'in-progress' ? 'fill' : ''}`}>
                {w.status === 'in-progress' ? tr('roadmap.path.here') : tr(`roadmap.status.${w.status}`)}
              </span>
            </div>

            {w.skills.map((s) => (
              <div key={s.skillId} className="stack" style={{ gap: 6 }}>
                <b>{pickLang(s.name, lang)}</b>
                <div className="rp-levelrow">
                  <LevelBar from={s.from} to={s.to} label={tr('roadmap.path.levelAria', { from: s.fromLabel, to: s.toLabel })} />
                  <span className="mono muted">{s.fromLabel} &gt; {s.toLabel}</span>
                </div>
                {s.reference && (
                  <a className="small" href={s.reference.url} target="_blank" rel="noopener noreferrer">
                    {tr('roadmap.reference.skill')}
                  </a>
                )}
              </div>
            ))}

            <div className="rp-branches">
              {w.resources.map((res) => (
                <div key={res.id} className="rp-leaf">
                  <span>{res.title}</span>
                  <span className="mono muted">{tr('roadmap.resourceMeta', { type: res.type, minutes: res.minutes, lang: res.lang.toUpperCase() })}</span>
                  {res.dataLight && <span className="badge">{tr('roadmap.dataLight')}</span>}
                </div>
              ))}
              {w.resources.length === 0 && <span className="small muted">{tr('roadmap.noResource')}</span>}
            </div>

            <div className="between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span className="mono">
                {w.milestone.state === 'passed' ? tr('roadmap.milestonePassed') : w.milestone.state === 'ready' ? tr('roadmap.milestoneReady') : (w.unlockRule ?? tr('roadmap.locked'))}
              </span>
              {w.milestone.state === 'ready' && (
                <button type="button" className="btn primary" onClick={() => onStartMilestone(w.n)}>{tr('roadmap.startMilestone')}</button>
              )}
            </div>
          </div>
        </li>
      ))}

      <li className="rp-item">
        <span className="rp-node goal" aria-hidden="true" />
        <div className="rp-card goal">
          <b>{tr('roadmap.path.goal', { role: r.roleTitle })}</b>
          <span className="small">{tr('roadmap.path.goalSub')}</span>
          {r.reference && (
            <a className="small" href={r.reference.url} target="_blank" rel="noopener noreferrer">{tr('roadmap.reference.open', { title: r.reference.title })}</a>
          )}
        </div>
      </li>
    </ol>
  );
}
