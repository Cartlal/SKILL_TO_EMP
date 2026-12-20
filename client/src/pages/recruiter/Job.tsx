import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Async, LevelBadge, PageHead, Panel, pickLang } from '../../components/ui';
import { get, patch, post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type Name = { en: string; kn?: string; hi?: string };
type Stage = 'applied' | 'review' | 'shortlisted' | 'invited' | 'interviewing' | 'interview_done' | 'selected' | 'offered' | 'hired' | 'rejected';
interface JobView { id: string; title: string; status: 'draft' | 'open' | 'paused' | 'closed'; openings: number; description: string; skills: { skillId: string; minLevel: number; must: boolean; name: Name | null }[]; workLanguages: string[]; counts: Record<string, number> }
interface Card { rank: number; pseudonym: string; fit: number; credentialStatus: string; meetsMust: number; mustTotal: number; meetsAll: number; total: number; chips: { skillId: string; name: Name; level: number; needed: number }[]; stage: Stage | null }
interface Gap { fit: number; meetsMust: number; mustTotal: number; rows: { skillId: string; name: Name; must: boolean; required: number; level: number; state: string; plannedWeek: number | null }[]; readyInWeeks: number | null; note: string }
interface Item { pseudonym: string; stage: Stage; consent: 'none' | 'pending' | 'accepted' | 'declined'; fit: number; message: string; note: string; reason: string; contact: { name: string; email: string } | null }
interface Pipeline { job: JobView; items: Item[] }

const COLUMNS: Stage[] = ['applied', 'review', 'shortlisted', 'invited', 'interviewing', 'interview_done', 'selected', 'offered', 'hired', 'rejected'];

/** One job: candidates ranked against it, and the hiring pipeline. Names stay hidden until a candidate accepts. */
export default function Job() {
  const { id = '' } = useParams();
  const { t: tr } = useTranslation();
  const [tab, setTab] = useState<'matches' | 'pipeline'>('matches');
  const pipe = useApi<Pipeline>(`/recruiter/jobs/${id}/pipeline`);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); pipe.reload(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <div className="page">
      <Async state={pipe}>{(d) => (
        <>
          <PageHead kicker={tr('jobs.kicker')} title={d.job.title}>
            <Link className="btn" to="/recruiter/jobs">{tr('jobs.back')}</Link>
            <button type="button" className="btn" onClick={() => void run(() => patch(`/recruiter/jobs/${id}`, { status: d.job.status === 'open' ? 'closed' : 'open' }))}>{d.job.status === 'open' ? tr('jobs.close') : tr('jobs.reopen')}</button>
          </PageHead>
          <div className="row small" style={{ marginBottom: 12 }}>
            {d.job.skills.map((s) => <span key={s.skillId} className={`badge ${s.must ? 'fill' : 'ghost'}`}>{pickLang(s.name, 'en')} {s.minLevel}+{s.must ? '' : ` (${tr('jobs.niceToHave')})`}</span>)}
            <span className="mono muted">{tr('jobs.openingsCount', { count: d.job.openings })}</span>
          </div>
          {error && <div className="small" role="alert" style={{ marginBottom: 8 }}>{error}</div>}
          <div className="seg" role="tablist" style={{ marginBottom: 12 }}>
            <button type="button" className={tab === 'matches' ? 'on' : ''} onClick={() => setTab('matches')}>{tr('jobs.matches')}</button>
            <button type="button" className={tab === 'pipeline' ? 'on' : ''} onClick={() => setTab('pipeline')}>{tr('jobs.pipeline')} ({d.items.length})</button>
          </div>
          {tab === 'matches'
            ? <Matches jobId={id} inPipeline={new Set(d.items.map((i) => i.pseudonym))} onAdd={(p) => run(() => post(`/recruiter/jobs/${id}/pipeline`, { pseudonym: p }))} onInvite={(p, m) => run(() => post(`/recruiter/jobs/${id}/pipeline/${encodeURIComponent(p)}/invite`, { message: m }))} open={d.job.status === 'open'} />
            : <PipelineView items={d.items} run={run} jobId={id} />}
        </>
      )}</Async>
    </div>
  );
}

