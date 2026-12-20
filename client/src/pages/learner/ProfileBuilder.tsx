import { useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { resumeReadiness, RESUME_MAX_BYTES, type GithubImportResult, type LearnerProfile, type ProfileProject, type ResumeScanResult } from 'shared';
import { ErrorBox, Panel } from '../../components/ui';
import { post } from '../../lib/api';

interface Props {
  profile: LearnerProfile;
  skillCount: number;
  onChange: (next: LearnerProfile) => void;
  /** Called with catalogue skill ids found by a scan, to add to "skills you already have". */
  onSkills: (ids: string[]) => void;
  onName: (name: string) => void;
}

const SOURCE_KEY: Record<ProfileProject['source'], string> = { manual: 'profile.sourceManual', resume: 'profile.sourceResume', github: 'profile.sourceGithub' };

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('Could not read the file'));
    reader.readAsDataURL(file);
  });
}

/** Profile text, projects (title first, details on click), and the three quick ways to fill them: resume, LinkedIn, GitHub. */
export default function ProfileBuilder({ profile, skillCount, onChange, onSkills, onName }: Props) {
  const { t: tr } = useTranslation();
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState<'resume' | 'linkedin' | 'github' | null>(null);
  const [note, setNote] = useState('');
  const [linkedinText, setLinkedinText] = useState('');
  const [ghUser, setGhUser] = useState('');
  const [offers, setOffers] = useState<ProfileProject[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [draft, setDraft] = useState({ title: '', description: '', link: '' });
  const ready = resumeReadiness(profile, skillCount);

  const mergeProjects = (incoming: ProfileProject[]) => {
    const have = new Set(profile.projects.map((p) => p.title.toLowerCase()));
    return [...profile.projects, ...incoming.filter((p) => !have.has(p.title.toLowerCase()))].slice(0, 6);
  };

  /** Fills empty profile fields from a scan and offers the scanned projects, never overwriting what the learner typed. */
  const applyScan = (r: ResumeScanResult) => {
    if (!r.readable) return setNote(tr('profile.scanUnreadable'));
    const p = r.profile;
    onChange({
      ...profile,
      headline: profile.headline || p.headline,
      summary: profile.summary || p.summary,
      education: profile.education.length ? profile.education : p.education,
      links: { github: profile.links.github || p.links.github, linkedin: profile.links.linkedin || p.links.linkedin, portfolio: profile.links.portfolio || p.links.portfolio }
    });
    if (r.displayName) onName(r.displayName);
    onSkills(r.skillIds);
    setOffers(p.projects);
    setPicked(new Set(p.projects.map((_, i) => i)));
    setNote(tr('profile.scanDone', { projects: p.projects.length, skills: r.skillIds.length }));
  };

  const run = async (kind: 'resume' | 'linkedin' | 'github', job: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    setNote('');
    try { await job(); } catch (err) { setError(err as Error); } finally { setBusy(null); }
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > RESUME_MAX_BYTES) return setError(new Error(tr('profile.fileTooLarge')));
    void run('resume', async () => {
      applyScan(await post<ResumeScanResult>('/profile/resume-scan', { mimeType: file.type, dataBase64: await toBase64(file) }));
    });
  };

  const addPicked = () => {
    onChange({ ...profile, projects: mergeProjects(offers.filter((_, i) => picked.has(i))) });
    setOffers([]);
  };

  const update = (i: number, change: Partial<ProfileProject>) =>
    onChange({ ...profile, projects: profile.projects.map((p, j) => (j === i ? { ...p, ...change } : p)) });

  return (
    <div className="stack">
      <Panel title={tr('profile.fastTitle')}>
        <div className="panel-body stack">
          <p className="small muted" style={{ margin: 0 }}>{tr('profile.fastIntro')}</p>
          <div className="row">
            <label className="btn" style={{ cursor: 'pointer' }}>
              {busy === 'resume' ? tr('profile.reading') : tr('profile.scanResume')}
              <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" hidden onChange={onFile} disabled={busy !== null} />
            </label>
            <span className="small muted">{tr('profile.scanHint')}</span>
          </div>
          <details>
            <summary style={{ cursor: 'pointer' }}>{tr('profile.linkedinTitle')}</summary>
            <p className="small muted">{tr('profile.linkedinHint')}</p>
            <textarea className="input" rows={5} value={linkedinText} onChange={(e) => setLinkedinText(e.target.value)} aria-label={tr('profile.linkedinTitle')} />
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn" disabled={busy !== null || linkedinText.trim().length < 80}
                onClick={() => void run('linkedin', async () => applyScan(await post<ResumeScanResult>('/profile/resume-scan', { text: linkedinText })))}>
                {busy === 'linkedin' ? tr('profile.reading') : tr('profile.readText')}
              </button>
              <span className="small muted">{tr('profile.linkedinMin')}</span>
            </div>
          </details>
          <div className="row">
            <input className="input" style={{ maxWidth: 240 }} placeholder={tr('profile.githubPlaceholder')} value={ghUser} aria-label={tr('profile.githubUser')} onChange={(e) => setGhUser(e.target.value)} />
            <button type="button" className="btn" disabled={busy !== null || ghUser.trim().length === 0}
              onClick={() => void run('github', async () => {
                const r = await post<GithubImportResult>('/profile/github-import', { username: ghUser.trim() });
                setOffers(r.projects);
                setPicked(new Set());
                setNote(r.projects.length ? tr('profile.githubFound', { count: r.projects.length }) : tr('profile.githubNone'));
              })}>
              {busy === 'github' ? tr('profile.reading') : tr('profile.importGithub')}
            </button>
          </div>
          <p className="small muted" style={{ margin: 0 }}>{tr('profile.privacyOfScan')}</p>
          {note && <div className="notice" role="status">{note}</div>}
          <ErrorBox error={error} />
        </div>
      </Panel>

      {offers.length > 0 && (
        <Panel title={tr('profile.offersTitle')} aside={tr('profile.offersCount', { count: offers.length })}>
          {offers.map((o, i) => (
            <label key={`${o.title}-${i}`} className="list-row check">
              <input type="checkbox" checked={picked.has(i)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} />
              <span><b>{o.title}</b>{o.languages.length > 0 && <span className="small muted"> · {o.languages.join(', ')}</span>}</span>
            </label>
          ))}
          <div className="panel-body row">
            <button type="button" className="btn primary" disabled={picked.size === 0} onClick={addPicked}>{tr('profile.addSelected', { count: picked.size })}</button>
            <button type="button" className="btn" onClick={() => setOffers([])}>{tr('profile.dismiss')}</button>
            <span className="small muted">{tr('profile.maxProjects')}</span>
          </div>
        </Panel>
      )}

      <Panel title={tr('profile.aboutTitle')}>
        <div className="panel-body stack">
          <label className="field">
            <span className="field-label">{tr('profile.headline')}</span>
            <input className="input" maxLength={120} value={profile.headline} placeholder={tr('profile.headlinePlaceholder')} onChange={(e) => onChange({ ...profile, headline: e.target.value })} />
          </label>
          <label className="field">
            <span className="field-label">{tr('profile.summary')}</span>
            <textarea className="input" rows={4} maxLength={600} value={profile.summary} onChange={(e) => onChange({ ...profile, summary: e.target.value })} />
            <span className="small muted">{profile.summary.length} / 600</span>
          </label>
        </div>
      </Panel>

      <Panel title={tr('profile.educationTitle')} aside={<button type="button" className="btn" style={{ minHeight: 36 }} disabled={profile.education.length >= 5}
        onClick={() => onChange({ ...profile, education: [...profile.education, { institution: '', degree: '', year: '' }] })}>{tr('profile.add')}</button>}>
        <div className="panel-body stack">
          <p className="small muted" style={{ margin: 0 }}>{tr('profile.educationHint')}</p>
          {profile.education.map((e, i) => (
            <div key={i} className="row">
              <input className="input" style={{ flex: '2 1 160px' }} aria-label={tr('profile.degree')} placeholder={tr('profile.degree')} value={e.degree}
                onChange={(ev) => onChange({ ...profile, education: profile.education.map((x, j) => (j === i ? { ...x, degree: ev.target.value } : x)) })} />
              <input className="input" style={{ flex: '2 1 160px' }} aria-label={tr('profile.institution')} placeholder={tr('profile.institution')} value={e.institution}
                onChange={(ev) => onChange({ ...profile, education: profile.education.map((x, j) => (j === i ? { ...x, institution: ev.target.value } : x)) })} />
              <input className="input" style={{ flex: '0 1 90px' }} aria-label={tr('profile.year')} placeholder={tr('profile.year')} maxLength={9} value={e.year}
                onChange={(ev) => onChange({ ...profile, education: profile.education.map((x, j) => (j === i ? { ...x, year: ev.target.value } : x)) })} />
              <button type="button" className="btn" aria-label={tr('profile.remove')} onClick={() => onChange({ ...profile, education: profile.education.filter((_, j) => j !== i) })}>{tr('profile.remove')}</button>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title={tr('profile.projectsTitle')} aside={tr('profile.projectsCount', { count: profile.projects.length })}>
        {profile.projects.length === 0 && <div className="panel-body small muted">{tr('profile.noProjects')}</div>}
        {profile.projects.map((p, i) => (
          <details key={`${p.title}-${i}`} className="list-row">
            <summary style={{ cursor: 'pointer', minHeight: 32, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <b>{p.title}</b> <span className="badge ghost">{tr(SOURCE_KEY[p.source])}</span>
            </summary>
            <div className="stack" style={{ marginTop: 10 }}>
              <label className="field"><span className="field-label">{tr('profile.projectTitle')}</span>
                <input className="input" maxLength={100} value={p.title} onChange={(e) => update(i, { title: e.target.value })} /></label>
              <label className="field"><span className="field-label">{tr('profile.projectDescription')}</span>
                <textarea className="input" rows={3} maxLength={400} value={p.description} onChange={(e) => update(i, { description: e.target.value })} /></label>
              {p.languages.length > 0 && <div className="row">{p.languages.map((l) => <span key={l} className="badge soft">{l}</span>)}</div>}
              <label className="field"><span className="field-label">{tr('profile.projectLink')}</span>
                <input className="input" value={p.link} placeholder="https://" onChange={(e) => update(i, { link: e.target.value })} /></label>
              <div className="row">
                {/^https?:\/\//.test(p.link) && <a className="btn" href={p.link} target="_blank" rel="noopener noreferrer">{tr('profile.openLink')}</a>}
                <button type="button" className="btn" onClick={() => onChange({ ...profile, projects: profile.projects.filter((_, j) => j !== i) })}>{tr('profile.remove')}</button>
              </div>
            </div>
          </details>
        ))}
        <details className="list-row">
          <summary style={{ cursor: 'pointer', minHeight: 32, display: 'flex', alignItems: 'center' }}>{tr('profile.addByHand')}</summary>
          <div className="stack" style={{ marginTop: 10 }}>
            <input className="input" maxLength={100} placeholder={tr('profile.projectTitle')} aria-label={tr('profile.projectTitle')} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <textarea className="input" rows={3} maxLength={400} placeholder={tr('profile.projectDescription')} aria-label={tr('profile.projectDescription')} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            <input className="input" placeholder="https://" aria-label={tr('profile.projectLink')} value={draft.link} onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
            <div><button type="button" className="btn primary" disabled={!draft.title.trim() || profile.projects.length >= 6}
              onClick={() => { onChange({ ...profile, projects: [...profile.projects, { title: draft.title.trim(), description: draft.description, link: /^https?:\/\//.test(draft.link) ? draft.link : '', source: 'manual', languages: [] }] }); setDraft({ title: '', description: '', link: '' }); }}>{tr('profile.addProject')}</button></div>
          </div>
        </details>
      </Panel>

      <Panel title={tr('profile.linksTitle')}>
        <div className="panel-body stack">
          {(['github', 'linkedin', 'portfolio'] as const).map((k) => (
            <label key={k} className="field"><span className="field-label">{tr(`profile.link.${k}`)}</span>
              <input className="input" placeholder="https://" value={profile.links[k]} onChange={(e) => onChange({ ...profile, links: { ...profile.links, [k]: e.target.value } })} /></label>
          ))}
        </div>
      </Panel>

      <Panel title={tr('profile.readyTitle')} aside={`${ready.score}%`}>
        <div className="panel-body stack">
          <div className="bar" role="progressbar" aria-valuenow={ready.score} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${ready.score}%` }} /></div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {ready.checks.map((c) => <li key={c.id}><b>{c.ok ? tr('profile.done') : tr('profile.todo')}</b> {tr(`profile.checks.${c.id}`)}</li>)}
          </ul>
          <p className="small muted" style={{ margin: 0 }}>{tr('profile.readyNote')}</p>
        </div>
      </Panel>
    </div>
  );
}
