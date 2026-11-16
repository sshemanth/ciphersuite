import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp } from './app';
import { openDatabase } from './db';
import { seedDemoData } from './seed';
import { canonicalJson, hashState, sha256Hex, calculatePlanHash } from './execution/canonical';
import { generateStateDiff, isSecretKey, maskSecrets } from './execution/diff';
import { parseIntent, resolveReferences, topologicalSort } from './execution/parser';
import { PolicyGateError, validatePlanPolicy } from './execution/policyGate';
import { computeMerkleRoot, computeVerificationSeal, verifyProofReceipt, createAndSealReceipt } from './execution/proofGenerator';
import { executePlan, IdempotencyError } from './execution/engine';
import { ExecutionPlan } from '../src/types/execution';

async function startTestServer() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db);
  const { baseUrl, unregister } = registerTestApp(app);
  const server = {
    close() {
      unregister();
      db.close();
    },
  };
  return { db, server, baseUrl };
}

async function loginAs(baseUrl: string, email: string, password = 'demo-pass-2468'): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match, 'Session cookie must be returned on login');
  return `bizsuite_sid=${decodeURIComponent(match[1])}`;
}

test('canonicalJson and hashState provide RFC 8785 deterministic ordering and hashing', () => {
  const obj1 = { z: 100, a: 'apple', m: { b: 2, a: 1 }, list: [3, 2, 1] };
  const obj2 = { a: 'apple', m: { a: 1, b: 2 }, z: 100, list: [3, 2, 1] };

  const canonical1 = canonicalJson(obj1);
  const canonical2 = canonicalJson(obj2);
  assert.equal(canonical1, canonical2);
  assert.equal(canonical1, '{"a":"apple","list":[3,2,1],"m":{"a":1,"b":2},"z":100}');

  const hash1 = hashState(obj1);
  const hash2 = hashState(obj2);
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64);

  // Negative zero normalized to 0
  assert.equal(canonicalJson(-0), '0');
  assert.equal(canonicalJson(null), 'null');
});

test('diff generator masks PII/secrets and generates RFC 6902-style structural diffs', () => {
  assert.equal(isSecretKey('password'), true);
  assert.equal(isSecretKey('api_key'), true);
  assert.equal(isSecretKey('token_hash'), true);
  assert.equal(isSecretKey('client_secret'), true);
  assert.equal(isSecretKey('moduleKey'), false);
  assert.equal(isSecretKey('title'), false);

  const masked = maskSecrets({
    username: 'alice',
    password: 'super-secret-password',
    api_key: 'sk-12345',
    profile: { email: 'alice@example.com', token: 'jwt-xyz' },
  }) as Record<string, unknown>;

  assert.equal((masked as any).password, '[REDACTED_SECRET]');
  assert.equal((masked as any).api_key, '[REDACTED_SECRET]');
  assert.equal((masked as any).profile.token, '[REDACTED_SECRET]');
  assert.equal((masked as any).username, 'alice');

  const before = { id: 'usr-1', title: 'Old Title', token: 'secret-token-1' };
  const after = { id: 'usr-1', title: 'New Title', token: 'secret-token-2', extra: 'added' };
  const diffs = generateStateDiff(before, after);

  const tokenDiff = diffs.find((d) => d.path === '/token');
  assert.ok(tokenDiff);
  assert.equal(tokenDiff.op, 'replace');
  assert.equal(tokenDiff.oldValue, '[REDACTED_SECRET]');
  assert.equal(tokenDiff.newValue, '[REDACTED_SECRET]');

  const titleDiff = diffs.find((d) => d.path === '/title');
  assert.ok(titleDiff);
  assert.equal(titleDiff.op, 'replace');
  assert.equal(titleDiff.oldValue, 'Old Title');
  assert.equal(titleDiff.newValue, 'New Title');

  const extraDiff = diffs.find((d) => d.path === '/extra');
  assert.ok(extraDiff);
  assert.equal(extraDiff.op, 'add');
  assert.equal(extraDiff.newValue, 'added');
});

