import { lazy, Suspense, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { UserRole } from 'shared';
import { Shell } from './components/Shell';
import { Loading } from './components/ui';
import { HOME, useAuth } from './lib/auth';
import { RecruiterMeProvider } from './lib/recruiterMe';

const Login = lazy(() => import('./pages/Login'));
const Verify = lazy(() => import('./pages/verify/Verify'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Dashboard = lazy(() => import('./pages/learner/Dashboard'));
const Signup = lazy(() => import('./pages/Signup'));
const Onboarding = lazy(() => import('./pages/learner/Onboarding'));
const Challenge = lazy(() => import('./pages/learner/Challenge'));
const Result = lazy(() => import('./pages/learner/Result'));
const Roadmap = lazy(() => import('./pages/learner/Roadmap'));
const Project = lazy(() => import('./pages/learner/Project'));
const Credential = lazy(() => import('./pages/learner/Credential'));
const SpotCheck = lazy(() => import('./pages/learner/SpotCheck'));
const MyReviews = lazy(() => import('./pages/learner/MyReviews'));
const Overview = lazy(() => import('./pages/recruiter/Overview'));
const RecruiterApplications = lazy(() => import('./pages/recruiter/RecruiterApplications'));
const PipelineBoard = lazy(() => import('./pages/recruiter/PipelineBoard'));
const Interviews = lazy(() => import('./pages/recruiter/Interviews'));
const Offers = lazy(() => import('./pages/recruiter/Offers'));
const Search = lazy(() => import('./pages/recruiter/Search'));
const Shortlist = lazy(() => import('./pages/recruiter/Shortlist'));
const Candidate = lazy(() => import('./pages/recruiter/Candidate'));
const Institution = lazy(() => import('./pages/institution/Institution'));
const Admin = lazy(() => import('./pages/admin/Admin'));
const ItemBank = lazy(() => import('./pages/admin/Admin').then((m) => ({ default: m.ItemBank })));
const Reviews = lazy(() => import('./pages/admin/Admin').then((m) => ({ default: m.Reviews })));
const Jobs = lazy(() => import('./pages/recruiter/Jobs'));
const JobPage = lazy(() => import('./pages/recruiter/Job'));
const JobBoard = lazy(() => import('./pages/learner/JobBoard'));
const Applications = lazy(() => import('./pages/learner/Applications'));
const Invites = lazy(() => import('./pages/learner/Invites'));
const Recruiters = lazy(() => import('./pages/admin/Recruiters'));
const Credentials = lazy(() => import('./pages/admin/Credentials'));
const ContentReview = lazy(() => import('./pages/admin/ContentReview'));
const Learn = lazy(() => import('./pages/learner/Learn'));
const VideoQuestions = lazy(() => import('./pages/admin/VideoQuestions'));
const AuditLog = lazy(() => import('./pages/admin/Admin').then((m) => ({ default: m.AuditLog })));

/** Sends signed-out users to sign in, and users of another role to their own home. The API checks again. */
function Guard({ role, children }: { role: UserRole; children: ReactNode }) {
  const { t: tr } = useTranslation();
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="page"><Loading what={tr('common.checkingSession')} /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={HOME[user.role]} replace />;
  if (role === 'learner' && !user.profileComplete && location.pathname !== '/learner/onboarding') {
    return <Navigate to="/learner/onboarding" replace />;
  }
  return (
    <Shell>
      <Suspense fallback={<div className="page"><Loading /></div>}>{children}</Suspense>
    </Shell>
  );
}

/** Allows any authenticated user regardless of role (used for /notifications). */
function SignedInGuard({ children }: { children: ReactNode }) {
  const { t: tr } = useTranslation();
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="page"><Loading what={tr('common.checkingSession')} /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return (
    <Shell>
      <Suspense fallback={<div className="page"><Loading /></div>}>{children}</Suspense>
    </Shell>
  );
}

function Home() {
  const { t: tr } = useTranslation();
  const { user, ready } = useAuth();
  if (!ready) return <div className="page"><Loading what={tr('common.checkingSession')} /></div>;
  return <Navigate to={user ? HOME[user.role] : '/login'} replace />;
}

const page = (role: UserRole, el: ReactNode) => <Guard role={role}>{el}</Guard>;

export default function App() {
  return (
    <RecruiterMeProvider>
      <Suspense fallback={<div className="page"><Loading /></div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/verify/:id" element={<Verify />} />
          <Route path="/notifications" element={<SignedInGuard><Notifications /></SignedInGuard>} />

          <Route path="/learner" element={page('learner', <Dashboard />)} />
          <Route path="/learner/jobs" element={page('learner', <JobBoard />)} />
          <Route path="/learner/applications" element={page('learner', <Applications />)} />
          <Route path="/learner/invites" element={page('learner', <Invites />)} />
          <Route path="/learner/learn" element={page('learner', <Learn />)} />
          <Route path="/learner/onboarding" element={page('learner', <Onboarding />)} />
          <Route path="/learner/challenge" element={page('learner', <Challenge />)} />
          <Route path="/learner/result" element={page('learner', <Result />)} />
          <Route path="/learner/result/:id" element={page('learner', <Result />)} />
          <Route path="/learner/roadmap" element={page('learner', <Roadmap />)} />
          <Route path="/learner/project" element={page('learner', <Project />)} />
          <Route path="/learner/reviews" element={page('learner', <MyReviews />)} />
          <Route path="/learner/credential" element={page('learner', <Credential />)} />
          <Route path="/learner/spot-check/:id" element={page('learner', <SpotCheck />)} />

          <Route path="/recruiter" element={page('recruiter', <Overview />)} />
          <Route path="/recruiter/applications" element={page('recruiter', <RecruiterApplications />)} />
          <Route path="/recruiter/pipeline" element={page('recruiter', <PipelineBoard />)} />
          <Route path="/recruiter/interviews" element={page('recruiter', <Interviews />)} />
          <Route path="/recruiter/offers" element={page('recruiter', <Offers />)} />
          <Route path="/recruiter/search" element={page('recruiter', <Search />)} />
          <Route path="/recruiter/jobs" element={page('recruiter', <Jobs />)} />
          <Route path="/recruiter/jobs/:id" element={page('recruiter', <JobPage />)} />
          <Route path="/recruiter/shortlist" element={page('recruiter', <Shortlist />)} />
          <Route path="/recruiter/candidates/:pseudonym" element={page('recruiter', <Candidate />)} />

          <Route path="/institution" element={page('institution', <Institution />)} />

          <Route path="/admin" element={page('admin', <Admin />)} />
          <Route path="/admin/video-questions" element={page('admin', <VideoQuestions />)} />
          <Route path="/admin/recruiters" element={page('admin', <Recruiters />)} />
          <Route path="/admin/credentials" element={page('admin', <Credentials />)} />
          <Route path="/admin/content-review" element={page('admin', <ContentReview />)} />
          <Route path="/admin/items" element={page('admin', <ItemBank />)} />
          <Route path="/admin/reviews" element={page('admin', <Reviews />)} />
          <Route path="/admin/audit-log" element={page('admin', <AuditLog />)} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </RecruiterMeProvider>
  );
}
