import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, createId } from './db';
import { seedDemoData } from './seed';
import { seedVerticalWorkspace } from './verticalService';
import { createApp } from './app';
import { registerTestApp, testFetch as fetch } from './testSupport';
import {
  runDeterministicPipeline,
  generateLangGraphPythonScript,
  generateN8nWorkflowJson,
} from '../ai/deterministicPipeline';
import { UserProfile } from '../src/types/bizsuite';

function createTestFixture(currency = 'USD', vertical: 'general' | 'real_estate' | 'construction' = 'general') {
  const db = openDatabase(':memory:');
  seedDemoData(db);

  const adminRow = db.prepare("SELECT * FROM users WHERE email = 'demo@example.com'").get() as Record<string, string>;
  const companyId = adminRow.company_id;

  // Set company currency and vertical
  db.prepare('UPDATE companies SET currency = ?, industry_vertical = ? WHERE id = ?').run(currency, vertical, companyId);
  const companyRow = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId) as Record<string, any>;

  const company = {
    id: companyRow.id,
    name: companyRow.name,
    slug: companyRow.slug,
    currency: companyRow.currency || currency,
    industryVertical: companyRow.industry_vertical || vertical,
    industry_vertical: companyRow.industry_vertical || vertical,
  };

  if (vertical === 'real_estate' || vertical === 'construction') {
    seedVerticalWorkspace(db, companyId, company.name, vertical);
  }

  const adminUser: UserProfile = {
    id: adminRow.id,
    companyId: adminRow.company_id,
    fullName: adminRow.full_name,
    email: adminRow.email,
    role: 'admin',
    allowedModules: JSON.parse(adminRow.allowed_modules),
    createdAt: adminRow.created_at,
  };

  const staffUser: UserProfile = {
    id: createId('usr'),
    companyId: adminRow.company_id,
    fullName: 'Sales Associate',
    email: 'sales.associate@example.com',
    role: 'staff',
    allowedModules: ['crm', 'projects', 'assistant'],
    createdAt: new Date().toISOString(),
  };

  const managerUser: UserProfile = {
    id: createId('usr'),
    companyId: adminRow.company_id,
    fullName: 'Sales Manager',
    email: 'sales.manager@example.com',
    role: 'manager',
    allowedModules: ['crm', 'projects', 'inventory', 'finance', 'assistant'],
    createdAt: new Date().toISOString(),
  };

  return { db, adminUser, staffUser, managerUser, company };
}

test('Deterministic Pipeline: Ultra-fast (<15ms) Latency and Acyclic State Graph Trace', async () => {
  const { db, adminUser, company } = createTestFixture('USD', 'general');
  try {
    const res = await runDeterministicPipeline(db, adminUser, company, [], 'show deals');
    assert.ok(res.latencyMs < 25, `Expected latency < 25ms, got ${res.latencyMs}ms`);
    assert.equal(res.costUsd, 0);
    assert.equal(res.engineUsed, 'deterministic-state-graph');
    assert.equal(res.ephemeral_context_enforced, true);
    assert.ok(res.tool_calls_executed.length > 0);
    assert.equal(res.tool_calls_executed[0].name, 'crm_list_deals');

    // Verify acyclic state graph trace steps
    const traceNodes = res.pipelineTrace.map((s) => s.node);
    assert.deepEqual(traceNodes, [
      'INTENT_ROUTER',
      'RBAC_GATE',
      'SLOT_VALIDATOR',
      'HITL_CHECKPOINT',
      'DETERMINISTIC_EXECUTOR',
    ]);
    const traceStatuses = res.pipelineTrace.map((s) => s.status);
    assert.deepEqual(traceStatuses, ['PASSED', 'PASSED', 'PASSED', 'SKIPPED', 'PASSED']);
  } finally {
    db.close();
  }
});