function Matches({ jobId, inPipeline, onAdd, onInvite, open }: { jobId: string; inPipeline: Set<string>; onAdd: (p: string) => Promise<void>; onInvite: (p: string, m: string) => Promise<void>; open: boolean }) {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const [verified, setVerified] = useState(true);
  const [sortBy, setSortBy] = useState<'best' | 'skill'>('best');
  const state = useApi<{ total: number; cards: Card[] }>(`/recruiter/jobs/${jobId}/matches?verifiedOnly=${verified}`);
  const [gap, setGap] = useState<{ p: string; data: Gap } | null>(null);
  const [inviting, setInviting] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const showGap = async (p: string) => {
    if (gap?.p === p) return setGap(null);
    setGap({ p, data: await get<Gap>(`/recruiter/jobs/${jobId}/matches/${encodeURIComponent(p)}/gap`) });
  };

  return (
    <Panel title={tr('jobs.rankedCandidates')} aside={state.data ? tr('jobs.total', { count: state.data.total }) : ''}>
      <div className="panel-body stack">
        <div className="between" style={{ flexWrap: 'wrap' }}>
          <label className="row small"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> {tr('jobs.verifiedOnly')}</label>
          <div className="seg" role="group" aria-label="Sort matches">
            <button type="button" className={sortBy === 'best' ? 'on' : ''} onClick={() => setSortBy('best')}>Best match</button>
            <button type="button" className={sortBy === 'skill' ? 'on' : ''} onClick={() => setSortBy('skill')}>Skill match</button>
          </div>
        </div>
        <div className="small muted">{tr('hiring.recruiterDecides')}</div>
        <Async state={state}>{(d) => {
          const sortedCards = [...d.cards].sort((a, b) => (sortBy === 'skill' ? (b.meetsMust - a.meetsMust) || (b.fit - a.fit) : b.fit - a.fit));
          return sortedCards.length === 0 ? <div className="small muted">{tr('jobs.noMatches')}</div> : (
          <div className="stack">
            {sortedCards.map((c) => (
              <div key={c.pseudonym} className="stack" style={{ border: '1px solid var(--line-strong)', padding: 12 }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div className="row">
                    <span className="mono muted">#{c.rank}</span>
                    <Link to={`/recruiter/candidates/${encodeURIComponent(c.pseudonym)}`}><strong>{c.pseudonym}</strong></Link>
                    <span className="badge fill">{tr('jobs.fit', { n: c.fit })}</span>
                    <span className="badge">{tr('jobs.meetsMust', { a: c.meetsMust, b: c.mustTotal })}</span>
                    <span className={`badge ${c.credentialStatus === 'valid' ? '' : 'ghost'}`}>{c.credentialStatus === 'valid' ? tr('jobs.verified') : tr('jobs.notVerified')}</span>
                    {c.stage && <span className="badge ghost">{tr(`hiring.stages.${c.stage}`, { defaultValue: c.stage })}</span>}
                  </div>
                  <div className="row">
                    <button type="button" className="btn" onClick={() => void showGap(c.pseudonym)}>{tr('jobs.gap')}</button>
                    <button type="button" className="btn" disabled={inPipeline.has(c.pseudonym)} onClick={() => void onAdd(c.pseudonym)}>{inPipeline.has(c.pseudonym) ? tr('jobs.inPipeline') : tr('jobs.shortlist')}</button>
                    <button type="button" className="btn primary" disabled={!open || c.stage === 'invited' || c.stage === 'rejected' || c.stage === 'hired'} onClick={() => { setInviting(inviting === c.pseudonym ? null : c.pseudonym); setMessage(''); }}>{tr('jobs.invite')}</button>
                  </div>
                </div>
                <div className="row small">{c.chips.map((ch) => <span key={ch.skillId} className="row" style={{ gap: 4 }}>{pickLang(ch.name, lang)} <LevelBadge level={ch.level} /><span className="muted">/{ch.needed}</span></span>)}</div>
                {gap?.p === c.pseudonym && (
                  <div className="stack small" style={{ background: 'var(--surface-alt)', padding: 8 }}>
                    {gap.data.rows.map((r) => (
                      <div key={r.skillId} className="row">
                        <span style={{ minWidth: 150 }}>{pickLang(r.name, lang)}{r.must ? ' *' : ''}</span>
                        <span className="mono">{tr('jobs.has', { have: r.level, need: r.required })}</span>
                        <span className={`badge ${r.state === 'gap' ? 'ghost' : 'fill'}`}>{r.state === 'gap' ? (r.plannedWeek ? tr('jobs.plannedWeek', { n: r.plannedWeek }) : tr('jobs.missing')) : tr('jobs.meets')}</span>
                      </div>
                    ))}
                    <div className="muted">{gap.data.readyInWeeks !== null ? `${tr('jobs.readyIn', { n: gap.data.readyInWeeks })} ` : ''}{gap.data.note}</div>
                  </div>
                )}
                {inviting === c.pseudonym && (
                  <div className="stack">
                    <div className="small muted">{tr('jobs.inviteHelp')}</div>
                    <textarea className="input" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={tr('jobs.inviteMessage')} />
                    <div><button type="button" className="btn primary" disabled={message.trim().length < 10} onClick={() => void onInvite(c.pseudonym, message.trim()).then(() => setInviting(null))}>{tr('jobs.sendInvite')}</button></div>
                  </div>
                )}
              </div>
            ))}
          </div>
          );
        }}</Async>
      </div>
    </Panel>
  );
}

function PipelineView({ items, run, jobId }: { items: Item[]; run: (fn: () => Promise<unknown>) => Promise<void>; jobId: string }) {
  const { t: tr } = useTranslation();
  const move = (p: string, body: Record<string, unknown>) => run(() => patch(`/recruiter/jobs/${jobId}/pipeline/${encodeURIComponent(p)}`, body));
  if (items.length === 0) return <Panel title={tr('jobs.pipeline')}><div className="panel-body small muted">{tr('jobs.pipelineEmpty')}</div></Panel>;
  return (
    <div className="stack">
      {COLUMNS.map((stage) => {
        const here = items.filter((i) => i.stage === stage);
        return (
          <Panel key={stage} title={`${tr(`hiring.stages.${stage}`, { defaultValue: stage })} (${here.length})`}>
            <div className="panel-body stack">
              {here.length === 0 && <div className="small muted">—</div>}
              {here.map((i) => (
                <div key={i.pseudonym} className="stack" style={{ border: '1px solid var(--line-strong)', padding: 10 }}>
                  <div className="row">
                    <Link to={`/recruiter/candidates/${encodeURIComponent(i.pseudonym)}`}><strong>{i.contact ? i.contact.name : i.pseudonym}</strong></Link>
                    {i.contact && <span className="mono muted">{i.pseudonym}</span>}
                    <span className="badge fill">{tr('jobs.fit', { n: i.fit })}</span>
                    <span className="badge ghost">{tr(`jobs.consent.${i.consent}`)}</span>
                  </div>
                  {i.contact && <div className="small">{i.contact.email}</div>}
                  {i.message && <div className="small muted">“{i.message}”</div>}
                  {i.reason && <div className="small">{tr('jobs.reason')}: {i.reason}</div>}
                  <NoteBox initial={i.note} onSave={(note) => move(i.pseudonym, { note })} />
                  <div className="row">
                    {i.consent === 'accepted' && stage !== 'rejected' && (['interviewing', 'interview_done', 'selected', 'offered', 'hired'] as Stage[]).filter((s) => s !== stage).map((s) => (
                      <button key={s} type="button" className="btn" onClick={() => void move(i.pseudonym, { stage: s })}>{tr('jobs.moveTo', { stage: tr(`hiring.stages.${s}`) })}</button>
                    ))}
                    {stage !== 'rejected' && stage !== 'hired' && (
                      <button type="button" className="btn" onClick={() => { const reason = window.prompt(tr('jobs.rejectWhy')); if (reason && reason.trim().length >= 3) void move(i.pseudonym, { stage: 'rejected', reason: reason.trim() }); }}>{tr('jobs.reject')}</button>
                    )}
                    {i.consent === 'pending' && <span className="small muted">{tr('jobs.waiting')}</span>}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}

function NoteBox({ initial, onSave }: { initial: string; onSave: (n: string) => Promise<void> }) {
  const { t: tr } = useTranslation();
  const [v, setV] = useState(initial);
  return (
    <div className="row">
      <input className="input" style={{ flex: 1 }} value={v} onChange={(e) => setV(e.target.value)} placeholder={tr('jobs.note')} aria-label={tr('jobs.note')} />
      <button type="button" className="btn" disabled={v === initial} onClick={() => void onSave(v)}>{tr('jobs.saveNote')}</button>
    </div>
  );
}
