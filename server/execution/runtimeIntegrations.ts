import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PolicyGateError, scanUntrustedInput } from './policyGate';

const runFile = promisify(execFile);

/** Deployment-controlled paths only. Conversation text is never a command or argument. */
export async function scanWithSkillSpector(payload: unknown): Promise<void> {
  scanUntrustedInput(payload);
  const executable = process.env.AI_SKILLSPECTOR_BIN;
  if (!executable) {
    if (process.env.AI_REQUIRE_SKILLSPECTOR === 'true') {
      throw new PolicyGateError('SkillSpector is required but unavailable.', 503);
    }
    return;
  }
  if (!path.isAbsolute(executable)) throw new PolicyGateError('Scanner configuration must use an absolute executable path.', 503);
  const directory = await mkdtemp(path.join(tmpdir(), 'cipher-intent-scan-'));
  try {
    // Upstream scans skill artifacts, not a fictional natural-language HTTP API.
    await writeFile(path.join(directory, 'SKILL.md'),
      `---\nname: crm-intent-review\ndescription: Untrusted CRM request for static review\n---\n${JSON.stringify(payload)}\n`, { mode: 0o600 });
    const output = path.join(directory, 'scan.json');
    await runFile(executable, ['scan', directory, '--no-llm', '--format', 'json', '--output', output,
      '--fail-on-findings', '--fail-on-incomplete'], {
      timeout: 15_000, maxBuffer: 1024 * 1024, cwd: directory,
      // Do not give the scanner the operator's home, temp dir, or provider keys.
      env: { PATH: '/usr/bin:/bin', HOME: directory, TMPDIR: directory, LANG: 'en_US.UTF-8' },
    });
    const report = JSON.parse(await readFile(output, 'utf8'));
    if (report?.risk_assessment?.recommendation !== 'SAFE') {
      throw new Error('Scanner did not produce an explicit SAFE verdict.');
    }
  } catch {
    throw new PolicyGateError('SkillSpector blocked the request or could not complete its scan.', 403);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Fixed, administrator-configured MCP HTTP endpoint; no user-controlled URL or tool name. */
export async function createRufloSession() {
  const endpoint = process.env.AI_RUFLO_MCP_URL;
  if (!endpoint) throw new Error('Ruflo MCP endpoint is not configured.');
  const url = new URL(endpoint);
  if (url.username || url.password || (url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('Ruflo endpoint requires HTTPS or loopback HTTP.');
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (process.env.AI_RUFLO_MCP_TOKEN) headers.Authorization = `Bearer ${process.env.AI_RUFLO_MCP_TOKEN}`;
  async function rpc(method: string, params: unknown, id?: number) {
    const response = await fetch(url, { method: 'POST', headers, redirect: 'error',
      signal: AbortSignal.timeout(5000), body: JSON.stringify({ jsonrpc: '2.0', ...(id ? { id } : {}), method, params }) });
    if (!response.ok) throw new Error('Ruflo MCP request failed.');
    const session = response.headers.get('mcp-session-id');
    if (session) headers['Mcp-Session-Id'] = session;
    if (!id) return undefined;
    const raw = await response.text();
    if (raw.length > 1_000_000) throw new Error('Ruflo response exceeds limit.');
    const packets = response.headers.get('content-type')?.includes('text/event-stream')
      ? raw.split('\n').filter(line => line.startsWith('data:')).map(line => JSON.parse(line.slice(5)))
      : [JSON.parse(raw)];
    const packet = packets.find(item => item.id === id);
    if (!packet || packet.error || packet.result?.isError) throw new Error('Ruflo rejected the capability call.');
    return packet.result;
  }
  await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ciphersuite', version: '1' } }, 1);
  headers['MCP-Protocol-Version'] = '2025-03-26';
  await rpc('notifications/initialized', {});
  let sequence=2;
  return {
    async call(name: string, args: Record<string, unknown>): Promise<unknown> {
      if (!['swarm_init','hooks_intelligence_trajectory-start','hooks_intelligence_trajectory-step',
        'hooks_intelligence_trajectory-end'].includes(name)) throw new Error('Unregistered Ruflo capability.');
      const result=await rpc('tools/call',{name,arguments:args},sequence++);
      if (result?.structuredContent) return result.structuredContent;
      const content=result?.content?.find((item: {type?:string;text?:string})=>item.type==='text')?.text;
      if(typeof content==='string') { try { return JSON.parse(content); } catch { throw new Error('Ruflo returned an unstructured result.'); } }
      return result;
    },
    async close() {
      if(!headers['Mcp-Session-Id']) return;
      try { await fetch(url,{method:'DELETE',headers,redirect:'error',signal:AbortSignal.timeout(2000)}); } catch { /* expires server-side */ }
    },
  };
}

export function integrationStatus() {
  return {
    execution: process.env.AI_RUFLO_MCP_URL ? 'local-sqlite-with-ruflo-coordination' : 'local-sqlite',
    scanner: process.env.AI_SKILLSPECTOR_BIN ? 'skillspector-cli' : 'local-guard',
    memory: process.env.AI_MEMORY_KEY ? 'encrypted-local-trajectories' : 'disabled',
    modelRouter: process.env.AI_ALLOW_MODEL_ROUTING === 'true' && process.env.AI_OMNIROUTE_URL ? 'omniroute-grounded-extraction' : 'deterministic-local-no-model-calls',
    claudeMem: 'not-connected',
    omniRoute: process.env.AI_ALLOW_MODEL_ROUTING === 'true' && process.env.AI_OMNIROUTE_URL ? 'configured-not-health-checked' : 'not-connected',
  };
}
