import type { Request, Response } from 'express';
import { asyncHandler, ok } from '../lib/http.js';
import { Attempt } from '../models/Attempt.js';
import { Challenge } from '../models/Challenge.js';
import type { AuthService } from '../services/auth/authService.js';
import { buildResult, type ScoringService } from '../services/scoring/scoringService.js';
import { ownLearnerId } from './learnerController.js';

export function createResultController(scoring: ScoringService, auth: AuthService) {
  return {
    result: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await buildResult({ attempts: Attempt, challenges: Challenge }, await ownLearnerId(req, auth), String(req.params.id)));
    }),
    why: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await scoring.why(await ownLearnerId(req, auth), String(req.params.skillId)));
    }),
    review: asyncHandler(async (req: Request, res: Response) => {
      ok(res, await scoring.createReview(await ownLearnerId(req, auth), req.body as { skillId: string; reason: string }), 201);
    })
  };
}
