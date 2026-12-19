import { useState } from 'react';
import type { Project as ProjectData } from 'shared';
import { ErrorBox, LevelBadge, PageHead, Panel, t } from '../../components/ui';
import { post } from '../../lib/api';
import { useAuth } from '../../lib/auth';

const STEPS = [['submit', 'Submit link'], ['skills', 'Skills found'], ['explain', 'Explain your code'], ['live', 'Live change']] as const;

/** W2 Prove your project: the second route in, for work the learner already built. */
export default function Project() {
  const { lang } = useAuth();
  const [url, setUrl] = useState('https://github.com/asha-demo/shop-inventory');
  const [p, setP] = useState<ProjectData | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<ProjectData | void>) => {
    setBusy(true); setError(null);
    try { const r = await fn(); if (r) setP(r); } catch (err) { setError(err as Error); } finally { setBusy(false); }
  };
  const q = p?.questions.find((x) => x.state === 'open');

  return (
    <div className="page">
      <PageHead kicker="Second route in // Work you already built" title="Prove your project">
        <span className="badge">Read-only access</span>
        {p && <button className="btn" onClick={() => void act(() => post<ProjectData>(`/projects/${p.id}/rescan`))}>Re-scan project</button>}
      </PageHead>

      {p && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          {STEPS.map(([key, label], i) => (
            <section key={key} className={`panel stat ${p.steps[key] === 'active' ? 'inverse' : ''}`} style={{ minHeight: 0 }}>
              <span className="display h2">{String(i + 1).padStart(2, '0')}</span><b>{label}</b><span className="mono">{p.steps[key]}</span>
            </section>
          ))}
        </div>
      )}

      <div className="grid g2">
        <div className="stack">
          <Panel title="Repository" aside="Step 01">
            <div className="panel-body stack">
              <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="GitHub link" />
              <button className="btn primary" disabled={busy} onClick={() => void act(() => post<ProjectData>('/projects', { repoUrl: url }))}>Read my repository</button>
              {p?.stats && <div className="row">{[['Files', p.stats.files], ['Lines', p.stats.lines.toLocaleString()], ['JavaScript', `${p.stats.jsPercent}%`]].map(([l, v]) => <div key={l}><div className="display h2">{v}</div><div className="mono muted">{l}</div></div>)}</div>}
              <p className="small muted">Public repositories only. Code is read, never run outside the sandbox.</p>
            </div>
          </Panel>
          {p && (
            <Panel title="Skills found in your code" aside="Step 02">
              {p.detected.map((d) => (
                <div key={`${d.file}:${d.line}`} className="list-row between">
                  <span className="row"><b>{d.topic}</b><span className="small muted">{t(d.name, lang)}</span><LevelBadge level={d.level} /></span>
                  <span className="mono">{d.file}:{d.line}</span>
                </div>
              ))}
            </Panel>
          )}
        </div>
        {p && (
          <div className="stack">
            {q && (
              <Panel title={`Question ${q.n} of ${p.questions.length} // from your code`} aside="Step 03">
                <div className="panel-body stack">
                  <div className="mono muted">{q.file}</div>
                  <pre className="codeblock">{q.code}</pre>
                  <b>{q.prompt}</b>
                  <textarea className="input" rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Speak in Kannada or English, or type here" aria-label="Your answer" />
                  <div className="row">{q.criteria.map((c) => <span key={c.key} className={`badge ${c.met ? 'fill' : 'ghost'}`}>{c.label}</span>)}</div>
                  <div className="row">
                    <button className="btn" onClick={() => void act(() => post<ProjectData>(`/projects/${p.id}/answers`, { questionN: q.n, skip: true }))}>Skip</button>
                    <button className="btn primary" disabled={!answer.trim() || busy} onClick={() => void act(() => post<ProjectData>(`/projects/${p.id}/answers`, { questionN: q.n, answer: { text: answer, lang, inputMode: 'typed' } }))}>Submit answer</button>
                  </div>
                </div>
              </Panel>
            )}
            <Panel title="Live change // 15 minutes" aside="Step 04">
              <div className="panel-body stack">
                <b>{p.liveChange.task}</b>
                <p className="small muted">Done in our editor. Someone who only copied a project usually cannot do this.</p>
                <div className="between"><span className="display h2">{p.liveChange.minutes}:00</span><span className="badge">{p.liveChange.state}</span></div>
              </div>
            </Panel>
            <div className="notice small">Result: skills are credited as PROJECT-VERIFIED and shown next to CHALLENGE-VERIFIED on your credential, so a recruiter sees where each piece of evidence came from.</div>
          </div>
        )}
      </div>
      <ErrorBox error={error} />
    </div>
  );
}
