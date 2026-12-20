import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async, PageHead, Panel } from '../../components/ui';
import { del, patch, post, useApi } from '../../lib/api';

interface Q { id: string; atSeconds: number; text: string; options: string[]; correctIndex: number; explanation: string; active: boolean; source: 'ai' | 'admin'; basis: 'transcript' | 'title' | null; review: 'pending' | 'approved' | 'rejected'; answered: number; correct: number }
interface V { videoId: string; title: string; channel: string; duration: string; durationSeconds: number; on: boolean; questions: Q[] }
interface Topic { slug: string; title: string; globalOn: boolean; canGenerate: boolean; videos: V[] }
interface Topics { globalOn: boolean; items: { slug: string; title: string; category: string; videos: number; questions: number }[]; totals: { topics: number; videos: number; questions: number } }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** "3:25", "205" or "1:02:05" to seconds; null when it is not a time. */
function parseClock(text: string): number | null {
  const parts = text.trim().split(':').map(Number);
  if (parts.length < 1 || parts.length > 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) return null;
  return parts.reduce((t, n) => t * 60 + n, 0);
}

/** Admin: write, time, switch and regenerate the questions that pop up in lesson videos. */
export default function VideoQuestions() {
  const { t: tr } = useTranslation();
  const [q, setQ] = useState('');
  const list = useApi<Topics>(`/admin/video-questions?${new URLSearchParams(q ? { q } : {})}`);
  const [slug, setSlug] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const setGlobal = async (enabled: boolean) => {
    await post('/admin/video-questions/switch', { scope: 'global', enabled });
    list.reload();
    setMessage(enabled ? tr('vq.globalOnDone') : tr('vq.globalOffDone'));
  };

  return (
    <div className="page">
      <PageHead kicker={tr('vq.kicker')} title={tr('vq.title')}>
        {list.data && (
          <label className="row small"><input type="checkbox" checked={list.data.globalOn} onChange={(e) => void setGlobal(e.target.checked)} /> {tr('vq.globalSwitch')}</label>
        )}
      </PageHead>
      {message && <div className="small" role="status" style={{ marginBottom: 8 }}>{message}</div>}
      <div className="grid" style={{ gridTemplateColumns: 'minmax(240px, 340px) minmax(0, 1fr)', alignItems: 'start' }}>
        <Panel title={tr('vq.topics')} aside={list.data ? tr('vq.totals', list.data.totals) : ''}>
          <div className="panel-body stack">
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('learn.search')} aria-label={tr('learn.search')} />
            <Async state={list}>{(d) => (
              <div className="stack" style={{ maxHeight: 560, overflowY: 'auto', gap: 4 }}>
                {d.items.map((t) => (
                  <button key={t.slug} type="button" className={`btn ${slug === t.slug ? 'primary' : ''}`} style={{ justifyContent: 'space-between', textAlign: 'left', textTransform: 'none', letterSpacing: 0 }} onClick={() => setSlug(t.slug)}>
                    <span>{t.title}</span><span className="mono">{t.questions}</span>
                  </button>
                ))}
              </div>
            )}</Async>
          </div>
        </Panel>
        {slug ? <TopicEditor key={slug} slug={slug} onChanged={list.reload} /> : <Panel title={tr('vq.pick')}><div className="panel-body small muted">{tr('vq.pickHelp')}</div></Panel>}
      </div>
    </div>
  );
}

