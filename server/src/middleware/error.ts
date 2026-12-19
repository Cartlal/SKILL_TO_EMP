import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../lib/http.js';

/** 404 for any /api path that no router handled. */
export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: { message: `No route for ${req.method} ${req.path}`, code: 'NOT_FOUND' }
  });
};

/**
 * Turns every thrown error into the error envelope. Unknown errors become a generic 500 so
 * stack traces, query text and secrets never reach the client.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      success: false,
      error: { message: err.message, code: err.code, details: err.details }
    });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ success: false, error: { message: 'Body is not valid JSON', code: 'BAD_JSON' } });
    return;
  }
  console.error('Unhandled error:', err instanceof Error ? err.stack : err);
  res.status(500).json({ success: false, error: { message: 'Something went wrong', code: 'INTERNAL' } });
};
