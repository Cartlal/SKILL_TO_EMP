import { z } from 'zod';
import {
  credentialIdSchema, evidenceSourceSchema, isoDateSchema, levelLabelSchema, levelSchema, localizedSchema,
  pseudonymSchema, roleIdSchema, skillIdSchema
} from './common.js';
import { growthPointSchema } from './dashboard.js';

export const credentialSkillSchema = z.object({
  skillId: skillIdSchema,
  name: localizedSchema,
  level: levelSchema,
  levelLabel: levelLabelSchema,
  source: evidenceSourceSchema
});

/**
 * The signed payload (W3C VC-shaped). It never holds a real name, college, marks or gender:
 * the type has no field for them.
 */
export const credentialPayloadSchema = z.object({
  id: credentialIdSchema,
  type: z.tuple([z.literal('VerifiableCredential'), z.literal('SkillCredential')]),
  issuer: z.string(),
  issuerKeyId: z.string(),
  issuedAt: isoDateSchema,
  holder: z.object({ pseudonym: pseudonymSchema }),
  role: z.object({ id: roleIdSchema, title: z.string() }),
  skills: z.array(credentialSkillSchema),
  conditions: z.literal('unproctored'),
  evidenceSummary: z.string()
});
export type CredentialPayload = z.infer<typeof credentialPayloadSchema>;

const credentialStatus = z.enum(['active', 'revoked']);

/** POST /credentials and GET /credentials/me (M5). */
export const myCredentialSchema = z.object({
  credential: z
    .object({
      id: credentialIdSchema,
      status: credentialStatus,
      issuedAt: isoDateSchema,
      payload: credentialPayloadSchema,
      signature: z.string(),
      shareUrl: z.string(),
      qrUrl: z.string(),
      pdfUrl: z.string()
    })
    .nullable(),
  proven: z.object({ count: z.number().int(), required: z.number().int() }),
  growth: z.array(growthPointSchema),
  canIssue: z.object({ ok: z.boolean(), reason: z.string().nullable() })
});

/** GET /verify/:id (W6, public). The browser compares this with the copy in the link fragment. */
export const verifySchema = z.object({
  id: credentialIdSchema,
  status: credentialStatus,
  payload: credentialPayloadSchema,
  payloadHash: z.string(),
  signature: z.string(),
  issuerKeyId: z.string(),
  revokedAt: isoDateSchema.nullable(),
  revokeReason: z.string().nullable(),
  checkedAt: isoDateSchema
});

/** GET /.well-known/issuer.json */
export const issuerSchema = z.object({
  issuer: z.string(),
  keys: z.array(z.object({ kid: z.string(), alg: z.literal('Ed25519'), publicKey: z.string(), fingerprint: z.string() }))
});

export const credentialParamsSchema = z.object({ id: credentialIdSchema });
export const revokeBodySchema = z.object({ reason: z.string().trim().min(3).max(200) });
