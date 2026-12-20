import type { Request, Response } from 'express';
import type { SearchBody } from 'shared';
import { asyncHandler, ok } from '../lib/http.js';
import type { Services } from '../services/index.js';
import { ownLearnerId } from './learnerController.js';

const p = (req: Request, key: string) => String(req.params[key]);

/** The signed-in staff user as an audit actor: id plus role and display name, never a learner's name. */
async function actorOf(req: Request, services: Services) {
  const user = await services.auth.me(req.session?.sub ?? '');
  return { userId: user.id, label: `${user.role}: ${user.displayName}` };
}

function sendFile(res: Response, type: string, body: string | Buffer, filename?: string) {
  res.type(type);
  if (filename) res.attachment(filename);
  res.setHeader('Cache-Control', 'no-store');
  res.send(body);
}

/** Handlers for B5 to B9. Each one reads the request, calls one service function and writes the envelope. */
export function createPlatformController(s: Services) {
  const learner = (req: Request) => ownLearnerId(req, s.auth);
  /** The company owner as the data owner, so team members see the same jobs; writes check the member's team role. */
  const staff = async (req: Request, cap?: 'jobs.write' | 'apps.write') => {
    const sc = await s.hiring.scope(req.session?.sub ?? '');
    if (cap) s.hiring.need(sc, cap);
    return { userId: sc.ownerId, label: sc.label };
  };
  return {
    // B5 home and roadmap
    dashboard: asyncHandler(async (req, res) => ok(res, await s.home.dashboard(await learner(req)))),
    skills: asyncHandler(async (req, res) => ok(res, await s.home.skills(await learner(req)))),
    roadmap: asyncHandler(async (req, res) => ok(res, await s.home.roadmap(await learner(req)))),
    rebuild: asyncHandler(async (req, res) => ok(res, await s.home.rebuild(await learner(req)))),
    milestone: asyncHandler(async (req, res) => ok(res, await s.home.startMilestone(await learner(req), Number(req.params.n)), 201)),

    // Follow-up questions about the learner's own code
    spotPending: asyncHandler(async (req, res) => ok(res, await s.spotChecks.pending(await learner(req)))),
    spotGet: asyncHandler(async (req, res) => ok(res, await s.spotChecks.get(await learner(req), p(req, 'id')))),
    spotAnswer: asyncHandler(async (req, res) => ok(res, await s.spotChecks.answer(await learner(req), p(req, 'id'), (req.body as { explanation: { text: string; lang: string; inputMode: string } }).explanation))),

    // Learning library and pressure checks
    learnCategories: asyncHandler(async (req, res) => ok(res, await s.learning.categories(await learner(req)))),
    learnTopics: asyncHandler(async (req, res) => ok(res, await s.learning.topics(await learner(req), req.query as { category?: string; q?: string }))),
    learnTopic: asyncHandler(async (req, res) => ok(res, await s.learning.topic(await learner(req), p(req, 'slug')))),
    learnOpen: asyncHandler(async (req, res) => ok(res, await s.learning.open(await learner(req), p(req, 'slug')))),
    learnStart: asyncHandler(async (req, res) => ok(res, await s.learning.startCheck(await learner(req), p(req, 'slug')), 201)),
    learnCheck: asyncHandler(async (req, res) => ok(res, await s.learning.get(await learner(req), p(req, 'id')))),
    learnAnswer: asyncHandler(async (req, res) => ok(res, await s.learning.answer(await learner(req), p(req, 'id'), req.body as { stage: 1 | 2; text: string }))),
    learnRecommended: asyncHandler(async (req, res) => ok(res, await s.recommend.recommended(await learner(req), Number((req.query as { limit?: number }).limit) || 20))),

    // Recruiter verification, credential manager, question review
    verifyMine: asyncHandler(async (req, res) => ok(res, await s.verification.mine((await actorOf(req, s)).userId))),
    verifyApply: asyncHandler(async (req, res) => ok(res, await s.verification.apply((await actorOf(req, s)).userId, req.body), 201)),
    recruitersList: asyncHandler(async (req, res) => ok(res, await s.verification.list((req.query as { status?: 'pending' | 'approved' | 'rejected' | 'all' }).status ?? 'pending'))),
    recruiterDecide: asyncHandler(async (req, res) => ok(res, await s.verification.decide(p(req, 'id'), await actorOf(req, s), (req.body as { approve: boolean }).approve, String((req.body as { note?: string }).note ?? '')))),
    credList: asyncHandler(async (req, res) => {
      const q = req.query as unknown as { q?: string; status: 'active' | 'revoked' | 'all'; page: number; pageSize: number };
      ok(res, await s.credentials.adminList({ q: q.q, status: q.status ?? 'all', page: Number(q.page) || 1, pageSize: Number(q.pageSize) || 25 }));
    }),
    credReinstate: asyncHandler(async (req, res) => ok(res, await s.credentials.reinstate(p(req, 'id'), String((req.body as { reason: string }).reason), await actorOf(req, s)))),
    vqPending: asyncHandler(async (req, res) => {
      const q = req.query as unknown as { q?: string; page: number; pageSize: number };
      ok(res, await s.videoQuestions.pending({ q: q.q, page: Number(q.page) || 1, pageSize: Number(q.pageSize) || 20 }));
    }),
    vqReview: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.review(req.body, await actorOf(req, s), s.auditWriter))),

    // Jobs, matches, pipeline and invites
    jobList: asyncHandler(async (req, res) => ok(res, await s.jobs.list(await staff(req)))),
    jobCreate: asyncHandler(async (req, res) => ok(res, await s.jobs.create(await staff(req, 'jobs.write'), req.body), 201)),
    jobGet: asyncHandler(async (req, res) => ok(res, await s.jobs.get(await staff(req), p(req, 'id')))),
    jobUpdate: asyncHandler(async (req, res) => ok(res, await s.jobs.update(await staff(req, 'jobs.write'), p(req, 'id'), req.body))),
    jobMatches: asyncHandler(async (req, res) => {
      const q = req.query as unknown as { verifiedOnly: string; page: number; pageSize: number };
      ok(res, await s.jobs.matches(await staff(req), p(req, 'id'), { verifiedOnly: q.verifiedOnly !== 'false', page: Number(q.page) || 1, pageSize: Number(q.pageSize) || 20 }));
    }),
    jobGap: asyncHandler(async (req, res) => ok(res, await s.jobs.gap(await staff(req), p(req, 'id'), p(req, 'pseudonym')))),
    jobPipeline: asyncHandler(async (req, res) => ok(res, await s.jobs.pipeline(await staff(req), p(req, 'id')))),
    jobAdd: asyncHandler(async (req, res) => ok(res, await s.jobs.addToPipeline(await staff(req, 'apps.write'), p(req, 'id'), (req.body as { pseudonym: string }).pseudonym), 201)),
    jobInvite: asyncHandler(async (req, res) => ok(res, await s.jobs.invite(await staff(req, 'apps.write'), p(req, 'id'), p(req, 'pseudonym'), (req.body as { message: string }).message), 201)),
    jobMove: asyncHandler(async (req, res) => ok(res, await s.jobs.move(await staff(req, 'apps.write'), p(req, 'id'), p(req, 'pseudonym'), req.body))),
    jobBoard: asyncHandler(async (req, res) => ok(res, await s.jobs.board(await learner(req)))),
    jobApply: asyncHandler(async (req, res) => ok(res, await s.jobs.apply(await learner(req), p(req, 'id'), String((req.body as { note: string }).note ?? '')), 201)),
    applicationsMine: asyncHandler(async (req, res) => ok(res, await s.jobs.applications(await learner(req)))),
    applicationWithdraw: asyncHandler(async (req, res) => ok(res, await s.jobs.withdraw(await learner(req), p(req, 'id')))),
    invitesMine: asyncHandler(async (req, res) => ok(res, await s.jobs.invitesFor(await learner(req)))),
    inviteRespond: asyncHandler(async (req, res) => ok(res, await s.jobs.respond(await learner(req), p(req, 'id'), (req.body as { accept: boolean }).accept))),
    videoQuestionsFor: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.forTopic(await learner(req), p(req, 'slug')))),
    videoAnswer: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.answer(await learner(req), p(req, 'id'), (req.body as { chosenIndex: number }).chosenIndex))),
    vqTopics: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.topicsList(req.query as { q?: string; category?: string }))),
    vqTopic: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.adminTopic(p(req, 'slug')))),
    vqCreate: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.create(req.body), 201)),
    vqUpdate: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.update(p(req, 'id'), req.body))),
    vqDelete: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.remove(p(req, 'id')))),
    vqGenerate: asyncHandler(async (req, res) => ok(res, { questions: await s.videoQuestions.generate(req.body) }, 201)),
    vqSwitch: asyncHandler(async (req, res) => ok(res, await s.videoQuestions.setSwitch(req.body))),
    learnProgress: asyncHandler(async (req, res) => ok(res, await s.learning.progress(await learner(req)))),

    // Desktop exam app
    registerDevice: asyncHandler(async (req, res) => ok(res, await s.integrity.registerDevice(await learner(req), req.body as { deviceId: string; publicKey: string }), 201)),
    myDevices: asyncHandler(async (req, res) => ok(res, await s.integrity.myDevices(await learner(req)))),

    // B6 credentials
    issue: asyncHandler(async (req, res) => ok(res, await s.credentials.issue(await learner(req)), 201)),
    myCredential: asyncHandler(async (req, res) => ok(res, await s.credentials.mine(await learner(req)))),
    qr: asyncHandler(async (req, res) => sendFile(res, 'png', await s.credentials.qr(await learner(req), p(req, 'id')))),
    pdf: asyncHandler(async (req, res) => sendFile(res, 'pdf', await s.credentials.pdf(await learner(req), p(req, 'id')), `${p(req, 'id')}.pdf`)),
    verify: asyncHandler(async (req, res) => ok(res, await s.credentials.verify(p(req, 'id')))),
    issuer: asyncHandler(async (_req, res) => ok(res, s.credentials.issuer())),
    revoke: asyncHandler(async (req, res) => {
      const a = await actorOf(req, s);
      ok(res, await s.credentials.revoke(p(req, 'id'), String(req.body.reason), a.label));
    }),

    // B7 recruiter and institution
    recruiterRoles: asyncHandler(async (_req, res) => ok(res, await s.recruiter.roles())),
    search: asyncHandler(async (req, res) => ok(res, await s.recruiter.search(req.body as SearchBody))),
    candidate: asyncHandler(async (req, res) => ok(res, await s.recruiter.candidate(p(req, 'pseudonym'), await actorOf(req, s)))),
    shortlist: asyncHandler(async (req, res) => ok(res, await s.recruiter.shortlist(await actorOf(req, s)))),
    shortlistAdd: asyncHandler(async (req, res) => ok(res, await s.recruiter.addToShortlist(await actorOf(req, s), req.body as { roleId: string; pseudonym: string }), 201)),
    shortlistRemove: asyncHandler(async (req, res) => ok(res, await s.recruiter.removeFromShortlist(await actorOf(req, s), p(req, 'pseudonym')))),
    shortlistCsv: asyncHandler(async (req, res) => sendFile(res, 'text/csv', await s.recruiter.shortlistCsv(await actorOf(req, s)), 'shortlist.csv')),
    overview: asyncHandler(async (_req, res) => ok(res, await s.institution.overview())),
    heatmap: asyncHandler(async (_req, res) => ok(res, await s.institution.heatmap())),
    gaps: asyncHandler(async (_req, res) => ok(res, await s.institution.gaps())),
    timeline: asyncHandler(async (_req, res) => ok(res, await s.institution.credentialsTimeline())),
    reportCsv: asyncHandler(async (req, res) => sendFile(res, 'text/csv', await s.institution.reportCsv(await actorOf(req, s)), 'cohort-report.csv')),

    // B8 admin
    fairnessRun: asyncHandler(async (_req, res) => ok(res, await s.admin.runFairness(), 201)),
    fairnessLatest: asyncHandler(async (_req, res) => ok(res, await s.admin.latestFairness())),
    itemStats: asyncHandler(async (_req, res) => ok(res, await s.admin.itemStats())),
    reviews: asyncHandler(async (_req, res) => ok(res, await s.admin.reviews())),
    genChallenge: asyncHandler(async (req, res) => ok(res, await s.codeChallenges.generate(String(req.body.skillId), Number(req.body.difficulty)), 201)),
    genChallenges: asyncHandler(async (_req, res) => ok(res, await s.codeChallenges.list())),
    genApprove: asyncHandler(async (req, res) => ok(res, await s.codeChallenges.approve(p(req, 'id'), (await actorOf(req, s)).label))),
    genReject: asyncHandler(async (req, res) => ok(res, await s.codeChallenges.reject(p(req, 'id'), String(req.body.note), (await actorOf(req, s)).label))),
    reviewDetail: asyncHandler(async (req, res) => ok(res, await s.admin.reviewDetail(p(req, 'id')))),
    reviewRecheck: asyncHandler(async (req, res) => ok(res, await s.admin.recheckReview(p(req, 'id')))),
    myReviews: asyncHandler(async (req, res) => ok(res, await s.admin.myReviews(await learner(req)))),
    resolveReview: asyncHandler(async (req, res) => {
      const a = await actorOf(req, s);
      ok(res, await s.admin.resolveReview(p(req, 'id'), req.body as { resolution: string; decision?: 'confirm' | 'change' | 'reject'; newLevel?: number }, a.label));
    }),
    auditLog: asyncHandler(async (req, res) => ok(res, await s.admin.auditLog(req.query as unknown as { page: number; pageSize: number }))),

    // B9 project
    projectCreate: asyncHandler(async (req, res) => ok(res, await s.projects.create(await learner(req), String(req.body.repoUrl)), 201)),
    projectGet: asyncHandler(async (req, res) => ok(res, await s.projects.get(await learner(req), p(req, 'id')))),
    projectRescan: asyncHandler(async (req, res) => ok(res, await s.projects.rescan(await learner(req), p(req, 'id')))),
    projectAnswer: asyncHandler(async (req, res) => ok(res, await s.projects.answer(await learner(req), p(req, 'id'), req.body as { questionN: number }))),
    liveStart: asyncHandler(async (req, res) => ok(res, await s.projects.startLive(await learner(req), p(req, 'id')))),
    liveSubmit: asyncHandler(async (req, res) => ok(res, await s.projects.submitLive(await learner(req), p(req, 'id'), String(req.body.code), req.body.signals)))
  };
}
