// Test a COPY of an offline restored database. No listener, .env loading or external integrations.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../../server/app';
import { hashPassword } from '../../server/db';
import { ALL_MODULE_KEYS, MODULE_REGISTRY } from '../../src/config/moduleRegistry';
import { registerTestApp, testFetch } from '../../server/testSupport';

const source = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.statSync(source).isFile()) throw new Error('Pass an offline restored SQLite file');
if (fs.existsSync(`${source}-wal`)) throw new Error('Source has a WAL; use a closed offline restored copy');
const output = path.resolve('.security-evidence', `recovery-${new Date().toISOString().replace(/[:.]/g, '-')}`);
fs.mkdirSync(output, { recursive: true, mode: 0o700 });
const report: any = {
  startedAt: new Date().toISOString(), scope: 'Isolated application recovery against a disposable copy of a restored database; in-process Express, not live HTTP/TLS/browser testing.',
  sourceSha256: crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'),
  checks: [], externalRequests: 0,
};
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ciphersuite-recovery-'));
let db: DatabaseSync | undefined;
let unregister = () => {};
const originalFetch = globalThis.fetch;
async function check(name: string, fn: () => unknown | Promise<unknown>) {
  await fn(); report.checks.push({ name, status: 'passed' });
}
try {
  // This process never reads .env and cannot inherit an enabled provider/SSO/mail configuration.
  for (const name of Object.keys(process.env)) {
    if (/^(AI_|HYPERSWITCH_|OIDC_|SSO_|SMTP_|MAIL_|PUBLIC_ORIGIN$|TRUST_PROXY$|PLATFORM_SALES_USER_ID$|DISABLE_PASSWORD_LOGIN$)/.test(name)) delete process.env[name];
  }
  process.env.NODE_ENV = 'production';
  process.env.PAYMENTS_ENABLED = '0';
  globalThis.fetch = (async () => { report.externalRequests++; throw new Error('External network request blocked'); }) as typeof globalThis.fetch;
  const copy = path.join(work, 'recovery.db');
  fs.copyFileSync(source, copy, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(copy, 0o600);
  db = new DatabaseSync(copy);
  db.exec('PRAGMA foreign_keys = ON');
  const database = db;
  await check('Restored SQLite integrity and foreign keys', () => {
    assert.equal(database.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok');
    assert.equal(database.prepare('PRAGMA foreign_key_check').all().length, 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM sessions').get()?.n, 0, 'Restore must revoke sessions');
  });
  const tables = MODULE_REGISTRY.flatMap((m) => (m.entities || []).map((e) => e.tableName));
  const preservedCounts = new Map(tables.map((table) => [table, database.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get()?.n]));
  const suffix = crypto.randomBytes(6).toString('hex');
  const password = crypto.randomBytes(24).toString('hex');
  const companies = [`recovery-a-${suffix}`, `recovery-b-${suffix}`];
  const users: Record<string, {id:string;companyId:string;email:string;role:string}> = {};
  const now = new Date().toISOString();
  for (const companyId of companies) {
    database.prepare('INSERT INTO companies (id,name,slug,industry,created_at) VALUES (?,?,?,?,?)')
      .run(companyId, 'Synthetic Recovery Company', companyId, 'Synthetic', now);
    for (const role of ['admin', 'manager', 'staff']) {
      const id = `${companyId}-${role}`;
      const email = `${id}@example.invalid`;
      const modules = role === 'admin' ? ALL_MODULE_KEYS : ['crm'];
      database.prepare('INSERT INTO users (id,company_id,email,password_hash,full_name,role,allowed_modules,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .run(id, companyId, email, hashPassword(password), `Synthetic ${role}`, role, JSON.stringify(modules), now);
      users[id] = {id,companyId,email,role};
    }
  }
  const registered = registerTestApp(createApp(database, {paymentsEnabled:false,authRateLimit:100}));
  unregister = registered.unregister;
  const request = (route:string, cookie='', method='GET', body?:unknown) => testFetch(`${registered.baseUrl}${route}`, {
    method,headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},
    ...(body!==undefined?{body:JSON.stringify(body)}:{})
  });
  const cookies: Record<string,string> = {};
  await check('Application health and unauthenticated rejection', async () => {
    assert.equal((await request('/healthz')).status,200);
    assert.equal((await request('/api/modules/crm/deals')).status,401);
  });
  await check('Admin, manager and staff logins for two synthetic companies', async () => {
    for (const user of Object.values(users)) {
      const response = await request('/api/auth/login','','POST',{email:user.email,password});
      assert.equal(response.status,200);
      assert.equal((await response.json()).user.companyId,user.companyId);
      assert.match(response.headers.get('set-cookie') || '',/; Secure/);
      cookies[user.id]=response.headers.get('set-cookie')!.split(';')[0];
    }
  });
  const a = cookies[`${companies[0]}-admin`];
  const b = cookies[`${companies[1]}-admin`];
  let dealId = '';
  await check('Synthetic create, read and edit workflow', async () => {
    const response = await request('/api/modules/crm/deals',a,'POST',{
      title:'Recovery synthetic opportunity',account_name:'Synthetic account',owner_name:'Synthetic owner',
      value:100,stage:'Lead',close_date:'2026-12-15',
    });
    assert.equal(response.status,201);
    const rows = (await (await request('/api/modules/crm/deals',a)).json()).rows;
    assert.equal(rows.length,1);dealId=rows[0].id;
    assert.equal((await request(`/api/modules/crm/deals/${dealId}`,a,'PUT',{
      title:'Recovery synthetic edited',account_name:'Synthetic account',owner_name:'Synthetic owner',value:200,stage:'Qualified',close_date:'2026-12-15',
    })).status,200);
  });
  await check('Cross-company read, edit, delete and search boundaries', async () => {
    assert.equal((await (await request('/api/modules/crm/deals',b)).json()).rows.length,0);
    assert.equal((await request(`/api/modules/crm/deals/${dealId}`,b,'PUT',{title:'Forbidden'})).status,404);
    assert.equal((await request(`/api/modules/crm/deals/${dealId}`,b,'DELETE')).status,404);
    assert.equal((await (await request('/api/search?q=Recovery',b)).json()).results.length,0);
  });
  await check('Role and module restrictions after restore', async () => {
    for (const role of ['manager','staff']) {
      const cookie=cookies[`${companies[0]}-${role}`];
      assert.equal((await request('/api/team',cookie)).status,403);
      assert.equal((await request('/api/modules/finance/invoices',cookie)).status,403);
      assert.equal((await request('/api/modules/finance/invoices/export',cookie)).status,403);
    }
    assert.equal((await request(`/api/modules/crm/deals/${dealId}`,cookies[`${companies[0]}-staff`],'DELETE')).status,403);
  });
  await check('CSV export, analytics and offline assistant', async () => {
    const csv=await request('/api/modules/crm/deals/export',a);
    assert.equal(csv.status,200);assert.ok((await csv.text()).includes('Recovery synthetic edited'));
    assert.equal((await request('/api/analytics',a)).status,200);
    const assistant=await request('/api/assistant/ask',a,'POST',{question:'Give me a company summary'});
    assert.equal(assistant.status,200);assert.equal((await assistant.json()).source,'deterministic');
  });
  // Restore readability of existing records via a synthetic administrator; do not reset real users.
  const existingCompanies=database.prepare('SELECT id FROM companies WHERE id NOT IN (?, ?, ?, ?)')
    .all(...companies,'comp-meridian','comp-nordic') as Array<{id:string}>;
  report.existingNonDemoCompaniesChecked=existingCompanies.length;
  if (existingCompanies.length) await check('Existing non-demo business records readable without exposing their content', async () => {
    for(const company of existingCompanies) {
      const id=`existing-read-${crypto.randomUUID()}`;
      const email=`${id}@example.invalid`;
      database.prepare('INSERT INTO users (id,company_id,email,password_hash,full_name,role,allowed_modules,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .run(id,company.id,email,hashPassword(password),'Synthetic recovery reader','admin',JSON.stringify(ALL_MODULE_KEYS),now);
      const login=await request('/api/auth/login','','POST',{email,password});assert.equal(login.status,200);
      const cookie=login.headers.get('set-cookie')!.split(';')[0];
      for(const module of MODULE_REGISTRY) for(const entity of module.entities || []) {
        const response=await request(`/api/modules/${module.key}/${entity.key}`,cookie);assert.equal(response.status,200);
        const rows=(await response.json()).rows;
        const expected=Number(database.prepare(`SELECT COUNT(*) AS n FROM "${entity.tableName}" WHERE company_id = ?`).get(company.id)?.n);
        assert.equal(rows.length,Math.min(expected,500));
        assert.ok(rows.every((row:any)=>row.company_id===company.id || row.companyId===company.id));
      }
    }
  });
  if(!existingCompanies.length) report.checks.push({name:'Existing non-demo customer records',status:'not exercised',reason:'No non-demo companies in restored backup'});
  if(!existingCompanies.length) report.limitations=['No existing non-demo companies available; real-customer workflow restoration not demonstrated.'];
  await check('Audit persistence and synthetic cleanup workflow', async () => {
    assert.ok((await (await request('/api/audit-logs',a)).json()).logs.length>0);
    assert.equal((await request(`/api/modules/crm/deals/${dealId}`,a,'DELETE')).status,200);
    assert.equal((await (await request('/api/modules/crm/deals',a)).json()).rows.length,0);
  });
  await check('Payments disabled and no external provider request attempted', async () => {
    assert.equal((await (await request('/api/payments/hyperswitch/config')).json()).enabled,false);
    assert.equal((await request('/api/payments/hyperswitch/create-intent','','POST',{name:'Synthetic',email:'synthetic@example.invalid'})).status,503);
    assert.equal(report.externalRequests,0);
  });
  await check('Logout revokes the recovery session', async () => {
    assert.equal((await request('/api/auth/logout',a,'POST',{})).status,200);
    assert.equal((await (await request('/api/auth/me',a)).json()).authenticated,false);
  });
  await check('Business record counts preserved and restored source file unchanged', () => {
    for(const [table,count] of preservedCounts) assert.equal(database.prepare(`SELECT COUNT(*) AS n FROM "${table}" WHERE company_id NOT IN (?,?)`).get(...companies)?.n,count);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'),report.sourceSha256);
  });
  report.status='passed';
} catch (error:any) {
  report.status='failed';
  // No SQL rows, passwords, cookies or customer data are written into the evidence report.
  report.failureType=error?.name || 'Error';
  report.failedAfter=report.checks.length;
  console.error(`Recovery test failed after ${report.checks.length} checks (${report.failureType}).`);
  process.exitCode=1;
} finally {
  globalThis.fetch=originalFetch;unregister();db?.close();
  fs.rmSync(work,{recursive:true,force:true});
  report.finishedAt=new Date().toISOString();
  fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify(report,null,2));
  console.log(`Private evidence: ${output}`);
}
