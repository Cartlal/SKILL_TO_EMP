# Credentials and verification

A credential is a signed statement: "this pseudonymous holder proved these skills at these levels for this role". It carries nothing private, and anyone can check it without an account.

## 1. What is signed

Built by `buildPayload` in `server/src/services/credential/credentialService.ts`:

```
{
  id, type: ["VerifiableCredential", "SkillCredential"],
  issuer, issuerKeyId, issuedAt,
  holder: { pseudonym },
  role: { id, title },
  skills: [{ skillId, name, level, levelLabel, source }],
  conditions: "unproctored",
  evidenceSummary
}
```

There is no field for a name, college, marks, gender or email, so none can be signed by mistake. Only skills at level 1 or higher are included; skills the target role requires come first. `source` is `challenge-verified` or `project-verified`. `conditions` is `unproctored` today.

## 2. Signing

File: `services/credential/sign.ts`

1. Canonical JSON: keys sorted, no whitespace.
2. `payloadHash = sha256(canonical JSON)`.
3. `signature = Ed25519(payloadHash)` with the issuer's private key.

The private key is a PEM at `ISSUER_PRIVATE_KEY_PATH` (default `server/keys/issuer_ed25519.pem`), created by `npm run keys` or on first start, and git-ignored. The public key is published at `GET /api/.well-known/issuer.json` with a key id and fingerprint.

## 3. Issuing and replacing

`issue(learnerId)` needs at least one skill at Working (2) or higher (`canIssueFor`). Otherwise it returns 409 `NOT_READY` with a reason. Issuing a new credential revokes the previous active one with the reason "Replaced by a newer credential", so only the latest proof is valid. Every issue and revoke writes an audit entry that never holds a real name.

## 4. The share link

`/verify/<id>#p=<base64url payload>&s=<signature>`

The fragment after `#` is never sent to a server. The verify page:

1. Reads the holder's copy from the fragment and checks the signature in the browser against the public key.
2. Calls `GET /api/verify/:id` for the issued copy and its status.
3. Diffs the two field by field. An edited level shows as "Edited: was Working".
4. Shows Revoked, with the reason, even when the signature is valid.

With no fragment the page verifies the issued copy only.

## 5. Revocation

An admin or the system can revoke with a reason. Status moves to `revoked`, with `revokedAt` and `revokeReason`. Verification reads the status live, so a revoked credential stops verifying everywhere at once.

## 6. Other formats

- QR code: encodes the share link (`qrcode`).
- PDF: a printable copy (`pdfkit`).
Both are available only to the owner of the credential.

## 7. Limits

- Credentials say `unproctored`. The integrity tier is context on the recruiter's candidate page, not part of the signed payload.
- The key is a demo issuer. A real deployment would use a managed key and a published rotation policy.