test('intent parser decomposes multi-step operational prompts and validates DAG', () => {
  const prompt =
    'Create deal Acme Corp for $50,000, create invoice for Acme Corp, and deduct 5 units of SKU-HW-BLADE-900';
  const plan = parseIntent(prompt, { userId: 'usr-test' });

  assert.equal(plan.steps.length, 3);
  assert.equal(plan.steps[0].moduleKey, 'crm');
  assert.equal(plan.steps[0].entityKey, 'deals');
  assert.equal(plan.steps[0].payload.value, 50000);

  assert.equal(plan.steps[1].moduleKey, 'finance');
  assert.equal(plan.steps[1].entityKey, 'invoices');
  assert.equal(plan.steps[1].dependsOn?.[0], plan.steps[0].stepId);

  assert.equal(plan.steps[2].moduleKey, 'inventory');
  assert.equal(plan.steps[2].entityKey, 'movements');
  assert.equal(plan.steps[2].payload.delta_qty, -5);

  // Topological sorting validates dependencies
  const sorted = topologicalSort(plan.steps);
  assert.equal(sorted[0].stepId, plan.steps[0].stepId);
  assert.equal(sorted[1].stepId, plan.steps[1].stepId);
  assert.equal(sorted[2].stepId, plan.steps[2].stepId);

  // Cyclic dependency rejection test
  const cyclicSteps = [
    { ...plan.steps[0], stepId: 's1', dependsOn: ['s2'] },
    { ...plan.steps[1], stepId: 's2', dependsOn: ['s1'] },
  ];
  assert.throws(() => topologicalSort(cyclicSteps), /Cyclic dependency/);
});

test('reference resolution resolves step output references', () => {
  const stepOutputs = new Map<string, Record<string, unknown>>();
  stepOutputs.set('step-1', { id: 'deal-999', title: 'Omega Deal', value: 80000 });

  const resolvedExact = resolveReferences('$step-1.output.id', stepOutputs);
  assert.equal(resolvedExact, 'deal-999');

  const resolvedInterpolated = resolveReferences(
    'Invoice for deal $step-1.output.id ($step-1.output.title)',
    stepOutputs
  );
  assert.equal(resolvedInterpolated, 'Invoice for deal deal-999 (Omega Deal)');

  const resolvedNested = resolveReferences(
    { targetDealId: '$step-1.output.id', amount: '$step-1.output.value' },
    stepOutputs
  );
  assert.deepEqual(resolvedNested, { targetDealId: 'deal-999', amount: 80000 });
});

test('Zero-Trust policy gate rejects unauthorized module access before any mutation', async () => {
  const { db, server } = await startTestServer();
  try {
    const salesUser = {
      id: 'usr-demo-sales',
      companyId: 'comp-meridian',
      fullName: 'Jordan Reed',
      email: 'sales@example.com',
      role: 'staff' as const,
      allowedModules: ['crm', 'analytics', 'assistant'] as any[],
      createdAt: '2026-11-13T10:00:00Z',
    };

    const multiPlan: ExecutionPlan = {
      id: 'plan-test-1',
      idempotencyKey: 'idemp-1',
      prompt: 'Create deal Acme Corp and create invoice for Acme Corp',
      steps: [
        {
          stepId: 'step-1',
          moduleKey: 'crm',
          entityKey: 'deals',
          action: 'create',
          payload: { title: 'Acme Corp', value: 50000 },
          description: 'Create deal',
        },
        {
          stepId: 'step-2',
          moduleKey: 'finance', // Sales user lacks finance module!
          entityKey: 'invoices',
          action: 'create',
          payload: { client_name: 'Acme Corp', net_amount: 50000 },
          description: 'Create invoice',
        },
      ],
      metadata: { requestedByUserId: salesUser.id, requestedAt: new Date().toISOString(), totalSteps: 2 },
    };

    assert.throws(
      () => validatePlanPolicy(db, 'comp-meridian', salesUser, multiPlan),
      (err: any) => err instanceof PolicyGateError && err.statusCode === 403
    );

    // Staff cannot perform delete actions
    const deletePlan: ExecutionPlan = {
      id: 'plan-test-2',
      idempotencyKey: 'idemp-2',
      prompt: 'Delete deal dea-123',
      steps: [
        {
          stepId: 'step-1',
          moduleKey: 'crm',
          entityKey: 'deals',
          action: 'delete',
          targetId: 'dea-123',
          payload: {},
          description: 'Delete deal',
        },
      ],
      metadata: { requestedByUserId: salesUser.id, requestedAt: new Date().toISOString(), totalSteps: 1 },
    };

    assert.throws(
      () => validatePlanPolicy(db, 'comp-meridian', salesUser, deletePlan),
      (err: any) => err instanceof PolicyGateError && err.statusCode === 403
    );
  } finally {
    server.close();
  }
});

