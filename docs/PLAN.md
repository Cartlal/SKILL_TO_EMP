# SKILL_TO_EMP — Build Plan (CodeBharat 2026 · Problem Context 3 · Phase 2)

> **One line:** A learner solves an adaptive challenge in English or Kannada and explains it. We score it with a visible rubric, sign the result as a credential that opens without login, show a week-by-week roadmap to a chosen job, and let recruiters search by proven skill with the college name hidden.

Stack: **React (Vite) PWA + Node/Express + MongoDB**. There are four web dashboards: Learner, Recruiter, Institution and a public Verify page. Admin/Fairness is a fifth, smaller view.

---

## 0. What the handbook says about judging (read this first)

What the photographed handbook pages say about how Phase 2 is judged:

| Rule from handbook | What it means for us |
|---|---|
| **Scope Lock** in the first 45–60 min of Phase 2. You are judged *line by line* against it | Freeze the Commitment Table (§9) in hour 1. Promise less and deliver all of it |
| **At most 5 Musts**, each with a proof a judge can see or run | Our 5 Musts = the 4 required journey steps + fairness/explainability |
| A dropped Must without an honest reason loses marks | Every Must has a fallback (§11) |
| "Choose one slice. Name a specific learner" | Slice is fixed below. We do not claim "every graduate" |
| "Never claim it measures ability perfectly or removes bias" | We say what it *reduces* and what it *cannot* do (§12) |
| Time split: ~1 h plan, ~60% build, ~15% integrate, ~10% test+demo, ~10–15% docs/video | Matches the hour plan in §10 |
| "AI will handle it" without saying how is a trap | Each AI use names the step it does and why (§5) |
| Low-end phones, patchy internet, local language, disability | PWA, offline queue, Kannada, no camera proctoring, untimed mode (§7) |

The rules also say: **no real personal data**. Every seed learner, JD and score in the repo is mock data.

---

## 1. The slice (who we build for)

**Learner:** *Asha*, 22, final year at a Tier-3 engineering college in Karnataka. She builds a small inventory app for her father's shop and studies on her phone at night. She has patchy 4G and a shared lab laptop, and she thinks best in **Kannada**.

**Target role:** **Junior Web / Backend Developer (JavaScript)** at a 40-person software firm. *Mr Rao* is the hiring manager. He has 300 resumes for 3 posts.

**Secondary users:** *Dr Menon* (placement officer: institution dashboard) and *Imran* (self-taught: the same flow with no college field at all).

**We will NOT solve:** salary or pricing, interview scheduling, non-tech roles, live video proctoring, or hiring outside the web-dev role. We also do not support more Indian languages than Kannada and Hindi in v1.

### Root causes we attack (from the handbook's 5-whys)
1. **Claims cannot be checked quickly.** A resume line says "knows JS", and nothing shows the work. → *Signed, evidence-backed credential that verifies in under 10 s.*
2. **Proxies stand in for ability.** Employers filter on college name and marks. → *Recruiter view ranks by demonstrated skill, with a blind mode.*
3. **Tests reward memory, language and practice.** They are MCQ-heavy and English-only. → *Code task + explain-your-code, in Kannada or English, with a rubric that grades logic and not fluency.*
4. **There is no feedback and no path.** Learners do not know the gap. → *Gap map against the JD + a week-by-week roadmap of free resources.*
5. **One moment instead of a growing record.** → *A tamper-evident timeline of attempts, so growth is visible.*

---

## 2. End-to-end journey (what the demo shows)

```mermaid
flowchart LR
  A[Learner signs up<br/>picks language EN/KN<br/>picks role: Jr Web Dev] --> B[Adaptive challenge<br/>code task + explain it<br/>voice or text]
  B --> C[Scoring engine<br/>hidden tests + rubric + LLM<br/>→ skill levels with reasons]
  C --> D[Gap map<br/>demonstrated vs JD required]
  D --> E[Week-by-week roadmap<br/>free resources]
  C --> F[Signed credential<br/>Ed25519 + QR]
  F --> G[Public Verify page<br/>no login, < 10 s]
  C --> H[Recruiter dashboard<br/>search by proven skill<br/>blind mode]
  E -->|re-attempt later| B
  H --> I[Institution dashboard<br/>cohort strengths]
```

