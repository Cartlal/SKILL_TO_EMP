import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async, PageHead, Panel } from '../../components/ui';
import { post, useApi } from '../../lib/api';

interface Category { slug: string; name: string; note: string; topics: number; completed: number }
interface Result { chosenIndex: number; correct: boolean; correctIndex: number; explanation: string }
interface Question { id: string; atSeconds: number; text: string; options: string[]; answered: Result | null }
interface Video { videoId: string; title: string; channel: string; duration: string; durationSeconds: number; thumbnail: string; questions: Question[]; questionsOn: boolean }
interface TopicVideos { slug: string; title: string; videos: Video[] }

/** The slice of the YouTube IFrame API this page uses. */
interface YtPlayer { getCurrentTime(): number; pauseVideo(): void; playVideo(): void; seekTo(seconds: number, allowSeekAhead: boolean): void; destroy(): void }
interface YtApi { Player: new (el: HTMLElement, opts: { videoId: string; host: string; playerVars: Record<string, number | string>; events?: { onReady?: () => void } }) => YtPlayer }
declare global { interface Window { YT?: YtApi; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<YtApi> | null = null;
function loadYoutube(): Promise<YtApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  });
  return apiPromise;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface TopicRow { slug: string; title: string; status: string; videoCount: number; category: string }

/**
 * The learning library: areas on the left, the topics of the chosen area (or search results) in the
 * middle, and the lessons of the chosen topic on the right. The lesson pauses with a question at the
 * times the admin set; only the first answer counts and the video then carries on.
 */
interface GapSkill { skillId: string; name: { en: string }; level: number; requiredLevel: number }
interface Recommended {
  gaps: (GapSkill & { topics: number })[];
  items: { videoId: string; title: string; channel: string; duration: string; thumbnail: string; topicSlug: string; topicTitle: string; questions: number; answered: number; watched: boolean; forSkills: GapSkill[] }[];
}

const LEVELS = ['None', 'Beginner', 'Working', 'Strong'];

/** Videos ranked by the skills the learner's role needs and they have not proven yet. */
function RecommendedStrip({ onOpen }: { onOpen: (slug: string, videoId: string) => void }) {
  const { t: tr } = useTranslation();
  const state = useApi<Recommended>('/learning/recommended?limit=20');
  const [all, setAll] = useState(false);
  if (state.error || !state.data) return null;
  const d = state.data;
  if (d.gaps.length === 0) {
    return <Panel title={tr('learn.forYou')}><div className="panel-body small muted">{tr('learn.noGaps')}</div></Panel>;
  }
  const shown = all ? d.items : d.items.slice(0, 6);
  return (
    <Panel title={tr('learn.forYou')} aside={tr('learn.forYouAside', { count: d.gaps.length })}>
      <div className="panel-body stack">
        <div className="small">
          {tr('learn.youNeed')}{' '}
          {d.gaps.map((g, i) => (
            <span key={g.skillId}>{i > 0 ? ', ' : ''}<strong>{g.name.en}</strong> <span className="muted">({LEVELS[g.level]} → {LEVELS[g.requiredLevel]})</span></span>
          ))}
        </div>
        <div className="lib-cards">
          {shown.map((v, i) => (
            <button key={`${v.topicSlug}-${v.videoId}`} type="button" className="btn" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 0, textTransform: 'none', letterSpacing: 0, textAlign: 'left', opacity: v.watched ? 0.6 : 1 }}
              onClick={() => onOpen(v.topicSlug, v.videoId)}>
              <span style={{ position: 'relative', display: 'block', aspectRatio: '16 / 9', background: '#111' }}>
                <img src={v.thumbnail} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <span className="mono" style={{ position: 'absolute', left: 6, top: 6, background: 'var(--primary)', color: '#fff', padding: '2px 8px', fontSize: 12, fontWeight: 700 }}>#{i + 1}</span>
                <span className="mono" style={{ position: 'absolute', right: 6, bottom: 6, background: 'rgba(0,0,0,.8)', color: '#fff', padding: '2px 6px', fontSize: 10 }}>{v.duration}</span>
              </span>
              <span style={{ padding: 8 }}>
                <span className="small" style={{ display: 'block', fontWeight: 600 }}>{v.title}</span>
                <span className="small muted" style={{ display: 'block' }}>{tr('learn.helpsWith', { skills: v.forSkills.map((s) => s.name.en).join(', ') })}</span>
                <span className="small muted">{v.watched ? tr('learn.watched') : v.questions > 0 ? tr('learn.questionsCount', { count: v.questions }) : v.topicTitle}</span>
              </span>
            </button>
          ))}
        </div>
        {d.items.length > 6 && <div><button type="button" className="btn" onClick={() => setAll(!all)}>{all ? tr('learn.showFewer') : tr('learn.showAll', { count: d.items.length })}</button></div>}
      </div>
    </Panel>
  );
}

