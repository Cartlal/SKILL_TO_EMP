import { z } from 'zod';
import {
  credentialIdSchema, evidenceSourceSchema, isoDateSchema, levelLabelSchema, levelSchema, localizedSchema,
  pseudonymSchema, roleIdSchema, skillIdSchema
} from './common.js';
import { growthPointSchema } from './dashboard.js';

/** POST /recruiter/search (W3). Blind mode is on unless the recruiter turns it off. */
export const searchBodySchema = z.object({
  roleId: roleIdSchema,
  skills: z.array(z.object({ skillId: skillIdSchema, minLevel: levelSchema })).max(10).default([]),
  verifiedOnly: z.boolean().default(true),
  includeProject: z.boolean().default(true),
  blind: z.boolean().default(true),
  need: z.string().trim().max(300).optional(),
  sort: z.enum(['fit']).default('fit'),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(20)
});
export type SearchBody = z.infer<typeof searchBodySchema>;

const levelChip = z.object({ skillId: skillIdSchema, name: localizedSchema, level: levelSchema, levelLabel: levelLabelSchema });

/** A candidate card. There is no name, college or gender field, so blind mode cannot leak them. */
export const candidateCardSchema = z.object({
  rank: z.number().int().min(1),
  pseudonym: pseudonymSchema,
  credentialStatus: z.enum(['valid', 'revoked', 'none']),
  unproctored: z.boolean(),
  chips: z.array(levelChip),
  evidenceSources: z.array(evidenceSourceSchema),
  fit: z.number().int().min(0).max(100)
});

export const searchResultSchema = z.object({
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  blind: z.boolean(),
  cards: z.array(candidateCardSchema),
  parsedNeed: z
    .object({
      skills: z.array(z.object({ skillId: skillIdSchema, minLevel: levelSchema })),
      workLanguages: z.array(z.string()),
      suggestedRoleId: roleIdSchema.nullable(),
      unmatched: z.array(z.string())
    })
    .nullable()
});

/** GET /recruiter/candidates/:pseudonym (W4). Each call writes an audit entry. */
export const candidateDetailSchema = z.object({
  pseudonym: pseudonymSchema,
  roleId: roleIdSchema,
  credential: z
    .object({ id: credentialIdSchema, status: z.enum(['active', 'revoked']), issuedAt: isoDateSchema, signatureValid: z.boolean() })
    .nullable(),
  skills: z.array(levelChip.extend({ source: evidenceSourceSchema, evidence: z.string() })),
  growth: z.object({ snapshots: z.array(growthPointSchema), chainIntact: z.boolean() }),
  fit: z.object({
    score: z.number().int(),
    rows: z.array(
      z.object({
        skillId: skillIdSchema,
        name: localizedSchema,
        requiredLevel: levelSchema,
        level: levelSchema,
        state: z.enum(['met', 'above', 'gap'])
      })
    )
  }),
  integrity: z.object({
    unproctored: z.boolean(),
    tier: z.enum(['standard', 'secure']),
    flags: z.array(z.string()),
    pasteEvents: z.number().int(),
    spotCheck: z.enum(['passed', 'failed', 'pending', 'not-taken']),
    chainIntact: z.boolean()
  }),
  auditNote: z.string()
});

export const candidateParamsSchema = z.object({ pseudonym: pseudonymSchema });
export const shortlistBodySchema = z.object({ roleId: roleIdSchema, pseudonym: pseudonymSchema });
export const shortlistSchema = z.object({
  items: z.array(z.object({ pseudonym: pseudonymSchema, roleId: roleIdSchema, fit: z.number().int(), addedAt: isoDateSchema }))
});
export const recruiterRolesSchema = z.object({
  roles: z.array(z.object({ id: roleIdSchema, title: z.string(), openPosts: z.number().int(), skillCount: z.number().int() }))
});