---

## 3. System architecture

```mermaid
flowchart TB
  subgraph Client [React PWA · works on low-end Android Chrome]
    L[Learner app] --- SW[Service Worker<br/>+ IndexedDB offline queue]
    R[Recruiter dashboard]
    I[Institution dashboard]
    V[Verify page · public]
    AD[Admin / Fairness]
  end

  subgraph API [Node.js + Express]
    AUTH[Auth · JWT + roles]
    ADAPT[Adaptive engine]
    RUN[Code runner<br/>isolated-vm, 2 s timeout]
    EVAL[Explanation evaluator<br/>rubric + LLM]
    SCORE[Skill scorer<br/>explainable]
    GAP[Gap + roadmap engine<br/>skill graph]
    CRED[Credential service<br/>Ed25519 sign/verify]
    SEARCH[Recruiter search]
    FAIR[Fairness audit]
  end

  DB[(MongoDB)]
  LLM[[Gemini API<br/>3.5 Flash Lite]]
  STT[[Web Speech API in browser<br/>kn-IN / en-IN]]

  Client -->|HTTPS JSON| API
  API --> DB
  EVAL --> LLM
  L --> STT
```

**Repo layout (monorepo)**
```
SKILL_TO_EMP/
  client/            React + Vite + Tailwind + react-i18next + vite-plugin-pwa
    src/pages/learner/  recruiter/  institution/  verify/  admin/
    src/i18n/en.json  kn.json  (hi.json optional)
  server/            Express
    src/routes/  models/  services/{adaptive,runner,evaluator,scorer,gap,credential,fairness}
    src/seed/        skills.json  roles.json  challenges.json  resources.json  mockLearners.json
    keys/            issuer Ed25519 keypair (dev only, git-ignored)
  docs/              architecture diagrams, rubric definitions, fairness note
```

---

## 4. MongoDB data model

| Collection | Key fields | Notes |
|---|---|---|
| `users` | `_id, role: learner/recruiter/institution/admin, email, passwordHash, lang` | mock accounts only |
| `learners` | `userId, displayName, pseudonym, institutionId?, device: low/high, lang, targetRoleId` | **college stored but never shown in blind mode or on the credential** |
| `skills` | `_id: "js.async", name{en,kn}, category, prereqs:[skillId], levels:{1:desc,2:desc,3:desc}` | the skill taxonomy and knowledge graph (adjacency list) |
| `roles` | `_id, title, sourceJD, required:[{skillId, level, weight}]` | 3 sample JDs, mapped by hand to skills |
| `challenges` | `_id, skillIds, difficulty 1-5, type: code/explain/case, prompt{en,kn}, template, paramSpec, hiddenTests, rubric` | the item bank. `paramSpec` produces per-learner variants |
| `attempts` | `learnerId, challengeId, variantSeed, code, explanation{text, lang, audioTranscript}, testsPassed, rubricScores, signals{pasteCount, timeMs, tabSwitches}, prevHash, hash, createdAt` | **hash-chained**, so the timeline is tamper-evident |
| `skillProfiles` | `learnerId, skills:[{skillId, level, theta, confidence, evidence:[attemptId], reasons:[string]}], updatedAt, history:[snapshot]` | the explainable result |
| `roadmaps` | `learnerId, roleId, hoursPerWeek, weeks:[{week, skills:[skillId], resources:[resourceId], milestoneChallengeId}]` | |
| `resources` | `_id, skillId, title, url, provider (freeCodeCamp/MDN/NPTEL/YouTube), lang, minutes, dataLight: bool` | free only. Has a `dataLight` flag for text-first resources |
| `credentials` | `_id (credentialId), learnerId, payload (VC-shaped JSON), payloadHash, signature, issuerKeyId, status: active/revoked, issuedAt` | |
| `auditLogs` | `actor, action, target, at` | recruiter views and credential issues |

