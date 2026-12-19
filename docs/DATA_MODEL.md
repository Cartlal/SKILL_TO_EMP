# Data model

MongoDB through Mongoose. Models are in `server/src/models/`. Types are inferred from the schemas (`InferSchemaType`), so there is one definition per collection. Time stamps are `createdAt` and `updatedAt` unless a model says otherwise.

## 1. Collections at a glance

| Collection | Model file | Holds | Key indexes |
|---|---|---|---|
| users | `User.ts` | Sign-in account and role | `email` unique |
| learners | `Learner.ts` | Learner profile, preferences, audit-only fields | `kitId` unique, `pseudonym` unique, `section` |
| skills | `Skill.ts` | The 32-skill taxonomy (S01 to S32) | `_id` |
| roles | `Role.ts` | Eight jobs (J01 to J08) with required skills and levels | `_id` |
| challenges | `Challenge.ts` | Items: kit items and our own code items with variants | `_id` |
| assessments | `Assessment.ts` | One adaptive run on one skill | `learnerId + status` |
| attempts | `Attempt.ts` | Graded answers, chained by hash | `learnerId + seq` unique, `challengeId + codeFingerprint`, `learnerId + clientAttemptId` unique (partial) |
| skillprofiles | `SkillProfile.ts` | Proven levels and growth snapshots | `learnerId` unique, `skills.skillId + skills.level` |
| roadmaps | `Platform.ts` | Weekly plan to a role | per learner |
| credentials | `Platform.ts` | Signed credentials and status | `learnerId + issuedAt` |
| shortlists | `Platform.ts` | A recruiter's saved pseudonyms | `recruiterUserId + pseudonym` unique |
| auditlogs | `Platform.ts` | Who looked at or changed what | `at` descending |
| fairnessruns | `Platform.ts` | One stored audit result | none |
| projectsubmissions | `Platform.ts` | "Prove your project" runs | `learnerId + createdAt` |
| resources | `Resource.ts` | Free learning resources | `skillId + teachesUpToLevel` |
| generatedchallenges | `GeneratedChallenge.ts` | Model-written code tasks with their server check results and review status; the bank copy is made only on approval | `status`, `createdAt` |
| generatedquestions | `GeneratedQuestion.ts` | Model-written questions, kept so the same code or topic is asked the same way | `key` unique |
| learningtopics | `Learning.ts` | The 381-topic learning map | `slug` unique, `categorySlug` |
| learningprogresses | `Learning.ts` | Per learner and topic: study time, completion, attempts | `learnerId + topicSlug` unique |
| learningchecks | `Learning.ts` | Timed two-stage checks with answers and ticks | `learnerId + topicSlug + state` |
| devices | `Device.ts` | Registered desktop devices (public key only) | `deviceId` unique |
| spotchecks | `SpotCheck.ts` | Follow-up question and result | `attemptId` unique |
| evalcaches | `Support.ts` | Cached evaluator ticks | `_id` is the hash |
| reviewrequests | `Support.ts` | Learner asks a human to look at a level | `status + createdAt` |
| evalanswers, proberows, recruiterqueries | `KitReference.ts` | Kit reference data for the fairness audit and search examples | none |

## 2. Main documents

### User
`email` (lowercase, unique), `passwordHash` (`select: false`), `role` (learner, recruiter, institution, admin), `displayName`, `learnerId` (learners only), `lastLoginAt`. Demo accounts: `<kitId>@demo.test` for each learner (for example `l004@demo.test`), plus `recruiter@demo.test`, `institution@demo.test` and `admin@demo.test`.

### Learner
`kitId`, `userId`, `pseudonym` (unique, shown to recruiters), `displayName` (never shown to recruiters), `preferredLanguage`, `lang` (en, kn, hi), `workLanguages`, `deviceClass` (basic-phone, mid-phone, shared-laptop, own-laptop), `connectivity` (patchy, daily-limit, stable), `hoursPerWeek`, `targetRoleId`, `claimedSkills` (never count as proof), `artefacts`, `section`, `shareNameWithInstitution`, `access` (untimed, voice, largeText), `auditOnly` (gender, collegeTier, marksPercent: read only by the fairness audit).

### Skill and Role
Skill: `_id` (S01 to S32), `name` {en, kn, hi}, `category`, `prereqs`, `alsoCalled` (synonyms for search), `levelDescriptors` (0 to 4). Role: `_id`, `title`, `jdText`, `openPosts`, `required` [{ `skillId`, `minLevel` 0 to 4, `weight` }].

