import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async, dateLocale, ErrorBox, LevelBadge, PageHead, Panel, pickLang, shortDate, Stat } from '../../components/ui';
import { patch, post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type L = { en: string; kn?: string; hi?: string };
interface Fairness {
  at: string;
  sampleSize: number;
  overallPassRate: number;
  headline: {
    languageRatio: { value: number; flag: boolean };
    deviceRatio: { value: number; flag: boolean };
    languageScoreGap: number;
  };
  groups: { dimension: string; group: string; learners: number; passRate: number; ratio: number; flag: boolean }[];
  counterfactual: { sample: string; enScore: number; knScore: number; gap: number }[];
  probeInvariance: { setId: string; scores: number[]; identical: boolean }[];
  limits: string[];
}

/** The API sends rates as percents (57); accept fractions (0.57) too. */
const pct = (n: number) => `${Math.round(n > 1 ? n : n * 100)}%`;

/** W7 Fairness audit: four-fifths rule by group, EN vs KN counterfactual, probe invariance. */
export default function Admin() {
  const { t: tr } = useTranslation();
  const state = useApi<Fairness>('/admin/fairness/latest');
  const [error, setError] = useState<Error | null>(null);
  const run = async () => {
    try {
      setError(null);
      state.setData(await post<Fairness>('/admin/fairness/run'));
    } catch (err) {
      setError(err as Error);
    }
  };
  return (
    <div className="page">
      <Async state={state}>{(f) => (
        <>
          <PageHead kicker={tr('admin.kicker', { date: shortDate(f.at), count: f.sampleSize })} title={tr('admin.title')}>
            <button type="button" className="btn primary" onClick={() => void run()}>{tr('admin.runNow')}</button>
          </PageHead>
          <ErrorBox error={error} />
          <div className="grid g4">
            <Stat label={tr('admin.overallPassRate')} value={pct(f.overallPassRate)} />
            <Stat
              inverse={f.headline.languageRatio.flag}
              label={tr('admin.langRatio')}
              value={f.headline.languageRatio.value.toFixed(2)}
              sub={f.headline.languageRatio.flag ? tr('admin.belowFlagged') : tr('admin.rulePasses')}
            />
            <Stat
              inverse={f.headline.deviceRatio.flag}
              label={tr('admin.deviceRatio')}
              value={f.headline.deviceRatio.value.toFixed(2)}
              sub={f.headline.deviceRatio.flag ? tr('admin.belowFlagged') : tr('admin.rulePasses')}
            />
            <Stat
              label={tr('admin.scoreGap')}
              value={f.headline.languageScoreGap.toFixed(1)}
              sub={tr('admin.scoreGapSub')}
            />
          </div>
          <div className="grid g2" style={{ marginTop: 16 }}>
            <Panel title={tr('admin.passByGroupTitle')} aside={tr('admin.passByGroupAside')}>
              <div className="table-wrap">
                <table className="t">
                  <thead>
                    <tr>
                      <th>{tr('admin.colDimension')}</th>
                      <th>{tr('admin.colGroup')}</th>
                      <th>{tr('admin.colLearners')}</th>
                      <th>{tr('admin.colPass')}</th>
                      <th>{tr('admin.colRatio')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.groups.map((g) => (
                      <tr key={g.dimension + g.group} style={{ fontWeight: g.flag ? 700 : 400 }}>
                        <td className="mono">{g.dimension}</td>
                        <td>{g.group}</td>
                        <td>{g.learners}</td>
                        <td>{pct(g.passRate)}</td>
                        <td>
                          {g.ratio.toFixed(2)} {g.flag && <span className="badge fill">{tr('admin.flag')}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <div className="stack">
              <Panel title={tr('admin.counterfactualTitle')}>
                <div className="table-wrap">
                  <table className="t">
                    <thead>
                      <tr>
                        <th>{tr('admin.colSample')}</th>
                        <th>{tr('admin.colEn')}</th>
                        <th>{tr('admin.colKn')}</th>
                        <th>{tr('admin.colGap')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {f.counterfactual.map((c) => (
                        <tr key={c.sample}>
                          <td>{c.sample}</td>
                          <td>{c.enScore}</td>
                          <td>{c.knScore}</td>
                          <td>{c.gap}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
              <Panel title={tr('admin.probeTitle')}>
                {f.probeInvariance.map((p) => (
                  <div key={p.setId} className="list-row between">
                    <span className="mono">{p.setId}</span>
                    <span>{p.scores.join(' / ')}</span>
                    <span className={`badge ${p.identical ? 'fill' : ''}`.trim()}>
                      {p.identical ? tr('admin.identical') : tr('admin.differs')}
                    </span>
                  </div>
                ))}
              </Panel>
            </div>
          </div>
          <Panel title={tr('admin.limitsTitle')} className="">
            <ul className="small" style={{ margin: 0, padding: '14px 14px 14px 30px' }}>
              {f.limits.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </Panel>
        </>
      )}</Async>
    </div>
  );
}

interface Items {
  items: {
    challengeId: string;
    title: string;
    skillId: string;
    skillName: L;
    difficulty: number;
    attempts: number;
    passRate: number;
    flag: string;
  }[];
}

export function ItemBank() {
  const { t: tr } = useTranslation();
  const state = useApi<Items>('/admin/items/stats');
  const { lang } = useAuth();
  return (
    <div className="page">
      <PageHead kicker={tr('admin.itemsKicker')} title={tr('admin.itemsTitle')} />
      <Async state={state}>{(d) => (
        <Panel title={tr('admin.challengesTitle')} aside={tr('admin.itemsCount', { count: d.items.length })}>
          <div className="table-wrap scroll-y">
            <table className="t">
              <thead>
                <tr>
                  <th>{tr('admin.colItem')}</th>
                  <th>{tr('admin.colSkill')}</th>
                  <th>{tr('admin.colDifficulty')}</th>
                  <th>{tr('admin.colAttempts')}</th>
                  <th>{tr('admin.colPass')}</th>
                  <th>{tr('admin.colFlag')}</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((i) => (
                  <tr key={i.challengeId}>
                    <td>
                      <b>{i.title}</b>
                      <div className="mono muted">{i.challengeId}</div>
                    </td>
                    <td>{pickLang(i.skillName, lang)}</td>
                    <td>{i.difficulty} / 5</td>
                    <td>{i.attempts}</td>
                    <td>{pct(i.passRate)}</td>
                    <td>
                      <span className={`badge ${i.flag === 'ok' ? 'ghost' : 'fill'}`.trim()}>
                        {tr(`admin.flagLabels.${i.flag}`, { defaultValue: i.flag })}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.items.length === 0 && <div className="panel-body small muted">{tr('admin.itemsCount', { count: 0 })}</div>}
        </Panel>
      )}</Async>
    </div>
  );
}

interface ReviewList {
  items: {
    id: string;
    pseudonym: string;
    skillId: string;
    currentLevel: number;
    reason: string;
    status: string;
    createdAt: string;
  }[];
}

export function Reviews() {
  const { t: tr } = useTranslation();
  const state = useApi<ReviewList>('/admin/reviews');
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="page">
      <PageHead kicker={tr('admin.reviewsKicker')} title={tr('admin.reviewsTitle')} />
      {openId && <ReviewDetail id={openId} onClose={() => setOpenId(null)} onSaved={() => { setOpenId(null); void state.reload(); }} />}
      <Async state={state}>{(d) => (
        <Panel title={tr('admin.queueTitle')} aside={tr('admin.openCount', { count: d.items.filter((i) => i.status === 'open').length })}>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>{tr('admin.colLearner')}</th>
                  <th>{tr('admin.colSkill')}</th>
                  <th>{tr('admin.colLevel')}</th>
                  <th>{tr('admin.colReason')}</th>
                  <th>{tr('admin.colOpened')}</th>
                  <th>{tr('admin.colAction')}</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.pseudonym}</td>
                    <td className="mono">{i.skillId}</td>
                    <td>{tr(`common.levels.${i.currentLevel}`)}</td>
                    <td className="small">{i.reason}</td>
                    <td className="mono">{shortDate(i.createdAt)}</td>
                    <td>
                      {i.status === 'open' ? (
                        <button type="button" className="btn" onClick={() => setOpenId(i.id)}>{tr('admin.openReview')}</button>
                      ) : (
                        <span className="badge ghost">{tr('admin.resolved')}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.items.length === 0 && <div className="panel-body small muted">{tr('admin.emptyReviews')}</div>}
        </Panel>
      )}</Async>
    </div>
  );
}

interface Tick { criterion: string; met: 'yes' | 'partial' | 'no'; quote: string; note: string }
interface ReviewDetailData {
  id: string; pseudonym: string; skillId: string; skillName: string; currentLevel: number; reason: string; status: string;
  attempt: null | {
    challengeTitle: string; task: string; code: string | null; explanation: string | null; testsPassed: number | null; testsTotal: number | null;
    score: number | null; level: number | null; scoredBy: string | null; ticks: Tick[]; integrityFlags: string[];
  };
}
interface Recheck { available: boolean; message: string; score: number | null; level: number | null; ticks: Tick[]; differs: boolean }

function TickList({ ticks }: { ticks: Tick[] }) {
  const { t: tr } = useTranslation();
  const label = { yes: tr('admin.metYes'), partial: tr('admin.metPartial'), no: tr('admin.metNo') };
  return (
    <div className="stack">
      {ticks.map((t) => (
        <div key={t.criterion} className="notice">
          <div className="between"><b>{t.criterion}</b><span className={`badge ${t.met === 'yes' ? 'fill' : 'ghost'}`}>{label[t.met]}</span></div>
          {t.quote && <div className="quote small">{t.quote}</div>}
          {t.note && <div className="small muted">{t.note}</div>}
        </div>
      ))}
    </div>
  );
}

/** The evidence for one review, a second opinion on request, and the decision. Nothing changes until "Save decision". */
function ReviewDetail({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => void }) {
  const { t: tr } = useTranslation();
  const state = useApi<ReviewDetailData>(`/admin/reviews/${id}`);
  const [decision, setDecision] = useState<'confirm' | 'change' | 'reject'>('confirm');
  const [newLevel, setNewLevel] = useState(2);
  const [note, setNote] = useState('');
  const [second, setSecond] = useState<Recheck | null>(null);
  const [busy, setBusy] = useState<'recheck' | 'save' | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const recheck = async () => {
    setBusy('recheck'); setError(null);
    try { setSecond(await post<Recheck>(`/admin/reviews/${id}/recheck`)); } catch (err) { setError(err as Error); } finally { setBusy(null); }
  };
  const save = async () => {
    setBusy('save'); setError(null);
    try {
      await patch(`/admin/reviews/${id}`, { resolution: note.trim(), decision, ...(decision === 'change' ? { newLevel } : {}) });
      onSaved();
    } catch (err) { setError(err as Error); setBusy(null); }
  };

  return (
    <Panel title={tr('admin.detailTitle')} aside={<button type="button" className="btn" onClick={onClose}>{tr('admin.closeDetail')}</button>}>
      <div className="panel-body stack">
        <ErrorBox error={error} />
        <Async state={state}>{(d) => (
          <>
            <div className="between"><b>{d.pseudonym}</b><span className="mono">{d.skillName} ({d.skillId})</span></div>
            <div className="small">{d.reason}</div>
            <div className="row"><span className="mono muted">{tr('admin.recordLevel')}</span><LevelBadge level={d.currentLevel} /></div>
            {d.attempt === null ? (
              <div className="notice">{tr('admin.noAttempt')}</div>
            ) : (
              <>
                <div><span className="mono muted">{tr('admin.taskLabel')}</span><div><b>{d.attempt.challengeTitle}</b></div><div className="small">{d.attempt.task}</div></div>
                {d.attempt.explanation && <div><span className="mono muted">{tr('admin.explanationLabel')}</span><div className="quote">{d.attempt.explanation}</div></div>}
                {d.attempt.code && <div><span className="mono muted">{tr('admin.codeLabel')}</span><pre className="codeblock">{d.attempt.code}</pre></div>}
                <div className="row" style={{ flexWrap: 'wrap', gap: 24 }}>
                  <span><span className="mono muted">{tr('admin.testsLabel')}</span> <b>{d.attempt.testsPassed ?? '-'} / {d.attempt.testsTotal ?? '-'}</b></span>
                  <span><span className="mono muted">{tr('admin.scoreLabel')}</span> <b>{d.attempt.score ?? '-'}</b></span>
                  <span><span className="mono muted">{tr('admin.scoredBy')}</span> <b>{d.attempt.scoredBy ?? '-'}</b></span>
                </div>
                <div><span className="mono muted">{tr('admin.rubricTitle')}</span><TickList ticks={d.attempt.ticks} /></div>
                {d.attempt.integrityFlags.length > 0 && (
                  <div className="notice"><span className="mono muted">{tr('admin.integrityTitle')}</span><div className="small">{d.attempt.integrityFlags.join(', ')}</div></div>
                )}
              </>
            )}

            <div className="row" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn" disabled={busy !== null || d.attempt === null} onClick={() => void recheck()}>
                {busy === 'recheck' ? tr('admin.recheckBusy') : tr('admin.recheckBtn')}
              </button>
              <span className="small muted">{tr('admin.recheckNote')}</span>
            </div>
            {second && (
              <div className="notice stack">
                <b>{tr('admin.recheckTitle')}</b>
                <div className="small">{second.message}</div>
                {second.available && (
                  <>
                    <div className="row" style={{ gap: 24 }}>
                      <span><span className="mono muted">{tr('admin.recheckLevel')}</span> {second.level !== null && <LevelBadge level={second.level} />}</span>
                      <span><span className="mono muted">{tr('admin.recheckScore')}</span> <b>{second.score}</b></span>
                      <span className={`badge ${second.differs ? 'fill' : 'ghost'}`}>{second.differs ? tr('admin.recheckDiffers') : tr('admin.recheckSame')}</span>
                    </div>
                    <TickList ticks={second.ticks} />
                  </>
                )}
              </div>
            )}

            <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="mono muted">{tr('admin.decisionTitle')}</legend>
              <div className="seg" role="group" aria-label={tr('admin.decisionTitle')}>
                {(['confirm', 'change', 'reject'] as const).map((k) => (
                  <button key={k} type="button" className={decision === k ? 'on' : ''} aria-pressed={decision === k} onClick={() => setDecision(k)}>
                    {tr(`admin.decision${k[0]!.toUpperCase()}${k.slice(1)}`)}
                  </button>
                ))}
              </div>
              {decision === 'change' && (
                <label className="stack">
                  <span className="mono muted">{tr('admin.newLevelLabel')}</span>
                  <select className="select" value={newLevel} onChange={(e) => setNewLevel(Number(e.target.value))}>
                    {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} - {tr(`common.levels.${n}`)}</option>)}
                  </select>
                </label>
              )}
              <label className="stack">
                <span className="mono muted">{tr('admin.noteLabel')}</span>
                <textarea className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                <span className="small muted">{tr('admin.noteHint')}</span>
              </label>
              <div><button type="button" className="btn primary" disabled={busy !== null || note.trim().length < 3 || (decision === 'change' && newLevel === d.currentLevel)} onClick={() => void save()}>{tr('admin.saveDecision')}</button></div>
            </fieldset>
          </>
        )}</Async>
      </div>
    </Panel>
  );
}

interface Audit { total: number; items: { at: string; actor: string; action: string; target: string }[] }

export function AuditLog() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const state = useApi<Audit>('/admin/audit-log');
  return (
    <div className="page">
      <PageHead kicker={tr('admin.auditKicker')} title={tr('admin.auditTitle')} />
      <Async state={state}>{(d) => (
        <Panel title={tr('admin.eventsTitle')} aside={tr('admin.totalCount', { count: d.total })}>
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th>{tr('admin.colWhen')}</th>
                  <th>{tr('admin.colActor')}</th>
                  <th>{tr('admin.colAction')}</th>
                  <th>{tr('admin.colTarget')}</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((i, n) => (
                  <tr key={n}>
                    <td className="mono">{new Date(i.at).toLocaleString(dateLocale(lang))}</td>
                    <td>{i.actor}</td>
                    <td className="mono">{i.action}</td>
                    <td>{i.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.items.length === 0 && <div className="panel-body small muted">{tr('admin.emptyAudit')}</div>}
        </Panel>
      )}</Async>
    </div>
  );
}
