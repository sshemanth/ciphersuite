import http from 'node:http';
import { openDatabase } from './db';
import { createProductionApp } from './productionApp';
import { loadRuntimeSecrets } from './runtimeSecrets';

process.env.NODE_ENV = 'production';
loadRuntimeSecrets();
if (process.env.PUBLIC_ORIGIN && new URL(process.env.PUBLIC_ORIGIN).protocol !== 'https:') {
  throw new Error('PUBLIC_ORIGIN must use HTTPS.');
}
const db = openDatabase();
const app = createProductionApp(db);
const server = http.createServer(app);
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
server.listen(port, host, () => console.log('CipherSuite production server ready.'));
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => server.close(() => { db.close(); process.exit(0); }));
}
