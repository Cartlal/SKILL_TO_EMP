import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { UserRole } from 'shared';
import { patch } from '../lib/api';
import { useAuth, type Lang } from '../lib/auth';
import { useRecruiterMe } from '../lib/recruiterMe';
import { useOfflineQueue } from '../lib/useOfflineQueue';
import { NotificationBell } from './NotificationBell';
import { BackButton, BrandMark } from './ui';

/** Line icons for the menu, keyed by the last part of each nav key. Decorative only: the label carries the meaning. */
const ICONS: Record<string, string> = {
  dashboard: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  overview: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  learn: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h13',
  challenges: 'M13 2L4 14h7l-1 8 9-12h-7z',
  proveProject: 'M9 18l-6-6 6-6M15 6l6 6-6 6',
  roadmap: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  credential: 'M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5zM9 12l2 2 4-4',
  jobsBoard: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  applications: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  pipeline: 'M4 5h4v14H4zM10 5h4v10h-4zM16 5h4v12h-4z',
  invites: 'M3 6h18v12H3zM3 7l9 7 9-7',
  messages: 'M3 6h18v12H3zM3 7l9 7 9-7',
  interviews: 'M4 5h16v15H4zM8 3v4M16 3v4M4 10h16',
  talent: 'M16 11a4 4 0 1 0-8 0M4 20a8 8 0 0 1 16 0M19 8v4M17 10h4',
  assistant: 'M12 3l2.2 5.3L19.5 10l-5.3 1.7L12 17l-2.2-5.3L4.5 10l5.3-1.7zM19 16l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z',
  analytics: 'M4 19h16M7 16v-5M12 16V7M17 16v-8',
  offers: 'M6 3h12v18l-6-3-6 3zM9 9h6M9 13h4',
  company: 'M4 21V5h10v16M14 10h6v11M8 9h2M8 13h2M8 17h2M17 14h1',
  settings: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1-1.8 3.1-.2-.1a1.7 1.7 0 0 0-1.9.3l-.1.1-3.1-1.8v-.2a1.7 1.7 0 0 0-1.4 0v.2l-3.1 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3l-.2.1-1.8-3.1.1-.1a1.7 1.7 0 0 0 .3-1.8v-.2a1.7 1.7 0 0 0-1.1-1H4v-3.6h.2a1.7 1.7 0 0 0 1.1-1v-.2a1.7 1.7 0 0 0-.3-1.8l-.1-.1L6.7 4l.2.1a1.7 1.7 0 0 0 1.9-.3l.1-.1L12 1.9l3.1 1.8.1.1a1.7 1.7 0 0 0 1.9.3l.2-.1 1.8 3.1-.1.1a1.7 1.7 0 0 0-.3 1.8v.2a1.7 1.7 0 0 0 1.1 1h.2V14h-.2a1.7 1.7 0 0 0-1.1 1z',
  myReviews: 'M21 12a8 8 0 0 1-11.5 7.2L3 21l1.8-6.5A8 8 0 1 1 21 12z',
  candidateSearch: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  jobs: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  shortlist: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  cohort: 'M16 11a4 4 0 1 0-8 0M3 21a9 9 0 0 1 18 0M20 8a3 3 0 0 0-3-3M4 8a3 3 0 0 1 3-3',
  fairnessAudit: 'M12 3v18M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z',
  recruiters: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  credentials: 'M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5z',
  contentReview: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
  videoQuestions: 'M3 6h13v12H3zM16 10l5-3v10l-5-3z',
  itemBank: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
  reviews: 'M21 12a8 8 0 0 1-11.5 7.2L3 21l1.8-6.5A8 8 0 1 1 21 12z',
  auditLog: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5'
};

