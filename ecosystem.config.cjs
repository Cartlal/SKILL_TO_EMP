/**
 * pm2 process file for the API. Run from the repository root on the server:
 *   pm2 start ecosystem.config.cjs   (first time)
 *   pm2 reload skill-to-emp-api      (after a new build)
 * Secrets stay in server/.env (JWT_SECRET, MONGODB_URI, GEMINI_API_KEY, DEMO_PASSWORD); only
 * non-secret deployment values are set here. Values in server/.env that are also set here are
 * overridden by this file.
 */
module.exports = {
  apps: [
    {
      name: 'skill-to-emp-api',
      cwd: __dirname + '/server',
      script: 'dist/index.js',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 5100,
        // Only nginx on the same machine can reach the API.
        HOST: '127.0.0.1',
        TRUST_PROXY: 1,
        CLIENT_ORIGIN: 'https://udyogsetu.nivasetu.info',
        PUBLIC_ORIGIN: 'https://udyogsetu.nivasetu.info'
      }
    }
  ]
};