Indexes: `skillProfiles.skills.skillId + level` (recruiter search), `attempts.learnerId + createdAt`, `credentials._id`.

---

## 5. How each requirement is met (with the "why")

### 5.1 Assess — the adaptive challenge (Requirement 1)
- **Format:** a short **code task** (JS function, done in the browser editor, CodeMirror 6, which is light) followed by an **"explain your solution"** step, done by **voice or typing, in Kannada or English**. *Why both:* the code task shows doing. The explanation shows understanding, and it is much harder to fake with copied code.
- **Adaptive logic (staircase plus an Elo-style ability estimate):** start at difficulty 3. Pass, and the next item goes up one level. Fail, and it goes down one level. Stop after 5 items or when the estimate settles. Per skill, `theta` updates like Elo: `theta += K * (result - expected)`, where `expected = 1 / (1 + 10^((difficulty - theta)/4))`. *Why not full IRT:* we have no calibration data in 12 hours. Elo is explainable and it is enough to "reach the right difficulty faster", which is the handbook's definition of adaptive.
- **Anti-memory:** each challenge is **parameterised** (different input data, names and edge cases from `variantSeed`), so a memorised answer does not match.
- **Code run:** on the server with `isolated-vm` (2 s CPU, 32 MB memory) against **hidden tests**. Clients never see the tests, so grading cannot be tampered with.
- **Voice:** the browser **Web Speech API** (`kn-IN`, `en-IN`), which turns speech into text in the browser. If speech is not supported, the learner types. Only the transcript is sent, because audio costs too much data on a patchy connection.

### 5.2 Explainable scoring
Each skill level is built from evidence that is listed on screen:

| Signal | Weight | Shown to learner as |
|---|---|---|
| Hidden tests passed (correctness, edge cases) | 50% | "Passed 7/8 tests; failed: empty array input" |
| Difficulty reached (adaptive theta) | 25% | "Solved difficulty-4 item on async handling" |
| Explanation rubric (approach, complexity, edge cases, trade-off) | 25% | "Explained approach (yes), edge cases (yes), complexity (no)" |

- **Rubric:** each criterion is yes/partial/no with a written definition, like the handbook's SQL example (Beginner/Working/Strong). The **LLM (Gemini 3.5 Flash Lite)** is used only to tick the rubric boxes. It must quote the sentence from the explanation that supports each tick, and those quotes are shown. *Why an LLM here:* explanations in Kannada or English cannot be graded with keyword matching. *Why constrained:* every tick needs a supporting quote, which keeps the result explainable and checkable.
- **Level mapping:** 0–39 → Beginner, 40–74 → Working, 75+ → Strong. Each level also has a **"why this level"** card listing the evidence.

### 5.3 Map the gap and the roadmap (Requirement 2)
- **Skill graph:** about 25 nodes for the Jr Web Dev role (JS basics → arrays/objects → functions → async/promises → DOM → HTTP/REST → Express → MongoDB CRUD → Git → testing). Edges are prerequisites. The nodes come from public frameworks (NASSCOM FutureSkills / ESCO / O*NET-style), simplified, and the sources are noted in `docs/`.
- **Gap:** for each required skill, `gap = requiredLevel - demonstratedLevel`, weighted by the JD weight.
- **Roadmap algorithm:** take the gap skills, add any missing prerequisites, **topologically sort** them, then pack them into weeks by the learner's `hoursPerWeek` (default 6). Each skill gets 1–2 free resources, preferring the learner's language and `dataLight` ones. Each week ends with a **milestone mini-challenge**, which feeds back into the profile. *Why rule-based and not a recommender model:* there is no interaction data yet, and it is fully explainable ("you need Express because the JD requires it at Working and you're at Beginner").

