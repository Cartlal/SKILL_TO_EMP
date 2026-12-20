import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { requestLog } from './middleware/requestLog.js';
import { createApiRouter } from './routes/api.js';
import type { Services } from './services/index.js';

export interface AppConfig {
  allowedOrigins: string[];
  secureCookies: boolean;
  /** Number of reverse proxies in front of the API; 0 when it is reached directly. */
  trustProxy?: number;
}

/** Builds the Express app without connecting or listening, so tests can mount it directly. */
export function createApp(services: Services, config: AppConfig): Express {
  const app = express();
  app.disable('x-powered-by');
  // Behind nginx the client address is in X-Forwarded-For. Without this every visitor shares one rate limit bucket.
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: config.allowedOrigins, credentials: true }));
  app.use(requestLog);
  // A resume file arrives as base64 in JSON, so this one route may be larger. Every other route keeps the small limit.
  app.use('/api/profile/resume-scan', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());

  app.use('/api', apiLimiter, createApiRouter(services, config.secureCookies));
  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
