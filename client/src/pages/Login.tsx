import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import type { UserRole } from 'shared';
import { ErrorBox } from '../components/ui';
import { ApiError } from '../lib/api';
import { HOME, useAuth } from '../lib/auth';

const TABS: { role: UserRole; label: string; hint: string }[] = [
  { role: 'learner', label: 'Learner', hint: 'l004@demo.test' },
  { role: 'recruiter', label: 'Recruiter', hint: 'recruiter@demo.test' },
  { role: 'institution', label: 'College', hint: 'institution@demo.test' },
  { role: 'admin', label: 'Admin', hint: 'admin@demo.test' }
];

/** W0 Sign in. */
export default function Login() {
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
      setError(err instanceof ApiError && err.code === 'VALIDATION' ? new Error('Enter a valid email and your password') : (err as Error));
    } finally {
      setBusy(false);
    }
  };

  const hint = TABS.find((t) => t.role === role)?.hint ?? '';
  return (
    <div className="grid g2" style={{ minHeight: '100vh', gap: 0 }}>
      <section className="panel inverse" style={{ padding: 40, border: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div className="display h2">SKILL//EMP</div>
        <div>
          <div className="mono" style={{ opacity: 0.7 }}>Verified skills // Real jobs</div>
          <h1 className="display" style={{ fontSize: 64, margin: '10px 0' }}>Prove what you can do.</h1>
          <p style={{ maxWidth: 440, opacity: 0.85 }}>Adaptive challenges in English and Kannada. A signed credential that opens without login. A weekly plan to the job you want.</p>
        </div>
        <div className="row" style={{ gap: 40 }}>
          {[['3', 'Languages'], ['10 s', 'To verify'], ['0', 'College names shown']].map(([v, l]) => (
            <div key={l}><div className="big">{v}</div><div className="mono">{l}</div></div>
          ))}
        </div>
      </section>
      <section style={{ padding: 40, display: 'flex', alignItems: 'center' }}>
        <form onSubmit={(e) => void submit(e)} className="stack" style={{ width: '100%', maxWidth: 420 }}>
          <div className="mono muted">Access // Step 01</div>
          <h2 className="display h1">Sign in</h2>
          <div className="seg" role="tablist" style={{ width: '100%' }}>
            {TABS.map((t) => (
              <button type="button" role="tab" key={t.role} aria-selected={role === t.role} className={role === t.role ? 'on' : ''} style={{ flex: 1 }} onClick={() => setRole(t.role)}>{t.label}</button>
            ))}
          </div>
          <label className="field"><span className="mono">Email</span><input className="input" type="email" autoComplete="username" value={email} placeholder={hint} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label className="field"><span className="mono">Password</span><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          <div className="between">
            <label className="row small"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep me signed in</label>
            <span className="small muted" title="Demo accounts only">Forgot password: ask the team</span>
          </div>
          <ErrorBox error={error} />
          <button className="btn primary block" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
          <div className="mono muted" style={{ textAlign: 'center' }}>or</div>
          <Link className="btn block" to="/verify">Verify a credential - no login</Link>
          <p className="small muted">Demo accounts use sample data only. No real personal data is stored.</p>
        </form>
      </section>
    </div>
  );
}
