import { Router } from 'express';
import {
  idParamsSchema, learnerPatchSchema, reviewRequestBodySchema, whyParamsSchema, loginRequestSchema, registerRequestSchema, resumeScanBodySchema, githubImportBodySchema, roleParamsSchema, runBodySchema,
  startAssessmentBodySchema, submitBodySchema, syncBodySchema
} from 'shared';
import { createAssessmentController } from '../controllers/assessmentController.js';
import { createResultController } from '../controllers/resultController.js';
import { createAuthController } from '../controllers/authController.js';
import { createLearnerController } from '../controllers/learnerController.js';
import { createRoleController } from '../controllers/roleController.js';
import { createHiringController } from '../controllers/hiringController.js';
import { createPlatformController } from '../controllers/platformController.js';
import type { RequestHandler } from 'express';
import type { RouteSpec } from '../contract/routes.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { loginLimiter, registerLimiter, resumeLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import type { Services } from '../services/index.js';
import { ROUTES } from '../contract/routes.js';
import { createStubRouter } from '../stubs/stubRouter.js';
import healthRouter from './health.js';



/** Every /api route in one place, so the full surface is readable at a glance. */
export function createApiRouter(services: Services, secureCookies: boolean): Router {
  const auth = createAuthController(services.auth, secureCookies);
  const learners = createLearnerController(services.learners, services.auth, services.resume);
  const roles = createRoleController(services.roles);
  const router = Router();

  router.use('/health', healthRouter);

  router.post('/auth/login', loginLimiter, validate(loginRequestSchema), auth.login);
  router.post('/auth/register', registerLimiter, validate(registerRequestSchema), auth.register);
  router.post('/auth/logout', auth.logout);
  router.post('/auth/forgot-password', auth.forgotPassword);
  router.get('/auth/me', requireAuth, auth.me);

  router.get('/roles', requireAuth, roles.list);
  router.get('/roles/:id', requireAuth, validate(roleParamsSchema, 'params'), roles.get);

  router.get('/learners/me', requireAuth, requireRole('learner'), learners.getMe);
  router.post('/profile/resume-scan', requireAuth, requireRole('learner'), resumeLimiter, validate(resumeScanBodySchema), learners.scanResume);
  router.post('/profile/github-import', requireAuth, requireRole('learner'), resumeLimiter, validate(githubImportBodySchema), learners.githubImport);
  router.patch('/learners/me', requireAuth, requireRole('learner'), validate(learnerPatchSchema), learners.patchMe);

  const asm = createAssessmentController(services.assessments, services.auth);
  const learnerOnly = [requireAuth, requireRole('learner')];
  const byId = validate(idParamsSchema, 'params');
  router.post('/assessments', ...learnerOnly, validate(startAssessmentBodySchema), asm.start);
  router.get('/assessments/skills', ...learnerOnly, asm.skills);
  router.get('/assessments/:id/next', ...learnerOnly, byId, asm.next);
  router.post('/attempts/:id/run', ...learnerOnly, byId, validate(runBodySchema), asm.run);
  router.get('/challenges/offline-pack', ...learnerOnly, asm.offlinePack);
  router.post('/attempts/sync', ...learnerOnly, validate(syncBodySchema), asm.sync);
  router.post('/attempts/:id/submit', ...learnerOnly, byId, validate(submitBodySchema), asm.submit);

  const results = createResultController(services.scoring, services.auth);
  router.get('/attempts/:id/result', ...learnerOnly, byId, results.result);
  router.get('/skills/me/:skillId/why', ...learnerOnly, validate(whyParamsSchema, 'params'), results.why);
  router.post('/reviews', ...learnerOnly, validate(reviewRequestBodySchema), results.review);

  mountFromRegistry(router, handlersFor(services));

  // Everything not built yet answers from fixtures (header X-Stub), mounted after the live routes.
  router.use(createStubRouter(ROUTES));
  return router;
}

