# Deployment

How the app runs on the server at `https://udyogsetu.nivasetu.info`, what each setting does, and how to update it.

## 1. Layout

| Part | Value |
|---|---|
| Web app (static files) | `https://udyogsetu.nivasetu.info`, served by nginx from `client/dist` |
| API | `https://udyogsetu.nivasetu.info/api`, nginx proxies `/api` to `127.0.0.1:5100` |
| Health check | `GET https://udyogsetu.nivasetu.info/api/health` |
| API process | pm2 app `skill-to-emp-api`, started from [ecosystem.config.cjs](../ecosystem.config.cjs) |
| Code on the server | `/opt/apps/SKILL-TO-EMP` |
| Secrets | `/opt/apps/SKILL-TO-EMP/server/.env` (never in git) |
| Logs | `pm2 logs skill-to-emp-api`, `/var/log/nginx/skill-to-emp.*.log` |

The API listens on port 5100 bound to `127.0.0.1`, so it cannot be reached from outside except through nginx. The web app and the API share one origin, so the session cookie is first-party and no cross-site settings are needed.

## 2. Settings

Secrets and per-machine values go in `server/.env`. The pm2 file sets only the non-secret deployment values, and it overrides `.env` for those.

| Variable | Production value | Why |
|---|---|---|
| `NODE_ENV` | `production` | Turns on secure (https only) cookies |
| `PORT` | `5100` | The port nginx forwards to |
| `HOST` | `127.0.0.1` | Listen on the local machine only |
| `TRUST_PROXY` | `1` | One proxy (nginx) is in front. Without it every visitor shares one rate-limit bucket and the real client address is lost |
| `CLIENT_ORIGIN` | `https://udyogsetu.nivasetu.info` | The only origin the API accepts for cross-origin calls. Comma-separate to allow more |
| `PUBLIC_ORIGIN` | `https://udyogsetu.nivasetu.info` | Used in credential verify links and QR codes. Defaults to the first `CLIENT_ORIGIN` |
| `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `DEMO_PASSWORD` | in `server/.env` | Secrets |
| `ISSUER_PRIVATE_KEY_PATH` | `keys/issuer_ed25519.pem` | Relative to `server/`. Back this file up: losing it means old credentials can no longer be checked |

## 3. The nginx rules the app needs

The existing nginx site already works; these are the rules the app depends on, for checking it.

```nginx
server {
  server_name udyogsetu.nivasetu.info;
  root /opt/apps/SKILL-TO-EMP/client/dist;

  location /api/ {
    proxy_pass http://127.0.0.1:5100;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;          # model scoring and code generation can take up to 30 s
  }

  location / {
    try_files $uri /index.html;      # the app is a single page app
  }
  location = /sw.js { add_header Cache-Control "no-cache"; }          # a new version must reach users
  location = /index.html { add_header Cache-Control "no-cache"; }
}
```

`X-Forwarded-Proto` matters: the API only sets secure cookies when it knows the request came over https.

## 4. Update steps

On the server, from `/opt/apps/SKILL-TO-EMP`:

```bash
git pull origin main
npm ci
npm run build --workspace server    # type check, then bundles server/dist/index.js and the sandbox worker
npm run build --workspace client    # writes client/dist, which nginx serves
pm2 reload skill-to-emp-api
curl -s https://udyogsetu.nivasetu.info/api/health
```

First time only: `pm2 start ecosystem.config.cjs && pm2 save`. The learning topic library is loaded once with `npm run seed:learning --workspace server`. `npm run seed` wipes the database and must not be run on a live system.

## 5. Why the server is bundled

`tsc` alone cannot make a runnable server in this repository: the `shared` code is TypeScript source and the sandbox worker is a plain `.mjs` file that `tsc` does not copy. `server/scripts/build.mjs` bundles the server and `shared` into `dist/index.js`, keeps npm packages external, and copies the worker next to it. The bundle was run with `NODE_ENV=production`, `HOST=127.0.0.1` and port 5100, and the full smoke test (72 routes) passed against it.

## 6. Desktop exam app

The release build loads the hosted site (`frontendDist` in `desktop/src-tauri/tauri.conf.json`) instead of bundled files. This keeps the session cookie first-party: a bundled page would call the API from a different origin, and the browser would not send the `SameSite=Lax` cookie. The desktop commands (`device_info`, `scan_environment`, `start_exam`, `end_exam`) are granted only to `https://udyogsetu.nivasetu.info` and the local dev server, in `capabilities/default.json`. Dev runs (`cargo run`) still load `http://localhost:5173`.

Build: `cd desktop && cargo build -p skill-to-emp-exam --release`. The program is `desktop/target/release/skill-to-emp-exam.exe`. It needs the WebView2 runtime on Windows.

## 7. Checks after a deploy

1. `GET /api/health` returns `"db":"connected"`.
2. Sign in as a demo account in the browser. The `ste_session` cookie shows `Secure` and `HttpOnly`.
3. `GET https://udyogsetu.nivasetu.info/api/verify/cred_8f2a91` answers without sign-in, and the QR on a credential opens the same host.
4. Ten failed sign-ins from one address lock only that address, not everyone (this checks `TRUST_PROXY`).
5. Run the smoke test against the live address: `npm run smoke --workspace server -- https://udyogsetu.nivasetu.info`.
