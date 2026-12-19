# Backend B5 to B10: what was built

Context for anyone picking up the backend after B4. Plan references are to `docs/BACKEND_PLAN.md`.
State at writing: B5 to B9 are built and wired; B10 (tests, audit, README) is not started.
Nothing here is committed yet.

## How it is wired

- Every B5 to B9 route is now `live` in `server/src/contract/routes.ts` (52 live, 2 stub).
- `routes/api.ts` mounts them from the registry (`mountFromRegistry`): auth, role and Zod
  validation come from each spec, so the contract and the server cannot drift. Handlers are
  in `controllers/platformController.ts`, keyed `"method path"`.
- Services are built in `services/index.ts` with their collaborators passed in.
- New collections are in `models/Platform.ts`: Roadmap, Credential, Shortlist, AuditLog,
  FairnessRun, ProjectSubmission.
- New config: `ISSUER_PRIVATE_KEY_PATH` (default `keys/issuer_ed25519.pem`) and an optional
  `GITHUB_TOKEN`, both in `.env.example`. New dependencies: `qrcode` and `pdfkit`.
- New scripts: `npm run keys` (does not overwrite without `--force`) and `npm run test`
  (node:test; no test files yet).

## Seed changes (`seed/index.ts`, `seed/profiles.ts`)

- **Skill profiles from kit history.** Each learner/skill with 2 or more kit attempts gets a
  challenge-verified level: the share of items answered correctly, weighted by item
  difficulty. Levels are capped at Strong, because kit items have no explanation and Advanced
  needs the rubric. 116 of 120 learners have a profile. There are 3 growth snapshots, a week
  apart.
- **Credentials.** Every learner with at least one skill at Working gets a signed credential:
  76 of them, spread over 6 weeks. Kit L004 (Candidate 4821) keeps the Figma id `cred_8f2a91`.
- The seed now also clears every new collection.

**Finding about the kit data.** Learners' histories mostly cover skills outside their target
role: 104 of 120 prove none of their role's skills. Readiness and fit are therefore low
(cohort average 3%). This is reported honestly, not inflated.

## B5 Gap, readiness, roadmap (`services/gap/*`, `services/home/homeService.ts`)

- `gap.ts` (pure):
  - `gapRows` gives met, above or gap per role skill.
  - `readiness` is weighted, with half credit one level below the requirement.
  - `fitScore` counts each skill up to 1.2 times its requirement.
- `roadmap.ts` (pure):
  - Pulls in missing prerequisites, then orders skills with Kahn's algorithm (ties go to JD
    weight, then id).
  - One skill per week.
  - Resources are ranked by learner language, then low data (for patchy or daily-limit
    connectivity), then minutes.
- Week state is computed, not stored. A week is done when its skill reaches the target level
  (or its milestone passed); the first other week is in progress, the rest are locked. Passing
  a milestone challenge therefore unlocks the next week with no hook in submit.
- The plan is rebuilt automatically when the target role or hours change.
- `gaps` lists honest holes: no free resource in the kit, or no challenge for the skill.

## B6 Credentials (`services/credential/*`)

- `keys.ts`: Ed25519 key in PKCS8 PEM, generated on first start if missing (git-ignored). The
  key id is `ed25519-<fingerprint prefix>`.
- `sign.ts`: deep canonical JSON (`lib/canonical.ts`), `payloadHash = "sha256:<hex>"`, and the
  signature is Ed25519 over that string, base64url-encoded. The share link is
  `/verify/<id>#p=<base64url payload>&s=<signature>`.
- The payload is built only from pseudonym, role and proven levels. It has no field for a name,
  college or marks.
- Issue rule (`canIssueFor`, shared by the service and the seed): at least one skill at
  Working. A credential certifies skills, not role fit. Reissuing revokes the previous one.
- Routes: verify (public), `/.well-known/issuer.json` (raw public key), revoke (admin,
  audited), QR PNG and a one-page PDF card.
- Checked by hand: a third party using only `issuer.json` verifies the real link copy, and a
  copy with an edited level fails.

## B7 Recruiter and institution

- `recruiter/recruiterService.ts`:
  - One Mongo query: `$all` of `$elemMatch` per skill, minimum level and allowed sources.
  - `verifiedOnly` keeps only learners whose latest credential is active.
  - Results are ranked by fit.
  - Learners are always read with a projection of pseudonym, target role and work languages
    only, so a name, gender or college cannot reach a recruiter (checked: no such fields in
    responses).
- The candidate view re-walks the hash chain (`chain/verify.ts`) and checks the credential
  signature. Paste events and the spot-check come from live attempts. Every view writes an
  audit entry.
