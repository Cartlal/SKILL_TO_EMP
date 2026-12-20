import type { Stage } from 'shared';

/** Board order. Rejected is a side exit, not a step. */
export const ORDER: Stage[] = ['applied', 'review', 'shortlisted', 'invited', 'interviewing', 'interview_done', 'selected', 'offered', 'hired'];

/** Stages that reveal a name and email, so the candidate must have agreed to share them. */
const NEEDS_CONSENT = new Set<Stage>(['interviewing', 'interview_done', 'selected', 'offered', 'hired']);

export interface CandidacyState {
  stage: Stage;
  consent: 'none' | 'pending' | 'accepted' | 'declined';
}

export interface Verdict {
  ok: boolean;
  code?: string;
  message?: string;
  needsConfirm?: 'reject' | 'offer';
}

/**
 * Whether a candidacy may move to `to`. Forward and one step back are allowed, a rejected candidate can be
 * reopened at review or shortlisted, a hired candidate is final, and a candidate who declined stays out.
 * Later stages need the candidate's consent. Rejecting and sending an offer ask for confirmation.
 */
export function checkTransition(from: CandidacyState, to: Stage, input: { reason?: string; confirm?: boolean }): Verdict {
  if (from.stage === to) return { ok: false, code: 'NO_CHANGE', message: 'The candidate is already at this stage' };
  if (from.stage === 'hired') return { ok: false, code: 'FINAL', message: 'A hired candidate cannot be moved' };
  if (from.consent === 'declined') return { ok: false, code: 'DECLINED', message: 'The candidate declined this job' };
  if (to === 'applied') return { ok: false, code: 'BAD_STAGE', message: 'Applied is set only when a candidate applies' };
  if (to === 'invited') return { ok: false, code: 'USE_INVITE', message: 'Use Invite to ask a candidate to share their details' };
  if (NEEDS_CONSENT.has(to) && from.consent !== 'accepted') {
    return { ok: false, code: 'NO_CONSENT', message: 'The candidate has not agreed to share their details for this job yet' };
  }
  if (to === 'rejected') {
    if (!input.reason || input.reason.trim().length < 3) return { ok: false, code: 'REASON_REQUIRED', message: 'Say why you are rejecting this candidate' };
    if (!input.confirm) return { ok: false, code: 'CONFIRM', message: 'Confirm the rejection', needsConfirm: 'reject' };
    return { ok: true };
  }
  if (from.stage === 'rejected') {
    return to === 'review' || to === 'shortlisted' ? { ok: true } : { ok: false, code: 'REOPEN', message: 'A rejected candidate can only be reopened at review or shortlisted' };
  }
  const a = ORDER.indexOf(from.stage);
  const b = ORDER.indexOf(to);
  if (b < a - 1) return { ok: false, code: 'TOO_FAR_BACK', message: 'A candidate can go back one step at a time' };
  if (to === 'offered' && !input.confirm) return { ok: false, code: 'CONFIRM', message: 'Confirm that an offer is being sent', needsConfirm: 'offer' };
  if (to === 'hired' && from.stage !== 'offered') return { ok: false, code: 'NEEDS_OFFER', message: 'A candidate is hired after an offer' };
  return { ok: true };
}

/** Stages in which a candidacy counts as still being worked on. */
export const ACTIVE = new Set<Stage>(['applied', 'review', 'shortlisted', 'invited', 'interviewing', 'interview_done', 'selected', 'offered']);
