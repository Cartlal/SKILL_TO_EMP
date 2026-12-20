import { Types } from 'mongoose';
import { HttpError, notFound } from '../../lib/http.js';
import type { AuditLog, Candidacy, Job, RecruiterProfile } from '../../models/Platform.js';
import type { User } from '../../models/User.js';

export interface VerificationDeps {
  profiles: typeof RecruiterProfile;
  users: typeof User;
  jobs: typeof Job;
  candidacies: typeof Candidacy;
  audit: typeof AuditLog;
}

type Status = 'none' | 'pending' | 'approved' | 'rejected';

/**
 * Company verification for recruiters. Invites reveal a learner's name and email once accepted,
 * so only recruiters an admin has approved may send them.
 */
export function createVerificationService(deps: VerificationDeps) {
  async function mine(userId: string) {
    const p = await deps.profiles.findOne({ userId }).lean();
    return {
      status: (p?.status ?? 'none') as Status, company: p?.company ?? '', website: p?.website ?? '', about: p?.about ?? '',
      decisionNote: p?.decisionNote ?? '', submittedAt: p?.submittedAt ? p.submittedAt.toISOString() : null
    };
  }

  /** A pending or approved application cannot be replaced; a rejected one can be corrected and resent. */
  async function apply(userId: string, body: { company: string; website?: string; about: string }) {
    const cur = await deps.profiles.findOne({ userId }).lean();
    if (cur && cur.status !== 'rejected') throw new HttpError(409, 'ALREADY_APPLIED', cur.status === 'approved' ? 'Your company is already verified' : 'Your application is waiting for review');
    await deps.profiles.updateOne(
      { userId },
      { $set: { company: body.company, website: body.website ?? '', about: body.about, status: 'pending', decisionNote: '', submittedAt: new Date(), decidedAt: null } },
      { upsert: true }
    );
    return mine(userId);
  }

  /** Verified recruiters only: the check the job service runs before sending an invite. */
  async function isApproved(userId: string): Promise<boolean> {
    return Boolean(await deps.profiles.exists({ userId, status: 'approved' }));
  }

  /** The company name a learner sees on an invite. */
  async function companyOf(userId: string): Promise<string | null> {
    const p = await deps.profiles.findOne({ userId, status: 'approved' }, { company: 1 }).lean();
    return p?.company ?? null;
  }

  async function list(status: 'pending' | 'approved' | 'rejected' | 'all') {
    const all = await deps.profiles.find({}).sort({ submittedAt: -1 }).lean();
    const counts: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
    for (const p of all) counts[p.status] = (counts[p.status] ?? 0) + 1;
    const rows = status === 'all' ? all : all.filter((p) => p.status === status);
    const ids = rows.map((r) => r.userId);
    const [users, jobs, invites] = await Promise.all([
      deps.users.find({ _id: { $in: ids } }, { email: 1, displayName: 1 }).lean(),
      deps.jobs.aggregate<{ _id: unknown; n: number }>([{ $match: { recruiterUserId: { $in: ids } } }, { $group: { _id: '$recruiterUserId', n: { $sum: 1 } } }]),
      deps.candidacies.aggregate<{ _id: unknown; n: number }>([{ $match: { recruiterUserId: { $in: ids }, consent: { $ne: 'none' } } }, { $group: { _id: '$recruiterUserId', n: { $sum: 1 } } }])
    ]);
    const u = new Map(users.map((x) => [String(x._id), x]));
    const jn = new Map(jobs.map((x) => [String(x._id), x.n]));
    const inv = new Map(invites.map((x) => [String(x._id), x.n]));
    return {
      counts,
      items: rows.map((p) => ({
        id: String(p._id), displayName: u.get(String(p.userId))?.displayName ?? '', email: u.get(String(p.userId))?.email ?? '',
        company: p.company, website: p.website ?? '', about: p.about ?? '', status: p.status as Status, decisionNote: p.decisionNote ?? '',
        submittedAt: p.submittedAt ? p.submittedAt.toISOString() : null, decidedAt: p.decidedAt ? p.decidedAt.toISOString() : null,
        jobs: jn.get(String(p.userId)) ?? 0, invitesSent: inv.get(String(p.userId)) ?? 0
      }))
    };
  }

  async function decide(id: string, actor: { userId: string; label: string }, approve: boolean, note: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound('Application not found');
    const p = await deps.profiles.findById(id);
    if (!p) throw notFound('Application not found');
    p.set({ status: approve ? 'approved' : 'rejected', decisionNote: note, decidedBy: actor.label, decidedAt: new Date() });
    await p.save();
    await deps.audit.create({ actorUserId: actor.userId, actor: actor.label, action: 'verify-recruiter', target: `${p.company}: ${approve ? 'approved' : 'rejected'}` });
    return (await list('all')).items.find((i) => i.id === id)!;
  }

  return { mine, apply, isApproved, companyOf, list, decide };
}

export type VerificationService = ReturnType<typeof createVerificationService>;
