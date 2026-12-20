import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  /** Address to listen on. Behind nginx on the server this is 127.0.0.1, so the API is not reachable directly. Empty means all addresses. */
  HOST: z.string().default(''),
  /** How many reverse proxies sit in front (nginx is 1). Needed for the real client address and secure cookies. */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  /** The public address of the web app, used in verify links and QR codes. Defaults to the first CLIENT_ORIGIN. */
  PUBLIC_ORIGIN: z.string().url().optional(),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default('gemini-3.5-flash-lite'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  DEMO_PASSWORD: z.string().min(8).optional(),
  ISSUER_PRIVATE_KEY_PATH: z.string().default('keys/issuer_ed25519.pem'),
  GITHUB_TOKEN: z.string().optional(),
  /** 'false' turns off model-written questions; the written bank and templates are used instead. */
  GENERATE_QUESTIONS: z.enum(['true', 'false']).default('true')
});

export type Env = z.infer<typeof envSchema>;

/** Reads and checks the environment once at start-up. Fails fast with every problem listed. */
function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    console.error(`Invalid environment in server/.env:\n${problems.join('\n')}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();

/** CLIENT_ORIGIN may hold several origins separated by commas. */
export const allowedOrigins = env.CLIENT_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
