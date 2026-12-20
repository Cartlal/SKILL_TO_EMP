import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { LEVEL_LABELS } from 'shared';
import { ActionNotice, ConfirmModal, explainError } from '../../components/RecruiterShared';
import { ErrorBox, Loading, PageHead, Panel, pickLang, shortDate } from '../../components/ui';
import { post, useApi, type ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  createJob,
  deleteJob,
  duplicateJob,
  fetchMyJobs,
  getJobDetail,
  updateJob,
  type JobWriteBody,
  type MyJobRow
} from '../../lib/hiringApi';
import { useRecruiterMe } from '../../lib/recruiterMe';

type Name = { en: string; kn?: string; hi?: string };
interface Role { id: string; title: string; required: { skillId: string; minLevel: number; name: Name | null }[] }
interface DraftSkill { skillId: string; minLevel: number; must: boolean; name: Name | null }
interface Verification { status: 'none' | 'pending' | 'approved' | 'rejected'; company: string; website: string; about: string; decisionNote: string }

/** Exported for reuse on /recruiter/company (N-13). */
export function VerificationPanel() {
  const { t: tr } = useTranslation();
  const v = useApi<Verification>('/recruiter/verification');
  const [company, setCompany] = useState('');
  const [website, setWebsite] = useState('');
  const [about, setAbout] = useState('');
  const [error, setError] = useState('');
  if (!v.data) return null;
  const d = v.data;
  if (d.status === 'approved') {
    return (
      <div className="small" style={{ marginBottom: 12 }}>
        <span className="badge ok">{tr('verify.approved', { defaultValue: 'Verified company' })}</span> {d.company}
      </div>
    );
  }
  if (d.status === 'pending') {
    return (
      <Panel title={tr('verify.title', { defaultValue: 'Company verification' })} className="mt-16">
        <div className="panel-body small">{tr('verify.pending', { company: d.company, defaultValue: `Verification pending for ${d.company}` })}</div>
      </Panel>
    );
  }
  const submit = async () => {
    setError('');
    try {
      await post('/recruiter/verification', { company, website, about });
      void v.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Panel title={tr('verify.title', { defaultValue: 'Company verification' })}>
      <div className="panel-body stack">
        <div className="small">{tr('verify.help', { defaultValue: 'Apply for company verification to invite candidates.' })}</div>
        {d.status === 'rejected' && (
          <div className="notice small" role="status">
            <strong>{tr('verify.rejected', { defaultValue: 'Rejected:' })}</strong> {d.decisionNote}
          </div>
        )}
        <label className="field"><span className="mono">{tr('verify.company', { defaultValue: 'Company' })}</span><input className="input" value={company} onChange={(e) => setCompany(e.target.value)} /></label>
        <label className="field"><span className="mono">{tr('verify.website', { defaultValue: 'Website' })}</span><input className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" /></label>
        <label className="field"><span className="mono">{tr('verify.about', { defaultValue: 'About' })}</span><textarea className="input" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} /></label>
        {error && <div className="error small" role="alert">{error}</div>}
        <div>
          <button type="button" className="btn primary" disabled={company.trim().length < 2 || about.trim().length < 20} onClick={() => void submit()}>
            {tr('verify.apply', { defaultValue: 'Apply for verification' })}
          </button>
        </div>
      </div>
    </Panel>
  );
}

interface JobFormState {
  title: string;
  roleId: string;
  description: string;
  skills: DraftSkill[];
  languages: string;
  openings: number;
  company: string;
  department: string;
  category: string;
  employmentType: 'full-time' | 'part-time' | 'contract' | 'internship';
  workMode: 'remote' | 'hybrid' | 'on-site';
  location: string;
  qualification: string;
  preferredSkillsText: string;
  experienceMin: string;
  experienceMax: string;
  salaryMin: string;
  salaryMax: string;
  deadline: string;
  requiredDocuments: string;
  additional: string;
}

const emptyForm = (): JobFormState => ({
  title: '',
  roleId: 'J02',
  description: '',
  skills: [],
  languages: '',
  openings: 1,
  company: '',
  department: '',
  category: '',
  employmentType: 'full-time',
  workMode: 'on-site',
  location: '',
  qualification: '',
  preferredSkillsText: '',
  experienceMin: '',
  experienceMax: '',
  salaryMin: '',
  salaryMax: '',
  deadline: '',
  requiredDocuments: '',
  additional: ''
});

const STATUS_TABS = ['all', 'open', 'draft', 'paused', 'closed'] as const;

