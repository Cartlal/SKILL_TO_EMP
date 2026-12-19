import type { Request } from 'express';
import * as S from 'shared';
import type { UserRole } from 'shared';
import type { ZodTypeAny } from 'zod';
import * as F from '../stubs/fixtures/index.js';

export type Access = 'public' | 'any' | UserRole[];

/**
 * One entry per endpoint in BACKEND_PLAN section 4. `live` routes are wired by hand in
 * routes/api.ts; `stub` routes are mounted from this list and answer with fixtures until the
 * phase named in `phase` replaces them. docs/API.md and docs/openapi.json are generated from it.
 */
export interface RouteSpec {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  access: Access;
  screen: string;
  summary: string;
  status: 'live' | 'stub';
  phase: string;
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
  response?: ZodTypeAny;
  produces?: 'json' | 'csv' | 'png' | 'pdf';
  stub?: (req: Request) => unknown;
  stubStatus?: number;
}

const L: UserRole[] = ['learner'];
const R: UserRole[] = ['recruiter'];
const I: UserRole[] = ['institution'];
const A: UserRole[] = ['admin'];

const live = (spec: Omit<RouteSpec, 'status' | 'phase'>): RouteSpec => ({ ...spec, status: 'live', phase: 'B2' });
const stub = (phase: string, spec: Omit<RouteSpec, 'status' | 'phase'>): RouteSpec => ({ ...spec, status: 'stub', phase });

