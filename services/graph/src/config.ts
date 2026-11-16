import { readFileSync } from 'node:fs';
import { Neo4jHttpTransport } from './transport';

function secretFile(name: string): Buffer {
  const file = process.env[name]; if (!file) throw new Error(`${name} is required.`);
  const secret = readFileSync(file); if (!secret.length || secret.length > 16_384) throw new Error(`${name} has an invalid size.`);
  return secret;
}
export function readGraphConfiguration() {
  const signingKey = secretFile('PLATFORM_SIGNING_KEY_FILE');
  if (signingKey.length < 32) throw new Error('Platform signing key must contain at least 32 bytes.');
  const port = Number(process.env.GRAPH_PORT ?? 4101);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid graph service port.');
  return {
    signingKey, port,
    transport: new Neo4jHttpTransport(process.env.NEO4J_HTTP_URL ?? 'http://neo4j:7474', process.env.NEO4J_USER ?? 'neo4j',
      secretFile('NEO4J_PASSWORD_FILE').toString('utf8').trim(), process.env.NEO4J_DATABASE ?? 'neo4j'),
  };
}
