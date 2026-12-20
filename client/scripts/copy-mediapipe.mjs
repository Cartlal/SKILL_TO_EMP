/**
 * Copies the MediaPipe face-detection runtime out of node_modules into public/mediapipe so the exam camera check
 * is served from our own domain (no third-party CDN at exam time). The model file itself is committed.
 * Runs before `dev` and `build`.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const candidates = [join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm'), join(here, '..', 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')];
const from = candidates.find((dir) => existsSync(dir));
const to = join(here, '..', 'public', 'mediapipe');

if (!from) {
  console.error('copy-mediapipe: @mediapipe/tasks-vision is not installed. Run npm install first.');
  process.exit(1);
}
mkdirSync(to, { recursive: true });
let copied = 0;
for (const name of readdirSync(from)) {
  if (!name.startsWith('vision_wasm')) continue;
  copyFileSync(join(from, name), join(to, name));
  copied += 1;
}
console.log(`copy-mediapipe: ${copied} runtime files copied to public/mediapipe`);
