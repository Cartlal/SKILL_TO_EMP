import { z } from 'zod';
import { objectIdSchema, pseudonymSchema } from './common.js';
import { STAGES } from './jobs.js';

/**
 * The recruiter's hiring workspace: applications, notes, interviews, messages, the talent pool, offers,
 * reports, team roles and the AI-assisted tools. Candidates stay pseudonyms until they consent; none of
 * these routes returns a name, college, gender or marks before that.
 */

export const idParam = z.object({ id: objectIdSchema });

/** Order of the board. 'invited' sits between shortlisted and interviewing: it is the consent step. */
export const PIPELINE_ORDER = STAGES;
export const STAGE_LABELS: Record<(typeof STAGES)[number], string> = {
  applied: 'Applied', review: 'Under review', shortlisted: 'Shortlisted', invited: 'Invited', interviewing: 'Interview scheduled',
  interview_done: 'Interview completed', selected: 'Selected', offered: 'Offer sent', hired: 'Hired', rejected: 'Rejected'
};

// ----- applications -----
export const applicationsQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  jobId: objectIdSchema.optional(),
  stage: z.enum(STAGES).optional(),
  skill: z.string().trim().max(20).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  minFit: z.coerce.number().int().min(0).max(100).optional(),
  maxFit: z.coerce.number().int().min(0).max(100).optional(),
  sort: z.enum(['recent', 'fit', 'stage']).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

export const moveApplicationBodySchema = z.object({
  stage: z.enum(STAGES),
  reason: z.string().trim().max(300).optional(),
  /** Rejecting and sending an offer both ask the recruiter to confirm. */
  confirm: z.boolean().optional()
});
export const bulkBodySchema = z.object({
  ids: z.array(objectIdSchema).min(1).max(100),
  action: z.enum(['review', 'shortlist', 'reject', 'talent']),
  reason: z.string().trim().max(300).optional(),
  confirm: z.boolean().optional()
});
export const noteBodySchema = z.object({ text: z.string().trim().min(1).max(600) });
export const ratingBodySchema = z.object({ rating: z.number().int().min(1).max(5) });

// ----- interviews -----
export const INTERVIEW_MODES = ['online', 'offline', 'telephone'] as const;
export const interviewBodySchema = z.object({
  applicationId: objectIdSchema,
  scheduledAt: z.string().datetime(),
  durationMin: z.number().int().min(10).max(480).default(45),
  mode: z.enum(INTERVIEW_MODES),
  location: z.string().trim().max(200).default(''),
  interviewers: z.array(z.string().trim().min(1).max(80)).max(8).default([]),
  instructions: z.string().trim().max(600).default('')
});
export const interviewPatchSchema = z.object({
  scheduledAt: z.string().datetime().optional(),
  durationMin: z.number().int().min(10).max(480).optional(),
  mode: z.enum(INTERVIEW_MODES).optional(),
  location: z.string().trim().max(200).optional(),
  interviewers: z.array(z.string().trim().min(1).max(80)).max(8).optional(),
  instructions: z.string().trim().max(600).optional(),
  status: z.enum(['cancelled']).optional()
});
export const interviewFeedbackBodySchema = z.object({
  rating: z.number().int().min(1).max(5),
  recommend: z.enum(['yes', 'maybe', 'no']),
  notes: z.string().trim().max(1000).default('')
});
export const calendarQuerySchema = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() });

// ----- messages -----
export const MESSAGE_TEMPLATES = ['received', 'shortlisted', 'interview', 'reminder', 'rescheduled', 'selected', 'rejected', 'offer'] as const;
export const sendMessageBodySchema = z.object({
  applicationId: objectIdSchema,
  template: z.enum(MESSAGE_TEMPLATES).optional(),
  subject: z.string().trim().min(3).max(140),
  body: z.string().trim().min(5).max(2000)
});
export const messagesQuerySchema = z.object({ applicationId: objectIdSchema.optional(), page: z.coerce.number().int().min(1).default(1) });

// ----- talent pool -----
export const talentBodySchema = z.object({
  pseudonym: pseudonymSchema,
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  note: z.string().trim().max(600).default('')
});
export const talentPatchSchema = z.object({ tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(), note: z.string().trim().max(600).optional() });
export const talentQuerySchema = z.object({ q: z.string().trim().max(60).optional(), tag: z.string().trim().max(30).optional(), skill: z.string().trim().max(20).optional() });