export const ROUTES: RouteSpec[] = [
  // 4.1 Auth and onboarding
  live({ method: 'get', path: '/health', access: 'public', screen: '-', summary: 'API and database state' }),
  live({ method: 'post', path: '/auth/login', access: 'public', screen: 'W0', summary: 'Sign in with email, password and role tab; sets the session cookie', body: S.loginRequestSchema, response: S.sessionResponseSchema }),
  live({ method: 'post', path: '/auth/logout', access: 'public', screen: 'W0', summary: 'Clear the session cookie' }),
  live({ method: 'post', path: '/auth/forgot-password', access: 'public', screen: 'W0', summary: 'Always 501: demo accounts only' }),
  live({ method: 'get', path: '/auth/me', access: 'any', screen: 'all', summary: 'The signed-in user', response: S.sessionResponseSchema }),
  live({ method: 'get', path: '/roles', access: 'any', screen: 'M1, W3', summary: 'Role cards with required skills', response: S.roleListSchema }),
  live({ method: 'get', path: '/roles/:id', access: 'any', screen: 'M1', summary: 'One role with its job description', params: S.roleParamsSchema }),
  live({ method: 'get', path: '/learners/me', access: L, screen: 'M1', summary: 'Own learner profile (no audit-only fields)' }),
  live({ method: 'patch', path: '/learners/me', access: L, screen: 'M1', summary: 'Language, target role, hours, access options', body: S.learnerPatchSchema }),

  // 4.2 Learner home and skills
  stub('B5', { method: 'get', path: '/learners/me/dashboard', access: L, screen: 'M6, W1', summary: 'Everything the learner home needs in one call', response: S.dashboardSchema, stub: () => F.dashboard }),
  stub('B5', { method: 'get', path: '/skills/me', access: L, screen: 'W1', summary: 'Skill table with level, source and score', response: S.learnerSkillsSchema, stub: () => F.learnerSkills }),
  stub('B4', { method: 'get', path: '/skills/me/:skillId/why', access: L, screen: 'M3', summary: 'Why-this-level card for a skill', params: S.whyParamsSchema, response: S.attemptResultSchema, stub: () => F.attemptResult }),
  stub('B4', { method: 'post', path: '/reviews', access: L, screen: 'M3', summary: 'Ask for a human review of a level', body: S.reviewRequestBodySchema, response: S.reviewRequestSchema, stub: () => F.reviewRequest, stubStatus: 201 }),

  // 4.3 Assessment
  stub('B3', { method: 'post', path: '/assessments', access: L, screen: 'M2', summary: 'Start an adaptive run for a skill; returns item 1', body: S.startAssessmentBodySchema, response: S.startAssessmentSchema, stub: () => F.startAssessment, stubStatus: 201 }),
  stub('B3', { method: 'get', path: '/assessments/:id/next', access: L, screen: 'M2', summary: 'Next item from the adaptive engine', params: S.idParamsSchema, response: S.nextItemSchema, stub: () => F.nextItem }),
  stub('B3', { method: 'post', path: '/attempts/:id/run', access: L, screen: 'M2', summary: 'Practice run: test counts only', params: S.idParamsSchema, body: S.runBodySchema, response: S.runResultSchema, stub: () => F.runResult }),
  stub('B3', { method: 'post', path: '/attempts/:id/submit', access: L, screen: 'M2', summary: 'Graded submit with code and explanation', params: S.idParamsSchema, body: S.submitBodySchema, response: S.submitResultSchema, stub: () => F.submitResult }),
  stub('B4', { method: 'get', path: '/attempts/:id/result', access: L, screen: 'M3', summary: 'Score, components and quoted rubric evidence', params: S.idParamsSchema, response: S.attemptResultSchema, stub: () => F.attemptResult }),
  stub('B3', { method: 'get', path: '/challenges/offline-pack', access: L, screen: 'M6, M2', summary: 'Up to 3 items and a signed pack token', response: S.offlinePackSchema, stub: () => F.offlinePack }),
  stub('B3', { method: 'post', path: '/attempts/sync', access: L, screen: 'M2', summary: 'Upload offline answers; idempotent', body: S.syncBodySchema, response: S.syncResultSchema, stub: () => F.syncResult }),

  // 4.4 Roadmap
  stub('B5', { method: 'get', path: '/roadmaps/me', access: L, screen: 'M4, W1', summary: 'Weeks, statuses, resources, counts', response: S.roadmapSchema, stub: () => F.roadmap }),
  stub('B5', { method: 'post', path: '/roadmaps/me/rebuild', access: L, screen: 'M4', summary: 'Rebuild after a role or hours change', response: S.roadmapSchema, stub: () => F.roadmap }),
  stub('B5', { method: 'post', path: '/roadmaps/me/weeks/:n/milestone', access: L, screen: 'M4, M6', summary: "Start the week's milestone challenge", params: S.weekParamsSchema, response: S.startAssessmentSchema, stub: () => F.startAssessment, stubStatus: 201 }),

  // 4.5 Prove your project
  stub('B9', { method: 'post', path: '/projects', access: L, screen: 'W2', summary: 'Submit a public GitHub link', body: S.createProjectBodySchema, response: S.projectSchema, stub: () => F.project, stubStatus: 201 }),
  stub('B9', { method: 'get', path: '/projects/:id', access: L, screen: 'W2', summary: 'Steps, stats, detected skills, questions', params: S.idParamsSchema, response: S.projectSchema, stub: () => F.project }),
  stub('B9', { method: 'post', path: '/projects/:id/rescan', access: L, screen: 'W2', summary: 'Read the repository again', params: S.idParamsSchema, response: S.projectSchema, stub: () => F.project }),
  stub('B9', { method: 'post', path: '/projects/:id/answers', access: L, screen: 'W2', summary: 'Answer or skip a code question', params: S.idParamsSchema, body: S.projectAnswerBodySchema, response: S.projectSchema, stub: () => F.project }),
  stub('B9', { method: 'post', path: '/projects/:id/live-change/start', access: L, screen: 'W2', summary: 'Start the 15-minute live change', params: S.idParamsSchema, response: S.liveChangeStartSchema, stub: () => F.liveChangeStart }),
  stub('B9', { method: 'post', path: '/projects/:id/live-change/submit', access: L, screen: 'W2', summary: 'Run the task tests and credit skills', params: S.idParamsSchema, body: S.liveChangeSubmitBodySchema, response: S.liveChangeResultSchema, stub: () => F.liveChangeResult }),

  // 4.6 Credentials and verify
  stub('B6', { method: 'post', path: '/credentials', access: L, screen: 'M5', summary: 'Issue or reissue the credential', response: S.myCredentialSchema, stub: () => F.myCredential, stubStatus: 201 }),
  stub('B6', { method: 'get', path: '/credentials/me', access: L, screen: 'M5, W1', summary: 'Active credential, share link, growth', response: S.myCredentialSchema, stub: () => F.myCredential }),
  stub('B6', { method: 'get', path: '/credentials/:id/qr.png', access: L, screen: 'M5', summary: 'QR image of the share link', params: S.credentialParamsSchema, produces: 'png' }),
  stub('B6', { method: 'get', path: '/credentials/:id/card.pdf', access: L, screen: 'M5', summary: 'Printable credential card', params: S.credentialParamsSchema, produces: 'pdf' }),
  stub('B6', { method: 'post', path: '/admin/credentials/:id/revoke', access: A, screen: 'W6', summary: 'Revoke with a reason', params: S.credentialParamsSchema, body: S.revokeBodySchema, response: S.verifySchema, stub: () => ({ ...F.verify('cred_00000d') }) }),
  stub('B6', { method: 'get', path: '/verify/:id', access: 'public', screen: 'W6', summary: 'Issued payload, signature and status (no login)', params: S.credentialParamsSchema, response: S.verifySchema, stub: (req) => F.verify(String(req.params.id)) }),
  stub('B6', { method: 'get', path: '/.well-known/issuer.json', access: 'public', screen: 'W6', summary: 'Issuer public keys', response: S.issuerSchema, stub: () => F.issuer }),

  // 4.7 Recruiter
  stub('B7', { method: 'get', path: '/recruiter/roles', access: R, screen: 'W3', summary: 'Roles with open posts', response: S.recruiterRolesSchema, stub: () => F.recruiterRoles }),
  stub('B7', { method: 'post', path: '/recruiter/search', access: R, screen: 'W3', summary: 'Filter and rank candidates by fit (blind by default)', body: S.searchBodySchema, response: S.searchResultSchema, stub: (req) => F.searchResult(Boolean(req.body.blind), req.body.need as string | undefined) }),
  stub('B7', { method: 'get', path: '/recruiter/candidates/:pseudonym', access: R, screen: 'W4', summary: 'Evidence view; writes an audit entry', params: S.candidateParamsSchema, response: S.candidateDetailSchema, stub: (req) => F.candidateDetail(String(req.params.pseudonym)) }),
  stub('B7', { method: 'get', path: '/recruiter/shortlist', access: R, screen: 'W3', summary: 'Current shortlist', response: S.shortlistSchema, stub: () => F.shortlist }),
  stub('B7', { method: 'post', path: '/recruiter/shortlist', access: R, screen: 'W3, W4', summary: 'Add a candidate to the shortlist', body: S.shortlistBodySchema, response: S.shortlistSchema, stub: () => F.shortlist, stubStatus: 201 }),
  stub('B7', { method: 'get', path: '/recruiter/shortlist/export.csv', access: R, screen: 'W3', summary: 'CSV export; writes an audit entry', produces: 'csv', stub: () => F.shortlistCsv }),
  stub('B7', { method: 'delete', path: '/recruiter/shortlist/:pseudonym', access: R, screen: 'W3', summary: 'Remove from the shortlist', params: S.candidateParamsSchema, response: S.shortlistSchema, stub: () => ({ items: [] }) }),

  // 4.8 Institution
  stub('B7', { method: 'get', path: '/institution/overview', access: I, screen: 'W5', summary: 'Students, credentials, readiness, top gap', response: S.institutionOverviewSchema, stub: () => F.overview }),
  stub('B7', { method: 'get', path: '/institution/heatmap', access: I, screen: 'W5', summary: 'Percent at Working or above, by section and skill', response: S.heatmapSchema, stub: () => F.heatmap }),
  stub('B7', { method: 'get', path: '/institution/gaps', access: I, screen: 'W5', summary: 'Skills ranked by percent below Working', response: S.gapsSchema, stub: () => F.gaps }),
  stub('B7', { method: 'get', path: '/institution/credentials-timeline', access: I, screen: 'W5', summary: 'Cumulative credentials per week', response: S.credentialsTimelineSchema, stub: () => F.credentialsTimeline }),
  stub('B7', { method: 'get', path: '/institution/report.csv', access: I, screen: 'W5', summary: 'CSV of aggregates only', produces: 'csv', stub: () => F.reportCsv }),

  // 4.9 Admin
  stub('B8', { method: 'post', path: '/admin/fairness/run', access: A, screen: 'W7', summary: 'Recompute the fairness audit', response: S.fairnessRunSchema, stub: () => F.fairnessRun, stubStatus: 201 }),
  stub('B8', { method: 'get', path: '/admin/fairness/latest', access: A, screen: 'W7', summary: 'Latest fairness run', response: S.fairnessRunSchema, stub: () => F.fairnessRun }),
  stub('B8', { method: 'get', path: '/admin/items/stats', access: A, screen: 'W7', summary: 'Pass rate per item with too-hard and too-easy flags', response: S.itemStatsSchema, stub: () => F.itemStats }),
  stub('B8', { method: 'get', path: '/admin/reviews', access: A, screen: 'not in Figma', summary: 'Human review queue', response: S.adminReviewsSchema, stub: () => F.adminReviews }),
  stub('B8', { method: 'patch', path: '/admin/reviews/:id', access: A, screen: 'not in Figma', summary: 'Resolve a review request', params: S.idParamsSchema, body: S.resolveReviewBodySchema, response: S.adminReviewsSchema, stub: () => ({ items: [] }) }),
  stub('B8', { method: 'get', path: '/admin/audit-log', access: A, screen: 'W7', summary: 'Paged audit entries', query: S.pageQuerySchema, response: S.auditLogSchema, stub: () => F.auditLog })
];
