import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import type { UserRole } from 'shared';
import { LangSwitch } from '../components/Shell';
import { BrandMark, ErrorBox } from '../components/ui';
import { ApiError } from '../lib/api';
import { HOME, useAuth } from '../lib/auth';

const TABS: { role: UserRole; hint: string }[] = [
  { role: 'learner', hint: 'l004@demo.test' },
  { role: 'recruiter', hint: 'recruiter@demo.test' },
  { role: 'institution', hint: 'institution@demo.test' },
  { role: 'admin', hint: 'admin@demo.test' }
];

/** W0 Sign in. */
export default function Login() {
  const { t: tr } = useTranslation();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<UserRole>('learner');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keep, setKeep] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={HOME[user.role]} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password, role, keep);
      navigate(HOME[role]);
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'VALIDATION' ? new Error(tr('login.validationError')) : (err as Error));
    } finally {
      setBusy(false);
    }
  };

  const hint = TABS.find((tab) => tab.role === role)?.hint ?? '';
  const stats = [
    ['3', tr('login.statLanguages')],
    [tr('login.statVerifyValue'), tr('login.statVerifyLabel')],
    ['0', tr('login.statColleges')]
  ] as const;

  return (
    <div className="grid g2 login-grid" style={{ minHeight: '100vh', gap: 0 }}>
      <section className="panel inverse login-hero">
        <div className="between">
          <div className="row" style={{ gap: 10 }}><BrandMark /><span className="display h2">{tr('common.brand')}</span></div>
          <LangSwitch inverse />
        </div>
        <div>
          <div className="mono" style={{ opacity: 0.7 }}>{tr('login.heroKicker')}</div>
          <h1 className="display login-headline">{tr('login.heroTitle')}</h1>
          <p style={{ maxWidth: 440, opacity: 0.85 }}>{tr('login.heroBody')}</p>
        </div>
        <div className="row" style={{ gap: 32 }}>
          {stats.map(([v, l]) => (
            <div key={l}>
              <div className="big">{v}</div>
              <div className="mono">{l}</div>
            </div>
          ))}
        </div>
      </section>
      <section className="login-form-pane">
        <form onSubmit={(e) => void submit(e)} className="stack" style={{ width: '100%', maxWidth: 420 }}>
          <div className="mono muted">{tr('login.accessKicker')}</div>
          <h2 className="display h1">{tr('login.title')}</h2>
          <div className="seg" role="tablist" style={{ width: '100%' }}>
            {TABS.map((tab) => (
              <button
                type="button"
                role="tab"
                key={tab.role}
                aria-selected={role === tab.role}
                className={role === tab.role ? 'on' : ''}
                style={{ flex: 1 }}
                onClick={() => setRole(tab.role)}
              >
                {tr(`login.tabs.${tab.role}`)}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="mono">{tr('login.email')}</span>
            <input
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              placeholder={hint}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span className="mono">{tr('login.password')}</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <div className="between" style={{ flexWrap: 'wrap' }}>
            <label className="row small">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
              <span>{tr('login.keepSignedIn')}</span>
            </label>
            <span className="small muted" title={tr('login.forgotTitle')}>{tr('login.forgotHint')}</span>
          </div>
          <ErrorBox error={error} />
          <button type="submit" className="btn primary block" disabled={busy}>
            {busy ? tr('login.signingIn') : tr('login.signIn')}
          </button>
          <div className="mono muted" style={{ textAlign: 'center' }}>{tr('login.or')}</div>
          <Link className="btn block" to="/verify">{tr('login.verifyNoLogin')}</Link>
          {role === 'learner' && (
            <p className="small" style={{ textAlign: 'center' }}>
              {tr('login.noAccount')} <Link to="/signup">{tr('login.createAccount')}</Link>
            </p>
          )}
          <p className="small muted">{tr('login.sampleDisclaimer')}</p>
        </form>
      </section>
    </div>
  );
}