/** N-03 My jobs (/recruiter/jobs): status filter tabs, full posting form, and lifecycle actions. */
export default function Jobs() {
  const { t: tr } = useTranslation();
  const { lang } = useAuth();
  const { can } = useRecruiterMe();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('status') as (typeof STATUS_TABS)[number] | null) ?? 'all';

  const roles = useApi<{ roles: Role[] }>('/roles');
  const [items, setItems] = useState<MyJobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<ApiError | Error | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<JobFormState>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MyJobRow | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchMyJobs(activeTab === 'all' ? undefined : activeTab);
      setItems(res.items);
    } catch (err) {
      setLoadError(err as Error);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const everySkill = useMemo(() => {
    const m = new Map<string, Name | null>();
    roles.data?.roles.forEach((r) => r.required.forEach((q) => m.set(q.skillId, q.name)));
    return [...m].map(([skillId, name]) => ({ skillId, name }));
  }, [roles.data]);

  const pickRole = (id: string, currentTitle = form.title) => {
    const r = roles.data?.roles.find((x) => x.id === id);
    setForm((prev) => ({
      ...prev,
      roleId: id,
      title: currentTitle || r?.title || prev.title,
      skills: r ? r.required.map((q) => ({ skillId: q.skillId, minLevel: Math.max(1, q.minLevel), must: true, name: q.name })) : prev.skills
    }));
  };

  const openCreate = () => {
    setEditingId(null);
    const fresh = emptyForm();
    const r = roles.data?.roles.find((x) => x.id === fresh.roleId);
    if (r) {
      fresh.title = r.title;
      fresh.skills = r.required.map((q) => ({ skillId: q.skillId, minLevel: Math.max(1, q.minLevel), must: true, name: q.name }));
    }
    setForm(fresh);
    setFormOpen(true);
  };

  const openEdit = async (row: MyJobRow) => {
    setBusy(true);
    try {
      const d = await getJobDetail(row.id);
      const det = (d.details ?? {}) as Record<string, unknown>;
      setEditingId(row.id);
      setForm({
        title: d.title,
        roleId: d.roleId || 'J02',
        description: d.description ?? '',
        skills: d.skills.map((s) => ({ skillId: s.skillId, minLevel: s.minLevel, must: s.must, name: s.name })),
        languages: d.workLanguages.join(', '),
        openings: d.openings || 1,
        company: String(det.company ?? ''),
        department: String(det.department ?? ''),
        category: String(det.category ?? ''),
        employmentType: ((row.employmentType || det.employmentType || 'full-time') as JobFormState['employmentType']),
        workMode: ((row.workMode || det.workMode || 'on-site') as JobFormState['workMode']),
        location: String(row.location || det.location || ''),
        qualification: String(det.qualification ?? ''),
        preferredSkillsText: String(det.preferredSkillsText ?? ''),
        experienceMin: det.experienceMin !== undefined ? String(det.experienceMin) : '',
        experienceMax: det.experienceMax !== undefined ? String(det.experienceMax) : '',
        salaryMin: det.salaryMin !== undefined ? String(det.salaryMin) : '',
        salaryMax: det.salaryMax !== undefined ? String(det.salaryMax) : '',
        deadline: row.deadline ? row.deadline.slice(0, 10) : String(det.deadline ?? ''),
        requiredDocuments: Array.isArray(det.requiredDocuments) ? (det.requiredDocuments as string[]).join(', ') : '',
        additional: String(det.additional ?? '')
      });
      setFormOpen(true);
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const expMinNum = form.experienceMin.trim() === '' ? undefined : Number(form.experienceMin);
  const expMaxNum = form.experienceMax.trim() === '' ? undefined : Number(form.experienceMax);
  const salMinNum = form.salaryMin.trim() === '' ? undefined : Number(form.salaryMin);
  const salMaxNum = form.salaryMax.trim() === '' ? undefined : Number(form.salaryMax);

  const validationError =
    form.title.trim().length < 3
      ? tr('hiring.myJobs.valTitle')
      : form.skills.length === 0
        ? tr('hiring.myJobs.valSkill')
        : expMinNum !== undefined && expMaxNum !== undefined && expMinNum > expMaxNum
          ? tr('hiring.myJobs.valExp')
          : salMinNum !== undefined && salMaxNum !== undefined && salMinNum > salMaxNum
            ? tr('hiring.myJobs.valSalary')
            : null;

  const saveForm = async (statusChoice?: 'draft' | 'open') => {
    if (validationError) {
      setNotice({ kind: 'err', text: validationError });
      return;
    }
    setBusy(true);
    setNotice(null);
    const body: JobWriteBody = {
      title: form.title.trim(),
      roleId: form.roleId,
      description: form.description.trim(),
      skills: form.skills.map(({ skillId, minLevel, must }) => ({ skillId, minLevel, must })),
      workLanguages: form.languages.split(',').map((s) => s.trim()).filter((s) => s.length >= 2).slice(0, 6),
      openings: Math.max(1, form.openings),
      ...(form.company.trim() && { company: form.company.trim() }),
      ...(form.department.trim() && { department: form.department.trim() }),
      ...(form.category.trim() && { category: form.category.trim() }),
      employmentType: form.employmentType,
      workMode: form.workMode,
      ...(form.location.trim() && { location: form.location.trim() }),
      ...(form.qualification.trim() && { qualification: form.qualification.trim() }),
      ...(form.preferredSkillsText.trim() && { preferredSkillsText: form.preferredSkillsText.trim() }),
      ...(expMinNum !== undefined && !Number.isNaN(expMinNum) && { experienceMin: expMinNum }),
      ...(expMaxNum !== undefined && !Number.isNaN(expMaxNum) && { experienceMax: expMaxNum }),
      ...(salMinNum !== undefined && !Number.isNaN(salMinNum) && { salaryMin: salMinNum }),
      ...(salMaxNum !== undefined && !Number.isNaN(salMaxNum) && { salaryMax: salMaxNum }),
      ...(form.deadline && { deadline: form.deadline }),
      ...(form.requiredDocuments.trim() && {
        requiredDocuments: form.requiredDocuments.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10)
      }),
      ...(form.additional.trim() && { additional: form.additional.trim() }),
      ...(statusChoice && { status: statusChoice })
    };
    try {
      if (editingId) await updateJob(editingId, body);
      else await createJob(body);
      setFormOpen(false);
      setEditingId(null);
      setNotice({ kind: 'ok', text: tr('hiring.myJobs.savedNotice') });
      await loadJobs();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (id: string, status: 'open' | 'paused' | 'closed') => {
    setBusy(true);
    try {
      await updateJob(id, { status });
      setNotice({ kind: 'ok', text: tr('hiring.myJobs.savedNotice') });
      await loadJobs();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    setBusy(true);
    try {
      await duplicateJob(id);
      setNotice({ kind: 'ok', text: tr('hiring.myJobs.duplicatedNotice') });
      await loadJobs();
    } catch (err) {
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteJob(deleteTarget.id);
      setDeleteTarget(null);
      setNotice({ kind: 'ok', text: tr('hiring.myJobs.deletedNotice') });
      await loadJobs();
    } catch (err) {
      setDeleteTarget(null);
      setNotice({ kind: 'err', text: explainError(err, tr) });
    } finally {
      setBusy(false);
    }
  };

  const canWrite = can('jobs.write');
  const canDelete = can('jobs.delete');

  return (
    <div className="page">
      <PageHead kicker={tr('hiring.myJobs.kicker')} title={tr('hiring.myJobs.title')}>
        <div className="seg" role="tablist">
          {STATUS_TABS.map((tab) => (
            <button
              type="button"
              role="tab"
              key={tab}
              aria-selected={activeTab === tab}
              className={activeTab === tab ? 'on' : ''}
              onClick={() => {
                if (tab === 'all') setSearchParams({});
                else setSearchParams({ status: tab });
              }}
            >
              {tr(`hiring.myJobs.tabs.${tab}`)}
            </button>
          ))}
        </div>
        {canWrite && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              if (formOpen) setFormOpen(false);
              else openCreate();
            }}
          >
            {formOpen ? tr('jobs.cancel') : tr('hiring.myJobs.newBtn')}
          </button>
        )}
      </PageHead>

      <ActionNotice notice={notice} onClear={() => setNotice(null)} />
      <VerificationPanel />

      {formOpen && canWrite && (
        <Panel title={editingId ? tr('hiring.myJobs.editTitle') : tr('hiring.myJobs.createTitle')} className="mt-16">
          <div className="panel-body stack">
            <div className="grid g2">
              <label className="field">
                <span className="field-label">{tr('jobs.jobTitle')} *</span>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{tr('jobs.startFromRole')}</span>
                <select className="select" value={form.roleId} onChange={(e) => pickRole(e.target.value)}>
                  {roles.data?.roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
                </select>
              </label>
            </div>

            <div className="mono">{tr('jobs.skillsNeeded')} *</div>
            {form.skills.map((s, i) => (
              <div key={s.skillId} className="row">
                <span style={{ minWidth: 160 }}><b>{pickLang(s.name, lang) || s.skillId}</b></span>
                <select
                  className="select"
                  style={{ width: 150 }}
                  value={s.minLevel}
                  aria-label={tr('jobs.minLevel')}
                  onChange={(e) => setForm({
                    ...form,
                    skills: form.skills.map((x, j) => (j === i ? { ...x, minLevel: Number(e.target.value) } : x))
                  })}
                >
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{LEVEL_LABELS[n]}+</option>)}
                </select>
                <label className="row small">
                  <input
                    type="checkbox"
                    checked={s.must}
                    onChange={(e) => setForm({
                      ...form,
                      skills: form.skills.map((x, j) => (j === i ? { ...x, must: e.target.checked } : x))
                    })}
                  />
                  <span>{tr('jobs.mustHave')}</span>
                </label>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setForm({ ...form, skills: form.skills.filter((_, j) => j !== i) })}
                >
                  {tr('jobs.remove')}
                </button>
              </div>
            ))}
            <select
              className="select"
              value=""
              aria-label={tr('jobs.addSkill')}
              onChange={(e) => {
                const found = everySkill.find((x) => x.skillId === e.target.value);
                if (found) setForm({ ...form, skills: [...form.skills, { skillId: found.skillId, minLevel: 2, must: false, name: found.name }] });
              }}
            >
              <option value="">{tr('jobs.addSkill')}</option>
              {everySkill.filter((x) => !form.skills.some((s) => s.skillId === x.skillId)).map((x) => (
                <option key={x.skillId} value={x.skillId}>{pickLang(x.name, lang) || x.skillId}</option>
              ))}
            </select>

            <div className="grid g3">
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.employmentType')}</span>
                <select className="select" value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value as JobFormState['employmentType'] })}>
                  <option value="full-time">Full-time</option>
                  <option value="part-time">Part-time</option>
                  <option value="contract">Contract</option>
                  <option value="internship">Internship</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.workMode')}</span>
                <select className="select" value={form.workMode} onChange={(e) => setForm({ ...form, workMode: e.target.value as JobFormState['workMode'] })}>
                  <option value="on-site">On-site</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">Remote</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">{tr('jobs.openings')}</span>
                <input className="input" type="number" min={1} max={500} value={form.openings} onChange={(e) => setForm({ ...form, openings: Math.max(1, Number(e.target.value) || 1) })} />
              </label>
            </div>

            <div className="grid g3">
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.company')}</span>
                <input className="input" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.department')}</span>
                <input className="input" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.category')}</span>
                <input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </label>
            </div>

            <div className="grid g3">
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.location')}</span>
                <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Bengaluru, KA" />
              </label>
              <label className="field">
                <span className="field-label">{tr('jobs.languages')}</span>
                <input className="input" value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} placeholder="English, Kannada" />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.deadline')}</span>
                <input className="input" type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
              </label>
            </div>

            <div className="grid g4">
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.experienceMin')}</span>
                <input className="input" type="number" min={0} max={40} value={form.experienceMin} onChange={(e) => setForm({ ...form, experienceMin: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.experienceMax')}</span>
                <input className="input" type="number" min={0} max={40} value={form.experienceMax} onChange={(e) => setForm({ ...form, experienceMax: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.salaryMin')}</span>
                <input className="input" type="number" min={0} value={form.salaryMin} onChange={(e) => setForm({ ...form, salaryMin: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.salaryMax')}</span>
                <input className="input" type="number" min={0} value={form.salaryMax} onChange={(e) => setForm({ ...form, salaryMax: e.target.value })} />
              </label>
            </div>

            <div className="grid g2">
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.qualification')}</span>
                <input className="input" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">{tr('hiring.myJobs.fields.requiredDocuments')}</span>
                <input className="input" value={form.requiredDocuments} onChange={(e) => setForm({ ...form, requiredDocuments: e.target.value })} placeholder="Credential link, Portfolio" />
              </label>
            </div>

            <label className="field">
              <span className="field-label">{tr('hiring.myJobs.fields.preferredSkillsText')}</span>
              <input className="input" value={form.preferredSkillsText} onChange={(e) => setForm({ ...form, preferredSkillsText: e.target.value })} />
            </label>
            <label className="field">
              <span className="field-label">{tr('jobs.description')}</span>
              <textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
            <label className="field">
              <span className="field-label">{tr('hiring.myJobs.fields.additional')}</span>
              <textarea className="input" rows={2} value={form.additional} onChange={(e) => setForm({ ...form, additional: e.target.value })} />
            </label>

            {validationError && <div className="small" style={{ color: 'var(--danger)' }}>{validationError}</div>}

            <div className="row">
              {editingId ? (
                <button type="button" className="btn primary" disabled={busy || Boolean(validationError)} onClick={() => void saveForm()}>
                  {tr('hiring.myJobs.saveChanges')}
                </button>
              ) : (
                <>
                  <button type="button" className="btn" disabled={busy || Boolean(validationError)} onClick={() => void saveForm('draft')}>
                    {tr('hiring.myJobs.saveDraft')}
                  </button>
                  <button type="button" className="btn primary" disabled={busy || Boolean(validationError)} onClick={() => void saveForm('open')}>
                    {tr('hiring.myJobs.publish')}
                  </button>
                </>
              )}
              <button type="button" className="btn" disabled={busy} onClick={() => { setFormOpen(false); setEditingId(null); }}>
                {tr('jobs.cancel')}
              </button>
            </div>
            <div className="small muted">{tr('jobs.matchNote')}</div>
          </div>
        </Panel>
      )}

      <div className="mt-16">
        {loadError ? (
          <ErrorBox error={loadError} onRetry={() => void loadJobs()} />
        ) : loading ? (
          <Loading />
        ) : items.length === 0 ? (
          <Panel title={tr('hiring.myJobs.title')}>
            <div className="panel-body stack">
              <span className="small muted">{tr('hiring.myJobs.empty')}</span>
              {canWrite && !formOpen && (
                <div><button type="button" className="btn primary" onClick={openCreate}>{tr('hiring.myJobs.newBtn')}</button></div>
              )}
            </div>
          </Panel>
        ) : (
          <div className="stack">
            {items.map((j) => {
              const tone = j.status === 'open' ? 'ok' : j.status === 'paused' ? 'warn' : 'ghost';
              return (
                <Panel key={j.id} title={<Link to={`/recruiter/jobs/${j.id}`}><b>{j.title}</b></Link>} aside={shortDate(j.createdAt)}>
                  <div className="panel-body stack">
                    <div className="row">
                      <span className={`badge ${tone}`}>{tr(`hiring.myJobs.tabs.${j.status}`, { defaultValue: j.status })}</span>
                      <span className="badge ghost">{tr('jobs.openingsCount', { count: j.openings })}</span>
                      {j.workMode && <span className="badge ghost">{j.workMode}</span>}
                      {j.employmentType && <span className="badge ghost">{j.employmentType}</span>}
                      {j.location && <span className="small muted">{j.location}</span>}
                      {j.deadline && <span className="small muted">Deadline {shortDate(j.deadline)}</span>}
                    </div>
                    <div className="small muted">
                      {tr('hiring.myJobs.metrics', {
                        apps: j.metrics.applications,
                        newCount: j.metrics.new,
                        short: j.metrics.shortlisted,
                        intv: j.metrics.interviews,
                        sel: j.metrics.selected,
                        hires: j.metrics.hires
                      })}
                    </div>
                    <div className="row">
                      <Link className="btn primary" to={`/recruiter/jobs/${j.id}`}>{tr('hiring.myJobs.actions.view')}</Link>
                      {canWrite && (
                        <>
                          <button type="button" className="btn" disabled={busy} onClick={() => void openEdit(j)}>{tr('hiring.myJobs.actions.edit')}</button>
                          {j.status === 'draft' && (
                            <button type="button" className="btn" disabled={busy} onClick={() => void changeStatus(j.id, 'open')}>{tr('hiring.myJobs.actions.publish')}</button>
                          )}
                          {j.status === 'open' && (
                            <button type="button" className="btn" disabled={busy} onClick={() => void changeStatus(j.id, 'paused')}>{tr('hiring.myJobs.actions.pause')}</button>
                          )}
                          {(j.status === 'paused' || j.status === 'closed') && (
                            <button type="button" className="btn" disabled={busy} onClick={() => void changeStatus(j.id, 'open')}>{tr('hiring.myJobs.actions.reopen')}</button>
                          )}
                          {(j.status === 'open' || j.status === 'paused') && (
                            <button type="button" className="btn" disabled={busy} onClick={() => void changeStatus(j.id, 'closed')}>{tr('hiring.myJobs.actions.close')}</button>
                          )}
                          <button type="button" className="btn" disabled={busy} onClick={() => void handleDuplicate(j.id)}>{tr('hiring.myJobs.actions.duplicate')}</button>
                        </>
                      )}
                      {canDelete && (
                        <button type="button" className="btn" disabled={busy} onClick={() => setDeleteTarget(j)}>
                          {tr('hiring.myJobs.actions.delete')}
                        </button>
                      )}
                    </div>
                  </div>
                </Panel>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={tr('hiring.myJobs.deleteConfirmTitle')}
        body={tr('hiring.myJobs.deleteConfirmBody', { title: deleteTarget?.title ?? '' })}
        confirmLabel={tr('hiring.myJobs.actions.delete')}
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
