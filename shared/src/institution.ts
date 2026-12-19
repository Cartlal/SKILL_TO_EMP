import { z } from 'zod';
import { localizedSchema, skillIdSchema } from './common.js';

/** W5. Every number is an aggregate; no student-level row is ever returned. */
export const institutionOverviewSchema = z.object({
  cohortLabel: z.string(),
  students: z.number().int(),
  credentialsIssued: z.number().int(),
  avgReadiness: z.number().min(0).max(100),
  topGap: z.object({ skillId: skillIdSchema, name: localizedSchema }).nullable(),
  namesHidden: z.boolean()
});

/** Percent of each section at Working or above, per skill. `values` follows `sections` order. */
export const heatmapSchema = z.object({
  sections: z.array(z.string()),
  rows: z.array(z.object({ skillId: skillIdSchema, name: localizedSchema, values: z.array(z.number().min(0).max(100)) }))
});

export const gapsSchema = z.object({
  items: z.array(z.object({ rank: z.number().int(), skillId: skillIdSchema, name: localizedSchema, percentBelowWorking: z.number() }))
});

export const credentialsTimelineSchema = z.object({
  weeks: z.array(z.object({ week: z.number().int(), label: z.string(), cumulative: z.number().int() }))
});
