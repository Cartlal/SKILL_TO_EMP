import { z } from 'zod';
import { levelLabelSchema, levelSchema, localizedSchema, roleIdSchema, skillIdSchema, uiLangSchema } from './common.js';

export const resourceSchema = z.object({
  id: z.string(),
  skillId: skillIdSchema,
  title: z.string(),
  type: z.string(),
  minutes: z.number().int(),
  lang: z.string(),
  dataLight: z.boolean(),
  cost: z.string(),
  teachesUpToLevel: levelSchema
});

export const roadmapWeekSchema = z.object({
  n: z.number().int().min(1),
  status: z.enum(['done', 'in-progress', 'locked']),
  skills: z.array(
    z.object({
      skillId: skillIdSchema,
      name: localizedSchema,
      from: levelSchema,
      fromLabel: levelLabelSchema,
      to: levelSchema,
      toLabel: levelLabelSchema
    })
  ),
  resources: z.array(resourceSchema),
  milestone: z.object({ challengeId: z.string().nullable(), state: z.enum(['ready', 'passed', 'locked']) }),
  unlockRule: z.string().nullable()
});

/** GET /roadmaps/me (M4). `gaps` lists honest holes, such as a skill with no free resource. */
export const roadmapSchema = z.object({
  roleId: roleIdSchema,
  roleTitle: z.string(),
  hoursPerWeek: z.number().int(),
  lang: uiLangSchema,
  totalWeeks: z.number().int(),
  counts: z.object({ required: z.number().int(), proven: z.number().int(), gap: z.number().int() }),
  weeks: z.array(roadmapWeekSchema),
  gaps: z.array(z.object({ skillId: skillIdSchema, reason: z.string() }))
});
export type Roadmap = z.infer<typeof roadmapSchema>;

export const weekParamsSchema = z.object({ n: z.coerce.number().int().min(1).max(52) });
