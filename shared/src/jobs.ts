import { z } from 'zod';
import { credentialStatusSchema } from './jobsCommon.js';
import { isoDateSchema, levelSchema, localizedSchema, pseudonymSchema, roleIdSchema, skillIdSchema } from './common.js';

/**
 * Jobs, ranked matches, the hiring pipeline and consent-based invites. A candidate stays a
 * pseudonym until they accept an invite for that job; only then does the recruiter see a name and email.
 */
export const STAGES = ['applied', 'review', 'shortlisted', 'invited', 'interviewing', 'interview_done', 'selected', 'offered', 'hired', 'rejected'] as const;
export const stageSchema = z.enum(STAGES);
export type Stage = z.infer<typeof stageSchema>;
export const consentSchema = z.enum(['none', 'pending', 'accepted', 'declined']);

export const jobSkillSchema = z.object({
  skillId: skillIdSchema,
  minLevel: levelSchema.refine((n) => n >= 1, 'Pick at least level 1'),
  /** A must-have counts double in the match score and in the "meets" tally. */
  must: z.boolean().default(true)
});

export const jobBodySchema = z.object({
  title: z.string().trim().min(3).max(120),
  roleId: roleIdSchema,
  description: z.string().trim().max(1000).default(''),
  skills: z.array(jobSkillSchema).min(1).max(12),
  workLanguages: z.array(z.string().trim().min(2).max(20)).max(6).default([]),
  openings: z.number().int().min(1).max(500).default(1),
  // Optional details for the fuller posting form; all are plain job facts and never about a person.
  company: z.string().trim().max(120).optional(),
  department: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  employmentType: z.enum(['full-time', 'part-time', 'contract', 'internship']).optional(),
  workMode: z.enum(['remote', 'hybrid', 'on-site']).optional(),
  location: z.string().trim().max(120).optional(),
  qualification: z.string().trim().max(120).optional(),
  preferredSkillsText: z.string().trim().max(300).optional(),
  experienceMin: z.number().min(0).max(40).optional(),
  experienceMax: z.number().min(0).max(40).optional(),
  salaryMin: z.number().min(0).max(1e9).optional(),
  salaryMax: z.number().min(0).max(1e9).optional(),
  deadline: z.string().date().optional(),
  requiredDocuments: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
  additional: z.string().trim().max(600).optional(),
  /** New jobs are open unless the recruiter saves a draft. */
  status: z.enum(['draft', 'open']).optional()
}).refine((b) => b.experienceMin === undefined || b.experienceMax === undefined || b.experienceMin <= b.experienceMax, { message: 'Minimum experience is above the maximum' })
  .refine((b) => b.salaryMin === undefined || b.salaryMax === undefined || b.salaryMin <= b.salaryMax, { message: 'Minimum salary is above the maximum' });
export const JOB_STATUSES = ['draft', 'open', 'paused', 'closed'] as const;
export const jobPatchSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  roleId: roleIdSchema.optional(),
  description: z.string().trim().max(1000).optional(),
  skills: z.array(jobSkillSchema).min(1).max(12).optional(),
  workLanguages: z.array(z.string().trim().min(2).max(20)).max(6).optional(),
  openings: z.number().int().min(1).max(500).optional(),
  company: z.string().trim().max(120).optional(),
  department: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  employmentType: z.enum(['full-time', 'part-time', 'contract', 'internship']).optional(),
  workMode: z.enum(['remote', 'hybrid', 'on-site']).optional(),
  location: z.string().trim().max(120).optional(),
  qualification: z.string().trim().max(120).optional(),
  preferredSkillsText: z.string().trim().max(300).optional(),
  experienceMin: z.number().min(0).max(40).optional(),
  experienceMax: z.number().min(0).max(40).optional(),
  salaryMin: z.number().min(0).max(1e9).optional(),
  salaryMax: z.number().min(0).max(1e9).optional(),
  deadline: z.string().date().optional(),
  requiredDocuments: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
  additional: z.string().trim().max(600).optional(),
  status: z.enum(JOB_STATUSES).optional()
});

export const jobParamsSchema = z.object({ id: z.string().min(1).max(64) });
export const jobCandidateParamsSchema = z.object({ id: z.string().min(1).max(64), pseudonym: pseudonymSchema });

export const jobViewSchema = z.object({
  id: z.string(),
  title: z.string(),
  roleId: z.string(),
  description: z.string(),
  skills: z.array(jobSkillSchema.extend({ name: localizedSchema.nullable() })),
  workLanguages: z.array(z.string()),
  openings: z.number().int(),
  status: z.enum(JOB_STATUSES),
  createdAt: isoDateSchema,
  details: z.record(z.string(), z.unknown()).optional(),
  counts: z.record(z.string(), z.number().int())
});
export const jobListSchema = z.object({ items: z.array(jobViewSchema) });

export const matchesQuerySchema = z.object({
  verifiedOnly: z.enum(['true', 'false']).default('true'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20)
});

