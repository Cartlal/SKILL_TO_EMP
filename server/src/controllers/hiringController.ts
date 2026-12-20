import type { Request, RequestHandler } from 'express';
import { asyncHandler, ok } from '../lib/http.js';
import type { Services } from '../services/index.js';
import { ownLearnerId } from './learnerController.js';

const p = (req: Request, key: string) => String(req.params[key]);
// Validation has already run on these, so the casts only tell TypeScript what the schema guarantees.
const body = <T>(req: Request) => req.body as T;
const query = <T>(req: Request) => req.query as unknown as T;

/** Recruiter workspace handlers: one service call each, scoped to the signed-in user's company. */
export function createHiringController(s: Services) {
  const sub = (req: Request) => req.session?.sub ?? '';
  const scope = (req: Request) => s.hiring.scope(sub(req));
  const learner = (req: Request) => ownLearnerId(req, s.auth);
  const route = (fn: (req: Request, sc: Awaited<ReturnType<typeof scope>>) => Promise<unknown>, status = 200): RequestHandler =>
    asyncHandler(async (req, res) => ok(res, await fn(req, await scope(req)), status));

  const handlers: Record<string, RequestHandler> = {
    'get /recruiter/me': route((req, sc) => s.reports.me(sc)),

    // notifications: every role
    'get /notifications': asyncHandler(async (req, res) => {
      const user = await s.auth.me(sub(req));
      ok(res, await s.hiring.listNotifications(user.id, user.role, query(req)));
    }),
    'post /notifications/read': asyncHandler(async (req, res) => ok(res, await s.hiring.markRead(sub(req), body(req)))),

    // dashboards
    'get /recruiter/overview': route((req, sc) => s.reports.overview(sc, query(req))),
    'get /recruiter/activity': route((_req, sc) => s.reports.activity(sc)),
    'get /recruiter/analytics': route((req, sc) => { s.hiring.need(sc, 'analytics.view'); return s.reports.analytics(sc, query(req)); }),
    'get /recruiter/export/:kind': asyncHandler(async (req, res) => {
      const out = await s.reports.exportCsv(await scope(req), p(req, 'kind') as 'applications', query(req));
      res.type('text/csv').attachment(out.filename).setHeader('Cache-Control', 'no-store');
      res.send(out.csv);
    }),

    // jobs
    'get /recruiter/my-jobs': route((req, sc) => s.reports.myJobs(sc, query<{ status?: string }>(req).status)),
    'post /recruiter/jobs/:id/duplicate': route(async (req, sc) => {
      const id = await s.reports.duplicateJob(sc, p(req, 'id'));
      return s.jobs.get({ userId: sc.ownerId, label: sc.label }, id);
    }, 201),
    'delete /recruiter/jobs/:id': route((req, sc) => s.reports.deleteJob(sc, p(req, 'id')).then(() => ({ deleted: true }))),

    // applications
    'get /recruiter/applications': route((req, sc) => s.hiring.applications(sc, query(req))),
    'post /recruiter/applications/bulk': route((req, sc) => s.hiring.bulk(sc, body(req))),
    'get /recruiter/applications/:id': route((req, sc) => s.hiring.applicationDetail(sc, p(req, 'id'))),
    'patch /recruiter/applications/:id/stage': route((req, sc) => s.hiring.moveApplication(sc, p(req, 'id'), body(req))),
    'post /recruiter/applications/:id/notes': route((req, sc) => s.hiring.addNote(sc, p(req, 'id'), body<{ text: string }>(req).text), 201),
    'post /recruiter/applications/:id/rating': route((req, sc) => s.hiring.setRating(sc, p(req, 'id'), body<{ rating: number }>(req).rating)),

    // interviews
    'get /recruiter/interviews': route((req, sc) => s.hiring.listInterviews(sc, query(req))),
    'post /recruiter/interviews': route((req, sc) => s.hiring.scheduleInterview(sc, body(req)), 201),
    'patch /recruiter/interviews/:id': route((req, sc) => s.hiring.updateInterview(sc, p(req, 'id'), body(req))),
    'post /recruiter/interviews/:id/feedback': route((req, sc) => s.hiring.interviewFeedback(sc, p(req, 'id'), body(req))),
    'get /interviews/me': asyncHandler(async (req, res) => ok(res, await s.hiring.learnerInterviews(await learner(req)))),

    // messages
    'get /recruiter/message-templates': route((req, sc) => s.hiring.templates(sc, query<{ applicationId?: string }>(req).applicationId)),
    'post /recruiter/messages': route((req, sc) => s.hiring.sendMessage(sc, body(req)), 201),
    'get /recruiter/messages': route((req, sc) => s.hiring.listMessages(sc, query(req))),

    // talent pool
    'get /recruiter/talent': route((req, sc) => s.hiring.listTalent(sc, query(req))),
    'post /recruiter/talent': route((req, sc) => { const b = body<{ pseudonym: string; tags: string[]; note: string }>(req); return s.hiring.saveTalent(sc, b.pseudonym, b.tags ?? [], b.note ?? ''); }, 201),
    'patch /recruiter/talent/:id': route((req, sc) => s.hiring.patchTalent(sc, p(req, 'id'), body(req))),
    'delete /recruiter/talent/:id': route((req, sc) => s.hiring.removeTalent(sc, p(req, 'id'))),
    'get /recruiter/talent/:id/matches': route((req, sc) => s.hiring.talentMatches(sc, p(req, 'id'))),

    // offers
    'get /recruiter/offers': route((_req, sc) => s.hiring.listOffers(sc)),
    'post /recruiter/offers': route((req, sc) => s.hiring.createOffer(sc, body(req)), 201),
    'post /recruiter/offers/:id/action': route((req, sc) => s.hiring.offerAction(sc, p(req, 'id'), body<{ action: 'send' | 'withdraw' }>(req).action)),
    'get /offers/me': asyncHandler(async (req, res) => ok(res, await s.hiring.learnerOffers(await learner(req)))),
    'post /offers/:id/respond': asyncHandler(async (req, res) => ok(res, await s.hiring.respondOffer(await learner(req), p(req, 'id'), body<{ accept: boolean }>(req).accept))),

    // AI-assisted tools
    'post /recruiter/ai/resume': route((req, sc) => s.reports.analyzeUpload(sc, body(req)), 201),
    'get /recruiter/ai/resumes': route((_req, sc) => s.reports.resumeHistory(sc)),
    'post /recruiter/ai/compare': route((req, sc) => s.reports.compare(sc, body(req))),
    'post /recruiter/ai/interview-questions': route((req, sc) => s.reports.questions(sc, body(req))),
    'get /recruiter/ai/question-sets': route((_req, sc) => s.reports.questionSets(sc)),
    'get /recruiter/ai/question-sets/:id': route((req, sc) => s.reports.questionSet(sc, p(req, 'id'))),

    // company, team, settings
    'get /recruiter/company': route((_req, sc) => s.reports.getCompany(sc)),
    'patch /recruiter/company': route((req, sc) => s.reports.patchCompany(sc, body(req))),
    'patch /recruiter/prefs': route((req, sc) => s.reports.patchPrefs(sc, body(req))),
    'get /recruiter/team': route((_req, sc) => s.reports.team(sc)),
    'post /recruiter/team': route((req, sc) => s.reports.teamAdd(sc, body(req)), 201),
    'patch /recruiter/team/:id': route((req, sc) => s.reports.teamPatch(sc, p(req, 'id'), body<{ role: 'admin' }>(req).role)),
    'delete /recruiter/team/:id': route((req, sc) => s.reports.teamRemove(sc, p(req, 'id'))),
    'post /account/password': asyncHandler(async (req, res) => {
      const user = await s.auth.me(sub(req));
      ok(res, await s.reports.changePassword(user.id, `${user.role}: ${user.displayName}`, body(req)));
    })
  };
  return handlers;
}