/** Handlers for registry routes wired by spec (B5 to B9), keyed "method path". */
function handlersFor(services: Services): Record<string, RequestHandler> {
  const c = createPlatformController(services);
  return {
    ...createHiringController(services),
    'get /learners/me/dashboard': c.dashboard, 'get /skills/me': c.skills,
    'get /roadmaps/me': c.roadmap, 'post /roadmaps/me/rebuild': c.rebuild, 'post /roadmaps/me/weeks/:n/milestone': c.milestone,
    'post /credentials': c.issue, 'get /credentials/me': c.myCredential, 'get /credentials/:id/qr.png': c.qr, 'get /credentials/:id/card.pdf': c.pdf,
    'get /spot-checks/pending': c.spotPending, 'get /spot-checks/:id': c.spotGet, 'post /spot-checks/:id/answer': c.spotAnswer,
    'get /learning/categories': c.learnCategories, 'get /learning/topics': c.learnTopics, 'get /learning/topics/:slug': c.learnTopic,
    'post /learning/topics/:slug/open': c.learnOpen, 'post /learning/topics/:slug/check': c.learnStart, 'get /learning/checks/:id': c.learnCheck,
    'post /learning/checks/:id/answer': c.learnAnswer, 'get /learning/progress/me': c.learnProgress, 'get /learning/recommended': c.learnRecommended,
    'get /recruiter/verification': c.verifyMine, 'post /recruiter/verification': c.verifyApply,
    'get /admin/recruiters': c.recruitersList, 'post /admin/recruiters/:id/decision': c.recruiterDecide,
    'get /admin/credentials': c.credList, 'post /admin/credentials/:id/reinstate': c.credReinstate,
    'get /admin/video-questions/pending': c.vqPending, 'post /admin/video-questions/review': c.vqReview,
    'get /recruiter/jobs': c.jobList, 'post /recruiter/jobs': c.jobCreate, 'get /recruiter/jobs/:id': c.jobGet, 'patch /recruiter/jobs/:id': c.jobUpdate,
    'get /recruiter/jobs/:id/matches': c.jobMatches, 'get /recruiter/jobs/:id/matches/:pseudonym/gap': c.jobGap,
    'get /recruiter/jobs/:id/pipeline': c.jobPipeline, 'post /recruiter/jobs/:id/pipeline': c.jobAdd,
    'post /recruiter/jobs/:id/pipeline/:pseudonym/invite': c.jobInvite, 'patch /recruiter/jobs/:id/pipeline/:pseudonym': c.jobMove,
    'get /jobs': c.jobBoard, 'post /jobs/:id/apply': c.jobApply, 'get /applications/me': c.applicationsMine, 'post /applications/:id/withdraw': c.applicationWithdraw,
    'get /invites/me': c.invitesMine, 'post /invites/:id/respond': c.inviteRespond,
    'get /learning/topics/:slug/videos': c.videoQuestionsFor, 'post /learning/video-questions/:id/answer': c.videoAnswer,
    'get /admin/video-questions': c.vqTopics, 'get /admin/video-questions/topics/:slug': c.vqTopic, 'post /admin/video-questions': c.vqCreate,
    'patch /admin/video-questions/:id': c.vqUpdate, 'delete /admin/video-questions/:id': c.vqDelete,
    'post /admin/video-questions/generate': c.vqGenerate, 'post /admin/video-questions/switch': c.vqSwitch,
    'post /integrity/devices': c.registerDevice, 'get /integrity/devices/me': c.myDevices,
    'post /admin/credentials/:id/revoke': c.revoke, 'get /verify/:id': c.verify, 'get /.well-known/issuer.json': c.issuer,
    'get /recruiter/roles': c.recruiterRoles, 'post /recruiter/search': c.search, 'get /recruiter/candidates/:pseudonym': c.candidate,
    'get /recruiter/shortlist': c.shortlist, 'post /recruiter/shortlist': c.shortlistAdd, 'get /recruiter/shortlist/export.csv': c.shortlistCsv,
    'delete /recruiter/shortlist/:pseudonym': c.shortlistRemove,
    'get /institution/overview': c.overview, 'get /institution/heatmap': c.heatmap, 'get /institution/gaps': c.gaps,
    'get /institution/credentials-timeline': c.timeline, 'get /institution/report.csv': c.reportCsv,
    'post /admin/fairness/run': c.fairnessRun, 'get /admin/fairness/latest': c.fairnessLatest, 'get /admin/items/stats': c.itemStats,
    'post /admin/challenges/generate': c.genChallenge, 'get /admin/challenges/generated': c.genChallenges, 'post /admin/challenges/generated/:id/approve': c.genApprove, 'post /admin/challenges/generated/:id/reject': c.genReject,
    'get /admin/reviews': c.reviews, 'get /admin/reviews/:id': c.reviewDetail, 'post /admin/reviews/:id/recheck': c.reviewRecheck, 'get /reviews/me': c.myReviews, 'patch /admin/reviews/:id': c.resolveReview, 'get /admin/audit-log': c.auditLog,
    'post /projects': c.projectCreate, 'get /projects/:id': c.projectGet, 'post /projects/:id/rescan': c.projectRescan,
    'post /projects/:id/answers': c.projectAnswer, 'post /projects/:id/live-change/start': c.liveStart, 'post /projects/:id/live-change/submit': c.liveSubmit
  };
}

/** Access and validation come from the spec itself, so the contract and the server cannot drift. */
function mountFromRegistry(router: Router, handlers: Record<string, RequestHandler>): void {
  for (const spec of ROUTES as RouteSpec[]) {
    const handler = handlers[`${spec.method} ${spec.path}`];
    if (!handler || spec.status !== 'live') continue;
    const chain: RequestHandler[] = [];
    if (spec.access !== 'public') chain.push(requireAuth);
    if (Array.isArray(spec.access)) chain.push(requireRole(...spec.access));
    if (spec.params) chain.push(validate(spec.params, 'params'));
    if (spec.query) chain.push(validate(spec.query, 'query'));
    if (spec.body) chain.push(validate(spec.body));
    router[spec.method](spec.path, ...chain, handler);
  }
}
