import { Router, type RequestHandler } from 'express';
import type { Access, RouteSpec } from '../contract/routes.js';
import { HttpError, notImplemented, ok } from '../lib/http.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

function guards(access: Access): RequestHandler[] {
  if (access === 'public') return [];
  if (access === 'any') return [requireAuth];
  return [requireAuth, requireRole(...access)];
}

function validators(spec: RouteSpec): RequestHandler[] {
  const list: RequestHandler[] = [];
  if (spec.params) list.push(validate(spec.params, 'params'));
  if (spec.query) list.push(validate(spec.query, 'query'));
  if (spec.body) list.push(validate(spec.body, 'body'));
  return list;
}

/**
 * Answers with the fixture, after checking it against the response schema. A fixture that no
 * longer matches the contract fails loudly here instead of silently misleading the frontend.
 */
function stubHandler(spec: RouteSpec): RequestHandler {
  return (req, res, next) => {
    res.setHeader('X-Stub', `replaced in ${spec.phase}`);
    if (!spec.stub) return next(notImplemented(`${spec.produces ?? 'This'} output arrives in ${spec.phase}`));
    const data = spec.stub(req);
    if (spec.produces === 'csv') {
      res.type('text/csv').attachment(spec.path.split('/').pop() ?? 'export.csv').send(data);
      return;
    }
    const checked = spec.response?.safeParse(data);
    if (checked && !checked.success) {
      console.error(`Stub ${spec.method.toUpperCase()} ${spec.path} breaks its schema:`, checked.error.issues);
      return next(new HttpError(500, 'STUB_SCHEMA', `Stub for ${spec.path} does not match the contract`));
    }
    ok(res, checked ? checked.data : data, spec.stubStatus ?? 200);
  };
}

/** Mounts every `stub` route from the registry with the same guards and validation as a real one. */
export function createStubRouter(routes: RouteSpec[]): Router {
  const router = Router();
  for (const spec of routes.filter((r) => r.status === 'stub')) {
    router[spec.method](spec.path, ...guards(spec.access), ...validators(spec), stubHandler(spec));
  }
  return router;
}
