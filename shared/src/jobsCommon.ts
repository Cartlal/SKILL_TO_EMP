import { z } from 'zod';

export const credentialStatusSchema = z.enum(['valid', 'revoked', 'none']);
