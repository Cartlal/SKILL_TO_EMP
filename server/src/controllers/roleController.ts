import type { Request, Response } from 'express';
import { asyncHandler, ok } from '../lib/http.js';
import type { RoleService } from '../services/catalog/roleService.js';

export function createRoleController(roles: RoleService) {
  return {
    list: asyncHandler(async (_req: Request, res: Response) => {
      ok(res, { roles: await roles.list() });
    }),
    // The id is already checked against /^J\d{2}$/ by the validate middleware on the route.
    get: asyncHandler(async (req: Request, res: Response) => {
      ok(res, { role: await roles.get(String(req.params.id)) });
    })
  };
}