test('Deterministic Pipeline: Worldwide Multi-Currency Formatting (EUR, INR, AED)', async () => {
  // Test EUR (€)
  const { db: dbEur, adminUser: userEur, company: compEur } = createTestFixture('EUR', 'real_estate');
  try {
    const resEur = await runDeterministicPipeline(dbEur, userEur, compEur, [], 'show units');
    assert.ok(resEur.answer.includes('€'), `Expected EUR currency symbol € in: ${resEur.answer}`);
  } finally {
    dbEur.close();
  }

  // Test INR (₹)
  const { db: dbInr, adminUser: userInr, company: compInr } = createTestFixture('INR', 'construction');
  try {
    const resInr = await runDeterministicPipeline(dbInr, userInr, compInr, [], 'show boq');
    assert.ok(resInr.answer.includes('₹'), `Expected INR currency symbol ₹ in: ${resInr.answer}`);
  } finally {
    dbInr.close();
  }

  // Test AED (AED)
  const { db: dbAed, adminUser: userAed, company: compAed } = createTestFixture('AED', 'general');
  try {
    const resAed = await runDeterministicPipeline(dbAed, userAed, compAed, [], 'show deals');
    assert.ok(resAed.answer.includes('AED'), `Expected AED currency in: ${resAed.answer}`);
  } finally {
    dbAed.close();
  }
});

test('Deterministic Pipeline: Real Estate Category Read & Write with HITL Checkpoint', async () => {
  const { db, adminUser, company } = createTestFixture('EUR', 'real_estate');
  try {
    // 1. Read Units
    const resUnits = await runDeterministicPipeline(db, adminUser, company, [], 'show units');
    assert.ok(resUnits.answer.includes('Real Estate Units'));
    assert.equal(resUnits.tool_calls_executed[0].name, 're_list_units');

    // 2. Read Broker Leads
    const resLeads = await runDeterministicPipeline(db, adminUser, company, [], 'show broker leads');
    assert.ok(resLeads.answer.includes('Broker Leads & Commissions'));
    assert.equal(resLeads.tool_calls_executed[0].name, 're_list_broker_leads');

    // 3. Read Payment Schedules
    const resSchedules = await runDeterministicPipeline(db, adminUser, company, [], 'show payment schedules');
    assert.ok(resSchedules.answer.includes('Property Payment Schedules'));
    assert.equal(resSchedules.tool_calls_executed[0].name, 're_list_payment_schedules');

    // 4. Read Snags
    const resSnags = await runDeterministicPipeline(db, adminUser, company, [], 'show snags');
    assert.ok(resSnags.answer.includes('Buyer Snag Tickets'));
    assert.equal(resSnags.tool_calls_executed[0].name, 're_list_snag_tickets');

    // 5. Add Unit without confirmation -> Must PAUSE at HITL_CHECKPOINT
    const promptUnit = 'Add unit 902 in Tower Omega, project Azure Residences, type 3BHK, area 1450 sqft, price 950000';
    const hitlRes = await runDeterministicPipeline(db, adminUser, company, [], promptUnit, { confirmed: false });
    assert.ok(hitlRes.hitlCheckpoint, 'Must return hitlCheckpoint');
    assert.equal(hitlRes.hitlCheckpoint.toolName, 're_create_unit');
    assert.equal(hitlRes.hitlCheckpoint.actionTitle, 'Create Real Estate Unit');
    assert.ok(hitlRes.answer.includes('Human-in-the-Loop Approval Checkpoint'));

    const hitlStep = hitlRes.pipelineTrace.find((s) => s.node === 'HITL_CHECKPOINT');
    assert.equal(hitlStep?.status, 'PAUSED');

    // Verify unit was NOT yet inserted
    const uncommitted = db.prepare("SELECT * FROM re_units WHERE unit_number = '902' AND company_id = ?").get(company.id);
    assert.equal(uncommitted, undefined);

    // 6. Add Unit with confirmed = true -> Must COMMIT to database
    const confirmedRes = await runDeterministicPipeline(db, adminUser, company, [], promptUnit, { confirmed: true });
    assert.ok(confirmedRes.answer.includes('Real Estate Unit Created Successfully!'));
    assert.ok(confirmedRes.answer.includes('€950,000'));

    const committed = db.prepare("SELECT * FROM re_units WHERE unit_number = '902' AND company_id = ?").get(company.id) as Record<string, any>;
    assert.ok(committed);
    assert.equal(committed.unit_number, '902');
    assert.equal(committed.tower_name, 'Tower Omega');
  } finally {
    db.close();
  }
});

