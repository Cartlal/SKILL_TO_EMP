import { z } from 'zod';

/** Standard error body returned by every failing API call. */
export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    message: z.string(),
    details: z.unknown().optional(),
    code: z.string()
  })
});

export type ApiError = z.infer<typeof apiErrorSchema>;
