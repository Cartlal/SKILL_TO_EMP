import mongoose from 'mongoose';
import { createApp } from './app.js';
import { allowedOrigins, env } from './config/env.js';
import { createServices } from './services/index.js';

/** Hides the user name and password in a connection string before it is printed. */
function maskUri(uri: string): string {
  return uri.replace(/\/\/[^@/]+@/, '//***@');
}

async function start(): Promise<void> {
  const app = createApp(createServices({
    jwtSecret: env.JWT_SECRET,
    llm: { apiKey: env.GEMINI_API_KEY || undefined, model: env.LLM_MODEL, timeoutMs: env.LLM_TIMEOUT_MS },
    issuerKeyPath: env.ISSUER_PRIVATE_KEY_PATH,
    publicOrigin: env.PUBLIC_ORIGIN ?? allowedOrigins[0] ?? 'http://localhost:5173',
    githubToken: env.GITHUB_TOKEN || undefined,
    generateQuestions: env.GENERATE_QUESTIONS === 'true'
  }), {
    allowedOrigins,
    secureCookies: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY
  });

  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected (${maskUri(env.MONGODB_URI).split('?')[0]})`);
  } catch (err) {
    // Start anyway: /api/health then reports db "disconnected" instead of the API being down.
    console.warn('MongoDB not reachable, starting without it:', (err as Error).message);
  }
  const onListen = () => console.log(`API listening on http://${env.HOST || 'localhost'}:${env.PORT}`);
  if (env.HOST) app.listen(env.PORT, env.HOST, onListen);
  else app.listen(env.PORT, onListen);
}

void start();
