import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, stat, chmod } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const destination = process.env.PLATFORM_SECRETS_DIRECTORY
  ? path.resolve(process.env.PLATFORM_SECRETS_DIRECTORY)
  : path.join(repository, '.local-secrets');
await mkdir(destination, { recursive: true, mode: 0o700 });
await chmod(destination, 0o700);

async function secret(name, value, validate) {
  const target = path.join(destination, name);
  try {
    const file = await open(target, 'wx', 0o600);
    try { await file.writeFile(value, 'utf8'); } finally { await file.close(); }
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const info = await stat(target);
    if (!info.isFile() || (info.mode & 0o077) !== 0) throw new Error(`${name} must be a regular file with mode 0600.`);
  }
  const saved = await readFile(target, 'utf8');
  if (!validate(saved)) throw new Error(`${name} has invalid content. Back up existing deployment credentials before replacing it.`);
  return saved;
}

const isHex = value => /^[a-f0-9]{64}$/.test(value);
await secret('platform-signing-key', randomBytes(32).toString('hex'), isHex);
await secret('temporal-postgres-password', randomBytes(32).toString('hex'), isHex);
const neo4jPassword = await secret('neo4j-password', randomBytes(32).toString('hex'), isHex);
await secret('neo4j-auth', `neo4j/${neo4jPassword}`, value => value === `neo4j/${neo4jPassword}`);
console.log('Prepared four independent local service secret files with private permissions. Existing credentials were preserved.');
console.log('Local Compose is a non-confidential development deployment; it does not provide hardware attestation.');