### 5.4 Portable proof — the signed credential (Requirement 3)
- **Payload (W3C Verifiable-Credential-shaped JSON):** a pseudonymous name, the role, each skill with its level, an evidence summary (tests passed, difficulty, rubric ticks), the issue date and the credentialId. **No college name and no marks.**
- **Signing:** the payload is canonicalised (keys sorted), hashed with SHA-256 and signed with **Ed25519** (Node `crypto`). The issuer's public key is published at `/.well-known/issuer.json`.
- **Verify page `/verify/:id`:** no login. It shows Valid / Tampered / Revoked. The **signature check runs in the browser** (tweetnacl), so a recruiter does not have to trust our server's word. A **QR code** on the profile links to it, and there is a printable PDF card for offline sharing.
- **Tamper demo:** edit one level in the JSON and the page shows "Tampered" in red. This is the proof for Must 3.

### 5.5 Close the loop (Requirement 4)
- **Recruiter dashboard:** filter by role, by skill and minimum level, and by "verified only". Results are **ranked by a weighted fit score** to the JD. **Blind mode is on by default**: name, college and gender are hidden and the learner shows as a pseudonym plus skills. A candidate drill-down shows evidence and the growth chart, and there is a shortlist button.
- **Institution dashboard (Dr Menon):** a cohort skill heat-map, the top gap skills across students, and the number of verified credentials issued.
- **Growth over time:** each re-attempt adds a snapshot to `skillProfiles.history`. A line chart shows the level per skill over weeks, and the hash chain on `attempts` proves no history was rewritten.

---

## 6. Anti-cheating (designed against faking, without punishing poor devices)

| Threat | Countermeasure |
|---|---|
| Memorised or shared answers | Parameterised variants per learner and seed. The item bank is shuffled |
| Copy-pasted code | Paste events are logged. The **explain-your-code step** is the real defence, because copied code is hard to explain |
| Someone else takes the test | A **spot-check re-verification**: a short live variant before credential issue, plus an "issued under unproctored conditions" flag on the credential |
| Client tampering | Tests are hidden and code runs on the server. Timers are issued by the server |
| Forged credentials | Ed25519 signature + revocation status |
| Rewriting history | Hash-chained attempts |

**We deliberately avoid webcam proctoring.** It needs good devices and bandwidth, and it hurts the users the handbook asks us to protect. Integrity signals are *shown* to recruiters as context. They never silently auto-reject.

---

## 7. Fairness and access

- **Language:** the full UI, prompts and explanations work in **English and Kannada** (Hindi if time allows). The rubric grades *logic, approach and edge cases*. The LLM prompt says to ignore grammar, fluency, accent and language choice.
- **Blind review:** college name and marks are never in the credential and are hidden by default in recruiter search.
- **Fairness audit page (basic, honest):** on mock data, it compares mean scores and pass rates by language (EN vs KN) and device class. A **disparity ratio** below 0.8 (the four-fifths rule) is flagged. It also runs **counterfactual checks**: the same explanation is scored in English and in Kannada translation, and the score difference is shown.
- **Low-end phones:** a PWA under 250 KB of initial JS, text-first, no video. Challenges are **pre-cached**, and answers queue in IndexedDB while offline and sync on reconnect. Grading happens on the server after sync.
- **Disability:** an "untimed mode" toggle, screen-reader labels, and voice input as an alternative to typing.
- **Appeal:** "Request human review" on any skill level.

---

## 8. Dashboards and screens