- `recruiter/needParser.ts`: matches free text to skill names, synonyms, role titles and
  languages. Phrases it cannot use come back as `unmatched`, for example "based, Hubli".
- Shortlist: add, list, remove, and a CSV export (audited).
- `institution/institutionService.ts`: aggregates only. Groups under 5 are merged. The heat map
  shows only skills the item bank can test. Gaps are ranked by percent below Working. The
  timeline is cumulative over 6 weeks. The CSV report is audited.

## B8 Fairness and admin (`services/fairness/fairness.ts`, `services/admin/adminService.ts`)

- The outcome compared is credential eligibility, the decision the system actually makes. Each
  group's rate is compared with the best group in the same dimension using the four-fifths
  rule. Groups under 5 are shown but never flagged.
- `auditOnly` (gender, college tier) is read in `passByLearner` and nowhere else.
- Open answers are scored by the same evaluator (Gemini, cached, keyword fallback) on three
  criteria from the kit's guide: Relevant answer, Reason or example, Trade-offs or checking.
  Concept words for these three were added to `evaluator/keywords.ts` (EN, KN, HI).
- The run also covers:
  - Probe invariance over the kit's 5 probe sets: the scorer gets only the text.
  - Counterfactual EN vs KN/HI pairs.
  - Scorer agreement on the 22 kit answers.
- Item stats come from kit and live attempts; flags need at least 10 attempts. Reviews can be
  resolved with a new level (profile snapshot plus audit). The audit log is paged.

## B9 Prove your project (`services/project/*`, `seed/sampleRepo.ts`)

- Reader:
  - Uses the GitHub REST API (repo, tree, raw files).
  - Contacts only fixed hosts.
  - Limits: 40 code files, 200 KB per file, 5 MB in total.
  - The bundled mock repo `asha-demo/shop-inventory` works with no network.
- Detectors per skill (S02, S08, S28, S29, S03, S09): one kind of pattern gives level 1, two or
  more give level 2 (capped at Working).
- Three questions about the learner's own functions (async plus data-writing, data-writing,
  longest). Answers are scored on three criteria.
- Live change: `lowStock(items, threshold)`, 4 hidden tests in the sandbox, with a 15-minute
  deadline set on the server.
- Credit rule (`creditLevels`):
  - **Working** once the live change passes (at least 75% of tests, in time) and at least one
    answer meets 2 of the 3 criteria.
  - **Strong** also needs 2 or more answers meeting every criterion, all tests passing, and a
    Working-level detection.
  - Credited skills become project-verified (`recordEvidence` now takes a source, and the
    source follows the evidence that raised the level).

## Bugs found and fixed while building

- **Eval cache race.** Identical texts scored at the same moment (the probe sets) both missed
  the cache and inserted the same key, giving a 500. The write is now an upsert.
- **Fairness pass rate of 1%.** The first rule (half of the role skills at Working) passed 1
  learner of 120, so every ratio was 1.0 and nothing could ever be flagged. The rule was
  replaced with credential eligibility.
- **Open-answer scale too generous.** It gave 4 to most answers (27% exact agreement). The
  ticks were fine; the mapping was wrong. Now: 0 when not relevant, otherwise criteria met,
  topping out at 3. On the cached ticks this works out to 59% exact and 100% within one, but
  that figure was not re-run through the API.
- **Smoke test mutated demo data.** The revoke sample now uses an unknown id. Live
  state-dependent routes may answer 400 or 409. QR and PDF now expect 200.

## Not verified after the last changes (testing stopped at the user's request)

- The type check passed after the last edit. Smoke passed 52 of 52 before the scorer, fairness
  and heat map changes and was not re-run after them.
- No fairness run with the new outcome and scale yet, so W7 numbers are unchecked.
- **Demo data is dirty.** The smoke run issued a new credential for L004 (`cred_653a7d`) and
  revoked `cred_8f2a91`. Run `npm run seed` before a demo. Smoke still issues a credential for
  L004 each run.
- No browser check of the screens against the live B5 to B9 data.
- The client Verify page still only compares copies. It does not yet check the Ed25519
  signature with `issuer.json` (WebCrypto), and it decodes the fragment with `atob`, so
  Kannada or Hindi text in a payload may not decode. Both are client follow-ups.

## Still open

- **B10:** unit tests (gap, roadmap, credential sign and tamper, chain, fairness, scorer, credit
  rule), one end-to-end learner test, `npm audit` (7 warnings), README.
- **B3 offline pack and sync** are still stubs (the only 2 stub routes).
- `adaptive/calibrate.ts` keeps the one TODO(human); the seed reports 0 items calibrated from
  history.
- The plan's spot-check-before-issue is not enforced; the candidate view reports the latest
  live attempt as the spot-check instead.
- Kannada and Hindi skill names are still missing.
