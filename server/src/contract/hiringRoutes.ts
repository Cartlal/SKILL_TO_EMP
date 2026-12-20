import * as S from 'shared';
import type { RouteSpec } from './routes.js';

const R: RouteSpec['access'] = ['recruiter'];
const L: RouteSpec['access'] = ['learner'];
const spec = (s: Omit<RouteSpec, 'status' | 'phase'>): RouteSpec => ({ ...s, status: 'live', phase: 'done' });

/**
 * The recruiter hiring workspace. Every route is scoped to the signed-in user's company; team
 * roles (admin, manager, recruiter, interviewer) are enforced in the service, not only here.
 */
export const HIRING_ROUTES: RouteSpec[] = [
  spec({ method: 'get', path: '/recruiter/me', access: R, screen: 'Recruiter', summary: 'Team role and permissions of the signed-in recruiter' }),
  spec({ method: 'get', path: '/notifications', access: 'any', screen: 'All', summary: 'Notifications with unread count; writes due reminders first', query: S.notificationsQuerySchema }),
  spec({ method: 'post', path: '/notifications/read', access: 'any', screen: 'All', summary: 'Mark some or all notifications read', body: S.markReadBodySchema }),

  spec({ method: 'get', path: '/recruiter/overview', access: R, screen: 'Overview', summary: 'KPIs with previous-period comparison, timeline, pipeline, sources', query: S.rangeQuerySchema }),
  spec({ method: 'get', path: '/recruiter/activity', access: R, screen: 'Overview', summary: 'Recent activity from stored records' }),
  spec({ method: 'get', path: '/recruiter/analytics', access: R, screen: 'Analytics', summary: 'Rates, top jobs and six-month trend', query: S.rangeQuerySchema }),
  spec({ method: 'get', path: '/recruiter/export/:kind', access: R, screen: 'Analytics', summary: 'CSV export (applications, jobs, interviews, summary); audited', params: S.exportParamsSchema, query: S.rangeQuerySchema, produces: 'csv' }),

  spec({ method: 'get', path: '/recruiter/my-jobs', access: R, screen: 'Jobs', summary: 'Jobs with per-job pipeline metrics', query: S.myJobsQuerySchema }),
  spec({ method: 'post', path: '/recruiter/jobs/:id/duplicate', access: R, screen: 'Jobs', summary: 'Copy a job as a draft', params: S.idParam }),
  spec({ method: 'delete', path: '/recruiter/jobs/:id', access: R, screen: 'Jobs', summary: 'Delete a job that has no applications', params: S.idParam }),

  spec({ method: 'get', path: '/recruiter/applications', access: R, screen: 'Applications', summary: 'Applications with filters, sorting and paging; contact only after consent', query: S.applicationsQuerySchema }),
  spec({ method: 'post', path: '/recruiter/applications/bulk', access: R, screen: 'Applications', summary: 'Bulk review, shortlist, reject or save to the talent pool', body: S.bulkBodySchema }),
  spec({ method: 'get', path: '/recruiter/applications/:id', access: R, screen: 'Applications', summary: 'One application with explanation, history, notes, interviews, offer, messages', params: S.idParam }),
  spec({ method: 'patch', path: '/recruiter/applications/:id/stage', access: R, screen: 'Pipeline', summary: 'Move to a stage; validated, audited, reject and offer need confirmation', params: S.idParam, body: S.moveApplicationBodySchema }),
  spec({ method: 'post', path: '/recruiter/applications/:id/notes', access: R, screen: 'Applications', summary: 'Add an internal note', params: S.idParam, body: S.noteBodySchema }),
  spec({ method: 'post', path: '/recruiter/applications/:id/rating', access: R, screen: 'Applications', summary: 'Rate a candidate 1 to 5', params: S.idParam, body: S.ratingBodySchema }),

  spec({ method: 'get', path: '/recruiter/interviews', access: R, screen: 'Interviews', summary: 'Interviews, optionally for one month', query: S.interviewsQuerySchema }),
  spec({ method: 'post', path: '/recruiter/interviews', access: R, screen: 'Interviews', summary: 'Schedule an interview for a consenting candidate', body: S.interviewBodySchema }),
  spec({ method: 'patch', path: '/recruiter/interviews/:id', access: R, screen: 'Interviews', summary: 'Reschedule, edit or cancel', params: S.idParam, body: S.interviewPatchSchema }),
  spec({ method: 'post', path: '/recruiter/interviews/:id/feedback', access: R, screen: 'Interviews', summary: 'Record feedback; completes the interview', params: S.idParam, body: S.interviewFeedbackBodySchema }),
  spec({ method: 'get', path: '/interviews/me', access: L, screen: 'Applications', summary: 'The learner\'s own interviews' }),

  spec({ method: 'get', path: '/recruiter/message-templates', access: R, screen: 'Messages', summary: 'Eight templates with job and company filled in', query: S.messageTemplatesQuerySchema }),
  spec({ method: 'post', path: '/recruiter/messages', access: R, screen: 'Messages', summary: 'Send an in-app message; logged as delivered only after it is stored', body: S.sendMessageBodySchema }),
  spec({ method: 'get', path: '/recruiter/messages', access: R, screen: 'Messages', summary: 'Communication log', query: S.messagesQuerySchema }),

  spec({ method: 'get', path: '/recruiter/talent', access: R, screen: 'Talent pool', summary: 'Saved candidates', query: S.talentQuerySchema }),
  spec({ method: 'post', path: '/recruiter/talent', access: R, screen: 'Talent pool', summary: 'Save a candidate; duplicates are reported, not repeated', body: S.talentBodySchema }),
  spec({ method: 'patch', path: '/recruiter/talent/:id', access: R, screen: 'Talent pool', summary: 'Edit tags and note', params: S.idParam, body: S.talentPatchSchema }),
  spec({ method: 'delete', path: '/recruiter/talent/:id', access: R, screen: 'Talent pool', summary: 'Remove from the pool', params: S.idParam }),
  spec({ method: 'get', path: '/recruiter/talent/:id/matches', access: R, screen: 'Talent pool', summary: 'Open jobs ranked for a saved candidate', params: S.idParam }),

  spec({ method: 'get', path: '/recruiter/offers', access: R, screen: 'Offers', summary: 'Offers with status', }),
  spec({ method: 'post', path: '/recruiter/offers', access: R, screen: 'Offers', summary: 'Draft an offer after the interview', body: S.offerBodySchema }),
  spec({ method: 'post', path: '/recruiter/offers/:id/action', access: R, screen: 'Offers', summary: 'Send or withdraw; needs confirm true', params: S.idParam, body: S.offerActionBodySchema }),
  spec({ method: 'get', path: '/offers/me', access: L, screen: 'Applications', summary: 'The learner\'s own offers' }),
  spec({ method: 'post', path: '/offers/:id/respond', access: L, screen: 'Applications', summary: 'Accept or decline an offer', params: S.idParam, body: S.offerRespondBodySchema }),

  spec({ method: 'post', path: '/recruiter/ai/resume', access: R, screen: 'AI assistant', summary: 'Score an uploaded resume against a job; recommendation only', body: S.resumeAnalyzeBodySchema }),
  spec({ method: 'get', path: '/recruiter/ai/resumes', access: R, screen: 'AI assistant', summary: 'Past resume analyses' }),
  spec({ method: 'post', path: '/recruiter/ai/compare', access: R, screen: 'AI assistant', summary: 'Compare 2 to 4 candidates against a job', body: S.compareBodySchema }),
  spec({ method: 'post', path: '/recruiter/ai/interview-questions', access: R, screen: 'AI assistant', summary: 'Generate interview questions; optionally save', body: S.interviewQuestionsBodySchema }),
  spec({ method: 'get', path: '/recruiter/ai/question-sets', access: R, screen: 'AI assistant', summary: 'Saved question sets' }),
  spec({ method: 'get', path: '/recruiter/ai/question-sets/:id', access: R, screen: 'AI assistant', summary: 'One saved question set', params: S.idParam }),

  spec({ method: 'get', path: '/recruiter/company', access: R, screen: 'Company', summary: 'Company profile, verification state and notification choices' }),
  spec({ method: 'patch', path: '/recruiter/company', access: R, screen: 'Company', summary: 'Edit the company profile', body: S.companyBodySchema }),
  spec({ method: 'patch', path: '/recruiter/prefs', access: R, screen: 'Settings', summary: 'Notification choices', body: S.prefsBodySchema }),
  spec({ method: 'get', path: '/recruiter/team', access: R, screen: 'Settings', summary: 'Team members and roles' }),
  spec({ method: 'post', path: '/recruiter/team', access: R, screen: 'Settings', summary: 'Add an existing recruiter account to the team', body: S.teamAddBodySchema }),
  spec({ method: 'patch', path: '/recruiter/team/:id', access: R, screen: 'Settings', summary: 'Change a member\'s role', params: S.idParam, body: S.teamPatchBodySchema }),
  spec({ method: 'delete', path: '/recruiter/team/:id', access: R, screen: 'Settings', summary: 'Remove a member', params: S.idParam }),
  spec({ method: 'post', path: '/account/password', access: 'any', screen: 'Settings', summary: 'Change own password', body: S.passwordBodySchema })
];