function TopicEditor({ slug, onChanged }: { slug: string; onChanged: () => void }) {
  const { t: tr } = useTranslation();
  const state = useApi<Topic>(`/admin/video-questions/topics/${slug}`);
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setErr('');
    try { await fn(); state.reload(); onChanged(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <Async state={state}>{(t) => (
      <div className="stack">
        <div className="small muted">{t.title}{!t.globalOn && ` // ${tr('vq.globalIsOff')}`}</div>
        {err && <div className="small" role="alert">{err}</div>}
        {t.videos.map((v) => (
          <Panel key={v.videoId} title={v.title} aside={v.duration}>
            <div className="panel-body stack">
              <div className="row small">
                <a href={`https://www.youtube.com/watch?v=${v.videoId}`} target="_blank" rel="noreferrer noopener">{tr('vq.openVideo')}</a>
                <label className="row"><input type="checkbox" checked={v.on} onChange={(e) => void run(() => post('/admin/video-questions/switch', { scope: 'video', videoId: v.videoId, enabled: e.target.checked }))} /> {tr('vq.videoSwitch')}</label>
                <button type="button" className="btn" disabled={!t.canGenerate || v.questions.length > 0} title={t.canGenerate ? '' : tr('vq.noModel')} onClick={() => void run(() => post('/admin/video-questions/generate', { topicSlug: slug, videoId: v.videoId }))}>{tr('vq.generate')}</button>
                <button type="button" className="btn" onClick={() => void run(() => post('/admin/video-questions', { topicSlug: slug, videoId: v.videoId, atSeconds: Math.max(10, Math.round(v.durationSeconds / 2) || 60), text: tr('vq.newText'), options: ['A', 'B', 'C', 'D'].map((x) => tr('vq.newOption', { x })), correctIndex: 0, explanation: tr('vq.newExplanation'), active: false }))}>{tr('vq.add')}</button>
              </div>
              {v.questions.length === 0 && <div className="small muted">{tr('vq.none')}</div>}
              {v.questions.map((qn) => (
                <QuestionRow key={qn.id + qn.text} q={qn} canGenerate={t.canGenerate}
                  onSave={(body) => run(() => patch(`/admin/video-questions/${qn.id}`, body))}
                  onDelete={() => run(() => del(`/admin/video-questions/${qn.id}`))}
                  onRegenerate={() => run(() => post('/admin/video-questions/generate', { topicSlug: slug, videoId: v.videoId, replaceQuestionId: qn.id }))} />
              ))}
            </div>
          </Panel>
        ))}
      </div>
    )}</Async>
  );
}

function QuestionRow({ q, canGenerate, onSave, onDelete, onRegenerate }: {
  q: Q; canGenerate: boolean; onSave: (b: Partial<Omit<Q, 'id' | 'source' | 'answered' | 'correct'>>) => Promise<void>; onDelete: () => Promise<void>; onRegenerate: () => Promise<void>;
}) {
  const { t: tr } = useTranslation();
  const [time, setTime] = useState(clock(q.atSeconds));
  const [text, setText] = useState(q.text);
  const [options, setOptions] = useState(q.options);
  const [correct, setCorrect] = useState(q.correctIndex);
  const [why, setWhy] = useState(q.explanation);
  useEffect(() => { setTime(clock(q.atSeconds)); setText(q.text); setOptions(q.options); setCorrect(q.correctIndex); setWhy(q.explanation); }, [q]);
  const seconds = parseClock(time);
  const dirty = seconds !== q.atSeconds || text !== q.text || options.join('\n') !== q.options.join('\n') || correct !== q.correctIndex || why !== q.explanation;
  const rate = q.answered > 0 ? Math.round((100 * q.correct) / q.answered) : null;

  return (
    <div className="stack" style={{ border: '1px solid var(--line-strong)', padding: 12, opacity: q.active ? 1 : 0.7 }}>
      <div className="row">
        <label className="row small">{tr('vq.at')} <input className="input" style={{ width: 90 }} value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={seconds === null} /></label>
        {q.review !== 'approved' && <span className="badge">{tr(q.review === 'rejected' ? 'vq.rejected' : 'vq.waitingReview')}</span>}
        <span className="badge ghost">{q.source === 'ai' ? (q.basis === 'transcript' ? tr('vq.fromCaptions') : tr('vq.fromTitle')) : tr('vq.byAdmin')}</span>
        <span className="badge ghost">{rate === null ? tr('vq.noAnswers') : tr('vq.stats', { right: q.correct, total: q.answered, rate })}</span>
        <label className="row small"><input type="checkbox" checked={q.active} onChange={(e) => void onSave({ active: e.target.checked })} /> {tr('vq.on')}</label>
      </div>
      <textarea className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} aria-label={tr('vq.question')} />
      {options.map((o, i) => (
        <label key={i} className="row">
          <input type="radio" name={`c-${q.id}`} checked={correct === i} onChange={() => setCorrect(i)} aria-label={tr('vq.markCorrect', { n: i + 1 })} />
          <input className="input" style={{ flex: 1 }} value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} aria-label={tr('vq.option', { n: i + 1 })} />
        </label>
      ))}
      <textarea className="input" rows={2} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={tr('vq.explanation')} aria-label={tr('vq.explanation')} />
      <div className="row">
        <button type="button" className="btn primary" disabled={!dirty || seconds === null} onClick={() => void onSave({ atSeconds: seconds!, text, options, correctIndex: correct, explanation: why })}>{tr('vq.save')}</button>
        <button type="button" className="btn" disabled={!canGenerate} title={canGenerate ? '' : tr('vq.noModel')} onClick={() => void onRegenerate()}>{tr('vq.regenerate')}</button>
        <button type="button" className="btn" onClick={() => { if (window.confirm(tr('vq.confirmDelete'))) void onDelete(); }}>{tr('vq.delete')}</button>
      </div>
    </div>
  );
}

