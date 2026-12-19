import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import type { UserRole } from 'shared';
import { patch } from '../lib/api';
import { useAuth, type Lang } from '../lib/auth';

const NAV: Record<UserRole, { to: string; label: string }[]> = {
  learner: [
    { to: '/learner', label: 'Dashboard' },
    { to: '/learner/challenge', label: 'Challenges' },
    { to: '/learner/project', label: 'Prove project' },
    { to: '/learner/roadmap', label: 'Roadmap' },
    { to: '/learner/credential', label: 'Credential' }
  ],
  recruiter: [
    { to: '/recruiter', label: 'Candidate search' },
    { to: '/recruiter/shortlist', label: 'Shortlist' }
  ],
  institution: [{ to: '/institution', label: 'Cohort' }],
  admin: [
    { to: '/admin', label: 'Fairness audit' },
    { to: '/admin/items', label: 'Item bank' },
    { to: '/admin/reviews', label: 'Reviews' },
    { to: '/admin/audit-log', label: 'Audit log' }
  ]
};

const ROLE_LABEL: Record<UserRole, string> = { learner: 'Learner view', recruiter: 'Recruiter view', institution: 'Institution view', admin: 'Admin view' };

function LangSwitch() {
  const { lang, setLang, user } = useAuth();
  const choose = (l: Lang) => {
    setLang(l);
    // Learners keep the choice on their profile, so challenges come in that language too.
    if (user?.role === 'learner') void patch('/learners/me', { lang: l }).catch(() => undefined);
  };
  return (
    <div className="seg" role="group" aria-label="Language">
      {(['en', 'kn', 'hi'] as Lang[]).map((l) => (
        <button key={l} className={lang === l ? 'on' : ''} onClick={() => choose(l)} aria-pressed={lang === l}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return <>{children}</>;
  const items = NAV[user.role];
  const signOut = async () => {
    await logout();
    navigate('/login');
  };
  return (
    <div className="shell">
      <aside className="side">
        <div className="side-brand">SKILL//EMP</div>
        <div className="side-role"><span className="mono muted">Console</span><b>{ROLE_LABEL[user.role]}</b></div>
        <nav className="side-nav">
          {items.map((i) => <NavLink key={i.to} to={i.to} end>{i.label}</NavLink>)}
        </nav>
        <div className="side-foot stack">
          <div><span className="mono muted">Signed in</span><div><b>{user.displayName}</b></div></div>
          <LangSwitch />
          <button className="btn block" onClick={() => void signOut()}>Sign out</button>
        </div>
      </aside>
      <div className="main">
        <div className="topbar mono"><span>Skill//Emp // Verified readiness system</span><span>Sample data only</span></div>
        {children}
      </div>
      <nav className="tabs">
        {items.slice(0, 5).map((i) => <NavLink key={i.to} to={i.to} end>{i.label}</NavLink>)}
      </nav>
    </div>
  );
}
