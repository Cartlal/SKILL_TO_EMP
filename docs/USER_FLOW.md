# Learner user flow

How a new learner moves through the site, and what the server does at each step. Screen names refer to [CLIENT_GUIDE.md](CLIENT_GUIDE.md).

## 1. Overview

```
Login page --> Sign up --> Profile steps (5) --> Take a challenge --> Result --> Credential --> Public verify page
                                |                      |                 |            |
                                |                      |                 |            +--> Roadmap, learning library, project proof
                                +--> Scan resume / LinkedIn / GitHub import (optional, reviewed before saving)
```

## 2. Sign up

| Step | What the learner does | What the system does |
|---|---|---|
| Open | Chooses "Create a learner account" on the login page (learner tab only) | Shows `/signup` |
| Details | Name, email, password (10+ characters, letters and a number), repeat password, tick the consent box | Checks the same rules again on the server |
| Submit | Presses Create account | `POST /auth/register` creates the user and a starting learner profile (neutral defaults, an anonymous `Candidate NNNN` name, `profileComplete: false`), signs the learner in with the session cookie, then opens the profile steps |
| Mistakes | Email already used, weak password, consent not ticked | Plain messages in the learner's language. A taken email says "sign in instead" |

Only learners sign up. Recruiter, college and admin accounts are created by the team. Sign ups are limited to 10 per hour per address.

## 3. Profile steps

Until the learner presses the final button every learner page redirects here, so no one reaches a challenge with the neutral defaults. Back and Next keep the answers. The same screen is reachable later to edit the profile.

| Step | Fields | Why it is asked |
|---|---|---|
| 1 About you | Name, app language, languages they work in | Language of challenges and feedback; recruiters can search by work language |
| 2 Device | Device, internet quality, study hours per week | Chooses offline packs and light pages, sizes the roadmap. Never changes a score |
| 3 Goal | Target role, skills already held | Picks the first challenge and the roadmap. A held skill counts only after it is proven |
| 4 Profile | Headline, summary, education, up to 6 projects, links, resume readiness | Private profile text. See section 4 |
| 5 Privacy | Access options (untimed, voice, large text), share name with college, review | Name sharing is off by default |

Finishing sends one `PATCH /learners/me` with `profileComplete: true`, then opens the first challenge.

## 4. Profile builder

Everything in step 4 is optional and private to the learner. Recruiters never see it, and the college name is never shown on a credential.

| Way to fill it | How it works | Saved |
|---|---|---|
| Scan a resume | PDF or photo up to 4 MB, read once by a language model (`POST /profile/resume-scan`) | Nothing until the learner reviews it. Empty fields are filled; typed text is never overwritten. The file is not stored |
| LinkedIn | LinkedIn does not allow other sites to read profiles. The learner uploads the profile "Save to PDF" export or pastes the text; the same scanner reads it | Same as above |
| GitHub | The learner enters a username. One call lists public repositories (`POST /profile/github-import`) and keeps only title, one-line summary, main language and topics, and link. Forks are skipped. Code is not downloaded | Only the projects the learner ticks, in the database. Later views read from the database and never call GitHub again |
| By hand | Typed in the form | On finish |

Projects show as a title with a source badge (Typed, From resume, GitHub). Clicking a title opens its summary, languages and link. At most 6 are kept.

Resume readiness is a checklist (headline, summary, education, a described project, a number or result in a project, a link, three skills). It is guidance only and never changes a skill level.

## 5. After the profile

1. **Challenge.** Pick a skill, solve an adaptive task, then explain the answer. Offline packs work on weak connections.
2. **Result.** "Why this level" shows the rubric lines that were met, with quotes. A learner can ask a person to review any level.
3. **Credential.** A signed credential with a share link and QR code, valid without login.
4. **Roadmap and learning.** Weekly plan to the target role, a library of topics with short timed checks, and project proof from a GitHub repository.
5. **Public verify.** Anyone opens the link and sees Valid, Revoked or Tampered, with the signature checked in the browser.

## 5b. Jobs and applications

| Step | What the learner does | What the system does |
|---|---|---|
| Browse | Opens Jobs | `GET /jobs` lists open jobs from verified (admin-approved) employers, best fit first. Fit and the "must-haves met" count use proven skill levels only. Skills the learner is short of show in amber |
| Apply | Optionally writes a short note, ticks the consent box, presses Apply | `POST /jobs/:id/apply` creates a pipeline entry with consent already accepted, so the recruiter can see the learner's name and email for that job only. A second apply is refused. The college name is never shared |
| Track | Opens Applications | `GET /applications/me` shows the stage (applied, invited, interviewing, offered, hired, closed), who started it, and the recruiter's reason after a rejection |
| Withdraw | Presses Withdraw | The entry is closed as "Withdrawn by the candidate" and kept, so the recruiter's counts stay honest |
| Recruiter side | Sees the applicant in the job's pipeline | Applicants appear in the first column with the learner's note and contact; stages move as before. Invites from recruiters still work and stay under Invites |

Applying needs a finished profile. Integrity signals and the college never enter fit or the application.

## 6. Data kept at sign up and profile

| Data | Where | Who can see it |
|---|---|---|
| Email, password hash | `users` | Nobody (hash is never returned) |
| Name, profile text, projects, links | `learners.profile`, `learners.displayName` | The learner. The college sees the name only if the learner allowed it |
| Anonymous name `Candidate NNNN` | `learners.pseudonym` | Recruiters and credentials |
| Consent time | `learners.consentAt` | Admin audit only |
| Resume file or pasted text | Not stored | Sent once to the model, then discarded |
