import { Assessment } from '../models/Assessment.js';
import { Attempt } from '../models/Attempt.js';
import { Challenge } from '../models/Challenge.js';
import { Learner } from '../models/Learner.js';
import { Role } from '../models/Role.js';
import { Skill } from '../models/Skill.js';
import { SkillProfile } from '../models/SkillProfile.js';
import { EvalCache, ReviewRequest } from '../models/Support.js';
import { User } from '../models/User.js';
import { createAssessmentService } from './assessment/assessmentService.js';
import { createAuthService } from './auth/authService.js';
import { runCode } from './runner/runner.js';
import { createGeminiClient, type LlmClient } from './evaluator/gemini.js';
import { createScoringService } from './scoring/scoringService.js';
import { createRoleService } from './catalog/roleService.js';
import { createLearnerService } from './learner/learnerService.js';

/** Builds every service with its real collaborators. Tests can build them with fakes instead. */
export function createServices(config: { jwtSecret: string; llm: { apiKey?: string; model: string; timeoutMs: number } }) {
  // No key means the keyword rubric scores everything; the API still works.
  const llm: LlmClient | null = config.llm.apiKey ? createGeminiClient({ ...config.llm, apiKey: config.llm.apiKey }) : null;
  const scoring = createScoringService({ attempts: Attempt, challenges: Challenge, profiles: SkillProfile, evalCache: EvalCache, reviews: ReviewRequest, llm });
  return {
    scoring,
    auth: createAuthService({ users: User, jwtSecret: config.jwtSecret }),
    learners: createLearnerService({ learners: Learner, roles: Role }),
    roles: createRoleService({ roles: Role, skills: Skill }),
    assessments: createAssessmentService({ assessments: Assessment, attempts: Attempt, challenges: Challenge, runCode, scoring })
  };
}

export type Services = ReturnType<typeof createServices>;
