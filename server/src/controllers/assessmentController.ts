import type { Request, Response } from 'express';
import type { SyncBody } from 'shared';
import { asyncHandler, ok } from '../lib/http.js';
import type { AssessmentService } from '../services/assessment/assessmentService.js';
import type { AuthService } from '../services/auth/authService.js';
import { ownLearnerId } from './learnerController.js';

export function createAssessmentController(assessments: AssessmentService, auth: AuthService) {
  const id = (req: Request) => String(req.params.id);
  return {
    start: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await assessments.start(await ownLearnerId(req, auth), req.body as { skillId: string; untimed?: boolean }), 201);
    }),
    skills: asyncHandler(async (_req: Request, res: Response) => {
      ok(res, await assessments.availableSkills());
    }),
    next: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await assessments.next(await ownLearnerId(req, auth), id(req)));
    }),
    run: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await assessments.run(await ownLearnerId(req, auth), id(req), (req.body as { code: string }).code));
    }),
    offlinePack: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await assessments.offlinePack(await ownLearnerId(req, auth)));
    }),
    sync: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await assessments.sync(await ownLearnerId(req, auth), req.body as SyncBody));
    }),
    submit: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await assessments.submit(await ownLearnerId(req, auth), id(req), req.body as Record<string, never>));
    })
  };
}
