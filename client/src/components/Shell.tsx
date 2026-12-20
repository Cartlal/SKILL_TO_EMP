import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { UserRole } from 'shared';
import { patch } from '../lib/api';
import { BackButton, BrandMark } from './ui';
import { useAuth, type Lang } from '../lib/auth';
import { useOfflineQueue } from '../lib/useOfflineQueue';

const NAV_KEYS: Record<UserRole, { to: string; key: string }[]> = {
  learner: [
    { to: '/learner', key: 'shell.nav.dashboard' },
    { to: '/learner/learn', key: 'shell.nav.learn' },
    { to: '/learner/challenge', key: 'shell.nav.challenges' },
    { to: '/learner/project', key: 'shell.nav.proveProject' },
    { to: '/learner/roadmap', key: 'shell.nav.roadmap' },
    { to: '/learner/credential', key: 'shell.nav.credential' },
    { to: '/learner/jobs', key: 'shell.nav.jobsBoard' },
    { to: '/learner/applications', key: 'shell.nav.applications' },
    { to: '/learner/invites', key: 'shell.nav.invites' },
    { to: '/learner/reviews', key: 'shell.nav.myReviews' }
  ],
  recruiter: [
    { to: '/recruiter', key: 'shell.nav.candidateSearch' },
    { to: '/recruiter/jobs', key: 'shell.nav.jobs' },
    { to: '/recruiter/shortlist', key: 'shell.nav.shortlist' }
  ],
  institution: [{ to: '/institution', key: 'shell.nav.cohort' }],
  admin: [
    { to: '/admin', key: 'shell.nav.fairnessAudit' },
    { to: '/admin/recruiters', key: 'shell.nav.recruiters' },
    { to: '/admin/credentials', key: 'shell.nav.credentials' },
    { to: '/admin/content-review', key: 'shell.nav.contentReview' },
    { to: '/admin/video-questions', key: 'shell.nav.videoQuestions' },
    { to: '/admin/items', key: 'shell.nav.itemBank' },
    { to: '/admin/reviews', key: 'shell.nav.reviews' },
    { to: '/admin/audit-log', key: 'shell.nav.auditLog' }
  ]
};

export function LangSwitch({ inverse = false }: { inverse?: boolean }) {
  const { t: tr } = useTranslation();
  const { lang, setLang, user } = useAuth();
  const choose = (l: Lang) => {
    setLang(l);
    if (user?.role === 'learner') void patch('/learners/me', { lang: l }).catch(() => undefined);
  };
  return (
    <div className={`seg ${inverse ? 'seg-inverse' : ''}`.trim()} role="group" aria-label={tr('common.languages.label')}>
      {(['en', 'kn', 'hi'] as Lang[]).map((l) => (
        <button
          type="button"
          key={l}
          className={lang === l ? 'on' : ''}
          onClick={() => choose(l)}
          aria-pressed={lang === l}
          title={tr(`common.languages.${l}`)}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

function OfflineBar() {
  const { t: tr } = useTranslation();
  const { online, waitingCount, syncing, syncNow } = useOfflineQueue();
  if (online && waitingCount === 0 && !syncing) return null;
  return (
    <div className="notice between" style={{ borderLeft: 0, borderRight: 0, borderTop: 0, padding: '8px 24px', flexWrap: 'wrap' }} role="status">
      <div className="row">
        {!online && <span className="badge fill">{tr('common.offline.banner')}</span>}
        {waitingCount > 0 && <span className="badge">{tr('common.offline.queuedCount', { count: waitingCount })}</span>}
        {syncing && <span className="mono">{tr('common.offline.syncing')}</span>}
      </div>
      {online && waitingCount > 0 && !syncing && (
        <button type="button" className="btn" onClick={() => void syncNow()}>{tr('common.offline.syncNow')}</button>
      )}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t: tr } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!user) return <>{children}</>;
  const items = NAV_KEYS[user.role];
  // The first menu entry of each role is its home page, where there is nothing to go back to.
  const isHome = pathname === items[0]?.to;
  const signOut = async () => {
    await logout();
    navigate('/login');
  };
  return (
    <div className="shell">
      <aside className="side">
        <div className="side-brand"><BrandMark />{tr('common.brand')}</div>
        <div className="side-role">
          <span className="mono muted">{tr('shell.console')}</span>
          <b>{tr(`shell.roles.${user.role}`)}</b>
        </div>
        <nav className="side-nav">
          {items.map((i) => <NavLink key={i.to} to={i.to} end>{tr(i.key)}</NavLink>)}
        </nav>
        <div className="side-foot stack">
          <div>
            <span className="mono muted">{tr('shell.signedIn')}</span>
            <div><b>{user.displayName}</b></div>
          </div>
          <LangSwitch />
          <button type="button" className="btn block" onClick={() => void signOut()}>{tr('shell.signOut')}</button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar mono">
          <div className="row" style={{ gap: 10 }}>
            {!isHome && <BackButton fallback={items[0]?.to ?? '/'} />}
            <span className="topbar-title">{tr('shell.topbarTitle')}</span>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <span className="topbar-note">{tr('shell.sampleData')}</span>
            <div className="mobile-only-inline">
              <LangSwitch inverse />
            </div>
            <button type="button" className="btn topbar-signout mobile-only-inline" onClick={() => void signOut()}>
              {tr('shell.signOut')}
            </button>
          </div>
        </header>
        <OfflineBar />
        {children}
      </div>
      <nav className="tabs" style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 5)}, minmax(0, 1fr))` }}>
        {items.slice(0, 5).map((i) => <NavLink key={i.to} to={i.to} end>{tr(i.key)}</NavLink>)}
      </nav>
    </div>
  );
}
