# SKILL_TO_EMP

A learner solves an adaptive challenge in English or Kannada and explains it. The platform scores it with a visible rubric, signs the result as a credential that verifies without login, shows a week-by-week roadmap to a chosen job, and lets recruiters search by proven skill with the college name hidden.

Stack: TypeScript, React (Vite) PWA, Node/Express, MongoDB.

## Layout

```
client/   React + Vite PWA (TypeScript) (learner, recruiter, institution, verify, admin pages)
server/   Express API in TypeScript (routes, models, services, seed data)
shared/   Zod schemas and types used by both client and server
docs/     Plan, architecture diagrams, rubric and fairness notes
```

Current plan (scope, out of scope, tech stack, standards): [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md)
Original build plan: [docs/PLAN.md](docs/PLAN.md)

## Getting started

```powershell
npm install
copy server\.env.example server\.env
npm run dev:server   # http://localhost:5000
npm run dev:client   # http://localhost:5173
```

Needs Node 20+ and a local `mongod` (or a MongoDB Atlas URI in `server/.env`).
All data is mock data; no real personal data belongs in this repo.
