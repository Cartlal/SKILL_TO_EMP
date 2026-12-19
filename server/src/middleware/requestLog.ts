import type { RequestHandler } from 'express';

/**
 * One line per request: method, path, status, time. Bodies, query strings and cookies are
 * never logged, so passwords and tokens cannot leak into the console.
 */
export const requestLog: RequestHandler = (req, res, next) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
};
