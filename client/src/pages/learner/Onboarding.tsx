import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Async, ErrorBox, PageHead, Panel, pickLang } from '../../components/ui';
import { patch, useApi } from '../../lib/api';
import { useAuth, type Lang } from '../../lib/auth';

interface Role {
  id: string;
  title: string;
  openPosts: number;
  skillCount: number;
  required: { skillId: string; minLevel: number; name: { en: string; kn?: string; hi?: string } | null }[];
}

interface Me {
  lang: Lang;
  targetRoleId: string;
  hoursPerWeek: number;
  access: { untimed: boolean; voice: boolean; largeText: boolean };
}

const LANGS: readonly Lang[] = ['en', 'kn', 'hi'];
const ACCESS_KEYS = ['untimed', 'voice', 'largeText'] as const;

/** M1 Onboarding: language, target role, study hours, access options. */
export default function Onboarding() {
  const { t: tr } = useTranslation();
  const roles = useApi<{ roles: Role[] }>('/roles');
  const me = useApi<{ learner: Me }>('/learners/me');
  const { lang, setLang } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Me | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (me.data && !form) setForm(me.data.learner);
  }, [me.data, form]);

  const chooseLang = (nextLang: Lang) => {
    if (form) setForm({ ...form, lang: nextLang });
    setLang(nextLang);
  };

  const save = async () => {
    if (!form) return;
    try {
      await patch('/learners/me', {
        lang: form.lang,
        targetRoleId: form.targetRoleId,
        hoursPerWeek: form.hoursPerWeek,
        access: form.access
      });
      setLang(form.lang);
      document.body.classList.toggle('large-text', form.access.largeText);
      navigate('/learner/challenge');
    } catch (err) {
      setError(err as Error);
    }
  };

  return (
    <div className="page">
      <PageHead kicker={tr('onboarding.kicker')} title={tr('onboarding.title')} />
      <p className="muted" style={{ maxWidth: 640 }}>{tr('onboarding.intro')}</p>
      <Async state={roles}>{({ roles: list }) => !form ? null : (
        <div className="grid g2">
          <div className="stack">
            <Panel title={tr('onboarding.languagePanel')}>
              <div className="panel-body row">
                {LANGS.map((l) => (
                  <button
                    type="button"
                    key={l}
                    className={`btn ${form.lang === l ? 'primary' : ''}`.trim()}
                    onClick={() => chooseLang(l)}
                  >
                    {l.toUpperCase()} {tr(`common.languages.${l}`)}
                  </button>
                ))}
              </div>
            </Panel>
            <Panel title={tr('onboarding.studyPanel')}>
              <div className="panel-body row">
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={60}
                  style={{ width: 100 }}
                  value={form.hoursPerWeek}
                  aria-label={tr('onboarding.studyPanel')}
                  onChange={(e) => setForm({ ...form, hoursPerWeek: Number(e.target.value) })}
                />
                <span className="mono">{tr('onboarding.hrsPerWeek')}</span>
              </div>
            </Panel>
            <Panel title={tr('onboarding.accessPanel')}>
              <div className="panel-body">
                {ACCESS_KEYS.map((key) => (
                  <label key={key} className="check">
                    <input
                      type="checkbox"
                      checked={form.access[key]}
                      onChange={(e) => setForm({ ...form, access: { ...form.access, [key]: e.target.checked } })}
                    />
                    <span>
                      <b>{tr(`onboarding.access.${key}.label`)}</b>
                      <br />
                      <span className="small muted">{tr(`onboarding.access.${key}.hint`)}</span>
                    </span>
                  </label>
                ))}
              </div>
            </Panel>
          </div>
          <Panel title={tr('onboarding.targetRolePanel')} aside={tr('onboarding.rolesCount', { count: list.length })}>
            {list.map((r) => (
              <label
                key={r.id}
                className="list-row check"
                style={{ background: form.targetRoleId === r.id ? 'var(--surface-alt)' : undefined }}
              >
                <input
                  type="radio"
                  name="role"
                  checked={form.targetRoleId === r.id}
                  onChange={() => setForm({ ...form, targetRoleId: r.id })}
                />
                <span>
                  <b>{r.title}</b>{' '}
                  <span className="mono muted">{r.id} // {tr('onboarding.openPosts', { count: r.openPosts })}</span>
                  <br />
                  <span className="small muted">{r.required.map((q) => (q.name ? pickLang(q.name, lang) : q.skillId)).join(', ')}</span>
                </span>
              </label>
            ))}
          </Panel>
        </div>
      )}</Async>
      <div className="row" style={{ marginTop: 16 }}>
        <button type="button" className="btn primary" onClick={() => void save()} disabled={!form}>{tr('onboarding.begin')}</button>
        <span className="small muted">{tr('onboarding.disclaimer')}</span>
      </div>
      <ErrorBox error={error} />
    </div>
  );
}
