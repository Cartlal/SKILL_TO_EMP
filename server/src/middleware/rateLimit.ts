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

/** Resume reads call the model, so each address gets a small hourly allowance. */
export const resumeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: limitReached
});

/** Sign-ups per address: stops a script from filling the user table. */
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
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
