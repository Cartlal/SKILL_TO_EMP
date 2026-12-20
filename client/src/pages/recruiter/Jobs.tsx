import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LEVEL_LABELS } from 'shared';
import { Async, PageHead, Panel, pickLang } from '../../components/ui';
import { post, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

type Name = { en: string; kn?: string; hi?: string };
interface Role { id: string; title: string; required: { skillId: string; minLevel: number; name: Name | null }[] }
interface Job { id: string; title: string; roleId: string; openings: number; status: 'open' | 'closed'; skills: { skillId: string }[]; counts: Record<string, number> }
interface Draft { skillId: string; minLevel: number; must: boolean; name: Name | null }

const STAGE_KEYS = ['shortlisted', 'invited', 'interviewing', 'offered', 'hired', 'rejected'] as const;

interface Verification { status: 'none' | 'pending' | 'approved' | 'rejected'; company: string; website: string; about: string; decisionNote: string }

/** Invites need an approved company. This panel is the apply form and shows where the application stands. */
function VerificationPanel() {
  const { t: tr } = useTranslation();
  const v = useApi<Verification>('/recruiter/verification');
  const [company, setCompany] = useState('');
  const [website, setWebsite] = useState('');
  const [about, setAbout] = useState('');
  const [error, setError] = useState('');
  if (!v.data) return null;
  const d = v.data;
  if (d.status === 'approved') return <div className="small" style={{ marginBottom: 12 }}><span className="badge fill">{tr('verify.approved')}</span> {d.company}</div>;
  if (d.status === 'pending') return <Panel title={tr('verify.title')}><div className="panel-body small">{tr('verify.pending', { company: d.company })}</div></Panel>;
  const submit = async () => {
    setError('');
    try { await post('/recruiter/verification', { company, website, about }); v.reload(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <Panel title={tr('verify.title')}>
      <div className="panel-body stack">
        <div className="small">{tr('verify.help')}</div>
        {d.status === 'rejected' && <div className="small" role="status"><strong>{tr('verify.rejected')}</strong> {d.decisionNote}</div>}
        <label className="field"><span className="mono">{tr('verify.company')}</span><input className="input" value={company} onChange={(e) => setCompany(e.target.value)} /></label>
        <label className="field"><span className="mono">{tr('verify.website')}</span><input className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" /></label>
        <label className="field"><span className="mono">{tr('verify.about')}</span><textarea className="input" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} /></label>
        {error && <div className="small" role="alert">{error}</div>}
        <div><button type="button" className="btn primary" disabled={company.trim().length < 2 || about.trim().length < 20} onClick={() => void submit()}>{tr('verify.apply')}</button></div>
      </div>
    </Panel>
  );
}

/** Recruiter jobs: post a job from a role's skills, then open it to see ranked matches and the pipeline. */
export default function Jobs() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const jobs = useApi<{ items: Job[] }>('/recruiter/jobs');
  const roles = useApi<{ roles: Role[] }>('/roles');
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [roleId, setRoleId] = useState('J02');
  const [skills, setSkills] = useState<Draft[]>([]);
  const [languages, setLanguages] = useState('');
  const [openings, setOpenings] = useState(1);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const everySkill = useMemo(() => {
    const m = new Map<string, Name | null>();
    roles.data?.roles.forEach((r) => r.required.forEach((q) => m.set(q.skillId, q.name)));
    return [...m].map(([skillId, name]) => ({ skillId, name }));
  }, [roles.data]);

  const pickRole = (id: string) => {
    setRoleId(id);
    const r = roles.data?.roles.find((x) => x.id === id);
    if (r) setSkills(r.required.map((q) => ({ skillId: q.skillId, minLevel: Math.max(1, q.minLevel), must: true, name: q.name })));
    if (r && !title) setTitle(r.title);
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await post('/recruiter/jobs', {
        title, roleId, description, openings,
        skills: skills.map(({ skillId, minLevel, must }) => ({ skillId, minLevel, must })),
        workLanguages: languages.split(',').map((x) => x.trim()).filter(Boolean)
      });
      setOpen(false);
      setTitle(''); setSkills([]); setDescription(''); setLanguages(''); setOpenings(1);
      jobs.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHead kicker={tr('jobs.kicker')} title={tr('jobs.title')}>
        <button type="button" className="btn primary" onClick={() => { setOpen((o) => !o); if (!open && skills.length === 0) pickRole(roleId); }}>{open ? tr('jobs.cancel') : tr('jobs.post')}</button>
      </PageHead>

      <VerificationPanel />

      {open && (
        <Panel title={tr('jobs.newJob')}>
          <div className="panel-body stack">
            <label className="field"><span className="mono">{tr('jobs.jobTitle')}</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="field"><span className="mono">{tr('jobs.startFromRole')}</span>
              <select className="select" value={roleId} onChange={(e) => pickRole(e.target.value)}>
                {roles.data?.roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            </label>
            <div className="mono">{tr('jobs.skillsNeeded')}</div>
            {skills.map((s, i) => (
              <div key={s.skillId} className="row">
                <span style={{ minWidth: 160 }}>{pickLang(s.name, lang) || s.skillId}</span>
                <select className="select" style={{ width: 150 }} value={s.minLevel} onChange={(e) => setSkills(skills.map((x, j) => (j === i ? { ...x, minLevel: Number(e.target.value) } : x)))} aria-label={tr('jobs.minLevel')}>
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{LEVEL_LABELS[n]}+</option>)}
                </select>
                <label className="row small"><input type="checkbox" checked={s.must} onChange={(e) => setSkills(skills.map((x, j) => (j === i ? { ...x, must: e.target.checked } : x)))} /> {tr('jobs.mustHave')}</label>
                <button type="button" className="btn" onClick={() => setSkills(skills.filter((_, j) => j !== i))}>{tr('jobs.remove')}</button>
              </div>
            ))}
            <select className="select" value="" onChange={(e) => { const f = everySkill.find((x) => x.skillId === e.target.value); if (f) setSkills([...skills, { skillId: f.skillId, minLevel: 2, must: false, name: f.name }]); }} aria-label={tr('jobs.addSkill')}>
              <option value="">{tr('jobs.addSkill')}</option>
              {everySkill.filter((x) => !skills.some((s) => s.skillId === x.skillId)).map((x) => <option key={x.skillId} value={x.skillId}>{pickLang(x.name, lang) || x.skillId}</option>)}
            </select>
            <div className="row">
              <label className="field" style={{ flex: 1 }}><span className="mono">{tr('jobs.languages')}</span><input className="input" value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="Kannada, Hindi" /></label>
              <label className="field"><span className="mono">{tr('jobs.openings')}</span><input className="input" type="number" min={1} max={500} value={openings} onChange={(e) => setOpenings(Math.max(1, Number(e.target.value) || 1))} style={{ width: 100 }} /></label>
            </div>
            <label className="field"><span className="mono">{tr('jobs.description')}</span><textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
            {error && <div className="small" role="alert">{error}</div>}
            <div><button type="button" className="btn primary" disabled={busy || title.trim().length < 3 || skills.length === 0} onClick={() => void submit()}>{tr('jobs.save')}</button></div>
            <div className="small muted">{tr('jobs.matchNote')}</div>
          </div>
        </Panel>
      )}

      <Async state={jobs}>{(d) => d.items.length === 0 ? (
        <Panel title={tr('jobs.yourJobs')}><div className="panel-body small muted">{tr('jobs.none')}</div></Panel>
      ) : (
        <Panel title={tr('jobs.yourJobs')}>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>{tr('jobs.jobTitle')}</th><th>{tr('jobs.status')}</th><th>{tr('jobs.openings')}</th>{STAGE_KEYS.map((k) => <th key={k}>{tr(`jobs.stage.${k}`)}</th>)}</tr></thead>
              <tbody>
                {d.items.map((j) => (
                  <tr key={j.id}>
                    <td><Link to={`/recruiter/jobs/${j.id}`}>{j.title}</Link></td>
                    <td><span className={`badge ${j.status === 'open' ? 'fill' : 'ghost'}`}>{tr(`jobs.${j.status}`)}</span></td>
                    <td className="mono">{j.openings}</td>
                    {STAGE_KEYS.map((k) => <td key={k} className="mono">{j.counts[k] ?? 0}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}</Async>
    </div>
  );
}
