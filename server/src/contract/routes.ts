import type { Request } from 'express';
import * as S from 'shared';
import type { UserRole } from 'shared';
import type { ZodTypeAny } from 'zod';
import * as F from '../stubs/fixtures/index.js';
import { HIRING_ROUTES } from './hiringRoutes.js';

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

const live = (spec: Omit<RouteSpec, 'status' | 'phase'>): RouteSpec => ({ ...spec, status: 'live', phase: 'done' });
const LEARNING_TOPIC = { slug: 'reading-comprehension', title: 'Reading comprehension', categorySlug: 'foundational-literacy-and-thinking', category: 'Foundational Literacy and Thinking', searchQuery: 'reading comprehension', status: 'new', openedAt: null, readyAt: null, completedAt: null, bestScore: null, attempts: 0 } as const;
const LEARNING_CHECK = { id: '64b0c0ffee64b0c0ffee0002', topicSlug: 'reading-comprehension', topicTitle: 'Reading comprehension', kind: 'scenario', state: 'stage1', stage: 1, prompt: 'A scene.', twist: null, seconds: 240, deadline: '2026-12-20T00:00:00.000Z', minWords: 20 } as const;
/** Live, mounted from this registry by routes/api.ts. */
const wired = (spec: Omit<RouteSpec, 'status' | 'phase'>): RouteSpec => ({ ...spec, status: 'live', phase: 'done' });
const stub = (phase: string, spec: Omit<RouteSpec, 'status' | 'phase'>): RouteSpec => ({ ...spec, status: 'stub', phase });

