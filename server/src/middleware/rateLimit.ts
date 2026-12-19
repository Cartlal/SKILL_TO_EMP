import { rateLimit } from 'express-rate-limit';

const limitReached = {
  success: false,
  error: { message: 'Too many requests, try again in a few minutes', code: 'RATE_LIMITED' }
};

/** General cap for every /api route. */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limitReached
});

/** Tighter cap on sign-in to slow password guessing. Successful sign-ins do not count. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limitReached
});
