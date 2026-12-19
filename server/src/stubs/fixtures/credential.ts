import { chip, DEMO, DEMO_GROWTH } from './common.js';

/** The signature is a placeholder until B6 adds real Ed25519 keys; the browser check will fail on it. */
export const credentialPayload = {
  id: DEMO.credentialId,
  type: ['VerifiableCredential', 'SkillCredential'],
  issuer: DEMO.issuer,
  issuerKeyId: DEMO.issuerKeyId,
  issuedAt: DEMO.issuedAt,
  holder: { pseudonym: DEMO.pseudonym },
  role: { id: DEMO.roleId, title: DEMO.roleTitle },
  skills: [
    { ...chip('S03', 3), source: 'challenge-verified' },
    { ...chip('S02', 2), source: 'challenge-verified' },
    { ...chip('S08', 2), source: 'project-verified' }
  ],
  conditions: 'unproctored',
  evidenceSummary: '3 skills: 2 from adaptive challenges, 1 from a project with a live change.'
};

const STUB_SIGNATURE = 'stub-signature-replaced-in-B6';

export const myCredential = {
  credential: {
    id: DEMO.credentialId,
    status: 'active',
    issuedAt: DEMO.issuedAt,
    payload: credentialPayload,
    signature: STUB_SIGNATURE,
    shareUrl: `/verify/${DEMO.credentialId}#p=stub&s=stub`,
    qrUrl: `/api/credentials/${DEMO.credentialId}/qr.png`,
    pdfUrl: `/api/credentials/${DEMO.credentialId}/card.pdf`
  },
  proven: { count: 3, required: 5 },
  growth: DEMO_GROWTH,
  canIssue: { ok: true, reason: null }
};

/**
 * GET /verify/:id. `cred_00000d` returns the revoked state, so W6 can be built for Valid and
 * Revoked now. Tampered is decided in the browser by comparing the link's copy with this one.
 */
export function verify(id: string) {
  const revoked = id === 'cred_00000d';
  return {
    id,
    status: revoked ? 'revoked' : 'active',
    payload: { ...credentialPayload, id },
    payloadHash: 'sha256:4be1c0ffee0000000000000000000000000000000000000000000000000090cd',
    signature: STUB_SIGNATURE,
    issuerKeyId: DEMO.issuerKeyId,
    revokedAt: revoked ? '2026-11-02T09:00:00.000Z' : null,
    revokeReason: revoked ? 'issued in error' : null,
    checkedAt: new Date().toISOString()
  };
}

export const issuer = {
  issuer: DEMO.issuer,
  keys: [{ kid: DEMO.issuerKeyId, alg: 'Ed25519', publicKey: 'stub-public-key-replaced-in-B6', fingerprint: 'ed25519:9f3c...a71e' }]
};