export const matchCardSchema = z.object({
  rank: z.number().int(),
  pseudonym: pseudonymSchema,
  fit: z.number().int().min(0).max(100),
  credentialStatus: credentialStatusSchema,
  /** How many must-have skills they meet, out of how many the job lists. */
  meetsMust: z.number().int(),
  mustTotal: z.number().int(),
  meetsAll: z.number().int(),
  total: z.number().int(),
  chips: z.array(z.object({ skillId: skillIdSchema, name: localizedSchema, level: levelSchema, needed: levelSchema })),
  /** Where this candidate already is in this job's pipeline, or null. */
  stage: stageSchema.nullable()
});
export const matchesSchema = z.object({ total: z.number().int(), page: z.number().int(), pageSize: z.number().int(), cards: z.array(matchCardSchema) });

export const gapViewSchema = z.object({
  pseudonym: pseudonymSchema,
  fit: z.number().int(),
  meetsMust: z.number().int(),
  mustTotal: z.number().int(),
  rows: z.array(z.object({
    skillId: skillIdSchema, name: localizedSchema, must: z.boolean(), required: levelSchema, level: levelSchema,
    state: z.enum(['met', 'above', 'gap']), source: z.string().nullable(),
    /** The week of the candidate's own roadmap that covers this skill, when it is a gap and planned. */
    plannedWeek: z.number().int().nullable()
  })),
  /** Weeks until the last missing skill is planned, at the candidate's own pace. Null when nothing is missing or a gap is not planned. */
  readyInWeeks: z.number().int().nullable(),
  note: z.string()
});

// Pipeline
export const pipelineItemSchema = z.object({
  pseudonym: pseudonymSchema,
  stage: stageSchema,
  consent: consentSchema,
  /** 'applied' when the candidate applied themselves. */
  source: z.enum(['applied', 'recruiter']).default('recruiter'),
  fit: z.number().int(),
  message: z.string(),
  note: z.string(),
  reason: z.string(),
  updatedAt: isoDateSchema,
  /** Present only after the candidate accepted this job's invite. */
  contact: z.object({ name: z.string(), email: z.string() }).nullable(),
  history: z.array(z.object({ stage: stageSchema, at: isoDateSchema }))
});
export const pipelineSchema = z.object({ job: jobViewSchema, items: z.array(pipelineItemSchema) });

export const addToPipelineBodySchema = z.object({ pseudonym: pseudonymSchema });
export const inviteBodySchema = z.object({ message: z.string().trim().min(10).max(600) });
export const moveBodySchema = z.object({
  stage: z.enum(['review', 'shortlisted', 'interviewing', 'interview_done', 'selected', 'offered', 'hired', 'rejected']).optional(),
  note: z.string().trim().max(600).optional(),
  reason: z.string().trim().max(300).optional()
}).refine((b) => b.stage !== 'rejected' || (b.reason && b.reason.length >= 3), { message: 'Say why when rejecting' });

// Learner side
export const inviteViewSchema = z.object({
  id: z.string(),
  jobTitle: z.string(),
  from: z.string(),
  roleTitle: z.string(),
  message: z.string(),
  skills: z.array(z.object({ name: localizedSchema, minLevel: levelSchema, must: z.boolean() })),
  openings: z.number().int(),
  status: z.enum(['pending', 'accepted', 'declined']),
  /** What the recruiter gets if the learner accepts. */
  willShare: z.array(z.enum(['name', 'email'])),
  sentAt: isoDateSchema,
  respondedAt: isoDateSchema.nullable()
});
export const invitesSchema = z.object({ items: z.array(inviteViewSchema), pending: z.number().int() });
export const respondInviteBodySchema = z.object({ accept: z.boolean() });

// Learner side: the jobs board, applying, and my applications
export const jobBoardItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string(),
  roleTitle: z.string(),
  description: z.string(),
  skills: z.array(z.object({ skillId: skillIdSchema, name: localizedSchema.nullable(), minLevel: levelSchema, must: z.boolean(), yourLevel: levelSchema, state: z.enum(['met', 'above', 'gap']) })),
  workLanguages: z.array(z.string()),
  openings: z.number().int(),
  /** The learner's fit for this job from proven skill levels only, 0 to 100. */
  fit: z.number().int().min(0).max(100),
  meetsMust: z.number().int(),
  mustTotal: z.number().int(),
  /** Null when the learner has not applied; otherwise this job's stage for them. */
  applied: stageSchema.nullable(),
  postedAt: isoDateSchema
});
export const jobBoardSchema = z.object({ total: z.number().int(), items: z.array(jobBoardItemSchema) });

/** Applying shares the learner's name and email with that recruiter for that job only, so the learner must say so. */
export const applyBodySchema = z.object({
  note: z.string().trim().max(600).default(''),
  shareContact: z.literal(true, { errorMap: () => ({ message: 'Confirm that you agree to share your name and email for this job' }) })
});

export const applicationViewSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  jobTitle: z.string(),
  company: z.string(),
  stage: stageSchema,
  source: z.enum(['applied', 'recruiter']),
  consent: consentSchema,
  /** The recruiter's reason, shown only after a rejection. */
  reason: z.string(),
  jobOpen: z.boolean(),
  appliedAt: isoDateSchema,
  updatedAt: isoDateSchema,
  history: z.array(z.object({ stage: stageSchema, at: isoDateSchema }))
});
export const applicationsSchema = z.object({ items: z.array(applicationViewSchema) });
