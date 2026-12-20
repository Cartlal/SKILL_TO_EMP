import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { profileSchema, type LearnerProfile } from 'shared';
import ProfileBuilder from './ProfileBuilder';
import { Async, ErrorBox, PageHead, Panel, pickLang } from '../../components/ui';
import { patch, useApi } from '../../lib/api';
import { useAuth, type Lang } from '../../lib/auth';

interface Role {
  id: string;
  title: string;
  openPosts: number;
  required: { skillId: string; minLevel: number; name: { en: string; kn?: string; hi?: string } | null }[];
}

interface Profile {
  displayName: string;
  lang: Lang;
  workLanguages: Lang[];
  deviceClass: string;
  connectivity: string;
  hoursPerWeek: number;
  targetRoleId: string;
  claimedSkills: string[];
  shareNameWithInstitution: boolean;
  profile?: LearnerProfile;
  profileComplete?: boolean;
  access: { untimed: boolean; voice: boolean; largeText: boolean };
}

const LANGS: readonly Lang[] = ['en', 'kn', 'hi', 'mr'];
const DEVICES = ['basic-phone', 'mid-phone', 'shared-laptop', 'own-laptop'] as const;
const LINKS = ['patchy', 'daily-limit', 'stable'] as const;
const ACCESS_KEYS = ['untimed', 'voice', 'largeText'] as const;
const STEPS = ['about', 'device', 'goal', 'profile', 'privacy'] as const;