function NavIcon({ navKey }: { navKey: string }) {
  const d = ICONS[navKey.split('.').pop() ?? ''];
  if (!d) return null;
  return (
    <svg className="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

type NavItem = { to: string; key: string; group?: string; phone?: boolean; perm?: string };

const NAV_KEYS: Record<UserRole, NavItem[]> = {
  learner: [
    { to: '/learner', key: 'shell.nav.dashboard', group: 'shell.group.grow', phone: true },
    { to: '/learner/learn', key: 'shell.nav.learn', phone: true },
    { to: '/learner/challenge', key: 'shell.nav.challenges', phone: true },
    { to: '/learner/project', key: 'shell.nav.proveProject' },
    { to: '/learner/roadmap', key: 'shell.nav.roadmap' },
    { to: '/learner/credential', key: 'shell.nav.credential' },
    { to: '/learner/jobs', key: 'shell.nav.jobsBoard', group: 'shell.group.work', phone: true },
    { to: '/learner/applications', key: 'shell.nav.applications' },
    { to: '/learner/invites', key: 'shell.nav.invites' },
    { to: '/learner/reviews', key: 'shell.nav.myReviews', group: 'shell.group.support' }
  ],
  recruiter: [
    { to: '/recruiter', key: 'hiring.nav.overview', phone: true },
    { to: '/recruiter/jobs', key: 'hiring.nav.jobs', phone: true },
    { to: '/recruiter/applications', key: 'hiring.nav.applications', phone: true },
    { to: '/recruiter/pipeline', key: 'hiring.nav.pipeline', phone: true },
    { to: '/recruiter/shortlist', key: 'hiring.nav.shortlist' },
    { to: '/recruiter/interviews', key: 'hiring.nav.interviews' },
    { to: '/recruiter/offers', key: 'hiring.nav.offers', perm: 'offers.read' },
    { to: '/recruiter/search', key: 'hiring.nav.search' }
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
  const { can } = useRecruiterMe();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  if (!user) return <>{children}</>;

  const rawItems = NAV_KEYS[user.role];
  const items = user.role === 'recruiter' ? rawItems.filter((i) => !i.perm || can(i.perm)) : rawItems;

  const flagged = items.filter((i) => i.phone);
  const phoneTabs = flagged.length > 0 ? flagged.slice(0, 4) : items.slice(0, 4);
  const hasMore = items.length > phoneTabs.length;
  const isHome = pathname === items[0]?.to;
  const signOut = async () => {
    await logout();
    navigate('/login');
  };
  return (
    <div className="shell">
      <aside className="side">
        <div className="side-brand"><BrandMark /><span className="nav-label">{tr('common.brand')}</span></div>
        <div className="side-role">
          <span className="mono muted">{tr('shell.console')}</span>
          <b>{tr(`shell.roles.${user.role}`)}</b>
        </div>
        <nav className="side-nav">
          {items.map((i) => (
            <span key={i.to} className="side-item">
              {i.group && <span className="side-group">{tr(i.group)}</span>}
              <NavLink to={i.to} end={i.to === '/recruiter' || i.to === '/learner' || i.to === '/admin' || i.to === '/institution'}>
                <NavIcon navKey={i.key} />
                <span className="nav-label">{tr(i.key)}</span>
              </NavLink>
            </span>
          ))}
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
            <NotificationBell />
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
      {moreOpen && (
        <div className="more-sheet" role="dialog" aria-label={tr('shell.more')}>
          {items.filter((i) => !phoneTabs.includes(i)).map((i) => (
            <NavLink key={i.to} to={i.to} end onClick={() => setMoreOpen(false)}>{tr(i.key)}</NavLink>
          ))}
        </div>
      )}
      <nav className="tabs" style={{ gridTemplateColumns: `repeat(${phoneTabs.length + (hasMore ? 1 : 0)}, minmax(0, 1fr))` }}>
        {phoneTabs.map((i) => <NavLink key={i.to} to={i.to} end onClick={() => setMoreOpen(false)}>{tr(i.key)}</NavLink>)}
        {hasMore && (
          <button type="button" className={moreOpen ? 'active' : ''} aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>{tr('shell.more')}</button>
        )}
      </nav>
    </div>
  );
}
