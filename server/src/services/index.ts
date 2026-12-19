import { Assessment } from '../models/Assessment.js';
import { Attempt } from '../models/Attempt.js';
import { Challenge } from '../models/Challenge.js';
import { EvalAnswer, ProbeRow } from '../models/KitReference.js';
import { Learner } from '../models/Learner.js';
import { AuditLog, Credential, FairnessRun, ProjectSubmission, Roadmap, Shortlist } from '../models/Platform.js';
import { Resource } from '../models/Resource.js';
import { Role } from '../models/Role.js';
import { Skill } from '../models/Skill.js';
import { SkillProfile } from '../models/SkillProfile.js';
import { EvalCache, ReviewRequest } from '../models/Support.js';
import { User } from '../models/User.js';
import { createAdminService } from './admin/adminService.js';
import { createAssessmentService } from './assessment/assessmentService.js';
import { createAuthService } from './auth/authService.js';
import { createRoleService } from './catalog/roleService.js';
import { createCredentialService } from './credential/credentialService.js';
import { loadIssuerKey } from './credential/keys.js';
import { createGeminiClient, type LlmClient } from './evaluator/gemini.js';
import { createHomeService } from './home/homeService.js';
import { createInstitutionService } from './institution/institutionService.js';
import { createLearnerService } from './learner/learnerService.js';
import { createProjectService } from './project/projectService.js';
import { createRecruiterService } from './recruiter/recruiterService.js';
import { runCode } from './runner/runner.js';
import { createScoringService } from './scoring/scoringService.js';

export interface ServiceConfig {
  jwtSecret: string;
  llm: { apiKey?: string; model: string; timeoutMs: number };
  issuerKeyPath: string;
  publicOrigin: string;
  githubToken?: string;
}

/** Builds every service with its real collaborators. Tests can build them with fakes instead. */
export function createServices(config: ServiceConfig) {
  // No key means the keyword rubric scores everything; the API still works.
  const llm: LlmClient | null = config.llm.apiKey ? createGeminiClient({ ...config.llm, apiKey: config.llm.apiKey }) : null;
  const scoring = createScoringService({ attempts: Attempt, challenges: Challenge, profiles: SkillProfile, evalCache: EvalCache, reviews: ReviewRequest, llm });
  const assessments = createAssessmentService({ assessments: Assessment, attempts: Attempt, challenges: Challenge, runCode, scoring });
  const key = loadIssuerKey(config.issuerKeyPath);
  const credentials = createCredentialService({
    credentials: Credential, learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, audit: AuditLog, key, publicOrigin: config.publicOrigin
  });
  return {
    scoring,
    assessments,
    credentials,
    auth: createAuthService({ users: User, jwtSecret: config.jwtSecret }),
    learners: createLearnerService({ learners: Learner, roles: Role }),
    roles: createRoleService({ roles: Role, skills: Skill }),
    home: createHomeService({
      learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, roadmaps: Roadmap, resources: Resource,
      challenges: Challenge, credentials: Credential, startAssessment: assessments.start
    }),
    recruiter: createRecruiterService({
      learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, credentials: Credential, attempts: Attempt,
      shortlists: Shortlist, audit: AuditLog, signatureValid: credentials.signatureValid
    }),
    institution: createInstitutionService({ learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, credentials: Credential, audit: AuditLog, challenges: Challenge }),
    admin: createAdminService({
      learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, challenges: Challenge, attempts: Attempt, reviews: ReviewRequest,
      audit: AuditLog, fairnessRuns: FairnessRun, evalAnswers: EvalAnswer, probeRows: ProbeRow, evaluate: scoring.evaluateCached
    }),
    projects: createProjectService({
      projects: ProjectSubmission, skills: Skill, evaluate: scoring.evaluateCached, runCode,
      recordEvidence: scoring.recordEvidence, githubToken: config.githubToken
    })
  };
}

export type Services = ReturnType<typeof createServices>;