export const ROUTES: RouteSpec[] = [
  // 4.1 Auth and onboarding
  live({ method: 'get', path: '/health', access: 'public', screen: '-', summary: 'API and database state' }),
  live({ method: 'post', path: '/auth/login', access: 'public', screen: 'W0', summary: 'Sign in with email, password and role tab; sets the session cookie', body: S.loginRequestSchema, response: S.sessionResponseSchema }),
  live({ method: 'post', path: '/auth/register', access: 'public', screen: 'W0', summary: 'Learner sign up: creates the account and a starting profile, then signs in', body: S.registerRequestSchema, response: S.sessionResponseSchema, stubStatus: 201 }),
  live({ method: 'post', path: '/auth/logout', access: 'public', screen: 'W0', summary: 'Clear the session cookie' }),
  live({ method: 'post', path: '/auth/forgot-password', access: 'public', screen: 'W0', summary: 'Always 501: demo accounts only' }),
  live({ method: 'get', path: '/auth/me', access: 'any', screen: 'all', summary: 'The signed-in user', response: S.sessionResponseSchema }),
  live({ method: 'get', path: '/roles', access: 'any', screen: 'M1, W3', summary: 'Role cards with required skills', response: S.roleListSchema }),
  live({ method: 'get', path: '/roles/:id', access: 'any', screen: 'M1', summary: 'One role with its job description', params: S.roleParamsSchema }),
  live({ method: 'get', path: '/learners/me', access: L, screen: 'M1', summary: 'Own learner profile (no audit-only fields)' }),
  live({ method: 'post', path: '/profile/resume-scan', access: L, screen: 'M1', summary: 'Read a resume (PDF or photo) with the model and suggest profile fields; nothing is saved', body: S.resumeScanBodySchema, response: S.resumeScanResultSchema }),
  live({ method: 'post', path: '/profile/github-import', access: L, screen: 'M1', summary: 'List a GitHub user\'s public repositories as key facts (name, summary, languages, link); nothing is saved', body: S.githubImportBodySchema, response: S.githubImportResultSchema }),
  live({ method: 'patch', path: '/learners/me', access: L, screen: 'M1', summary: 'Language, target role, hours, access options', body: S.learnerPatchSchema }),

  // 4.2 Learner home and skills
  wired({ method: 'get', path: '/learners/me/dashboard', access: L, screen: 'M6, W1', summary: 'Everything the learner home needs in one call', response: S.dashboardSchema, stub: () => F.dashboard }),
  wired({ method: 'get', path: '/skills/me', access: L, screen: 'W1', summary: 'Skill table with level, source and score', response: S.learnerSkillsSchema, stub: () => F.learnerSkills }),
  live({ method: 'get', path: '/skills/me/:skillId/why', access: L, screen: 'M3', summary: 'Why-this-level card for a skill', params: S.whyParamsSchema, response: S.attemptResultSchema, stub: () => F.attemptResult }),
  live({ method: 'post', path: '/reviews', access: L, screen: 'M3', summary: 'Ask for a human review of a level', body: S.reviewRequestBodySchema, response: S.reviewRequestSchema, stub: () => F.reviewRequest, stubStatus: 201 }),

  // 4.3 Assessment
  live({ method: 'get', path: '/assessments/skills', access: L, screen: 'M2', summary: 'Skills that have challenges to take', response: S.availableSkillsSchema, stub: () => ({ skillIds: [] }) }),
  live({ method: 'post', path: '/assessments', access: L, screen: 'M2', summary: 'Start an adaptive run for a skill; returns item 1', body: S.startAssessmentBodySchema, response: S.startAssessmentSchema, stub: () => F.startAssessment, stubStatus: 201 }),
  live({ method: 'get', path: '/assessments/:id/next', access: L, screen: 'M2', summary: 'Next item from the adaptive engine', params: S.idParamsSchema, response: S.nextItemSchema, stub: () => F.nextItem }),
  live({ method: 'post', path: '/attempts/:id/run', access: L, screen: 'M2', summary: 'Practice run: test counts only', params: S.idParamsSchema, body: S.runBodySchema, response: S.runResultSchema, stub: () => F.runResult }),
  live({ method: 'post', path: '/attempts/:id/submit', access: L, screen: 'M2', summary: 'Graded submit with code and explanation', params: S.idParamsSchema, body: S.submitBodySchema, response: S.submitResultSchema, stub: () => F.submitResult }),
  live({ method: 'get', path: '/attempts/:id/result', access: L, screen: 'M3', summary: 'Score, components and quoted rubric evidence', params: S.idParamsSchema, response: S.attemptResultSchema, stub: () => F.attemptResult }),
  live({ method: 'get', path: '/challenges/offline-pack', access: L, screen: 'M6, M2', summary: 'Up to 3 items and a signed pack token', response: S.offlinePackSchema, stub: () => F.offlinePack }),
  live({ method: 'post', path: '/attempts/sync', access: L, screen: 'M2', summary: 'Upload offline answers; idempotent', body: S.syncBodySchema, response: S.syncResultSchema, stub: () => F.syncResult }),

  // 4.4 Roadmap
  wired({ method: 'get', path: '/roadmaps/me', access: L, screen: 'M4, W1', summary: 'Weeks, statuses, resources, counts', response: S.roadmapSchema, stub: () => F.roadmap }),
  wired({ method: 'post', path: '/roadmaps/me/rebuild', access: L, screen: 'M4', summary: 'Rebuild after a role or hours change', response: S.roadmapSchema, stub: () => F.roadmap }),
  wired({ method: 'post', path: '/roadmaps/me/weeks/:n/milestone', access: L, screen: 'M4, M6', summary: "Start the week's milestone challenge", params: S.weekParamsSchema, response: S.startAssessmentSchema, stub: () => F.startAssessment, stubStatus: 201 }),

  // 4.5 Prove your project
  wired({ method: 'post', path: '/projects', access: L, screen: 'W2', summary: 'Submit a public GitHub link', body: S.createProjectBodySchema, response: S.projectSchema, stub: () => F.project, stubStatus: 201 }),
  wired({ method: 'get', path: '/projects/:id', access: L, screen: 'W2', summary: 'Steps, stats, detected skills, questions', params: S.idParamsSchema, response: S.projectSchema, stub: () => F.project }),
  wired({ method: 'post', path: '/projects/:id/rescan', access: L, screen: 'W2', summary: 'Read the repository again', params: S.idParamsSchema, response: S.projectSchema, stub: () => F.project }),
  wired({ method: 'post', path: '/projects/:id/answers', access: L, screen: 'W2', summary: 'Answer or skip a code question', params: S.idParamsSchema, body: S.projectAnswerBodySchema, response: S.projectSchema, stub: () => F.project }),
  wired({ method: 'post', path: '/projects/:id/live-change/start', access: L, screen: 'W2', summary: 'Start the 15-minute live change', params: S.idParamsSchema, response: S.liveChangeStartSchema, stub: () => F.liveChangeStart }),
  wired({ method: 'post', path: '/projects/:id/live-change/submit', access: L, screen: 'W2', summary: 'Run the task tests and credit skills', params: S.idParamsSchema, body: S.liveChangeSubmitBodySchema, response: S.liveChangeResultSchema, stub: () => F.liveChangeResult }),

  // 4.6 Credentials and verify
  wired({ method: 'post', path: '/credentials', access: L, screen: 'M5', summary: 'Issue or reissue the credential', response: S.myCredentialSchema, stub: () => F.myCredential, stubStatus: 201 }),
  wired({ method: 'get', path: '/credentials/me', access: L, screen: 'M5, W1', summary: 'Active credential, share link, growth', response: S.myCredentialSchema, stub: () => F.myCredential }),
  wired({ method: 'get', path: '/credentials/:id/qr.png', access: L, screen: 'M5', summary: 'QR image of the share link', params: S.credentialParamsSchema, produces: 'png' }),
  wired({ method: 'get', path: '/credentials/:id/card.pdf', access: L, screen: 'M5', summary: 'Printable credential card', params: S.credentialParamsSchema, produces: 'pdf' }),
  wired({ method: 'get', path: '/spot-checks/pending', access: L, screen: 'M3, M6', summary: 'Follow-up questions about your own code that are waiting', response: S.pendingSpotChecksSchema, stub: () => ({ items: [] }) }),
  wired({ method: 'get', path: '/spot-checks/:id', access: L, screen: 'M3', summary: 'One follow-up question with the lines of your code it is about', params: S.idParamsSchema, response: S.spotCheckSchema, stub: () => ({ id: '64b0c0ffee64b0c0ffee0001', skillId: 'S02', status: 'pending', question: 'Look at line 2 of your solution.', excerpt: [{ no: 2, text: 'return nums.filter((n) => n % 2 === 0)', asked: true }], createdAt: '2026-12-20T00:00:00.000Z' }) }),
  wired({ method: 'post', path: '/spot-checks/:id/answer', access: L, screen: 'M3', summary: 'Answer a follow-up question; never lowers a level', params: S.idParamsSchema, body: S.spotCheckAnswerBodySchema, response: S.spotCheckResultSchema, stub: () => ({ status: 'passed', ticks: [{ criterion: 'Purpose', met: 'yes' }, { criterion: 'If removed', met: 'yes' }], message: 'Thank you. Your explanation matches your code.' }) }),
  wired({ method: 'post', path: '/integrity/devices', access: L, screen: 'Desktop', summary: 'Register the desktop exam app public key', body: S.registerDeviceBodySchema, response: S.deviceSchema, stub: () => ({ deviceId: '0123456789abcdef', registeredAt: '2026-12-20T00:00:00.000Z' }), stubStatus: 201 }),
  wired({ method: 'get', path: '/integrity/devices/me', access: L, screen: 'Desktop', summary: 'Desktop installs registered for this learner', response: S.myDevicesSchema, stub: () => ({ devices: [] }) }),

  // 4.10 Learning library and pressure checks
  wired({ method: 'get', path: '/learning/categories', access: L, screen: 'Learn', summary: 'Learning areas with how many topics are completed', response: S.learningCategoriesSchema, stub: () => ({ categories: [], totals: { topics: 0, completed: 0, studying: 0 } }) }),
  wired({ method: 'get', path: '/learning/topics', access: L, screen: 'Learn', summary: 'Topics of one area, or a search by title, with the learner status', query: S.learningTopicsQuerySchema, response: S.learningTopicsSchema, stub: () => ({ items: [] }) }),
  wired({ method: 'get', path: '/learning/topics/:slug', access: L, screen: 'Learn', summary: 'One topic with the learner status', params: S.topicParamsSchema, response: S.learningTopicSchema, stub: () => LEARNING_TOPIC }),
  wired({ method: 'post', path: '/learning/topics/:slug/open', access: L, screen: 'Learn', summary: 'Start studying a topic; the check unlocks after the study time', params: S.topicParamsSchema, response: S.learningTopicSchema, stub: () => LEARNING_TOPIC }),
  wired({ method: 'post', path: '/learning/topics/:slug/check', access: L, screen: 'Learn', summary: 'Start the timed, written check for a studied topic', params: S.topicParamsSchema, response: S.learningCheckSchema, stub: () => LEARNING_CHECK, stubStatus: 201 }),
  wired({ method: 'get', path: '/learning/checks/:id', access: L, screen: 'Learn', summary: 'An open check with its deadline', params: S.idParamsSchema, response: S.learningCheckSchema, stub: () => LEARNING_CHECK }),
  wired({ method: 'post', path: '/learning/checks/:id/answer', access: L, screen: 'Learn', summary: 'Answer stage 1 or stage 2; stage 2 completes the topic when passed', params: S.idParamsSchema, body: S.answerStageBodySchema, response: S.checkOutcomeSchema, stub: () => ({ next: null, result: null }) }),
  wired({ method: 'get', path: '/learning/topics/:slug/videos', access: L, screen: 'Learn', summary: 'Lesson videos of a topic with the questions that pop up at set times', params: S.videoTopicParamsSchema, response: S.topicVideosSchema, stub: () => ({ slug: 'x', title: 'x', videos: [] }) }),
  wired({ method: 'post', path: '/learning/video-questions/:id/answer', access: L, screen: 'Learn', summary: 'Answer a pop-up question; the first answer counts and the right answer is shown', params: S.idParamsSchema, body: S.answerVideoQuestionBodySchema, response: S.videoAnswerResultSchema, stub: () => ({ chosenIndex: 0, correct: true, correctIndex: 0, explanation: 'x' }) }),
  wired({ method: 'get', path: '/admin/video-questions', access: A, screen: 'Admin', summary: 'Topics with how many videos and pop-up questions each has', query: S.adminVideoTopicsQuerySchema, response: S.adminVideoTopicsSchema, stub: () => ({ globalOn: true, items: [], totals: { topics: 0, videos: 0, questions: 0 } }) }),
  wired({ method: 'get', path: '/admin/video-questions/topics/:slug', access: A, screen: 'Admin', summary: 'One topic: its videos, questions, switches and answer stats', params: S.videoTopicParamsSchema, response: S.adminTopicVideosSchema, stub: () => ({ slug: 'x', title: 'x', globalOn: true, canGenerate: false, videos: [] }) }),
  wired({ method: 'post', path: '/admin/video-questions', access: A, screen: 'Admin', summary: 'Add a pop-up question at a time in a video', body: S.videoQuestionBodySchema, response: S.adminVideoQuestionSchema, stubStatus: 201 }),
  wired({ method: 'patch', path: '/admin/video-questions/:id', access: A, screen: 'Admin', summary: 'Edit the wording, options, answer, time or on/off of a question', params: S.idParamsSchema, body: S.videoQuestionPatchSchema, response: S.adminVideoQuestionSchema }),
  wired({ method: 'delete', path: '/admin/video-questions/:id', access: A, screen: 'Admin', summary: 'Delete a question and its answers', params: S.idParamsSchema }),
  wired({ method: 'post', path: '/admin/video-questions/generate', access: A, screen: 'Admin', summary: 'Ask the model for 3 spaced questions for a video, or a fresh one for a slot', body: S.generateVideoQuestionBodySchema, stubStatus: 201 }),
  wired({ method: 'post', path: '/admin/video-questions/switch', access: A, screen: 'Admin', summary: 'Turn pop-up questions on or off for everything or for one video', body: S.videoSwitchBodySchema, response: S.videoSwitchResultSchema }),
  wired({ method: 'get', path: '/learning/recommended', access: L, screen: 'Learn', summary: 'Library videos ranked by the skills the learner\'s role needs and they have not proven yet', query: S.recommendedQuerySchema, response: S.recommendedSchema, stub: () => ({ gaps: [], items: [] }) }),
  wired({ method: 'get', path: '/learning/progress/me', access: L, screen: 'Learn, M6', summary: 'Topics completed and studying, with the latest completions', response: S.learningProgressSchema, stub: () => ({ completed: 0, studying: 0, total: 0, percent: 0, recent: [] }) }),
  wired({ method: 'post', path: '/admin/credentials/:id/revoke', access: A, screen: 'W6', summary: 'Revoke with a reason', params: S.credentialParamsSchema, body: S.revokeBodySchema, response: S.verifySchema, stub: () => ({ ...F.verify('cred_00000d') }) }),
  wired({ method: 'get', path: '/verify/:id', access: 'public', screen: 'W6', summary: 'Issued payload, signature and status (no login)', params: S.credentialParamsSchema, response: S.verifySchema, stub: (req) => F.verify(String(req.params.id)) }),
  wired({ method: 'get', path: '/.well-known/issuer.json', access: 'public', screen: 'W6', summary: 'Issuer public keys', response: S.issuerSchema, stub: () => F.issuer }),

  // 4.7 Recruiter
  wired({ method: 'get', path: '/recruiter/verification', access: R, screen: 'Jobs', summary: 'Own company verification status', response: S.myVerificationSchema, stub: () => ({ status: 'none', company: '', website: '', about: '', decisionNote: '', submittedAt: null }) }),
  wired({ method: 'post', path: '/recruiter/verification', access: R, screen: 'Jobs', summary: 'Apply to be a verified employer; invites need an approval', body: S.verificationBodySchema, response: S.myVerificationSchema, stubStatus: 201 }),
  wired({ method: 'get', path: '/admin/recruiters', access: A, screen: 'Admin', summary: 'Recruiter applications by status', query: S.adminRecruitersQuerySchema, response: S.adminRecruitersSchema, stub: () => ({ items: [], counts: {} }) }),
  wired({ method: 'post', path: '/admin/recruiters/:id/decision', access: A, screen: 'Admin', summary: 'Approve or reject a recruiter; a rejection needs a reason; audited', params: S.idParamsSchema, body: S.recruiterDecisionBodySchema, response: S.adminRecruiterSchema }),
  wired({ method: 'get', path: '/admin/credentials', access: A, screen: 'Admin', summary: 'All credentials with the server signature check, searchable by id or pseudonym', query: S.adminCredentialsQuerySchema, response: S.adminCredentialsSchema, stub: () => ({ total: 0, page: 1, pageSize: 25, items: [] }) }),
  wired({ method: 'post', path: '/admin/credentials/:id/reinstate', access: A, screen: 'Admin', summary: 'Undo a revoke made in error, with a reason; audited', params: S.credentialParamsSchema, body: S.reinstateBodySchema, response: S.verifySchema }),
  wired({ method: 'get', path: '/admin/video-questions/pending', access: A, screen: 'Admin', summary: 'Model-written video questions waiting for review; students cannot see them yet', query: S.pendingQuestionsQuerySchema, response: S.pendingQuestionsSchema, stub: () => ({ total: 0, page: 1, pageSize: 20, items: [] }) }),
  wired({ method: 'post', path: '/admin/video-questions/review', access: A, screen: 'Admin', summary: 'Approve or reject chosen questions, or every pending one; audited', body: S.reviewQuestionsBodySchema, response: S.reviewQuestionsResultSchema }),
  wired({ method: 'get', path: '/recruiter/jobs', access: R, screen: 'Jobs', summary: 'The recruiter\'s jobs with pipeline counts', response: S.jobListSchema, stub: () => ({ items: [] }) }),
  wired({ method: 'post', path: '/recruiter/jobs', access: R, screen: 'Jobs', summary: 'Post a job with its must-have and nice-to-have skills', body: S.jobBodySchema, response: S.jobViewSchema, stubStatus: 201 }),
  wired({ method: 'get', path: '/recruiter/jobs/:id', access: R, screen: 'Jobs', summary: 'One job', params: S.jobParamsSchema, response: S.jobViewSchema }),
  wired({ method: 'patch', path: '/recruiter/jobs/:id', access: R, screen: 'Jobs', summary: 'Edit or close a job', params: S.jobParamsSchema, body: S.jobPatchSchema, response: S.jobViewSchema }),
  wired({ method: 'get', path: '/recruiter/jobs/:id/matches', access: R, screen: 'Jobs', summary: 'Candidates ranked against the job; names stay hidden', params: S.jobParamsSchema, query: S.matchesQuerySchema, response: S.matchesSchema }),
  wired({ method: 'get', path: '/recruiter/jobs/:id/matches/:pseudonym/gap', access: R, screen: 'Jobs', summary: 'What a candidate is missing for this job and when their own plan covers it; audited', params: S.jobCandidateParamsSchema, response: S.gapViewSchema }),
  wired({ method: 'get', path: '/recruiter/jobs/:id/pipeline', access: R, screen: 'Jobs', summary: 'Hiring pipeline; contact details appear only after the candidate accepts', params: S.jobParamsSchema, response: S.pipelineSchema }),
  wired({ method: 'post', path: '/recruiter/jobs/:id/pipeline', access: R, screen: 'Jobs', summary: 'Shortlist a candidate for this job', params: S.jobParamsSchema, body: S.addToPipelineBodySchema, response: S.pipelineSchema, stubStatus: 201 }),
  wired({ method: 'post', path: '/recruiter/jobs/:id/pipeline/:pseudonym/invite', access: R, screen: 'Jobs', summary: 'Invite a candidate; they choose whether to share their name and email', params: S.jobCandidateParamsSchema, body: S.inviteBodySchema, response: S.pipelineSchema, stubStatus: 201 }),
  wired({ method: 'patch', path: '/recruiter/jobs/:id/pipeline/:pseudonym', access: R, screen: 'Jobs', summary: 'Move a candidate to a stage or add a note; later stages need the candidate\'s consent', params: S.jobCandidateParamsSchema, body: S.moveBodySchema, response: S.pipelineSchema }),
  wired({ method: 'get', path: '/jobs', access: L, screen: 'Jobs board', summary: 'Open jobs from verified employers, ranked by fit from proven skills', response: S.jobBoardSchema, stub: () => ({ total: 0, items: [] }) }),
  wired({ method: 'post', path: '/jobs/:id/apply', access: L, screen: 'Jobs board', summary: 'Apply; agrees to share name and email with that recruiter for that job only', params: S.jobParamsSchema, body: S.applyBodySchema, response: S.applicationsSchema, stubStatus: 201 }),
  wired({ method: 'get', path: '/applications/me', access: L, screen: 'Applications', summary: 'My applications and where each one stands', response: S.applicationsSchema, stub: () => ({ items: [] }) }),
  wired({ method: 'post', path: '/applications/:id/withdraw', access: L, screen: 'Applications', summary: 'Withdraw an application', params: S.idParamsSchema, response: S.applicationsSchema }),
  wired({ method: 'get', path: '/invites/me', access: L, screen: 'Invites', summary: 'Invites from recruiters, with what would be shared', response: S.invitesSchema, stub: () => ({ items: [], pending: 0 }) }),
  wired({ method: 'post', path: '/invites/:id/respond', access: L, screen: 'Invites', summary: 'Accept (share name and email with that recruiter) or decline', params: S.idParamsSchema, body: S.respondInviteBodySchema, response: S.invitesSchema }),
  wired({ method: 'get', path: '/recruiter/roles', access: R, screen: 'W3', summary: 'Roles with open posts', response: S.recruiterRolesSchema, stub: () => F.recruiterRoles }),
  wired({ method: 'post', path: '/recruiter/search', access: R, screen: 'W3', summary: 'Filter and rank candidates by fit (blind by default)', body: S.searchBodySchema, response: S.searchResultSchema, stub: (req) => F.searchResult(Boolean(req.body.blind), req.body.need as string | undefined) }),
  wired({ method: 'get', path: '/recruiter/candidates/:pseudonym', access: R, screen: 'W4', summary: 'Evidence view; writes an audit entry', params: S.candidateParamsSchema, response: S.candidateDetailSchema, stub: (req) => F.candidateDetail(String(req.params.pseudonym)) }),
  wired({ method: 'get', path: '/recruiter/shortlist', access: R, screen: 'W3', summary: 'Current shortlist', response: S.shortlistSchema, stub: () => F.shortlist }),
  wired({ method: 'post', path: '/recruiter/shortlist', access: R, screen: 'W3, W4', summary: 'Add a candidate to the shortlist', body: S.shortlistBodySchema, response: S.shortlistSchema, stub: () => F.shortlist, stubStatus: 201 }),
  wired({ method: 'get', path: '/recruiter/shortlist/export.csv', access: R, screen: 'W3', summary: 'CSV export; writes an audit entry', produces: 'csv', stub: () => F.shortlistCsv }),
  wired({ method: 'delete', path: '/recruiter/shortlist/:pseudonym', access: R, screen: 'W3', summary: 'Remove from the shortlist', params: S.candidateParamsSchema, response: S.shortlistSchema, stub: () => ({ items: [] }) }),

  // 4.8 Institution
  wired({ method: 'get', path: '/institution/overview', access: I, screen: 'W5', summary: 'Students, credentials, readiness, top gap', response: S.institutionOverviewSchema, stub: () => F.overview }),
  wired({ method: 'get', path: '/institution/heatmap', access: I, screen: 'W5', summary: 'Percent at Working or above, by section and skill', response: S.heatmapSchema, stub: () => F.heatmap }),
  wired({ method: 'get', path: '/institution/gaps', access: I, screen: 'W5', summary: 'Skills ranked by percent below Working', response: S.gapsSchema, stub: () => F.gaps }),
  wired({ method: 'get', path: '/institution/credentials-timeline', access: I, screen: 'W5', summary: 'Cumulative credentials per week', response: S.credentialsTimelineSchema, stub: () => F.credentialsTimeline }),
  wired({ method: 'get', path: '/institution/report.csv', access: I, screen: 'W5', summary: 'CSV of aggregates only', produces: 'csv', stub: () => F.reportCsv }),

  // 4.9 Admin
  wired({ method: 'post', path: '/admin/fairness/run', access: A, screen: 'W7', summary: 'Recompute the fairness audit', response: S.fairnessRunSchema, stub: () => F.fairnessRun, stubStatus: 201 }),
  wired({ method: 'get', path: '/admin/fairness/latest', access: A, screen: 'W7', summary: 'Latest fairness run', response: S.fairnessRunSchema, stub: () => F.fairnessRun }),
  wired({ method: 'get', path: '/admin/items/stats', access: A, screen: 'W7', summary: 'Pass rate per item with too-hard and too-easy flags', response: S.itemStatsSchema, stub: () => F.itemStats }),
  wired({ method: 'get', path: '/admin/reviews', access: A, screen: 'not in Figma', summary: 'Human review queue', response: S.adminReviewsSchema, stub: () => F.adminReviews }),
  wired({ method: 'post', path: '/admin/challenges/generate', access: A, screen: 'not in Figma', summary: 'Ask the model for a code task; it is verified by the server and waits for review', body: S.generateChallengeBodySchema, response: S.generatedChallengeSchema, stubStatus: 201, stub: () => ({ id: 'g1', skillId: 'S02', difficulty: 2, status: 'pending-review', title: 'Sample', prompt: 'Sample', entry: 'sample', starterCode: '', tests: [], solution: '', checks: [], challengeId: null, note: null, createdAt: '2026-01-01T00:00:00.000Z' }) }),
  wired({ method: 'get', path: '/admin/challenges/generated', access: A, screen: 'not in Figma', summary: 'Generated code tasks with their verification results', response: S.generatedChallengesSchema, stub: () => ({ items: [] }) }),
  wired({ method: 'post', path: '/admin/challenges/generated/:id/approve', access: A, screen: 'not in Figma', summary: 'Approve a verified task into the challenge bank', params: S.idParamsSchema, response: S.generatedChallengeSchema, stub: () => ({ id: 'g1', skillId: 'S02', difficulty: 2, status: 'approved', title: 'Sample', prompt: 'Sample', entry: 'sample', starterCode: '', tests: [], solution: '', checks: [], challengeId: 'G-S02-1', note: null, createdAt: '2026-01-01T00:00:00.000Z' }) }),
  wired({ method: 'post', path: '/admin/challenges/generated/:id/reject', access: A, screen: 'not in Figma', summary: 'Reject a generated task with a note', params: S.idParamsSchema, body: S.rejectChallengeBodySchema, response: S.generatedChallengeSchema, stub: () => ({ id: 'g1', skillId: 'S02', difficulty: 2, status: 'rejected', title: 'Sample', prompt: 'Sample', entry: 'sample', starterCode: '', tests: [], solution: '', checks: [], challengeId: null, note: 'x', createdAt: '2026-01-01T00:00:00.000Z' }) }),
  wired({ method: 'get', path: '/admin/reviews/:id', access: A, screen: 'not in Figma', summary: 'Evidence behind a review: the answer, rubric result and integrity context', params: S.idParamsSchema, response: S.reviewDetailSchema, stub: () => ({ id: 'r1', pseudonym: 'Candidate 4821', skillId: 'S02', skillName: 'JavaScript', currentLevel: 2, reason: 'x', status: 'open', decision: null, resolution: null, newLevel: null, createdAt: '2026-01-01T00:00:00.000Z', attempt: null }) }),
  wired({ method: 'post', path: '/admin/reviews/:id/recheck', access: A, screen: 'not in Figma', summary: 'Score the reviewed answer again with the model; changes nothing', params: S.idParamsSchema, response: S.reviewRecheckSchema, stub: () => ({ available: false, message: 'x', score: null, level: null, scoredBy: null, ticks: [], differs: false }) }),
  wired({ method: 'get', path: '/reviews/me', access: L, screen: 'M3', summary: 'My review requests and their outcome', response: S.myReviewsSchema, stub: () => ({ items: [] }) }),
  wired({ method: 'patch', path: '/admin/reviews/:id', access: A, screen: 'not in Figma', summary: 'Resolve a review request', params: S.idParamsSchema, body: S.resolveReviewBodySchema, response: S.adminReviewsSchema, stub: () => ({ items: [] }) }),
  wired({ method: 'get', path: '/admin/audit-log', access: A, screen: 'W7', summary: 'Paged audit entries', query: S.pageQuerySchema, response: S.auditLogSchema, stub: () => F.auditLog }),
  ...HIRING_ROUTES
];
