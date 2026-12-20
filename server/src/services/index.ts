import { Assessment } from '../models/Assessment.js';
import { Attempt } from '../models/Attempt.js';
import { Challenge } from '../models/Challenge.js';
import { Device } from '../models/Device.js';
import { EvalAnswer, ProbeRow } from '../models/KitReference.js';
import { Learner } from '../models/Learner.js';
import { AuditLog, Candidacy, RecruiterProfile, Credential, FairnessRun, Job, ProjectSubmission, Roadmap, Shortlist } from '../models/Platform.js';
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
import { SpotCheck } from '../models/SpotCheck.js';
import { LearningCheck, LearningProgress, LearningTopic, VideoAnswer, VideoQuestion, VideoSwitch } from '../models/Learning.js';
import { fetchTranscript } from './videoQuestions/transcript.js';
import { createRecommendService } from './learning/recommendService.js';
import { createVerificationService } from './verification/verificationService.js';
import { createJobService } from './jobs/jobService.js';
import { createVideoQuestionService } from './videoQuestions/videoQuestionService.js';
import { createLearningService } from './learning/learningService.js';
import { GeneratedQuestion } from '../models/GeneratedQuestion.js';
import { GeneratedChallenge } from '../models/GeneratedChallenge.js';
import { createCodeChallengeService } from './generation/codeChallengeService.js';
import { createQuestionGenerator } from './generation/questionGenerator.js';
import { createResumeService } from './profile/resumeService.js';
import { createSpotCheckService } from './spotcheck/spotCheckService.js';
import { createIntegrityService } from './integrity/integrityService.js';
import { createInstitutionService } from './institution/institutionService.js';
import { createLearnerService } from './learner/learnerService.js';
import { createProjectService } from './project/projectService.js';
import { Interview, MessageLog, Notification, Offer, QuestionSet, ResumeAnalysis, TalentEntry, TeamMember } from '../models/Hiring.js';
import { createHiringService } from './hiring/hiringService.js';
import { createReportService } from './hiring/reportService.js';
import { createRecruiterService } from './recruiter/recruiterService.js';
import { runCode } from './runner/runner.js';
import { createScoringService } from './scoring/scoringService.js';

export interface ServiceConfig {
  jwtSecret: string;
  llm: { apiKey?: string; model: string; timeoutMs: number };
  issuerKeyPath: string;
  publicOrigin: string;
  githubToken?: string;
  /** Let the model write project and learning questions. False keeps only the written ones. */
  generateQuestions?: boolean;
}

/** Builds every service with its real collaborators. Tests can build them with fakes instead. */
export function createServices(config: ServiceConfig) {
  // No key means the keyword rubric scores everything; the API still works.
  const llm: LlmClient | null = config.llm.apiKey ? createGeminiClient({ ...config.llm, apiKey: config.llm.apiKey }) : null;
  const scoring = createScoringService({ attempts: Attempt, challenges: Challenge, profiles: SkillProfile, evalCache: EvalCache, reviews: ReviewRequest, llm });
  const generator = createQuestionGenerator({ llm, cache: GeneratedQuestion, enabled: config.generateQuestions ?? true });
  const integrity = createIntegrityService({ devices: Device, attempts: Attempt });
  const spotChecks = createSpotCheckService({ spotChecks: SpotCheck, attempts: Attempt, evaluate: scoring.evaluateCached });
  const assessments = createAssessmentService({
    assessments: Assessment, attempts: Attempt, challenges: Challenge, learners: Learner, roles: Role, profiles: SkillProfile,
    jwtSecret: config.jwtSecret, runCode, scoring, integrity, spotChecks
  });
  const key = loadIssuerKey(config.issuerKeyPath);
  const credentials = createCredentialService({
    credentials: Credential, learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, audit: AuditLog, key, publicOrigin: config.publicOrigin
  });
  const home = createHomeService({
    learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, roadmaps: Roadmap, resources: Resource,
    challenges: Challenge, credentials: Credential, attempts: Attempt, startAssessment: assessments.start
  });
  const verification = createVerificationService({ profiles: RecruiterProfile, users: User, jobs: Job, candidacies: Candidacy, audit: AuditLog });
  const hiring = createHiringService({
    jobs: Job, candidacies: Candidacy, learners: Learner, users: User, skills: Skill, profiles: SkillProfile, company: RecruiterProfile, audit: AuditLog,
    notifications: Notification, interviews: Interview, messages: MessageLog, talent: TalentEntry, offers: Offer, team: TeamMember
  });
  const reports = createReportService({
    hiring, jobs: Job, candidacies: Candidacy, learners: Learner, users: User, skills: Skill, profiles: SkillProfile, company: RecruiterProfile, audit: AuditLog,
    interviews: Interview, offers: Offer, team: TeamMember, questionSets: QuestionSet, resumes: ResumeAnalysis
  });
  return {
    hiring,
    reports,
    scoring,
    integrity,
    spotChecks,
    learning: createLearningService({ topics: LearningTopic, progress: LearningProgress, checks: LearningCheck, evaluate: scoring.evaluateCached, generate: generator.learningCheck }),
    verification,
    recommend: createRecommendService({ skillRows: async (id) => (await home.skills(id)).skills, topics: LearningTopic, progress: LearningProgress, questions: VideoQuestion, answers: VideoAnswer }),
    auditWriter: AuditLog,
    jobs: createJobService({ onApplied: (a) => hiring.notifyCompany(a.ownerId, { kind: 'application', title: `New application for ${a.title}`, body: `${a.pseudonym} applied`, link: '/recruiter/applications' }), jobs: Job, candidacies: Candidacy, learners: Learner, users: User, roles: Role, skills: Skill, profiles: SkillProfile, credentials: Credential, roadmaps: Roadmap, audit: AuditLog, isApproved: verification.isApproved, companyOf: verification.companyOf }),
    videoQuestions: createVideoQuestionService({ topics: LearningTopic, questions: VideoQuestion, answers: VideoAnswer, switches: VideoSwitch, llm, transcripts: fetchTranscript }),
    assessments,
    codeChallenges: createCodeChallengeService({ llm, enabled: config.generateQuestions ?? true, skills: Skill, challenges: Challenge, drafts: GeneratedChallenge, audit: AuditLog, runCode }),
    credentials,
    resume: createResumeService({ skills: Skill }),
    auth: createAuthService({ users: User, learners: Learner, roles: Role, jwtSecret: config.jwtSecret }),
    learners: createLearnerService({ learners: Learner, roles: Role }),
    roles: createRoleService({ roles: Role, skills: Skill }),
    home,
    recruiter: createRecruiterService({
      learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, credentials: Credential, attempts: Attempt,
      shortlists: Shortlist, spotChecks: SpotCheck, audit: AuditLog, signatureValid: credentials.signatureValid
    }),
    institution: createInstitutionService({ learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, credentials: Credential, audit: AuditLog, challenges: Challenge }),
    admin: createAdminService({
      learners: Learner, roles: Role, skills: Skill, profiles: SkillProfile, challenges: Challenge, attempts: Attempt, reviews: ReviewRequest,
      audit: AuditLog, fairnessRuns: FairnessRun, evalAnswers: EvalAnswer, probeRows: ProbeRow, evaluate: scoring.evaluateCached, rescore: scoring.rescore
    }),
    projects: createProjectService({
      projects: ProjectSubmission, skills: Skill, evaluate: scoring.evaluateCached, runCode,
      recordEvidence: scoring.recordEvidence, githubToken: config.githubToken, generator
    })
  };
}

export type Services = ReturnType<typeof createServices>;
