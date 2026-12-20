import { z } from 'zod';

const url = z.string().trim().max(200).refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'Use a full link starting with http or https');

/** One project entry. Shown as a title in lists; the rest opens when the learner clicks it. */
export const profileProjectSchema = z.object({
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(400).default(''),
  link: url.default(''),
  /** Where the entry came from, so the learner can tell typed, scanned and imported projects apart. */
  source: z.enum(['manual', 'resume', 'github']).default('manual'),
  languages: z.array(z.string().trim().max(30)).max(5).default([])
});
export type ProfileProject = z.infer<typeof profileProjectSchema>;

/** The learner's own profile text. Private to the learner: recruiters never see any of it. */
export const profileSchema = z.object({
  headline: z.string().trim().max(120).default(''),
  summary: z.string().trim().max(600).default(''),
  education: z
    .array(z.object({ institution: z.string().trim().max(120), degree: z.string().trim().max(120), year: z.string().trim().max(9).default('') }))
    .max(5)
    .default([]),
  projects: z.array(profileProjectSchema)
    .max(6)
    .default([]),
  links: z.object({ github: url.default(''), linkedin: url.default(''), portfolio: url.default('') }).default({})
});
export type LearnerProfile = z.infer<typeof profileSchema>;

export const RESUME_MIME_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const;
/** Largest resume file accepted, before base64. */
export const RESUME_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Body of POST /profile/resume-scan. Send a file (resume, photo, or a LinkedIn "Save to PDF" export) or pasted
 * text. It is read once and never stored.
 */
export const resumeScanBodySchema = z
  .object({
    mimeType: z.enum(RESUME_MIME_TYPES).optional(),
    dataBase64: z.string().min(100).max(Math.ceil((RESUME_MAX_BYTES * 4) / 3) + 8).optional(),
    text: z.string().trim().min(80).max(20000).optional()
  })
  .refine((b) => (b.text !== undefined) !== (b.dataBase64 !== undefined && b.mimeType !== undefined), 'Send either a file or pasted text');
export type ResumeScanBody = z.infer<typeof resumeScanBodySchema>;

export const readinessCheckSchema = z.object({ id: z.string(), ok: z.boolean() });

/** `data` of POST /profile/resume-scan: suggestions for the learner to review. Nothing is saved by the scan. */
export const resumeScanResultSchema = z.object({
  profile: profileSchema,
  /** Catalogue skill ids found in the resume, offered as "skills you already have". */
  skillIds: z.array(z.string()),
  /** Skills named in the resume that are not in the catalogue, shown so nothing is silently dropped. */
  otherSkills: z.array(z.string()).max(30),
  displayName: z.string().max(80).nullable(),
  readable: z.boolean()
});
export type ResumeScanResult = z.infer<typeof resumeScanResultSchema>;

/**
 * Resume readiness: simple, explainable checks of the kind an applicant tracking system or a recruiter
 * skims for. It is guidance for the learner, not a score any employer uses and not part of any skill level.
 */
export function resumeReadiness(profile: LearnerProfile, skillCount: number) {
  const hasNumber = profile.projects.some((p) => /\d/.test(p.description));
  const checks = [
    { id: 'headline', ok: profile.headline.length >= 10 },
    { id: 'summary', ok: profile.summary.length >= 40 },
    { id: 'education', ok: profile.education.length >= 1 },
    { id: 'project', ok: profile.projects.some((p) => p.description.length >= 30) },
    { id: 'outcome', ok: hasNumber },
    { id: 'links', ok: Object.values(profile.links).some((v) => v.length > 0) },
    { id: 'skills', ok: skillCount >= 3 }
  ];
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return { score, checks };
}

/** Body of POST /profile/github-import. Only public repositories of this user are listed. */
export const githubImportBodySchema = z.object({
  username: z.string().trim().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/, 'Enter a GitHub username, not a link')
});
export type GithubImportBody = z.infer<typeof githubImportBodySchema>;

/** `data` of POST /profile/github-import: key facts per repository, for the learner to choose from. Nothing is saved. */
export const githubImportResultSchema = z.object({
  username: z.string(),
  projects: z.array(profileProjectSchema).max(30)
});
export type GithubImportResult = z.infer<typeof githubImportResultSchema>;
