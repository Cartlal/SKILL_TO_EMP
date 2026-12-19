import 'dotenv/config';
import fs from 'node:fs';
import { generateIssuerKey, loadIssuerKey } from '../services/credential/keys.js';

/** Creates the issuer key once. With --force it replaces it, which invalidates every issued credential. */
const file = process.env.ISSUER_PRIVATE_KEY_PATH ?? 'keys/issuer_ed25519.pem';
if (fs.existsSync(file) && !process.argv.includes('--force')) {
  console.log(`Key already exists (${loadIssuerKey(file).kid}). Use --force to replace it.`);
} else {
  generateIssuerKey(file);
  console.log(`New issuer key ${loadIssuerKey(file).kid} written to ${file}`);
}