| Dashboard | Screens |
|---|---|
| **Learner** | Onboarding (language, role, hours/week) · Challenge runner (editor + explain + voice) · Result "Why this level" · Gap map (radar chart: required vs demonstrated) · Roadmap (week cards) · Profile + QR + credential download · Growth timeline |
| **Recruiter** | Role/JD picker · Search with skill filters + blind toggle · Candidate card list ranked by fit · Candidate detail (evidence, growth, verify badge) · Shortlist |
| **Institution** | Cohort heat-map · Top gaps · Credentials issued · Student list (blind optional) |
| **Verify (public)** | Paste link / scan QR → valid, tampered or revoked + skill summary |
| **Admin / Fairness** | Disparity table by language and device · Counterfactual test results · Item bank stats |

UI: Tailwind + Recharts (radar, line, heat-map). Every string goes through `react-i18next`.

---

## 9. Commitment Table (Scope Lock draft — max 5 Musts)

Team roles: **A** = Backend/DB · **B** = Assessment engine (runner, adaptive, evaluator) · **C** = Frontend (learner + i18n + PWA) · **D** = Frontend (recruiter/institution/verify) + demo/docs

| ID | Feature | Priority | How we will prove it works | Owner | Hrs | Needs |
|---|---|---|---|---|---|---|
| F1 | Adaptive code + explain challenge in **EN and KN** (voice or text) | **Must** | Switch to Kannada, solve 3 items. Difficulty goes up after a pass and down after a fail, which is visible in the attempt log | B, C | 3 | — |
| F2 | Explainable score: tests + rubric + LLM with quoted evidence → level per skill | **Must** | The "Why this level" card lists the tests passed, the difficulty and the rubric ticks with quotes | B | 2 | F1 |
| F3 | Gap map vs a chosen JD + week-by-week free-resource roadmap | **Must** | Pick "Jr Web Dev" to see the radar chart and a 6-week plan in topological order, every link free | A | 2 | F2 |
| F4 | Signed credential + public verify page (QR) | **Must** | Open the link in incognito and it shows Valid in under 10 s. Edit one field and it shows Tampered | A, D | 1.5 | F2 |
| F5 | Recruiter search by proven skill (blind mode) + growth timeline + fairness check | **Must** | Filter "Async JS ≥ Working" and the ranked pseudonymous list appears, with no college shown. The timeline shows 2+ snapshots. The fairness page shows the EN vs KN ratio | D, A | 2.5 | F2 |
| F6 | Offline queue (answer offline, sync later) | Should | Switch DevTools to offline, submit, go online, and the attempt is graded | C | 1 | F1 |
| F7 | Institution cohort dashboard | Should | The heat-map renders for the mock cohort | D | 1 | F2 |
| F8 | Hindi UI, printable PDF credential card | Could | Language toggle shows Hindi. The PDF downloads | C | 1 | F4 |

**Total for Musts: 11 h of person-time across 4 people** (about 3 h each), which leaves room for integration, testing and the demo. Mock data seeding (about 1 h, A) runs in parallel at the start.

---

## 10. Hour-by-hour plan for the 12 hours

| Time | A (Backend/DB) | B (Assessment) | C (Learner FE) | D (Recruiter FE/demo) |
|---|---|---|---|---|
| 0:00–1:00 | **Everyone:** read the Problem Statement, agree on this plan, **submit the Scope Lock** | | | |
| 1:00–2:30 | Repo scaffold, Mongo models, auth, seed skills/roles/resources | Item bank (12 challenges × variants), `isolated-vm` runner | Vite PWA shell, i18n EN/KN, challenge runner UI | Verify page, recruiter layout |
| 2:30–4:30 | Gap engine + topo-sort roadmap | Adaptive Elo engine + rubric + LLM evaluator | Explain step + Web Speech voice input | Recruiter search API + list UI (blind mode) |
| 4:30–6:30 | Ed25519 credential service + `/.well-known` | Scorer + "why" reasons + hash-chained attempts | Result, gap radar and roadmap pages | Candidate detail + growth chart |
| 6:30–7:00 | **Break + check: does one learner go end to end?** | | | |
| 7:00–8:30 | Mock learners (30, mixed EN/KN/devices) | Fairness audit + counterfactual check | Offline queue (F6) | Institution dashboard (F7) |
| 8:30–10:00 | **Integration (A owns joining the parts):** fix what breaks, test on a real low-end phone | | | |
| 10:00–11:00 | Test every Must against its proof line. Rehearse the demo twice | | | |
| 11:00–12:00 | Delivery report (built / not built / why), README, demo video. **Not left to the last 20 min** | | | |