### Challenge
`_id` (kit items I001 to I040, our items C-S..-...), `skillIds`, `type` (code, explain, predict-output, mcq), `prompt` {en, kn, hi}, `answerKey` (kit items), `title`, `starterCode`, `entry`, `harness`, `hiddenTests` [{ `args`, `expected`, `setup`, `label` }], `irtB` (difficulty on the logit scale), and `variants` [{ `title`, `prompt`, `entry`, `starterCode`, `harness`, `hiddenTests` }]. Hidden tests, answer keys and variants' tests are never returned by any route.

### Assessment
`learnerId`, `skillId`, `status` (active, done), `untimed`, `thetaTrail`, and `items` [{ `challengeId`, `servedAt`, `submittedAt`, `correct`, `practiceRuns` }]. Each served item's `_id` is the `attemptId` the client sees, and the graded Attempt reuses that id.

### Attempt
Graded answer. Includes `learnerId`, `seq`, `challengeId`, `skillId`, the answer, test counts, score and level, `source` (live, offline-sync, kit history), `signals` (pasteCount, largestPaste, timeMs, tabSwitches, blurMs, keystrokes, corrections, longestPauseMs, pauseCount), `integrity` { `tier`, `deviceId`, `flags` }, `codeFingerprint`, `variantIndex`, `clientAttemptId` (offline sync), `prevHash` and `hash` (the chain).

### SkillProfile
`learnerId` (unique), `skills` [{ `skillId`, `level` 0 to 4, `score`, `source` (challenge-verified, project-verified), `evidence` (attempt ids), `updatedAt` }], `snapshots` [{ `at`, `levels` map }].

### Credential
`_id` (cred_...), `learnerId`, `payload`, `payloadHash`, `signature`, `issuerKeyId`, `status` (active, revoked), `issuedAt`, `revokedAt`, `revokeReason`. The payload has no private field (see [CREDENTIALS.md](CREDENTIALS.md)).

### Device and SpotCheck
Device: `learnerId`, `deviceId` (first 16 hex characters of sha256 of the public key), `publicKey`. Only the public key is stored. SpotCheck: `learnerId`, `attemptId` (unique), `skillId`, `challengeId`, `lineNo`, `question`, `excerpt`, `status` (pending, passed, failed), `ticks`, `answeredAt`.

### ProjectSubmission
`repoUrl`, `source` (github, sample), `stats` {files, lines, jsPercent}, `detected` [{ skillId, topic, level, file, line }], `questions` [{ n, file, code, prompt, criteria, state, answer }], `liveChange` {templateId, startedAt, deadline, testsPassed, testsTotal, done}, `credited` [{ skillId, level }].

### AuditLog
`actorUserId`, `actor` (pseudonym or role name), `action` (view-profile, issue-credential, revoke-credential, export, resolve-review), `target`, `at`. Never holds a real name.

## 3. Invariants the code relies on

- A learner has at most one skill profile, and a profile entry exists only with evidence.
- Attempt sequence numbers are unique per learner, which gives the chain a fixed order.
- An offline answer is stored once per `clientAttemptId`. The partial index only applies when the field is a string, so live attempts are unaffected. A duplicate insert returns error 11000, which the service reports as `duplicate`.
- A device id is bound to one public key. A second learner cannot register the same id with another key (400).
- A spot check exists once per attempt.
- Only one credential per learner is `active`.

## 4. Seed data

`npm run seed` (in `server/`) wipes and reloads everything from the organisers' mock kit in `server/src/seed/ps3_mock_kit/` plus our own items. The result on the shared Atlas database:

| Collection | Count |
|---|---|
| users | 123 |
| skills | 32 |
| roles | 8 |
| learners | 120 |
| challenges | 50 (40 kit items, 10 ours) |
| resources | 60 |
| attempts | 1,680 (kit history) |
| profiles | 116 |
| credentials | 82 |
| evaluation answers, probe rows, recruiter queries | 22, 20, 6 |

The seed also calibrates item difficulty (40 items) and builds each learner's hash chain. It deletes assessments, roadmaps, shortlists, audit entries, fairness runs, projects and review requests, so it is not safe to run on a database holding anything you want to keep.