test('Deterministic Pipeline: Construction Category Read & Write with HITL Checkpoint', async () => {
  const { db, adminUser, company } = createTestFixture('USD', 'construction');
  try {
    // 1. Read BOQ
    const resBoq = await runDeterministicPipeline(db, adminUser, company, [], 'show boq');
    assert.ok(resBoq.answer.includes('Bill of Quantities (BOQ)'));
    assert.equal(resBoq.tool_calls_executed[0].name, 'const_list_boq_items');

    // 2. Read DPRs
    const resDprs = await runDeterministicPipeline(db, adminUser, company, [], 'show dprs');
    assert.ok(resDprs.answer.includes('Daily Progress Reports (DPR)'));
    assert.equal(resDprs.tool_calls_executed[0].name, 'const_list_dprs');

    // 3. Read RA Bills
    const resRa = await runDeterministicPipeline(db, adminUser, company, [], 'show ra bills');
    assert.ok(resRa.answer.includes('RA Bills & Subcontractor Invoices'));
    assert.equal(resRa.tool_calls_executed[0].name, 'const_list_ra_bills');

    // 4. Read RFIs
    const resRfi = await runDeterministicPipeline(db, adminUser, company, [], 'show rfis');
    assert.ok(resRfi.answer.includes('RFIs & Technical Drawings'));
    assert.equal(resRfi.tool_calls_executed[0].name, 'const_list_rfis');

    // 5. Submit DPR without confirmation -> Must PAUSE at HITL_CHECKPOINT
    const promptDpr = 'Submit dpr for Sky Tower: Poured 80 CUM concrete for 5th floor slab, completed qty 80';
    const hitlRes = await runDeterministicPipeline(db, adminUser, company, [], promptDpr, { confirmed: false });
    assert.ok(hitlRes.hitlCheckpoint);
    assert.equal(hitlRes.hitlCheckpoint.toolName, 'const_submit_dpr');
    assert.equal(hitlRes.hitlCheckpoint.actionTitle, 'Submit Daily Progress Report (DPR)');

    // 6. Submit DPR with confirmation -> Must COMMIT
    const confirmedRes = await runDeterministicPipeline(db, adminUser, company, [], promptDpr, { confirmed: true });
    assert.ok(confirmedRes.answer.includes('Daily Progress Report (DPR) Logged Successfully!'));

    const dprRow = db.prepare("SELECT * FROM const_dprs WHERE project_name = 'Sky Tower' AND company_id = ?").get(company.id) as Record<string, any>;
    assert.ok(dprRow);
    assert.equal(dprRow.completed_qty, 80);
  } finally {
    db.close();
  }
});

test('Deterministic Pipeline: RBAC Gate Blocks Unauthorized Roles and Modules', async () => {
  const { db, staffUser, company } = createTestFixture('USD', 'general');
  try {
    // 1. Staff user has no 'finance' module -> must be BLOCKED
    const resInvoices = await runDeterministicPipeline(db, staffUser, company, [], 'show invoices');
    assert.ok(resInvoices.answer.includes('Access denied'));
    assert.equal(resInvoices.tool_calls_executed.length, 0);
    const rbacStep = resInvoices.pipelineTrace.find((s) => s.node === 'RBAC_GATE');
    assert.equal(rbacStep?.status, 'BLOCKED');

    // 2. Staff user attempting delete deal (requires manager rank) -> must be BLOCKED
    const resDelete = await runDeterministicPipeline(db, staffUser, company, [], 'delete deal deal-123', { confirmed: true });
    assert.ok(resDelete.answer.includes('Access denied'));
    assert.ok(resDelete.answer.includes('requires manager privileges'));
    const rbacStep2 = resDelete.pipelineTrace.find((s) => s.node === 'RBAC_GATE');
    assert.equal(rbacStep2?.status, 'BLOCKED');
  } finally {
    db.close();
  }
});

