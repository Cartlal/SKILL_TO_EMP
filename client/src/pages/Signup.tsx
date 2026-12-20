import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LangSwitch } from '../components/Shell';
import { BrandMark, ErrorBox } from '../components/ui';
import { ApiError } from '../lib/api';
import { HOME, useAuth } from '../lib/auth';

const MIN_PASSWORD = 10;

/** Learner sign up. Creates the account, signs in, and continues to the profile steps. */
export default function Signup() {
  const { t: tr } = useTranslation();
  const { user, register, lang } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={HOME[user.role]} replace />;

  const problem = (): string | null => {
    if (displayName.trim().length < 2) return tr('signup.errName');
    if (password.length < MIN_PASSWORD || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return tr('signup.errPassword');
    if (password !== confirm) return tr('signup.errMismatch');
    if (!accept) return tr('signup.errTerms');
    return null;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const issue = problem();
    if (issue) return setError(new Error(issue));
    setBusy(true);
    setError(null);
    try {
      await register({ displayName: displayName.trim(), email, password, lang, acceptTerms: true });
      navigate('/learner/onboarding');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_TAKEN') setError(new Error(tr('signup.errTaken')));
      else if (err instanceof ApiError && err.code === 'VALIDATION') setError(new Error(tr('signup.errGeneric')));
      else setError(err as Error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid g2 login-grid" style={{ minHeight: '100vh', gap: 0 }}>
      <section className="panel inverse login-hero">
        <div className="between">
          <div className="row" style={{ gap: 10 }}><BrandMark /><span className="display h2">{tr('common.brand')}</span></div>
          <LangSwitch inverse />
        </div>
        <div>
          <div className="mono">{tr('signup.heroKicker')}</div>
          <h1 className="display login-headline">{tr('signup.heroTitle')}</h1>
          <ol className="stack" style={{ paddingLeft: 20, maxWidth: 440 }}>
            {(['one', 'two', 'three', 'four'] as const).map((k) => <li key={k}>{tr(`signup.steps.${k}`)}</li>)}
          </ol>
        </div>
        <p className="small" style={{ margin: 0 }}>{tr('signup.promise')}</p>
      </section>
      <section className="login-form-pane">
        <form onSubmit={(e) => void submit(e)} className="stack" style={{ width: '100%', maxWidth: 420 }} noValidate>
          <div className="eyebrow">{tr('signup.kicker')}</div>
          <h2 className="display h1">{tr('signup.title')}</h2>
          <label className="field">
            <span className="field-label">{tr('signup.name')}</span>
            <input className="input" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} required />
            <span className="small muted">{tr('signup.nameHint')}</span>
          </label>
          <label className="field">
            <span className="field-label">{tr('login.email')}</span>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            <span className="field-label">{tr('login.password')}</span>
            <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <span className="small muted">{tr('signup.passwordHint')}</span>
          </label>
          <label className="field">
            <span className="field-label">{tr('signup.confirm')}</span>
            <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </label>
          <label className="check">
            <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
            <span className="small">{tr('signup.terms')}</span>
          </label>
          <ErrorBox error={error} />
          <button type="submit" className="btn primary block" disabled={busy}>{busy ? tr('signup.creating') : tr('signup.create')}</button>
          <p className="small" style={{ textAlign: 'center' }}>
            {tr('signup.haveAccount')} <Link to="/login">{tr('login.signIn')}</Link>
          </p>
        </form>
      </section>
    </div>
  );
}
