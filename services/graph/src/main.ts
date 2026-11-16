import { createGraphApp } from './app';
import { readGraphConfiguration } from './config';
import { migrateGraph } from './migrate';

const configuration = readGraphConfiguration();
await migrateGraph(configuration.transport);
const app = createGraphApp(configuration.transport, configuration.signingKey);
const server = app.listen(configuration.port, '0.0.0.0', () => process.stdout.write('Graph tool service is ready.\n'));
server.requestTimeout = 20_000; server.headersTimeout = 10_000;
const shutdown = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(1), 10_000).unref(); };
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
