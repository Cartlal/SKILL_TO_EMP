/**
 * Production build. `tsc` alone cannot produce a runnable server here: the `shared` workspace is TypeScript
 * source and the sandbox worker is a plain .mjs file that tsc does not copy. This bundles the server and the
 * shared code into dist/index.js, keeps npm packages external (they are installed on the server), and copies
 * the worker next to it. Type errors are caught first by `npm run typecheck`.
 */
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const external = Object.keys(pkg.dependencies).filter((name) => name !== 'shared');

rmSync(new URL('../dist', import.meta.url), { recursive: true, force: true });
mkdirSync(new URL('../dist', import.meta.url), { recursive: true });

await build({
  entryPoints: [new URL('../src/index.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')],
  outfile: new URL('../dist/index.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: true,
  external,
  // ESM output has no require; some packages bundled from shared code do not need it, but keep it safe.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info'
});

cpSync(new URL('../src/services/runner/sandbox.worker.mjs', import.meta.url), new URL('../dist/sandbox.worker.mjs', import.meta.url));
console.log('Server built: dist/index.js and dist/sandbox.worker.mjs');
