import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Async, ErrorBox, PageHead, Panel } from '../../components/ui';
import { patch, useApi } from '../../lib/api';
import { useAuth, type Lang } from '../../lib/auth';

interface Role { id: string; title: string; openPosts: number; skillCount: number; required: { skillId: string; minLevel: number; name: { en: string } | null }[] }
interface Me { lang: Lang; targetRoleId: string; hoursPerWeek: number; access: { untimed: boolean; voice: boolean; largeText: boolean } }

const LANGS: { id: Lang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'kn', label: 'Kannada' }, { id: 'hi', label: 'Hindi' }];
const ACCESS = [
  { key: 'untimed', label: 'Untimed mode', hint: 'No clock on any challenge' },
  { key: 'voice', label: 'Voice answers', hint: 'Speak your explanation' },
  { key: 'largeText', label: 'Large text', hint: 'Bigger type everywhere' }
] as const;

/** M1 Onboarding: language, target role, study hours, access options. */
export default function Onboarding() {
  const roles = useApi<{ roles: Role[] }>('/roles');
  const me = useApi<{ learner: Me }>('/learners/me');
  const { setLang } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Me | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => { if (me.data && !form) setForm(me.data.learner); }, [me.data, form]);

  const save = async () => {
    if (!form) return;
    try {
      await patch('/learners/me', { lang: form.lang, targetRoleId: form.targetRoleId, hoursPerWeek: form.hoursPerWeek, access: form.access });
      setLang(form.lang);
      document.body.classList.toggle('large-text', form.access.largeText);
      navigate('/learner/challenge');
    } catch (err) {
      setError(err as Error);
    }
  };

  return (
    <div className="page">
      <PageHead kicker="Step 01 / 03 // Mission setup" title="Choose language and target role" />
      <p className="muted" style={{ maxWidth: 640 }}>Challenges, prompts and feedback appear in your language. Your answers are graded on logic, not fluency.</p>
      <Async state={roles}>{({ roles: list }) => !form ? null : (
        <div className="grid g2">
          <div className="stack">
            <Panel title="Language"><div className="panel-body row">
              {LANGS.map((l) => <button key={l.id} className={`btn ${form.lang === l.id ? 'primary' : ''}`} onClick={() => setForm({ ...form, lang: l.id })}>{l.id.toUpperCase()} {l.label}</button>)}
            </div></Panel>
            <Panel title="Study time per week"><div className="panel-body row">
              <input className="input" type="number" min={1} max={60} style={{ width: 100 }} value={form.hoursPerWeek} onChange={(e) => setForm({ ...form, hoursPerWeek: Number(e.target.value) })} />
              <span className="mono">hrs / week</span>
            </div></Panel>
            <Panel title="Access options"><div className="panel-body">
              {ACCESS.map((a) => (
                <label key={a.key} className="check">
                  <input type="checkbox" checked={form.access[a.key]} onChange={(e) => setForm({ ...form, access: { ...form.access, [a.key]: e.target.checked } })} />
                  <span><b>{a.label}</b><br /><span className="small muted">{a.hint}</span></span>
                </label>
              ))}
            </div></Panel>
          </div>
          <Panel title="Target role" aside={`${list.length} roles`}>
            {list.map((r) => (
              <label key={r.id} className="list-row check" style={{ background: form.targetRoleId === r.id ? 'var(--surface-alt)' : undefined }}>
                <input type="radio" name="role" checked={form.targetRoleId === r.id} onChange={() => setForm({ ...form, targetRoleId: r.id })} />
                <span>
                  <b>{r.title}</b> <span className="mono muted">{r.id} // {r.openPosts} open posts</span><br />
                  <span className="small muted">{r.required.map((q) => q.name?.en ?? q.skillId).join(', ')}</span>
                </span>
              </label>
            ))}
          </Panel>
        </div>
      )}</Async>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary" onClick={() => void save()} disabled={!form}>Begin assessment</button>
        <span className="small muted">Sample learner data only. No college name is ever shown on your credential.</span>
      </div>
      <ErrorBox error={error} />
    </div>
  );
}
