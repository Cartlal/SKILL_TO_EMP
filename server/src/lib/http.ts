import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** An error with an HTTP status and a stable machine-readable code for the client. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new HttpError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Sign in to continue') =>
  new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You do not have access to this') =>
  new HttpError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Not found') => new HttpError(404, 'NOT_FOUND', message);
export const notImplemented = (message: string) => new HttpError(501, 'NOT_IMPLEMENTED', message);

/** Sends the success envelope. */
export function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ success: true, data });
}

/** Wraps an async handler so a rejected promise reaches the error middleware (Express 4 does not). */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

/** A short heading from a prompt: its first line, cut at a word break so a code line is never chopped mid-expression. */
export function firstLine(text: string, max = 70): string {
  const line = text.split(/\r?\n/)[0]!.trim();
  if (line.length <= max) return line;
  return `${line.slice(0, line.lastIndexOf(' ', max) > 20 ? line.lastIndexOf(' ', max) : max).trimEnd()}...`;
}