/** Profile steps after sign up (and the place to change them later): about you, device, goal, access and privacy. */
export default function Onboarding() {
  const { t: tr } = useTranslation();
  const roles = useApi<{ roles: Role[] }>('/roles');
  const me = useApi<{ learner: Profile }>('/learners/me');
  const { lang, setLang, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Profile | null>(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (me.data && !form) setForm({ ...me.data.learner, profile: profileSchema.parse(me.data.learner.profile ?? {}) });
  }, [me.data, form]);

  const set = (change: Partial<Profile>) => form && setForm({ ...form, ...change });
  const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const stepIssue = (): string | null => {
    if (!form) return null;
    if (step === 0 && form.displayName.trim().length < 2) return tr('profile.errName');
    if (step === 0 && form.workLanguages.length === 0) return tr('profile.errLanguages');
    if (step === 1 && (form.hoursPerWeek < 1 || form.hoursPerWeek > 60)) return tr('profile.errHours');
    return null;
  };

  const next = () => {
    const issue = stepIssue();
    if (issue) return setError(new Error(issue));
    setError(null);
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const finish = async () => {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      await patch('/learners/me', {
        displayName: form.displayName.trim(),
        lang: form.lang,
        workLanguages: form.workLanguages,
        deviceClass: form.deviceClass,
        connectivity: form.connectivity,
        hoursPerWeek: form.hoursPerWeek,
        targetRoleId: form.targetRoleId,
        claimedSkills: form.claimedSkills,
        profile: form.profile,
        shareNameWithInstitution: form.shareNameWithInstitution,
        access: form.access,
        profileComplete: true
      });
      setLang(form.lang);
      document.body.classList.toggle('large-text', form.access.largeText);
      await refresh();
      navigate('/learner/challenge');
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  };

  const chips = (name: string, values: readonly string[], current: string, pick: (v: string) => void, labelKey: string) => (
    <div className="stack" role="radiogroup" aria-label={tr(`profile.${name}`)}>
      {values.map((v) => (
        <label key={v} className="check list-row" style={{ background: current === v ? 'var(--primary-soft)' : undefined, borderRadius: 8 }}>
          <input type="radio" name={name} checked={current === v} onChange={() => pick(v)} />
          <span><b>{tr(`${labelKey}.${v}.label`)}</b><br /><span className="small muted">{tr(`${labelKey}.${v}.hint`)}</span></span>
        </label>
      ))}
    </div>
  );

  return (
    <div className="page">
      <PageHead kicker={tr('profile.kicker', { step: step + 1, total: STEPS.length })} title={tr(`profile.steps.${STEPS[step]}.title`)} />
      <ol className="row" style={{ listStyle: 'none', padding: 0, margin: '0 0 16px', gap: 8 }} aria-label={tr('profile.progress')}>
        {STEPS.map((s, i) => (
          <li key={s} className={`badge ${i === step ? 'fill' : i < step ? 'soft' : 'ghost'}`} aria-current={i === step ? 'step' : undefined}>
            {i + 1}. {tr(`profile.steps.${s}.short`)}
          </li>
        ))}
      </ol>
      <p className="muted" style={{ maxWidth: 640 }}>{tr(`profile.steps.${STEPS[step]}.intro`)}</p>
      <Async state={roles}>{({ roles: list }) => !form ? null : (
        <div className="stack" style={{ maxWidth: 720 }}>
          {step === 0 && (
            <>
              <Panel title={tr('profile.nameTitle')}>
                <div className="panel-body stack">
                  <label className="field">
                    <span className="field-label">{tr('profile.name')}</span>
                    <input className="input" value={form.displayName} maxLength={80} onChange={(e) => set({ displayName: e.target.value })} />
                    <span className="small muted">{tr('profile.nameHint')}</span>
                  </label>
                </div>
              </Panel>
              <Panel title={tr('profile.uiLanguage')}>
                <div className="panel-body row">
                  {LANGS.map((l) => (
                    <button type="button" key={l} className={`btn ${form.lang === l ? 'primary' : ''}`.trim()} onClick={() => { set({ lang: l }); setLang(l); }}>
                      {tr(`common.languages.${l}`)}
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel title={tr('profile.workLanguages')}>
                <div className="panel-body">
                  <p className="small muted" style={{ marginTop: 0 }}>{tr('profile.workLanguagesHint')}</p>
                  {LANGS.map((l) => (
                    <label key={l} className="check">
                      <input type="checkbox" checked={form.workLanguages.includes(l)} onChange={() => set({ workLanguages: toggle(form.workLanguages, l) })} />
                      <span>{tr(`common.languages.${l}`)}</span>
                    </label>
                  ))}
                </div>
              </Panel>
            </>
          )}
          {step === 1 && (
            <>
              <Panel title={tr('profile.device')}>
                <div className="panel-body">{chips('device', DEVICES, form.deviceClass, (v) => set({ deviceClass: v }), 'profile.deviceOptions')}</div>
              </Panel>
              <Panel title={tr('profile.connectivity')}>
                <div className="panel-body">{chips('connectivity', LINKS, form.connectivity, (v) => set({ connectivity: v }), 'profile.linkOptions')}</div>
              </Panel>
              <Panel title={tr('onboarding.studyPanel')}>
                <div className="panel-body row">
                  <input className="input" type="number" min={1} max={60} style={{ width: 100 }} value={form.hoursPerWeek} aria-label={tr('onboarding.studyPanel')}
                    onChange={(e) => set({ hoursPerWeek: Number(e.target.value) })} />
                  <span>{tr('onboarding.hrsPerWeek')}</span>
                </div>
              </Panel>
            </>
          )}
          {step === 2 && (
            <>
              <Panel title={tr('onboarding.targetRolePanel')} aside={tr('onboarding.rolesCount', { count: list.length })}>
                {list.map((r) => (
                  <label key={r.id} className="list-row check" style={{ background: form.targetRoleId === r.id ? 'var(--primary-soft)' : undefined }}>
                    <input type="radio" name="role" checked={form.targetRoleId === r.id} onChange={() => set({ targetRoleId: r.id, claimedSkills: [] })} />
                    <span>
                      <b>{r.title}</b> <span className="small muted">{tr('onboarding.openPosts', { count: r.openPosts })}</span><br />
                      <span className="small muted">{r.required.map((q) => (q.name ? pickLang(q.name, lang) : q.skillId)).join(', ')}</span>
                    </span>
                  </label>
                ))}
              </Panel>
              <Panel title={tr('profile.claimed')}>
                <div className="panel-body">
                  <p className="small muted" style={{ marginTop: 0 }}>{tr('profile.claimedHint')}</p>
                  {(list.find((r) => r.id === form.targetRoleId)?.required ?? []).map((q) => (
                    <label key={q.skillId} className="check">
                      <input type="checkbox" checked={form.claimedSkills.includes(q.skillId)} onChange={() => set({ claimedSkills: toggle(form.claimedSkills, q.skillId) })} />
                      <span>{q.name ? pickLang(q.name, lang) : q.skillId}</span>
                    </label>
                  ))}
                </div>
              </Panel>
            </>
          )}
          {step === 3 && form.profile && (
            <ProfileBuilder
              profile={form.profile}
              skillCount={form.claimedSkills.length}
              onChange={(profile) => set({ profile })}
              onSkills={(ids) => set({ claimedSkills: [...new Set([...form.claimedSkills, ...ids.filter((id) => (list.find((r) => r.id === form.targetRoleId)?.required ?? []).some((q) => q.skillId === id))])] })}
              onName={(name) => form.displayName.trim().length < 2 && set({ displayName: name })}
            />
          )}
          {step === 4 && (
            <>
              <Panel title={tr('onboarding.accessPanel')}>
                <div className="panel-body">
                  {ACCESS_KEYS.map((key) => (
                    <label key={key} className="check">
                      <input type="checkbox" checked={form.access[key]} onChange={(e) => set({ access: { ...form.access, [key]: e.target.checked } })} />
                      <span><b>{tr(`onboarding.access.${key}.label`)}</b><br /><span className="small muted">{tr(`onboarding.access.${key}.hint`)}</span></span>
                    </label>
                  ))}
                </div>
              </Panel>
              <Panel title={tr('profile.privacy')}>
                <div className="panel-body">
                  <label className="check">
                    <input type="checkbox" checked={form.shareNameWithInstitution} onChange={(e) => set({ shareNameWithInstitution: e.target.checked })} />
                    <span><b>{tr('profile.shareName')}</b><br /><span className="small muted">{tr('profile.shareNameHint')}</span></span>
                  </label>
                  <p className="small muted">{tr('profile.privacyNote')}</p>
                </div>
              </Panel>
              <Panel title={tr('profile.review')}>
                <dl className="panel-body" style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px' }}>
                  <dt className="muted">{tr('profile.name')}</dt><dd style={{ margin: 0 }}>{form.displayName}</dd>
                  <dt className="muted">{tr('profile.workLanguages')}</dt><dd style={{ margin: 0 }}>{form.workLanguages.map((l) => tr(`common.languages.${l}`)).join(', ')}</dd>
                  <dt className="muted">{tr('profile.device')}</dt><dd style={{ margin: 0 }}>{tr(`profile.deviceOptions.${form.deviceClass}.label`)}</dd>
                  <dt className="muted">{tr('onboarding.studyPanel')}</dt><dd style={{ margin: 0 }}>{form.hoursPerWeek} {tr('onboarding.hrsPerWeek')}</dd>
                  <dt className="muted">{tr('onboarding.targetRolePanel')}</dt><dd style={{ margin: 0 }}>{list.find((r) => r.id === form.targetRoleId)?.title}</dd>
                </dl>
              </Panel>
            </>
          )}
        </div>
      )}</Async>
      <ErrorBox error={error} />
      <div className="row" style={{ marginTop: 16 }}>
        {step > 0 && <button type="button" className="btn" onClick={() => { setError(null); setStep(step - 1); }}>{tr('profile.back')}</button>}
        {step < STEPS.length - 1
          ? <button type="button" className="btn primary" onClick={next} disabled={!form}>{tr('profile.next')}</button>
          : <button type="button" className="btn primary" onClick={() => void finish()} disabled={!form || busy}>{busy ? tr('profile.saving') : tr('onboarding.begin')}</button>}
        <span className="small muted">{tr('onboarding.disclaimer')}</span>
      </div>
    </div>
  );
}
