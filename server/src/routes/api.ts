import { Router } from 'express';
import {
  idParamsSchema, learnerPatchSchema, reviewRequestBodySchema, whyParamsSchema, loginRequestSchema, roleParamsSchema, runBodySchema,
  startAssessmentBodySchema, submitBodySchema
} from 'shared';
import { createAssessmentController } from '../controllers/assessmentController.js';
import { createResultController } from '../controllers/resultController.js';
import { createAuthController } from '../controllers/authController.js';
import { createLearnerController } from '../controllers/learnerController.js';
import { createRoleController } from '../controllers/roleController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import type { Services } from '../services/index.js';
import { ROUTES } from '../contract/routes.js';
import { createStubRouter } from '../stubs/stubRouter.js';
import healthRouter from './health.js';



/** Every /api route in one place, so the full surface is readable at a glance. */
export function createApiRouter(services: Services, secureCookies: boolean): Router {
  const auth = createAuthController(services.auth, secureCookies);
  const learners = createLearnerController(services.learners, services.auth);
  const roles = createRoleController(services.roles);
  const router = Router();

  router.use('/health', healthRouter);

  router.post('/auth/login', loginLimiter, validate(loginRequestSchema), auth.login);
  router.post('/auth/logout', auth.logout);
  router.post('/auth/forgot-password', auth.forgotPassword);
  router.get('/auth/me', requireAuth, auth.me);

  router.get('/roles', requireAuth, roles.list);
  router.get('/roles/:id', requireAuth, validate(roleParamsSchema, 'params'), roles.get);

  router.get('/learners/me', requireAuth, requireRole('learner'), learners.getMe);
  router.patch('/learners/me', requireAuth, requireRole('learner'), validate(learnerPatchSchema), learners.patchMe);

  const asm = createAssessmentController(services.assessments, services.auth);
  const learnerOnly = [requireAuth, requireRole('learner')];
  const byId = validate(idParamsSchema, 'params');
  router.post('/assessments', ...learnerOnly, validate(startAssessmentBodySchema), asm.start);
  router.get('/assessments/:id/next', ...learnerOnly, byId, asm.next);
  router.post('/attempts/:id/run', ...learnerOnly, byId, validate(runBodySchema), asm.run);
  router.post('/attempts/:id/submit', ...learnerOnly, byId, validate(submitBodySchema), asm.submit);

  const results = createResultController(services.scoring, services.auth);
  router.get('/attempts/:id/result', ...learnerOnly, byId, results.result);
  router.get('/skills/me/:skillId/why', ...learnerOnly, validate(whyParamsSchema, 'params'), results.why);
  router.post('/reviews', ...learnerOnly, validate(reviewRequestBodySchema), results.review);

  // Everything not built yet answers from fixtures (header X-Stub), mounted after the live routes.
  router.use(createStubRouter(ROUTES));
  return router;
}