test('proofGenerator computes valid Merkle root and cryptographically verifiable HMAC seal', () => {
  const stepProofs = [
    {
      stepId: 'step-1',
      moduleKey: 'crm' as const,
      entityKey: 'deals',
      action: 'create',
      targetId: 'dea-1',
      targetTable: 'crm_deals',
      beforeHash: sha256Hex('null'),
      afterHash: sha256Hex('{"title":"Acme"}'),
      diff: [],
      durationMs: 15,
    },
    {
      stepId: 'step-2',
      moduleKey: 'finance' as const,
      entityKey: 'invoices',
      action: 'create',
      targetId: 'inv-1',
      targetTable: 'fin_invoices',
      beforeHash: sha256Hex('null'),
      afterHash: sha256Hex('{"number":"INV-01"}'),
      diff: [],
      durationMs: 20,
    },
  ];

  const merkleRoot = computeMerkleRoot(stepProofs);
  assert.equal(merkleRoot.length, 64);

  const planHash = sha256Hex('test-plan');
  const timestamp = new Date().toISOString();
  const seal = computeVerificationSeal('rcpt-1', planHash, merkleRoot, timestamp);
  assert.equal(seal.length, 64);

  const receipt = createAndSealReceipt({
    executionId: 'exec-1', idempotencyKey: 'idemp-1', status: 'COMPLETED',
    prompt: 'test prompt', companyId: 'comp-1', actorUserId: 'usr-1', actorName: 'Alice',
    planHash, totalDurationMs: 35, stepProofs,
  });

  assert.equal(verifyProofReceipt(receipt, planHash), true);
  assert.equal(verifyProofReceipt(receipt, sha256Hex('tampered-plan')), false);
});

function internalUser(db: ReturnType<typeof openDatabase>, email = 'demo@example.com') {
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
  return { id: row.id, companyId: row.company_id, email: row.email, fullName: row.full_name,
    role: row.role, allowedModules: JSON.parse(row.allowed_modules), createdAt: row.created_at };
}

test('trusted multi-step engine executes atomically, replays once, and rejects mismatched keys', async () => {
  const { db, server, baseUrl } = await startTestServer();
  try {
    const user = internalUser(db);
    const plan = parseIntent('Create deal Acme Corp for $50,000, create invoice for Acme Corp, and deduct 5 units of SKU-HW-BLADE-900',
      { userId: user.id, idempotencyKey: 'idemp-multi-exec-001' });
    const result = await executePlan(db, user.companyId, user, plan);
    assert.equal(result.receipt.status, 'COMPLETED');
    assert.equal(result.receipt.stepProofs.length, 3);
    assert.ok(verifyProofReceipt(result.receipt, calculatePlanHash(plan)));
    assert.equal((db.prepare('SELECT value FROM crm_deals WHERE company_id = ? AND title = ?').get(user.companyId, 'Acme Corp') as any).value, 50000);
    assert.equal((db.prepare('SELECT net_amount FROM fin_invoices WHERE company_id = ? AND client_name = ?').get(user.companyId, 'Acme Corp') as any).net_amount, 50000);
    const replay = await executePlan(db, user.companyId, user, plan);
    assert.equal(replay.cached, true);
    assert.equal(replay.receipt.receiptId, result.receipt.receiptId);
    const changed = parseIntent('Create contact Eve White for Globex', { userId: user.id, idempotencyKey: plan.idempotencyKey });
    await assert.rejects(() => executePlan(db, user.companyId, user, changed), (error: any) => error instanceof IdempotencyError && error.statusCode === 422);
    const concurrent = parseIntent('Create deal Concurrency Corp for $10,000', { userId: user.id, idempotencyKey: 'concurrent-001' });
    db.prepare(`INSERT INTO ai_idempotency_records (id,company_id,user_id,idempotency_key,plan_hash,status,created_at,expires_at)
      VALUES (?,?,?,?,?,'IN_PROGRESS',?,?)`).run('concurrent-record',user.companyId,user.id,concurrent.idempotencyKey,calculatePlanHash(concurrent),new Date().toISOString(),new Date(Date.now()+60000).toISOString());
    await assert.rejects(() => executePlan(db,user.companyId,user,concurrent), (error: any) => error.statusCode === 409 && /already in progress/.test(error.message));
    const cookie = await loginAs(baseUrl, user.email);
    const proof = await fetch(`${baseUrl}/api/ai/proofs/${result.receipt.receiptId}`, { headers: { Cookie: cookie } });
    assert.equal(proof.status, 200);
    assert.equal((await proof.json() as any).verified, true);
    const execution = await fetch(`${baseUrl}/api/ai/executions/${result.receipt.executionId}`, { headers: { Cookie: cookie } });
    assert.equal(execution.status, 200);
    assert.equal((await execution.json() as any).execution.status, 'COMPLETED');
  } finally { server.close(); }
});

