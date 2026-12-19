import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { HttpError } from '../lib/http.js';

type Part = 'body' | 'query' | 'params';

/**
 * Validates one part of the request against a shared Zod schema and replaces it with the
 * parsed value (trimmed, lower-cased, defaults filled). Failures return 422 with field issues.
 */
export function validate(schema: ZodTypeAny, part: Part = 'body'): RequestHandler {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[part]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      next(new HttpError(422, 'VALIDATION', 'Some fields are not valid', details));
      return;
    }
    if (part === 'query') {
      // Express 4 lets req.query be reassigned; the parsed value keeps coerced types.
      Object.defineProperty(req, 'query', { value: parsed.data, writable: true });
    } else {
      req[part] = parsed.data;
    }
    next();
  };
}
