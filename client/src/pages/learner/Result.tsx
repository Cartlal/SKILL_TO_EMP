import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { AttemptResult } from 'shared';
import { Async, Bar, ErrorBox, PageHead, Panel } from '../../components/ui';
import { post, useApi } from '../../lib/api';

const BANDS = [['Beginner', '1-39'], ['Working', '40-74'], ['Strong', '75-89'], ['Advanced', '90+']] as const;

/** M3 Result: why this level. /learner/result/:id for an attempt, ?skill=S02 for a skill. */
export default function Result() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const path = id ? `/attempts/${id}/result` : `/skills/me/${params.get('skill') ?? 'S02'}/why`;
  const state = useApi<AttemptResult>(path);
  const [review, setReview] = useState<'idle' | 'sent'>('idle');
  const [error, setError] = useState<Error | null>(null);

  const askReview = async (r: AttemptResult) => {
    try {
      await post('/reviews', { skillId: r.skillId, attemptId: r.attemptId, reason: 'Please check my level for this attempt.' });
      setReview('sent');
    } catch (err) { setError(err as Error); }
  };

  return (
    <div className="page">
      <Async state={state}>{(r) => (
        <>
          <PageHead kicker={`Result // ${r.topic || r.skillId}`} title="Why this level">
            {r.verified && <span className="badge fill">Verified</span>}
          </PageHead>
          <div className="grid g-side">
            <div className="stack">
              <section className="panel inverse stat">
                <span className="mono">Your level</span>
                <span className="big">{r.levelLabel}</span>
                <span><span className="display h2">{r.score}</span> <span className="mono">/ 100</span></span>
              </section>
              <Panel title="Bands">
                {BANDS.map(([label, range]) => (
                  <div key={label} className="list-row between" style={{ fontWeight: label === r.levelLabel ? 700 : 400 }}>
                    <span>{label}</span><span className="mono">{range}</span>
                  </div>
                ))}
              </Panel>
            </div>
            <div className="stack">
              <Panel title="Why this level" aside="Score = 50 / 25 / 25">
                {r.components.map((c) => (
                  <div key={c.key} className="list-row stack">
                    <div className="between"><b>{c.label}</b><span className="mono">{c.points} / {c.weight}</span></div>
                    <Bar value={c.points} max={c.weight} />
                    <span className="small">{c.sentence}</span>
                  </div>
                ))}
              </Panel>
              <Panel title="Rubric // quoted evidence" aside={r.scoredBy === 'llm' ? 'Gemini, quote-checked' : 'Keyword rubric'}>
                {r.rubric.map((c) => (
                  <div key={c.criterion} className="list-row stack">
                    <div className="between"><b>{c.criterion}</b><span className={`badge ${c.met === 'yes' ? 'fill' : c.met === 'no' ? 'ghost' : ''}`}>{c.met === 'yes' ? 'Met' : c.met === 'partial' ? 'Partly' : 'Missing'}</span></div>
                    {c.quote ? <div className="quote">"{c.quote}"</div> : <span className="small muted">{c.note}</span>}
                  </div>
                ))}
                {r.rubric.length === 0 && <div className="panel-body small muted">This item has no explanation rubric.</div>}
              </Panel>
              <div className="notice small">{r.languageNote}</div>
              <div className="row">
                <Link className="btn primary" to="/learner">Next: see your gap map</Link>
                <button className="btn" onClick={() => void askReview(r)} disabled={review === 'sent'}>{review === 'sent' ? 'Review requested' : 'Request human review'}</button>
              </div>
              <ErrorBox error={error} />
            </div>
          </div>
        </>
      )}</Async>
    </div>
  );
}
