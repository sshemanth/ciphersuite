import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { readGraphConfiguration } from './config';
import type { GraphTransport } from './transport';

export async function migrateGraph(transport: GraphTransport): Promise<void> {
  const schema = await readFile(new URL('../cypher/001-schema.cypher', import.meta.url), 'utf8');
  const statements = schema.split(';').map(statement => statement.trim()).filter(Boolean).map(statement => ({ statement }));
  // Schema updates execute individually: Neo4j disallows mixed schema/data transactions.
  for (const statement of statements) await transport.commit([statement]);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await migrateGraph(readGraphConfiguration().transport);
  process.stdout.write('Graph schema is ready.\n');
}
