import { Assessment } from '../models/Assessment.js';
import { Attempt } from '../models/Attempt.js';
import { Challenge } from '../models/Challenge.js';
import { Learner } from '../models/Learner.js';
import { Role } from '../models/Role.js';
import { Skill } from '../models/Skill.js';
import { User } from '../models/User.js';
import { createAssessmentService } from './assessment/assessmentService.js';
import { createAuthService } from './auth/authService.js';
import { runCode } from './runner/runner.js';
import { createRoleService } from './catalog/roleService.js';
import { createLearnerService } from './learner/learnerService.js';

/** Builds every service with its real collaborators. Tests can build them with fakes instead. */
export function createServices(config: { jwtSecret: string }) {
  return {
    auth: createAuthService({ users: User, jwtSecret: config.jwtSecret }),
    learners: createLearnerService({ learners: Learner, roles: Role }),
    roles: createRoleService({ roles: Role, skills: Skill }),
    assessments: createAssessmentService({ assessments: Assessment, attempts: Attempt, challenges: Challenge, runCode })
  };
}

export type Services = ReturnType<typeof createServices>;
