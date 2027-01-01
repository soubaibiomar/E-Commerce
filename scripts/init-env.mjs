// Creates .env from .env.example and fills empty secrets with random values.
// Values that are already set are never changed or printed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const SECRETS = ['N8N_SERVICE_TOKEN', 'PAYMENT_WEBHOOK_SECRET', 'N8N_ENCRYPTION_KEY'];
const root = new URL('../', import.meta.url);
const example = readFileSync(new URL('.env.example', root), 'utf8');
const target = new URL('.env', root);
const lines = (existsSync(target) ? readFileSync(target, 'utf8') : example).trimEnd().split(/\r?\n/);

for (const name of SECRETS) {
  const at = lines.findIndex((line) => line.startsWith(`${name}=`));
  if (at >= 0 && lines[at].length > name.length + 1) continue;
  const line = `${name}=${randomBytes(32).toString('hex')}`;
  if (at >= 0) lines[at] = line;
  else lines.push(line);
  console.log(`${name}: generated`);
}
writeFileSync(target, lines.join('\n') + '\n', { mode: 0o600 });
console.log('.env is ready.');