test('trusted multi-step engine rolls back all business writes on later failure', async () => {
  const { db, server } = await startTestServer();
  try {
    const user = internalUser(db);
    const prompt = 'Create deal Rollback Corp for $88,000, create invoice for Rollback Corp, and deduct 99999 units of SKU-HW-BLADE-900';
    const plan = parseIntent(prompt, { userId: user.id, idempotencyKey: 'rollback-001' });
    const result = await executePlan(db, user.companyId, user, plan);
    assert.equal(result.success, false);
    assert.match(result.error!, /Insufficient stock/);
    assert.equal(result.receipt.status, 'ROLLED_BACK');
    assert.equal(result.receipt.rollbackSummary?.failedAtStepId, 'step-3');
    assert.equal(result.receipt.rollbackSummary?.revertedStepsCount, 2);
    assert.equal(db.prepare('SELECT id FROM crm_deals WHERE company_id = ? AND title = ?').get(user.companyId,'Rollback Corp'), undefined);
    assert.equal(db.prepare('SELECT id FROM fin_invoices WHERE company_id = ? AND client_name = ?').get(user.companyId,'Rollback Corp'), undefined);
    assert.ok(verifyProofReceipt(result.receipt, calculatePlanHash(plan)));
  } finally { server.close(); }
});

test('trusted internal plans enforce cross-department permissions before any writes', async () => {
  const { db, server } = await startTestServer();
  try {
    const user = internalUser(db, 'sales@example.com');
    for (const prompt of ['Create deal Zenith for $25,000 and create invoice for Zenith','Hire candidate Jane Doe and provision employee record']) {
      const plan = parseIntent(prompt,{ userId: user.id, idempotencyKey: 'restricted-'+prompt.slice(0,10).replaceAll(' ','-') });
      await assert.rejects(() => executePlan(db,user.companyId,user,plan), (error: any) => error instanceof PolicyGateError && error.statusCode === 403);
    }
    assert.equal(db.prepare('SELECT id FROM crm_deals WHERE company_id = ? AND title = ?').get(user.companyId,'Zenith'),undefined);
  } finally { server.close(); }
});

test('trusted onboarding worker provisions the candidate employee', async () => {
  const { db, server } = await startTestServer();
  try {
    const user = internalUser(db);
    db.prepare(`INSERT INTO rec_candidates (id,company_id,full_name,email,opening_title,department_name,stage,applied_date)
      VALUES (?,?,?,?,?,?,'Screening',?)`).run('cand-john-doe',user.companyId,'John Doe','john.doe@example.com','Staff Security Architect','Engineering','2026-11-01');
    const plan = parseIntent('Hire candidate John Doe and provision employee record',{ userId: user.id,idempotencyKey:'onboarding-001' });
    const result = await executePlan(db,user.companyId,user,plan);
    assert.equal(result.receipt.status,'COMPLETED');
    assert.equal((db.prepare('SELECT stage FROM rec_candidates WHERE id = ? AND company_id = ?').get('cand-john-doe',user.companyId) as any).stage,'Hired');
    const employee = db.prepare('SELECT full_name,department_name FROM hr_employees WHERE company_id = ? AND email = ?').get(user.companyId,'john.doe@example.com') as any;
    assert.equal(employee.full_name,'John Doe');
    assert.equal(employee.department_name,'Engineering');
  } finally { server.close(); }
});