export default function Learn() {
  const { t: tr } = useTranslation();
  const cats = useApi<{ categories: Category[]; totals: { topics: number; completed: number; studying: number } }>('/learning/categories');
  const [category, setCategory] = useState('');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [slug, setSlug] = useState<string | null>(null);
  // Set when a recommended video is opened, so the lessons pane starts on that video.
  const [startVideo, setStartVideo] = useState<string | null>(null);

  // Search waits for a pause in typing so each keystroke does not hit the server.
  useEffect(() => {
    const id = window.setTimeout(() => setQ(typed.trim()), 300);
    return () => window.clearTimeout(id);
  }, [typed]);

  const active = category || cats.data?.categories[0]?.slug || '';
  const list = useApi<{ items: TopicRow[] }>(q || active ? `/learning/topics?${new URLSearchParams(q ? { q } : { category: active })}` : null);
  const current = cats.data?.categories.find((c) => c.slug === active);

  // Open the first topic of a list, as the reference library does, unless the learner already chose one in it.
  useEffect(() => {
    const items = list.data?.items;
    if (!items || items.length === 0) return;
    if (!slug || !items.some((t) => t.slug === slug)) setSlug(items[0]!.slug);
  }, [list.data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page">
      <PageHead kicker={tr('learn.kicker')} title={tr('learn.title')}>
        <input className="input" style={{ minWidth: 240 }} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={tr('learn.search')} aria-label={tr('learn.search')} />
      </PageHead>
      {cats.data && <p className="small muted" style={{ margin: '0 0 12px' }}>{tr('learn.intro', { topics: cats.data.totals.topics, areas: cats.data.categories.length, done: cats.data.totals.completed })}</p>}
      <RecommendedStrip onOpen={(topic, videoId) => {
        setTyped(''); setQ(''); setStartVideo(videoId); setSlug(topic);
        window.setTimeout(() => document.getElementById('lessons')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      }} />
      <div style={{ height: 12 }} />
      <div className="lib-grid">
        <Panel title={tr('learn.areas')}>
          <Async state={cats}>{(d) => (
            <div className="stack" style={{ maxHeight: '70vh', overflowY: 'auto', gap: 2, padding: 8, opacity: q ? 0.5 : 1 }}>
              {d.categories.map((c, i) => (
                <button key={c.slug} type="button" className={`btn ${active === c.slug && !q ? 'primary' : ''}`} style={{ justifyContent: 'space-between', textAlign: 'left', textTransform: 'none', letterSpacing: 0, minHeight: 36 }}
                  onClick={() => { setTyped(''); setQ(''); setCategory(c.slug); }}>
                  <span><span className="muted">{i + 1}.</span> {c.name}</span>
                  <span className="mono">{c.completed}/{c.topics}</span>
                </button>
              ))}
            </div>
          )}</Async>
        </Panel>
        <Panel title={q ? tr('learn.resultsFor', { q }) : current?.name ?? tr('learn.topics')}>
          <div style={{ padding: 8 }}>
            {!q && current?.note && <p className="small muted" style={{ margin: '0 4px 8px' }}>{current.note}</p>}
            <Async state={list}>{(d) => (
              <div className="stack" style={{ maxHeight: '64vh', overflowY: 'auto', gap: 2 }}>
                {d.items.map((t) => (
                  <button key={t.slug} type="button" className={`btn ${slug === t.slug ? 'primary' : ''}`} style={{ justifyContent: 'space-between', textAlign: 'left', textTransform: 'none', letterSpacing: 0, minHeight: 36 }} onClick={() => { setStartVideo(null); setSlug(t.slug); }}>
                    <span>{t.title}</span>
                    <span className="mono" title={t.status === 'completed' ? tr('learn.completed') : t.videoCount > 0 ? tr('learn.videosReady') : ''}>
                      {t.status === 'completed' ? '✓' : t.videoCount > 0 ? '●' : ''}
                    </span>
                  </button>
                ))}
                {d.items.length === 0 && <div className="small muted">{tr('learn.noTopics')}</div>}
              </div>
            )}</Async>
          </div>
        </Panel>
        {slug ? <div id="lessons"><TopicLessons slug={slug} startVideo={startVideo} /></div> : <Panel title={tr('learn.pick')}><div className="panel-body small muted">{tr('learn.pickHelp')}</div></Panel>}
      </div>
    </div>
  );
}

function TopicLessons({ slug, startVideo }: { slug: string; startVideo?: string | null }) {
  const { t: tr } = useTranslation();
  const state = useApi<TopicVideos>(`/learning/topics/${slug}/videos`);
  const [index, setIndex] = useState(0);
  // Videos that ask questions come first, so the lesson that opens is one the learner is quizzed on.
  const ordered = useMemo(() => {
    const list = state.data?.videos ?? [];
    return [...list].sort((a, b) => Number(b.questionsOn && b.questions.length > 0) - Number(a.questionsOn && a.questions.length > 0));
  }, [state.data]);
  // Start on the recommended video when one was picked, otherwise the first video.
  useEffect(() => {
    const at = startVideo ? ordered.findIndex((v) => v.videoId === startVideo) : -1;
    setIndex(at >= 0 ? at : 0);
  }, [slug, startVideo, ordered]);
  return (
    <Async state={state}>{(raw) => { const d = { ...raw, videos: ordered }; return d.videos.length === 0
      ? <Panel title={d.title}><div className="panel-body small muted">{tr('learn.noVideos')}</div></Panel>
      : (
        <div className="stack">
          <Player key={d.videos[index]!.videoId} topicTitle={d.title} video={d.videos[index]!} />
          {d.videos.length > 1 && (
            <div>
              <div className="mono muted" style={{ marginBottom: 8 }}>{tr('learn.moreLessons')}</div>
              <div className="lib-cards">
                {d.videos.map((v, i) => i === index ? null : (
                  <button key={v.videoId} type="button" className="btn" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 0, textTransform: 'none', letterSpacing: 0, textAlign: 'left' }} onClick={() => setIndex(i)}>
                    <span style={{ position: 'relative', display: 'block', aspectRatio: '16 / 9', background: '#111' }}>
                      <img src={v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <span className="mono" style={{ position: 'absolute', right: 6, bottom: 6, background: 'rgba(0,0,0,.8)', color: '#fff', padding: '2px 6px', fontSize: 10 }}>{v.duration}</span>
                    </span>
                    <span style={{ padding: 8 }}>
                      <span className="small" style={{ display: 'block' }}>{v.title}</span>
                      <span className="small muted">{v.channel}{v.questionsOn && v.questions.length > 0 ? ` // ${tr('learn.questionsCount', { count: v.questions.length })}` : ''}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ); }}</Async>
  );
}

function Player({ topicTitle, video }: { topicTitle: string; video: Video }) {
  const { t: tr } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YtPlayer | null>(null);
  const [questions, setQuestions] = useState(video.questions);
  const [active, setActive] = useState<Question | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(questions);
  pending.current = questions;
  const showing = useRef<string | null>(null);
  showing.current = active?.id ?? null;

  useEffect(() => {
    let dead = false;
    void loadYoutube().then((YT) => {
      if (dead || !host.current) return;
      const el = document.createElement('div');
      host.current.replaceChildren(el);
      player.current = new YT.Player(el, { videoId: video.videoId, host: 'https://www.youtube-nocookie.com', playerVars: { rel: 0, modestbranding: 1, playsinline: 1, origin: window.location.origin } });
    });
    return () => { dead = true; player.current?.destroy(); player.current = null; };
  }, [video.videoId]);

  // Watch the clock. A question fires when playback reaches its time, and also when the learner jumps past it,
  // so a question cannot be avoided by seeking ahead. The video stays paused until it is answered.
  useEffect(() => {
    if (!video.questionsOn) return;
    const timer = window.setInterval(() => {
      const p = player.current;
      if (!p || showing.current || typeof p.getCurrentTime !== 'function') return;
      const t = p.getCurrentTime();
      const next = pending.current.find((x) => !x.answered && t >= x.atSeconds);
      if (!next) return;
      p.pauseVideo();
      setActive(next);
    }, 400);
    return () => window.clearInterval(timer);
  }, [video.questionsOn]);

  const choose = useCallback(async (question: Question, chosenIndex: number) => {
    setBusy(true);
    setError('');
    try {
      const result = await post<Result>(`/learning/video-questions/${question.id}/answer`, { chosenIndex });
      setQuestions((qs) => qs.map((x) => (x.id === question.id ? { ...x, answered: result } : x)));
      setActive((a) => (a && a.id === question.id ? { ...a, answered: result } : a));
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('common.networkError'));
    } finally {
      setBusy(false);
    }
  }, [tr]);

  // A checkpoint row: an answered one reopens its question and explanation; an open one jumps to just before it.
  const goTo = (q: Question) => {
    if (q.answered) { player.current?.pauseVideo(); setActive(q); return; }
    player.current?.seekTo(Math.max(0, q.atSeconds - 3), true);
    player.current?.playVideo();
  };
  const resume = () => { setActive(null); player.current?.playVideo(); };
  const left = useMemo(() => questions.filter((x) => !x.answered), [questions]);
  const right = questions.filter((x) => x.answered?.correct).length;
  const done = questions.filter((x) => x.answered).length;

  return (
    <Panel title={topicTitle} aside={video.duration}>
      <div className="panel-body stack">
        <div className="small">{video.title} <span className="muted">// {video.channel}</span></div>
        <div style={{ position: 'relative', aspectRatio: '16 / 9', background: '#000' }}>
          <div ref={host} style={{ position: 'absolute', inset: 0 }} className="yt-host" />
          {active && (
            <div role="dialog" aria-modal="true" aria-label={tr('learn.questionLabel')} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.88)', color: '#fff', padding: 16, overflowY: 'auto' }}>
              <div className="mono" style={{ marginBottom: 8 }}>{tr('learn.stopAt', { time: clock(active.atSeconds) })}</div>
              <div className="h3" style={{ marginBottom: 12 }}>{active.text}</div>
              <div className="stack">
                {active.options.map((o, i) => {
                  const a = active.answered;
                  const state = a ? (i === a.correctIndex ? 'right' : i === a.chosenIndex ? 'wrong' : '') : '';
                  return (
                    <button key={i} type="button" className="btn" disabled={busy || !!a} onClick={() => void choose(active, i)}
                      style={{ justifyContent: 'flex-start', textTransform: 'none', letterSpacing: 0, opacity: 1, ...(state === 'right' ? { background: '#1f7a3d', color: '#fff' } : state === 'wrong' ? { background: '#a3322b', color: '#fff' } : {}) }}>
                      <span className="mono">{String.fromCharCode(65 + i)}</span> {o}
                    </button>
                  );
                })}
              </div>
              {error && <div className="small" role="alert" style={{ marginTop: 8 }}>{error}</div>}
              {active.answered && (
                <div className="stack" style={{ marginTop: 12 }}>
                  <div className="small"><strong>{active.answered.correct ? tr('learn.correct') : tr('learn.notQuite')}</strong> {active.answered.explanation}</div>
                  <button type="button" className="btn primary" style={{ background: '#fff', color: '#000' }} onClick={resume}>{tr('learn.continue')}</button>
                </div>
              )}
            </div>
          )}
        </div>
        {video.questionsOn && questions.length > 0 && (
          <div className="stack">
            <div className="small">{tr('learn.pauses', { count: questions.length })}</div>
            <div className="row small">
              <span className="badge ghost">{tr('learn.progress', { done, total: questions.length, right })}</span>
              {done === 0 && <span className="muted">{tr('learn.playToSee')}</span>}
            </div>
            <div className="mono muted">{tr('learn.checkpoints')}</div>
            <ol className="checkpoints">
              {questions.map((q) => {
                const a = q.answered;
                return (
                  <li key={q.id}>
                    <button type="button" className="checkpoint" onClick={() => goTo(q)} aria-label={a ? tr('learn.review') : tr('learn.jumpTo', { time: clock(q.atSeconds) })}>
                      <span className="mono checkpoint-time">{clock(q.atSeconds)}</span>
                      <span className="checkpoint-text">{a ? q.text : tr('learn.questionAt', { time: clock(q.atSeconds) })}</span>
                      <span className={`badge ${a ? (a.correct ? 'ok' : 'warn') : 'ghost'}`}>{a ? (a.correct ? tr('learn.correct') : tr('learn.notQuite')) : tr('learn.waiting')}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        {!video.questionsOn && <div className="small muted">{tr('learn.questionsOff')}</div>}
        {video.questionsOn && questions.length === 0 && <div className="small muted">{tr('learn.noQuestionsHere')}</div>}
      </div>
    </Panel>
  );
}
