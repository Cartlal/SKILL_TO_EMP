import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { AttemptResult } from 'shared';
import { Async, Bar, ErrorBox, PageHead, Panel } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { isDesktop } from '../../lib/desktop';

type ResultWithTier = AttemptResult & {
  tier?: 'standard' | 'secure';
  flags?: string[];
};

const BANDS: readonly { level: 0 | 1 | 2 | 3 | 4; range: string }[] = [
  { level: 0, range: '0' },
  { level: 1, range: '1-39' },
  { level: 2, range: '40-74' },
  { level: 3, range: '75-89' },
  { level: 4, range: '90+' }
];

/** M3 Result: why this level. /learner/result/:id for an attempt, ?skill=S02 for a skill. */
export default function Result() {
  const { t: tr } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const path = id ? `/attempts/${encodeURIComponent(id)}/result` : `/skills/me/${encodeURIComponent(params.get('skill') ?? 'S02')}/why`;
  const state = useApi<ResultWithTier>(path);
  const [review, setReview] = useState<'idle' | 'sent'>('idle');
  const [error, setError] = useState<Error | null>(null);
  const runningInDesktop = isDesktop();

  const askReview = async (r: ResultWithTier) => {
    try {
      await post('/reviews', { skillId: r.skillId, attemptId: r.attemptId, reason: tr('result.defaultReviewReason') });
      setReview('sent');
    } catch (err) {
      setError(err as Error);
    }
  };

  return (
    <div className="page">
      <Async state={state}>{(r) => {
        const tier = r.tier ?? 'standard';
        return (
          <>
            <PageHead kicker={tr('result.kicker', { topic: r.topic || r.skillId })} title={tr('result.title')}>
              <span className={`badge ${tier === 'secure' ? 'fill' : ''}`.trim()}>
                {tier === 'secure' ? tr('integrity.tierSecure') : tr('integrity.tierStandard')}
              </span>
              {r.verified && <span className="badge fill">{tr('result.verified')}</span>}
            </PageHead>
            {tier === 'standard' && !runningInDesktop && (
              <div className="notice between" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
                <span className="small">{tr('integrity.retakeDesktop')}</span>
                <span className="badge">{tr('integrity.tierStandard')}</span>
              </div>
            )}
            <div className="grid g-side">
              <div className="stack">
                <section className="panel inverse stat">
                  <span className="mono">{tr('result.yourLevel')}</span>
                  <span className="big">{tr(`common.levels.${r.level}`, { defaultValue: r.levelLabel })}</span>
                  <span><span className="display h2">{r.score}</span> <span className="mono">/ 100</span></span>
                </section>
                <Panel title={tr('result.bandsTitle')}>
                  {BANDS.map((band) => (
                    <div key={band.level} className="list-row between" style={{ fontWeight: band.level === r.level ? 700 : 400 }}>
                      <span>{tr(`common.levels.${band.level}`)}</span>
                      <span className="mono">{band.range}</span>
                    </div>
                  ))}
                </Panel>
              </div>
              <div className="stack">
                <Panel title={tr('result.whyTitle')} aside={tr('result.scoreAside')}>
                  {r.components.map((c) => (
                    <div key={c.key} className="list-row stack">
                      <div className="between"><b>{c.label}</b><span className="mono">{c.points} / {c.weight}</span></div>
                      <Bar value={c.points} max={c.weight} />
                      <span className="small">{c.sentence}</span>
                    </div>
                  ))}
                </Panel>
                <Panel
                  title={tr('result.rubricTitle')}
                  aside={r.scoredBy === 'llm' ? tr('result.scoredLlm') : tr('result.scoredFallback')}
                >
                  {r.rubric.map((c) => (
                    <div key={c.criterion} className="list-row stack">
                      <div className="between">
                        <b>{c.criterion}</b>
                        <span className={`badge ${c.met === 'yes' ? 'fill' : c.met === 'no' ? 'ghost' : ''}`.trim()}>
                          {tr(`result.met.${c.met}`)}
                        </span>
                      </div>
                      {c.quote ? <div className="quote">"{c.quote}"</div> : <span className="small muted">{c.note}</span>}
                    </div>
                  ))}
                  {r.rubric.length === 0 && <div className="panel-body small muted">{tr('result.noRubric')}</div>}
                </Panel>
                <div className="notice small">{r.languageNote}</div>
                <div className="row">
                  <Link className="btn primary" to="/learner">{tr('result.nextGapMap')}</Link>
                  <button type="button" className="btn" onClick={() => void askReview(r)} disabled={review === 'sent'}>
                    {review === 'sent' ? tr('result.reviewRequested') : tr('result.requestReview')}
                  </button>
                </div>
                <ErrorBox error={error} />
              </div>
            </div>
          </>
        );
      }}</Async>
    </div>
  );
}
