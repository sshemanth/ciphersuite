// Local/internal evidence only. No scanners, cloud resources or paid APIs are started.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const output = path.resolve('.security-evidence', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(output, { recursive: true, mode: 0o700 });
const list = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' });
if (list.status !== 0) throw new Error('Cannot inventory source tree');
const digest = crypto.createHash('sha256');
const files = [...new Set(list.stdout.split('\0').filter(Boolean))].sort();
for (const file of files) {
  if (file.startsWith('.security-evidence/') || file === '.env' || !fs.existsSync(file)) continue;
  digest.update(file).update('\0').update(fs.readFileSync(file)).update('\0');
}
const base = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
const report = {
  formatVersion: 1, startedAt: new Date().toISOString(),
  scope: 'Local application regression tests, TypeScript check and frontend build. No live proxy, external scanner, TLS audit, MFA browser test or restore rehearsal.',
  sourceDigestSha256: digest.digest('hex'), localGitBase: base.stdout.trim(),
  note: 'The source digest covers the working tree; local Git metadata may differ from a remotely published commit. This is unsigned first-party evidence, not independent assurance.',
  commands: [],
};
for (const script of ['test', 'lint', 'build']) {
  const startedAt = new Date().toISOString();
  const result = spawnSync('npm', ['run', script], { encoding: 'utf8', timeout: 180000, maxBuffer: 10 * 1024 * 1024 });
  fs.writeFileSync(path.join(output, `${script}.log`), `${result.stdout || ''}\n${result.stderr || ''}`, { mode: 0o600 });
  report.commands.push({ command: `npm run ${script}`, startedAt, finishedAt: new Date().toISOString(), exitCode: result.status, status: result.status === 0 ? 'passed' : 'failed', error: result.error?.message || null, log: `${script}.log` });
  console.log(`${script}: ${result.status === 0 ? 'passed' : 'failed'}`);
}
report.finishedAt = new Date().toISOString();
report.status = report.commands.every((command) => command.status === 'passed') ? 'passed' : 'failed';
fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
console.log(`Internal evidence: ${output}`);
process.exitCode = report.status === 'passed' ? 0 : 1;
