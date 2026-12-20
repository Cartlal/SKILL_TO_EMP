import { z } from 'zod';
import { profileSchema } from './profile.js';

export const UI_LANGUAGES = ['en', 'kn', 'hi', 'mr'] as const;

/** Body of PATCH /learners/me (M1 onboarding). Every field is optional; at least one is required. */
export const learnerPatchSchema = z
  .object({
    lang: z.enum(UI_LANGUAGES),
    targetRoleId: z.string().regex(/^J\d{2}$/),
    hoursPerWeek: z.number().int().min(1).max(60),
    displayName: z.string().trim().min(2).max(80),
    workLanguages: z.array(z.enum(UI_LANGUAGES)).min(1).max(3),
    deviceClass: z.enum(['basic-phone', 'mid-phone', 'shared-laptop', 'own-laptop']),
    connectivity: z.enum(['patchy', 'daily-limit', 'stable']),
    claimedSkills: z.array(z.string().regex(/^S\d{2}$/)).max(20),
    profile: profileSchema,
    /** Marks the profile steps as finished. Only ever set to true. */
    profileComplete: z.literal(true),
    shareNameWithInstitution: z.boolean(),
    access: z
      .object({ untimed: z.boolean(), voice: z.boolean(), largeText: z.boolean() })
      .partial()
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field' });
export type LearnerPatch = z.infer<typeof learnerPatchSchema>;

/** GET /roles: role cards for onboarding (M1) and the recruiter picker (W3). */
export const roleListSchema = z.object({
  roles: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      openPosts: z.number().int(),
      skillCount: z.number().int(),
      required: z.array(
        z.object({ skillId: z.string(), minLevel: z.number().int(), weight: z.number(), name: z.object({ en: z.string() }).passthrough().nullable() })
      )
    })
  )
});
