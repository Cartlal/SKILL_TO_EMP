import { z } from 'zod';

/** The kit's 0 to 4 scale (skills/levels.md). Figma shows labels 1 to 3; 0 and 4 are kit additions. */
export const LEVEL_LABELS = ['None', 'Beginner', 'Working', 'Strong', 'Advanced'] as const;
export const levelSchema = z.number().int().min(0).max(4);
export const levelLabelSchema = z.enum(LEVEL_LABELS);
export type Level = z.infer<typeof levelSchema>;

/** Score bands on M3, out of 100. Advanced also needs the rubric to show trade-offs. */
export const SCORE_BANDS = [
  { label: 'Beginner', min: 1, max: 39 },
  { label: 'Working', min: 40, max: 74 },
  { label: 'Strong', min: 75, max: 89 },
  { label: 'Advanced', min: 90, max: 100 }
] as const;

export const evidenceSourceSchema = z.enum(['challenge-verified', 'project-verified']);
export type EvidenceSource = z.infer<typeof evidenceSourceSchema>;

export const skillIdSchema = z.string().regex(/^S\d{2}$/, 'Skill ids look like S02');
export const roleIdSchema = z.string().regex(/^J\d{2}$/, 'Role ids look like J02');
export const pseudonymSchema = z.string().regex(/^Candidate \d{4}$/, 'Looks like Candidate 4821');
export const credentialIdSchema = z.string().regex(/^cred_[a-f0-9]{6,}$/, 'Looks like cred_8f2a91');
export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/, 'Not a valid id');
export const isoDateSchema = z.string().datetime();

export const uiLangSchema = z.enum(['en', 'kn', 'hi', 'mr']);
export const localizedSchema = z.object({ en: z.string(), kn: z.string().optional(), hi: z.string().optional(), mr: z.string().optional() });
export type Localized = z.infer<typeof localizedSchema>;

/** A skill as most screens show it: id, names, and (optionally) the Figma topic label. */
export const skillRefSchema = z.object({
  skillId: skillIdSchema,
  name: localizedSchema,
  topic: z.string().optional()
});

export const idParamsSchema = z.object({ id: z.string().min(1).max(64) });
export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

/** How the learner gave an explanation (M2: voice or keyboard). Language is never scored. */
export const explanationSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  lang: uiLangSchema,
  inputMode: z.enum(['voice', 'typed'])
});

export const roleParamsSchema = z.object({ id: roleIdSchema });
