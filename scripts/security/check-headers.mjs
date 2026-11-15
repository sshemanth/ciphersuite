// Passive, operator-invoked observation; no active scanner or external assessment service.
import fs from 'node:fs';
import path from 'node:path';
const target = new URL(process.argv[2] || 'https://ciphersuite.software/healthz');
if (target.protocol !== 'https:' || target.username || target.password || target.search) throw new Error('Use an HTTPS URL without credentials or query parameters');
const response = await fetch(target, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(15000) });
const names = ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy'];
const report = { observedAt: new Date().toISOString(), target: target.href, status: response.status,
  scope: 'One HEAD request. Header presence is not a TLS audit, application security assessment or Observatory grade.',
  headers: Object.fromEntries(names.map((name) => [name, response.headers.get(name)])) };
const output = path.resolve('.security-evidence');
fs.mkdirSync(output, { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(output, 'headers.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify(report, null, 2));
if (!response.ok) process.exitCode = 1;
