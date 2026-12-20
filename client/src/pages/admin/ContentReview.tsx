import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async, PageHead, Panel } from '../../components/ui';
import { post, useApi } from '../../lib/api';

interface Pending { id: string; topicSlug: string; topicTitle: string; videoId: string; videoTitle: string; atSeconds: number; text: string; options: string[]; correctIndex: number; explanation: string; basis: 'transcript' | 'title' | null }
interface Task { id: string; skillId: string; difficulty: number; status: string; title: string; prompt: string; checks: { name: string; ok: boolean; detail: string }[]; note: string | null }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Admin: nothing written by the model reaches students until it is approved here. */
export default function ContentReview() {
  const { t: tr } = useTranslation();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const state = useApi<{ total: number; pageSize: number; items: Pending[] }>(`/admin/video-questions/pending?${new URLSearchParams({ page: String(page), ...(q ? { q } : {}) })}`);
  const tasks = useApi<{ items: Task[] }>('/admin/challenges/generated');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const id = window.setTimeout(() => { setQ(typed.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(id);
  }, [typed]);

  const review = async (body: { ids?: string[]; all?: boolean; decision: 'approve' | 'reject' }) => {
    setError('');
    try {
      const r = await post<{ changed: number; pending: number }>('/admin/video-questions/review', body);
      setMessage(tr('review.done', { changed: r.changed, pending: r.pending }));
      state.reload();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  const task = async (t: Task, approve: boolean) => {
    let body: unknown = {};
    if (!approve) {
      const note = (window.prompt(tr('review.rejectWhy')) ?? '').trim();
      if (note.length < 3) return;
      body = { note };
    }
    setError('');
    try { await post(`/admin/challenges/generated/${t.id}/${approve ? 'approve' : 'reject'}`, body); tasks.reload(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <div className="page">
      <PageHead kicker={tr('review.kicker')} title={tr('review.title')} />
      <p className="small muted" style={{ margin: '0 0 12px' }}>{tr('review.help')}</p>
      {message && <div className="small" role="status" style={{ marginBottom: 8 }}>{message}</div>}
      {error && <div className="small" role="alert" style={{ marginBottom: 8 }}>{error}</div>}

      <Async state={state}>{(d) => (
        <Panel title={tr('review.videoQuestions')} aside={tr('review.waiting', { count: d.total })}>
          <div className="panel-body stack">
            <div className="row">
              <input className="input" style={{ maxWidth: 320 }} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={tr('review.search')} aria-label={tr('review.search')} />
              <button type="button" className="btn" disabled={d.items.length === 0} onClick={() => void review({ ids: d.items.map((i) => i.id), decision: 'approve' })}>{tr('review.approvePage')}</button>
              <button type="button" className="btn primary" disabled={d.total === 0 || Boolean(q)} title={q ? tr('review.clearSearch') : ''}
                onClick={() => { if (window.confirm(tr('review.confirmAll', { count: d.total }))) void review({ all: true, decision: 'approve' }); }}>{tr('review.approveAll', { count: d.total })}</button>
            </div>
            {d.items.length === 0 && <div className="small muted">{tr('review.noneWaiting')}</div>}
            {d.items.map((i) => (
              <div key={i.id} className="stack" style={{ border: '1px solid var(--line-strong)', padding: 12 }}>
                <div className="small muted">{i.topicTitle} // {i.videoTitle} // {tr('review.at', { time: clock(i.atSeconds) })} // {i.basis === 'transcript' ? tr('review.fromCaptions') : tr('review.fromTitle')}</div>
                <div><strong>{i.text}</strong></div>
                {i.options.map((o, k) => <div key={k} className="small" style={{ fontWeight: k === i.correctIndex ? 700 : 400 }}>{String.fromCharCode(65 + k)}. {o}{k === i.correctIndex ? ' ✓' : ''}</div>)}
                <div className="small muted">{i.explanation}</div>
                <div className="row">
                  <button type="button" className="btn primary" onClick={() => void review({ ids: [i.id], decision: 'approve' })}>{tr('review.approve')}</button>
                  <button type="button" className="btn" onClick={() => void review({ ids: [i.id], decision: 'reject' })}>{tr('review.reject')}</button>
                </div>
              </div>
            ))}
            <div className="row">
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>{tr('creds.prev')}</button>
              <span className="mono small">{page} / {Math.max(1, Math.ceil(d.total / d.pageSize))}</span>
              <button type="button" className="btn" disabled={page >= Math.ceil(d.total / d.pageSize)} onClick={() => setPage(page + 1)}>{tr('creds.next')}</button>
            </div>
          </div>
        </Panel>
      )}</Async>

      <div style={{ height: 16 }} />
      <Async state={tasks}>{(d) => {
        const waiting = d.items.filter((t) => t.status === 'pending-review');
        return (
          <Panel title={tr('review.codeTasks')} aside={tr('review.waiting', { count: waiting.length })}>
            <div className="panel-body stack">
              {waiting.length === 0 && <div className="small muted">{tr('review.noneWaiting')}</div>}
              {waiting.map((t) => (
                <div key={t.id} className="stack" style={{ border: '1px solid var(--line-strong)', padding: 12 }}>
                  <div className="row"><strong>{t.title}</strong><span className="mono muted">{t.skillId} // {tr('review.difficulty', { n: t.difficulty })}</span></div>
                  <div className="small">{t.prompt}</div>
                  <div className="stack small">{t.checks.map((c, k) => <div key={k}>{c.ok ? '✓' : '✗'} {c.name}: <span className="muted">{c.detail}</span></div>)}</div>
                  <div className="row">
                    <button type="button" className="btn primary" disabled={t.checks.some((c) => !c.ok)} onClick={() => void task(t, true)}>{tr('review.approve')}</button>
                    <button type="button" className="btn" onClick={() => void task(t, false)}>{tr('review.reject')}</button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        );
      }}</Async>
    </div>
  );
}