// ----- offers -----
export const OFFER_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired', 'withdrawn'] as const;
export const offerBodySchema = z.object({
  applicationId: objectIdSchema,
  designation: z.string().trim().min(2).max(100),
  salary: z.number().min(0).max(1e9),
  currency: z.string().trim().length(3).default('INR'),
  period: z.enum(['year', 'month']).default('year'),
  joiningDate: z.string().date(),
  validUntil: z.string().date().optional(),
  conditions: z.string().trim().max(1000).default('')
});
export const offerActionBodySchema = z.object({ action: z.enum(['send', 'withdraw']), confirm: z.literal(true) });
export const offerRespondBodySchema = z.object({ accept: z.boolean() });

// ----- analytics -----
export const rangeQuerySchema = z.object({
  range: z.enum(['7d', '30d', '90d', '180d', 'custom']).default('30d'),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  jobId: objectIdSchema.optional()
});
export const exportParamsSchema = z.object({ kind: z.enum(['applications', 'jobs', 'interviews', 'summary']) });

// ----- AI-assisted tools -----
export const interviewQuestionsBodySchema = z.object({
  role: z.string().trim().min(2).max(80),
  level: z.enum(['fresher', 'junior', 'mid', 'senior']),
  type: z.enum(['technical', 'hr', 'behavioural', 'situational', 'problem-solving']),
  skills: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  count: z.number().int().min(3).max(15).default(6),
  save: z.boolean().default(false)
});
export const compareBodySchema = z.object({ jobId: objectIdSchema, pseudonyms: z.array(pseudonymSchema).min(2).max(4) });

// ----- team and settings -----
export const TEAM_ROLES = ['admin', 'manager', 'recruiter', 'interviewer'] as const;
export const teamAddBodySchema = z.object({ email: z.string().trim().toLowerCase().email().max(120), role: z.enum(TEAM_ROLES) });
export const teamPatchBodySchema = z.object({ role: z.enum(TEAM_ROLES) });
export const companyBodySchema = z.object({
  company: z.string().trim().min(2).max(120).optional(),
  website: z.string().trim().max(200).optional(),
  about: z.string().trim().max(1000).optional(),
  industry: z.string().trim().max(80).optional(),
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(200).optional(),
  city: z.string().trim().max(60).optional(),
  state: z.string().trim().max(60).optional(),
  country: z.string().trim().max(60).optional(),
  size: z.enum(['1-10', '11-50', '51-200', '201-1000', '1000+']).optional(),
  established: z.number().int().min(1800).max(2100).optional(),
  logoUrl: z.string().trim().url().max(300).optional().or(z.literal(''))
});
export const prefsBodySchema = z.object({
  notifyApplications: z.boolean().optional(),
  notifyInterviews: z.boolean().optional(),
  notifyOffers: z.boolean().optional(),
  notifyJobs: z.boolean().optional(),
  digest: z.enum(['off', 'daily', 'weekly']).optional()
});
export const passwordBodySchema = z.object({ current: z.string().min(1).max(200), next: z.string().min(10).max(200) });
export const notificationsQuerySchema = z.object({ unread: z.enum(['true', 'false']).optional(), page: z.coerce.number().int().min(1).default(1) });

export const RESUME_UPLOAD_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg'] as const;
export const resumeAnalyzeBodySchema = z.object({
  jobId: objectIdSchema,
  mimeType: z.enum(RESUME_UPLOAD_TYPES),
  dataBase64: z.string().min(100).max(Math.ceil((4 * 1024 * 1024 * 4) / 3) + 8),
  filename: z.string().trim().max(120).optional()
});
export const markReadBodySchema = z.object({ ids: z.array(objectIdSchema).max(100).optional(), all: z.boolean().optional() }).refine((b) => b.all === true || (b.ids?.length ?? 0) > 0, 'Send ids or all');
export const myJobsQuerySchema = z.object({ status: z.enum(['draft', 'open', 'paused', 'closed']).optional() });
export const messageTemplatesQuerySchema = z.object({ applicationId: objectIdSchema.optional() });
export const interviewsQuerySchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() });
