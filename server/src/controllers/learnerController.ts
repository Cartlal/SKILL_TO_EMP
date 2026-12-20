import type { Request, Response } from 'express';
import type { GithubImportBody, LearnerPatch, ResumeScanBody } from 'shared';
import { asyncHandler, forbidden, ok } from '../lib/http.js';
import type { AuthService } from '../services/auth/authService.js';
import type { ResumeService } from '../services/profile/resumeService.js';
import type { LearnerService } from '../services/learner/learnerService.js';

/** Finds the signed-in user's learner profile id, or rejects when the user has none. */
export async function ownLearnerId(req: Request, auth: AuthService): Promise<string> {
  const user = await auth.me(req.session?.sub ?? '');
  if (!user.learnerId) throw forbidden('This account has no learner profile');
  return user.learnerId;
}

export function createLearnerController(learners: LearnerService, auth: AuthService, resume: ResumeService) {
  return {
    getMe: asyncHandler(async (req: Request, res: Response) => {
      ok(res, { learner: await learners.getSelf(await ownLearnerId(req, auth)) });
    }),

    scanResume: asyncHandler(async (req: Request, res: Response) => {
      await ownLearnerId(req, auth);
      ok(res, await resume.scan(req.body as ResumeScanBody));
    }),

    githubImport: asyncHandler(async (req: Request, res: Response) => {
      await ownLearnerId(req, auth);
      ok(res, await resume.githubImport((req.body as GithubImportBody).username));
    }),

    patchMe: asyncHandler(async (req: Request, res: Response) => {
      const id = await ownLearnerId(req, auth);
      ok(res, { learner: await learners.updateSelf(id, req.body as LearnerPatch) });
    })
  };
}