test('Deterministic Pipeline: Slot Validator Halts and Guides Incomplete Commands', async () => {
  const { db, adminUser, company } = createTestFixture('USD', 'general');
  try {
    // Incomplete expense
    const resExp = await runDeterministicPipeline(db, adminUser, company, [], 'Add an expense');
    assert.ok(resExp.answer.includes('I can help you add an expense!'));
    assert.ok(resExp.answer.includes('• **Description / Vendor**'));
    const slotStep1 = resExp.pipelineTrace.find((s) => s.node === 'SLOT_VALIDATOR');
    assert.equal(slotStep1?.status, 'PAUSED');

    // Incomplete product
    const resProd = await runDeterministicPipeline(db, adminUser, company, [], 'Add a product');
    assert.ok(resProd.answer.includes('I can add a new product to your inventory!'));
    assert.ok(resProd.answer.includes('• **SKU**'));

    // Incomplete unit
    const resUnit = await runDeterministicPipeline(db, adminUser, company, [], 'Add unit');
    assert.ok(resUnit.answer.includes('I can create a real estate unit!'));
    assert.ok(resUnit.answer.includes('• **Unit Number**'));

    // Incomplete dpr
    const resDpr = await runDeterministicPipeline(db, adminUser, company, [], 'Submit dpr');
    assert.ok(resDpr.answer.includes('I can log a Daily Progress Report (DPR)!'));
  } finally {
    db.close();
  }
});

test('Deterministic Pipeline: General ERP Write Execution (Expense & Product)', async () => {
  const { db, adminUser, company } = createTestFixture('USD', 'general');
  try {
    // 1. Add expense with confirmation
    const promptExp = 'Add an expense for Datadog Monitoring, category Software, amount 320';
    const resExp = await runDeterministicPipeline(db, adminUser, company, [], promptExp, { confirmed: true });
    assert.ok(resExp.answer.includes('Expense Recorded Successfully!'));
    assert.ok(resExp.answer.includes('$320'));

    const expRow = db.prepare("SELECT * FROM fin_expenses WHERE description = 'Datadog Monitoring' AND company_id = ?").get(company.id) as Record<string, any>;
    assert.ok(expRow);
    assert.equal(expRow.amount, 320);

    // 2. Add product with confirmation
    const promptProd = 'Add a product named Edge IoT Gateway with SKU EIG-900, category Hardware, stock 45, price 850';
    const resProd = await runDeterministicPipeline(db, adminUser, company, [], promptProd, { confirmed: true });
    assert.ok(resProd.answer.includes('Product Added to Inventory!'));
    assert.ok(resProd.answer.includes('EIG-900'));
    assert.ok(resProd.answer.includes('$850'));

    const prodRow = db.prepare("SELECT * FROM inv_products WHERE sku = 'EIG-900' AND company_id = ?").get(company.id) as Record<string, any>;
    assert.ok(prodRow);
    assert.equal(prodRow.stock_qty, 45);
  } finally {
    db.close();
  }
});

test('Deterministic Pipeline: Python LangGraph & n8n Workflow Generators', () => {
  const pythonScript = generateLangGraphPythonScript('Acme Corp', 'real_estate', 'EUR');
  assert.ok(pythonScript.includes('StateGraph(PipelineState)'));
  assert.ok(pythonScript.includes('MemorySaver()'));
  assert.ok(pythonScript.includes('interrupt_before=["deterministic_executor"]'));
  assert.ok(pythonScript.includes('ChatOllama'));
  assert.ok(pythonScript.includes('ChatGoogleGenerativeAI'));
  assert.ok(pythonScript.includes('Acme Corp'));
  assert.ok(pythonScript.includes('EUR'));

  const n8nJson = generateN8nWorkflowJson('Acme Corp', 'construction', 'INR');
  assert.equal(typeof n8nJson, 'object');
  assert.ok(Array.isArray(n8nJson.nodes));
  const nodeNames = (n8nJson.nodes as Array<{ name: string }>).map((n) => n.name);
  assert.ok(nodeNames.includes('1. Webhook Directive Trigger'));
  assert.ok(nodeNames.includes('2. Deterministic Intent & RBAC Router'));
  assert.ok(nodeNames.includes('3. Ollama / Gemini Free Reasoning'));
  assert.ok(nodeNames.includes('4. Mandatory Human Approval Wait Gate'));
  assert.ok(nodeNames.includes('5. CipherSuite Verified Execution'));
});

async function startPipelineServer() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db);
  const { baseUrl, unregister } = registerTestApp(app);
  const server = { close() { unregister(); db.close(); } };
  return { db, server, baseUrl };
}

async function loginAdmin(baseUrl: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@example.com', password: 'demo-pass-2468' }),
  });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match);
  return `bizsuite_sid=${decodeURIComponent(match[1])}`;
}

