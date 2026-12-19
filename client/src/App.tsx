import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { UserRole } from 'shared';
import { Shell } from './components/Shell';
import { Loading } from './components/ui';
import { HOME, useAuth } from './lib/auth';
import Login from './pages/Login';
import Admin, { AuditLog, ItemBank, Reviews } from './pages/admin/Admin';
import Institution from './pages/institution/Institution';
import Challenge from './pages/learner/Challenge';
import Credential from './pages/learner/Credential';
import Dashboard from './pages/learner/Dashboard';
import Onboarding from './pages/learner/Onboarding';
import Project from './pages/learner/Project';
import Result from './pages/learner/Result';
import Roadmap from './pages/learner/Roadmap';
import Candidate from './pages/recruiter/Candidate';
import Search from './pages/recruiter/Search';
import Shortlist from './pages/recruiter/Shortlist';
import Verify from './pages/verify/Verify';

/** Sends signed-out users to sign in, and users of another role to their own home. The API checks again. */
function Guard({ role, children }: { role: UserRole; children: ReactNode }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="page"><Loading what="Checking session" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={HOME[user.role]} replace />;
  return <Shell>{children}</Shell>;
}

function Home() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="page"><Loading what="Checking session" /></div>;
  return <Navigate to={user ? HOME[user.role] : '/login'} replace />;
}

const page = (role: UserRole, el: ReactNode) => <Guard role={role}>{el}</Guard>;

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/verify/:id" element={<Verify />} />

      <Route path="/learner" element={page('learner', <Dashboard />)} />
      <Route path="/learner/onboarding" element={page('learner', <Onboarding />)} />
      <Route path="/learner/challenge" element={page('learner', <Challenge />)} />
      <Route path="/learner/result" element={page('learner', <Result />)} />
      <Route path="/learner/result/:id" element={page('learner', <Result />)} />
      <Route path="/learner/roadmap" element={page('learner', <Roadmap />)} />
      <Route path="/learner/project" element={page('learner', <Project />)} />
      <Route path="/learner/credential" element={page('learner', <Credential />)} />

      <Route path="/recruiter" element={page('recruiter', <Search />)} />
      <Route path="/recruiter/shortlist" element={page('recruiter', <Shortlist />)} />
      <Route path="/recruiter/candidates/:pseudonym" element={page('recruiter', <Candidate />)} />

      <Route path="/institution" element={page('institution', <Institution />)} />

      <Route path="/admin" element={page('admin', <Admin />)} />
      <Route path="/admin/items" element={page('admin', <ItemBank />)} />
      <Route path="/admin/reviews" element={page('admin', <Reviews />)} />
      <Route path="/admin/audit-log" element={page('admin', <AuditLog />)} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