**If time runs short, cut in this order:** F8 → F7 → F6 → Hindi → voice (fall back to typed Kannada).

---

## 11. Risks and fallbacks

| Risk | Fallback |
|---|---|
| LLM API slow, down or offline at the venue | A deterministic rubric scorer (keyword and concept lists per criterion, in EN and KN), with results cached. The demo still shows reasons |
| Web Speech has no Kannada support on the demo device | Typed Kannada input (Indic keyboard). Voice becomes a Should |
| `isolated-vm` native build fails on Windows | Node `worker_threads` + `vm` with a timeout, run on a Linux box or in Docker |
| Mongo Atlas is unreachable | A local `mongod` with the seed script, run with `npm run seed` |
| Integration slips | The 6:30 check forces the end-to-end path to work before any Should features |

---

## 12. Honest limits (Section K, "Challenge your idea")

- **Strongest argument against:** "A 20-minute challenge is still one moment." → Our answer is the growth timeline and the milestone re-tests. They reduce this problem but do not remove it.
- **The assumption that breaks the plan:** recruiters must trust our issuer key. → *Check:* show Mr-Rao-style users the verify page and time it.
- **Where it fails:** roles that are not coding roles, and learners with no smartphone at all (the printed QR card helps only partly).
- **Who could be left out:** languages other than Kannada and Hindi, and learners with speech and typing disabilities beyond our untimed and voice options.
- **The LLM can carry bias.** It is limited to rubric ticks that need quotes, it is audited with counterfactual translation tests, and learners can appeal to a human.
- **We do not claim** to "measure ability perfectly" or to "remove bias".

---

## 13. Assumptions (Section M) and how we'd check them

| Assumption | Matters | How to check |
|---|---|---|
| Recruiters will open a verify link if it takes under 10 s | High | Time 3 people opening it |
| Explaining code in one's own language reveals understanding better than MCQs | High | Compare with a 5-question MCQ on 5 mock users |
| Kannada speech-to-text is good enough on mid-range phones | Medium | Test on 2 devices. If not, typing is the fallback |
| Mapping JDs to skills by hand is accurate enough for 3 roles | Medium | A second team member reviews the mapping |

---

## 14. Demo script (3 minutes)

1. **Asha** switches the app to **Kannada**, solves an array task and fails an edge case, so the next item is easier. She passes the next one and the difficulty rises. She explains her solution by **voice in Kannada**.
2. A **"Why this level"** card: Async JS = Working, because she passed 7/8 tests, reached difficulty 4 and ticked 3 of 4 rubric items (with quotes).
3. **Gap map** against Jr Web Dev, then a **6-week roadmap** of free links.
4. **Credential QR** opened on the judge's phone shows **Valid**. A field edited live shows **Tampered**.
5. **Mr Rao** filters "Async JS ≥ Working". Asha ranks #2 out of 30 with **blind mode** on and no college shown. Her **growth line** goes from Beginner to Working.
6. The **fairness page** shows the EN vs KN pass-rate ratio of 0.91, above the 0.8 line.

---

## 15. First commands (when the build starts)

```powershell
git clone https://github.com/Cartlal/SKILL_TO_EMP.git
```
```powershell
cd SKILL_TO_EMP; npm create vite@latest client -- --template react
```
```powershell
mkdir server; cd server; npm init -y; npm i express mongoose jsonwebtoken bcryptjs isolated-vm tweetnacl @google/genai cors dotenv
```
