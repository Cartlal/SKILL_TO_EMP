# Jobs, matches and consent-based invites

Recruiter screens: `/recruiter/jobs` (post and list) and `/recruiter/jobs/:id` (matches and pipeline). Learner screen: `/learner/invites`.

## Flow
1. **Post a job**: title, a role to start from, skills with a minimum level, each marked must-have or nice-to-have, optional work languages and openings.
2. **Matches** (`GET /recruiter/jobs/:id/matches`): every candidate with at least one of the job's skills proven, ranked by must-haves met, then fit. Must-haves count double in the fit. Names stay hidden. "Verified credentials only" is on by default.
3. **Skill gap** (`.../matches/:pseudonym/gap`): per skill, what the candidate has and what the job needs, and the week of the candidate's own learning plan that covers each missing skill. "Could be ready in N weeks" appears only when every missing skill is on their plan. It is a plan, not a promise. Each view is written to the audit log.
4. **Pipeline**: shortlisted, invited, interviewing, offered, hired, rejected, with a private note per candidate and a required reason for a rejection.
5. **Invite** (`POST .../pipeline/:pseudonym/invite`): a message of at least 10 characters. The candidate sees it in `/learner/invites` with what would be shared (name and email) and accepts or declines. One invite per candidate per job.
6. **Consent**: the recruiter sees a name and email only after the candidate accepts, for that job only. Moving a candidate to interviewing, offered or hired needs that consent; the server refuses with 409 otherwise. Sending an invite and revealing contact details are audit entries.

## Limits
- Matches use proven skills only, as the rest of the platform does; claimed skills never count.
- A declined invite moves the candidate to rejected with the reason "Candidate declined the invite" and cannot be re-sent.
- Not built yet: team accounts, saved searches with alerts, comparing candidates side by side, bias check on a recruiter's own decisions.