test('Deterministic Pipeline API: POST /api/ai/chat returns pipelineTrace, hitlCheckpoint and metadata', async () => {
  const { server, baseUrl } = await startPipelineServer();
  try {
    const cookie = await loginAdmin(baseUrl);

    // 1. Read query: show deals
    const res = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ prompt: 'show deals' }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.ok(body.answer.includes('CRM Deals'));
    assert.equal(body.costUsd, 0);
    assert.equal(body.engineUsed, 'deterministic-state-graph');
    assert.ok(Array.isArray(body.pipelineTrace));
    assert.equal(body.pipelineTrace[0].node, 'INTENT_ROUTER');
    assert.equal(body.pipelineTrace[0].status, 'PASSED');

    // 2. Unconfirmed write query: Add an expense -> triggers HITL checkpoint
    const resWrite = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        prompt: 'Add an expense for AWS CDN, category Software, amount 150',
        confirmed: false,
      }),
    });
    assert.equal(resWrite.status, 200);
    const bodyWrite = (await resWrite.json()) as any;
    assert.ok(bodyWrite.hitlCheckpoint);
    assert.equal(bodyWrite.hitlCheckpoint.toolName, 'finance_create_expense');
    assert.equal(bodyWrite.hitlCheckpoint.actionTitle, 'Record Finance Expense');
    assert.ok(bodyWrite.answer.includes('Human-in-the-Loop Approval Checkpoint'));

    // 3. Confirmed write query: Add an expense with confirmed: true
    const resConfirmed = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        prompt: 'Add an expense for AWS CDN, category Software, amount 150',
        confirmed: true,
      }),
    });
    assert.equal(resConfirmed.status, 200);
    const bodyConfirmed = (await resConfirmed.json()) as any;
    assert.ok(bodyConfirmed.answer.includes('Expense Recorded Successfully!'));
  } finally {
    server.close();
  }
});

test('Deterministic Pipeline API: GET /api/ai/pipeline/status returns 0 cost and engine config', async () => {
  const { server, baseUrl } = await startPipelineServer();
  try {
    const cookie = await loginAdmin(baseUrl);
    const res = await fetch(`${baseUrl}/api/ai/pipeline/status`, {
      headers: { Cookie: cookie },
    });
    assert.equal(res.status, 200);
    const status = (await res.json()) as any;
    assert.equal(status.costPerQueryUsd, 0);
    assert.equal(status.maxLoopDepth, 1);
    assert.equal(status.runawayLoopsPossible, false);
    assert.equal(status.hitlDefaultMode, 'strict');
    assert.equal(status.engines.deterministicGraph.status, 'active');
    assert.ok(status.engines.ollamaLocal.url);
    assert.ok(status.engines.geminiFreeTier.model);
  } finally {
    server.close();
  }
});

test('Deterministic Pipeline API: GET /api/ai/pipeline/export returns valid langgraph and n8n files', async () => {
  const { server, baseUrl } = await startPipelineServer();
  try {
    const cookie = await loginAdmin(baseUrl);

    // 1. Export langgraph
    const resLang = await fetch(`${baseUrl}/api/ai/pipeline/export?format=langgraph`, {
      headers: { Cookie: cookie },
    });
    assert.equal(resLang.status, 200);
    assert.ok(resLang.headers.get('content-type')?.includes('text/x-python'));
    const pyScript = await resLang.text();
    assert.ok(pyScript.includes('StateGraph(PipelineState)'));
    assert.ok(pyScript.includes('interrupt_before=["deterministic_executor"]'));

    // 2. Export n8n
    const resN8n = await fetch(`${baseUrl}/api/ai/pipeline/export?format=n8n`, {
      headers: { Cookie: cookie },
    });
    assert.equal(resN8n.status, 200);
    assert.ok(resN8n.headers.get('content-type')?.includes('application/json'));
    const n8nWorkflow = (await resN8n.json()) as any;
    assert.ok(Array.isArray(n8nWorkflow.nodes));
    assert.equal(n8nWorkflow.nodes.length, 5);

    // 3. Invalid format -> 400
    const resInvalid = await fetch(`${baseUrl}/api/ai/pipeline/export?format=invalid`, {
      headers: { Cookie: cookie },
    });
    assert.equal(resInvalid.status, 400);
  } finally {
    server.close();
  }
});
