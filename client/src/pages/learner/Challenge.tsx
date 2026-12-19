import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ChallengeItem, Dashboard } from 'shared';
import { ErrorBox, PageHead, Panel, t } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth, type Lang } from '../../lib/auth';

interface Run { passed: number; total: number; failed: number }
type SpeechCtor = new () => { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; start: () => void; stop: () => void };

/** Optional voice input with the browser's own speech recognition (no audio leaves the browser API). */
function useSpeech(lang: Lang, onText: (s: string) => void) {
  const [listening, setListening] = useState(false);
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  const start = () => {
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => onText(Array.from(e.results).map((r) => r[0].transcript).join(' '));
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };
  return { supported: Boolean(Ctor), listening, start };
}

/** M2 Challenge runner: adaptive items, practice runs, explanation, submit. */
export default function Challenge() {
  const dash = useApi<Dashboard>('/learners/me/dashboard');
  const { lang } = useAuth();
  const [skillId, setSkillId] = useState('S02');
  const [item, setItem] = useState<ChallengeItem | null>(null);
  const [code, setCode] = useState('');
  const [answer, setAnswer] = useState('');
  const [explain, setExplain] = useState('');
  const [mode, setMode] = useState<'voice' | 'typed'>('typed');
  const [run, setRun] = useState<Run | null>(null);
  const [lastAttempt, setLastAttempt] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const pastes = useRef(0);
  const started = useRef(Date.now());
  const speech = useSpeech(lang, (s) => { setExplain((e) => (e ? `${e} ${s}` : s)); setMode('voice'); });

  const show = (next: ChallengeItem | null) => {
    setItem(next);
    setCode(next?.starterCode ?? '');
    setAnswer('');
    setExplain('');
    setRun(null);
    pastes.current = 0;
    started.current = Date.now();
  };

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (err) { setError(err as Error); } finally { setBusy(false); }
  };

  const start = () => act(async () => {
    const d = await post<{ item: ChallengeItem }>('/assessments', { skillId });
    setDone(false);
    show(d.item);
  });

  const practice = () => act(async () => { if (item) setRun(await post<Run>(`/attempts/${item.attemptId}/run`, { code })); });

  const submit = () => act(async () => {
    if (!item) return;
    const body = {
      ...(item.type === 'code' ? { code } : { answer }),
      ...(explain.trim() && { explanation: { text: explain.trim(), lang, inputMode: mode } }),
      signals: { pasteCount: pastes.current, timeMs: Date.now() - started.current }
    };
    const res = await post<{ hasNext: boolean }>(`/attempts/${item.attemptId}/submit`, body);
    setLastAttempt(item.attemptId);
    if (!res.hasNext) { setDone(true); show(null); return; }
    const next = await (await fetch(`/api/assessments/${item.assessmentId}/next`, { credentials: 'include' })).json() as { data: { done: boolean; item: ChallengeItem | null } };
    if (next.data.done) { setDone(true); show(null); } else show(next.data.item);
  });

  useEffect(() => { const s = dash.data?.skills.find((x) => x.level < x.requiredLevel); if (s) setSkillId(s.skillId); }, [dash.data]);

  if (!item) {
    return (
      <div className="page">
        <PageHead kicker="Adaptive code and explain tasks" title="Take a challenge" />
        {done && (
          <div className="notice row" style={{ marginBottom: 16 }}>
            <b>Run complete.</b> Your level was updated.
            {lastAttempt && <Link className="btn primary" to={`/learner/result/${lastAttempt}`}>See why this level</Link>}
          </div>
        )}
        <Panel title="Choose a skill" aside="5 items // difficulty adapts to you">
          <div className="panel-body stack">
            <select className="select" value={skillId} onChange={(e) => setSkillId(e.target.value)} aria-label="Skill">
              {(dash.data?.skills ?? [{ skillId: 'S02', name: { en: 'JavaScript' }, requiredLevel: 2, level: 0 }]).map((s) => (
                <option key={s.skillId} value={s.skillId}>{t(s.name, lang)} ({s.skillId})</option>
              ))}
            </select>
            <p className="small muted">A pass moves the next item up a level, a miss moves it down. Language, grammar and accent are never scored.</p>
            <button className="btn primary" onClick={() => void start()} disabled={busy}>{busy ? 'Starting...' : 'Start'}</button>
            <ErrorBox error={error} />
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHead kicker={`Challenge ${String(item.index).padStart(2, '0')} / ${String(item.total).padStart(2, '0')}`} title={t(item.title, lang)}>
        {item.untimed && <span className="badge">Untimed</span>}
        <span className="badge fill">Difficulty {item.difficulty} / 5</span>
      </PageHead>
      <div className="grid g2">
        <div className="stack">
          <Panel title={`Task // ${item.topic}`} aside={item.prompt.kn ? 'EN | KN' : 'EN'}>
            <div className="panel-body">{t(item.prompt, lang)}</div>
          </Panel>
          {item.type === 'code' ? (
            <Panel title={item.fileName ?? 'solution.js'} aside="Run: hidden tests">
              <textarea className="input code" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} onPaste={() => { pastes.current += 1; }} aria-label="Your code" />
              <div className="panel-body between">
                <button className="btn" onClick={() => void practice()} disabled={busy}>Run tests</button>
                {run && <span className="mono"><b>{run.passed} / {run.total} passed</b>{run.failed > 0 && ` // ${run.failed} failed`}</span>}
              </div>
            </Panel>
          ) : (
            <Panel title="Your answer"><div className="panel-body"><input className="input" value={answer} onChange={(e) => setAnswer(e.target.value)} aria-label="Your answer" /></div></Panel>
          )}
        </div>
        <Panel title="Step 2 // Explain your solution" aside={mode === 'voice' ? 'Voice' : 'Typed'}>
          <div className="panel-body stack">
            <textarea className="input" rows={7} value={explain} onChange={(e) => { setExplain(e.target.value); setMode('typed'); }} placeholder="How does it work? What happens with an empty or failing input? How fast is it?" aria-label="Explanation" />
            {speech.supported && <button className="btn" onClick={speech.start} disabled={speech.listening}>{speech.listening ? 'Listening...' : `Speak (${lang.toUpperCase()})`}</button>}
            <button className="btn primary block" onClick={() => void submit()} disabled={busy}>{busy ? 'Grading...' : 'Submit attempt'}</button>
            <p className="small muted">Explain in English, Kannada or Hindi. Only the logic is scored.</p>
            <ErrorBox error={error} />
          </div>
        </Panel>
      </div>
    </div>
  );
}
