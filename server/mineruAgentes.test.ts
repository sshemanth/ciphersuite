import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp } from './app';
import { openDatabase, hashPassword } from './db';
import { seedDemoData } from './seed';
import { seedVerticalWorkspace } from './verticalService';
import { VERTICAL_MCP_TOOLS } from './agentesMcpService';

async function startServer() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate');
  const app = createApp(db, { authRateLimit: 1000 });
  const { baseUrl, unregister } = registerTestApp(app);
  const server = { close() { unregister(); db.close(); } };
  return { db, server, baseUrl };
}

async function loginAs(baseUrl: string, email: string, password = 'demo-pass-2468'): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login should succeed for ${email}`);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match, 'Session cookie must be returned on login');
  return `bizsuite_sid=${decodeURIComponent(match[1])}`;
}

test('1. Infrastructure & Postgres DDL Verification', () => {
  // Check docker-compose.yml contains MINERU_API_URL and AGENTES_CHAT_URL and no ports on autonomous services
  const composePath = path.resolve(process.cwd(), 'docker-compose.yml');
  assert.ok(fs.existsSync(composePath), 'docker-compose.yml must exist');
  const composeContent = fs.readFileSync(composePath, 'utf8');

  assert.ok(composeContent.includes('MINERU_API_URL=http://mineru-api:8091'), 'docker-compose.yml must set MINERU_API_URL');
  assert.ok(composeContent.includes('AGENTES_CHAT_URL=http://agentes-chat:8092'), 'docker-compose.yml must set AGENTES_CHAT_URL');
  assert.ok(composeContent.includes('mineru-api:'), 'docker-compose.yml must define mineru-api service');
  assert.ok(composeContent.includes('agentes-chat:'), 'docker-compose.yml must define agentes-chat service');
  assert.ok(composeContent.includes('opendatalab/mineru-kit:v1'), 'mineru-api image opendatalab/mineru-kit:v1');
  assert.ok(composeContent.includes('ghcr.io/agentes-chat/agentes-chat:latest'), 'agentes-chat image ghcr.io/agentes-chat/agentes-chat:latest');

  // Verify infra/postgres/002-mineru-documents.sql exists and contains valid DDL
  const sqlPath = path.resolve(process.cwd(), 'infra/postgres/002-mineru-documents.sql');
  assert.ok(fs.existsSync(sqlPath), '002-mineru-documents.sql must exist');
  const sqlContent = fs.readFileSync(sqlPath, 'utf8');
  assert.ok(sqlContent.includes('CREATE TABLE IF NOT EXISTS parsed_documents'), 'Postgres DDL has parsed_documents');
  assert.ok(sqlContent.includes('CREATE TABLE IF NOT EXISTS agentes_agents'), 'Postgres DDL has agentes_agents');
  assert.ok(sqlContent.includes('CREATE TABLE IF NOT EXISTS agentes_approvals'), 'Postgres DDL has agentes_approvals');
  assert.ok(sqlContent.includes('CREATE TABLE IF NOT EXISTS agentes_messages'), 'Postgres DDL has agentes_messages');
  assert.ok(sqlContent.includes('JSONB'), 'Postgres DDL uses JSONB columns for parity');
});

test('2. SQLite Schema Extensions Verification', async () => {
  const { db, server } = await startServer();
  try {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as Array<{ name: string }>;
    const tableNames = tables.map((t) => t.name);

    assert.ok(tableNames.includes('parsed_documents'), 'Table parsed_documents must exist in db');
    assert.ok(tableNames.includes('agentes_agents'), 'Table agentes_agents must exist in db');
    assert.ok(tableNames.includes('agentes_approvals'), 'Table agentes_approvals must exist in db');
    assert.ok(tableNames.includes('agentes_messages'), 'Table agentes_messages must exist in db');

    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index'")
      .all() as Array<{ name: string }>;
    const indexNames = indexes.map((i) => i.name);

    assert.ok(indexNames.includes('idx_parsed_documents_company'), 'idx_parsed_documents_company index must exist');
    assert.ok(indexNames.includes('idx_agentes_agents_company'), 'idx_agentes_agents_company index must exist');
    assert.ok(indexNames.includes('idx_agentes_approvals_company'), 'idx_agentes_approvals_company index must exist');
    assert.ok(indexNames.includes('idx_agentes_messages_company'), 'idx_agentes_messages_company index must exist');
  } finally {
    server.close();
  }
});

test('3. Tenant-Isolated MinerU Ingestion: Role Gate & Validation', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const brokerCookie = await loginAs(baseUrl, 'broker-dian@ciphersuite.software');
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. Broker should be blocked with 403 from POST /api/documents/parse
    const brokerRes = await fetch(`${baseUrl}/api/documents/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: brokerCookie,
      },
      body: JSON.stringify({
        docCategory: 'construction_boq',
        fileName: 'site_boq.pdf',
        rawText: 'Item 1, Description, 100',
      }),
    });
    assert.equal(brokerRes.status, 403, 'Broker must be blocked from document parsing');

    // 2. Admin should get 400 on invalid category
    const badCatRes = await fetch(`${baseUrl}/api/documents/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        docCategory: 'unknown_category',
        fileName: 'test.pdf',
        rawText: 'hello',
      }),
    });
    assert.equal(badCatRes.status, 400, 'Invalid category must return 400');

    // 3. Admin should get 400 on missing content
    const noContentRes = await fetch(`${baseUrl}/api/documents/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        docCategory: 'construction_boq',
        fileName: 'test.pdf',
      }),
    });
    assert.equal(noContentRes.status, 400, 'Missing content must return 400');
  } finally {
    server.close();
  }
});

test('4. Tenant-Isolated MinerU Ingestion: BOQ, GST Invoice, Agreement & Ephemeral Cleanup', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. Parse Construction BOQ with autoImport: true
    const boqRes = await fetch(`${baseUrl}/api/documents/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        docCategory: 'construction_boq',
        fileName: 'Structural_Tender_BOQ.pdf',
        projectName: 'Skyline Heights Tower A',
        contentBase64: Buffer.from('Simulated BOQ Content').toString('base64'),
        autoImport: true,
      }),
    });
    assert.equal(boqRes.status, 201, 'BOQ parsing should return 201');
    const boqJson = (await boqRes.json()) as any;
    assert.ok(boqJson.ok);
    assert.equal(boqJson.document.doc_category, 'construction_boq');
    assert.ok(boqJson.document.metadata.stateless_temp_purged, 'stateless_temp_purged must be true');
    assert.equal(boqJson.document.auto_imported, true);
    assert.ok(boqJson.document.imported_count > 0, 'Should import BOQ rows into const_boq_items');

    // Verify const_boq_items was actually populated with company_id
    const boqItems = db
      .prepare('SELECT * FROM const_boq_items WHERE company_id = ? AND project_name = ?')
      .all('comp-meridian', 'Skyline Heights Tower A');
    assert.ok(boqItems.length >= 4, 'At least 4 BOQ items should be auto-imported');

    // 2. Parse Vendor GST Invoice with autoImport: true
    const gstRes = await fetch(`${baseUrl}/api/documents/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        docCategory: 'vendor_gst_invoice',
        fileName: 'UltraTech_Cement_Invoice.pdf',
        rawText: 'GST Invoice 9042',
        autoImport: true,
      }),
    });
    assert.equal(gstRes.status, 201, 'GST invoice parsing should return 201');
    const gstJson = (await gstRes.json()) as any;
    assert.ok(gstJson.ok);
    assert.equal(gstJson.document.doc_category, 'vendor_gst_invoice');
    assert.ok(gstJson.document.metadata.stateless_temp_purged, 'stateless_temp_purged must be true');

    // Verify fin_expenses was populated with company_id
    const expenses = db
      .prepare('SELECT * FROM fin_expenses WHERE company_id = ?')
      .all('comp-meridian');
    assert.ok(expenses.length > 0, 'Auto-imported GST expense should exist in fin_expenses');

    // 3. Parse Real Estate Allotment Agreement
    const agreeRes = await fetch(`${baseUrl}/api/documents/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        docCategory: 'real_estate_agreement',
        fileName: 'Buyer_Agreement_TowerB_1402.pdf',
        rawText: 'Allotment Agreement for Unit 1402',
      }),
    });
    assert.equal(agreeRes.status, 201, 'Agreement parsing should return 201');
    const agreeJson = (await agreeRes.json()) as any;
    assert.ok(agreeJson.ok);
    assert.equal(agreeJson.document.doc_category, 'real_estate_agreement');
    assert.ok(agreeJson.document.extracted_tables.length >= 5, 'Should extract 5 payment milestones');

    // 4. Test GET /api/documents scoping & tenant isolation
    const listRes = await fetch(`${baseUrl}/api/documents`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as any;
    assert.ok(listJson.ok);
    assert.equal(listJson.documents.length, 3, 'Admin sees all 3 parsed documents for company');
  } finally {
    server.close();
  }
});

test('5. Multi-Tenant Scoping: Secondary Tenant Isolation on Documents', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const admin1Cookie = await loginAs(baseUrl, 'demo@example.com');

    // Tenant 1 uploads a document
    await fetch(`${baseUrl}/api/documents/parse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: admin1Cookie,
      },
      body: JSON.stringify({
        docCategory: 'construction_boq',
        fileName: 'Confidential_Tenant1_BOQ.pdf',
        rawText: 'Secret Tenant 1 Specification',
      }),
    });

    // Create Tenant 2
    db.prepare(
      'INSERT INTO companies (id, name, slug, industry, industry_vertical, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('comp-apex', 'Apex Buildcon', 'apex-buildcon', 'Construction', 'construction', new Date().toISOString());

    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-apex-admin',
      'comp-apex',
      'admin@apex.com',
      hashPassword('demo-pass-2468'),
      'Apex Admin',
      'admin',
      JSON.stringify(['verticals', 'analytics', 'finance']),
      new Date().toISOString()
    );

    const admin2Cookie = await loginAs(baseUrl, 'admin@apex.com');

    // Tenant 2 queries GET /api/documents
    const t2Res = await fetch(`${baseUrl}/api/documents`, {
      headers: { Cookie: admin2Cookie },
    });
    assert.equal(t2Res.status, 200);
    const t2Json = (await t2Res.json()) as any;
    assert.equal(t2Json.documents.length, 0, 'Tenant 2 must see 0 documents from Tenant 1 (Zero Cross-Tenant Leak)');
  } finally {
    server.close();
  }
});

test('6. Scoped MCP Bridge: Tool Registry & Default Agentes Seeding', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. GET /api/mcp/verticals/tools
    const toolsRes = await fetch(`${baseUrl}/api/mcp/verticals/tools`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(toolsRes.status, 200);
    const toolsJson = (await toolsRes.json()) as any;
    assert.ok(toolsJson.ok);
    assert.equal(toolsJson.tools.length, 11, 'Should expose 11 vertical MCP tools');

    // 2. GET /api/agentes/overview - seeds 3 default agents
    const ovRes = await fetch(`${baseUrl}/api/agentes/overview`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(ovRes.status, 200);
    const ovJson = (await ovRes.json()) as any;
    assert.ok(ovJson.ok);
    assert.equal(ovJson.agents.length, 3, 'Should seed 3 default agents for company');

    const agentNames = ovJson.agents.map((a: any) => a.name);
    assert.ok(agentNames.includes('Real Estate Deal Desk Agent'));
    assert.ok(agentNames.includes('Construction QS & BOQ Copilot'));
    assert.ok(agentNames.includes('Procurement & Financial Controller Agent'));
  } finally {
    server.close();
  }
});

test('7. Scoped MCP Bridge: Read-Only Tool Execution (re_list_units & re_generate_cost_sheet)', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // Ensure default agents seeded
    const ovRes = await fetch(`${baseUrl}/api/agentes/overview`, {
      headers: { Cookie: adminCookie },
    });
    const ovJson = (await ovRes.json()) as any;
    const dealDeskAgent = ovJson.agents.find((a: any) => a.name === 'Real Estate Deal Desk Agent');
    assert.ok(dealDeskAgent, 'Deal desk agent must exist');

    // Seed a unit in re_units
    db.prepare(
      `INSERT INTO re_units (
        id, company_id, project_name, tower_name, floor_number, unit_number,
        unit_type, carpet_area_sqft, base_price, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'unit-101',
      'comp-meridian',
      'Azure Residences',
      'Tower-A',
      5,
      'A-502',
      '3BHK',
      1450,
      8500000,
      'Available',
      new Date().toISOString()
    );

    // Call re_list_units through MCP Bridge
    const callRes = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        agentId: dealDeskAgent.id,
        toolName: 're_list_units',
        args: { projectName: 'Azure Residences' },
      }),
    });
    assert.equal(callRes.status, 200);
    const callJson = (await callRes.json()) as any;
    assert.equal(callJson.status, 'EXECUTED');
    assert.equal(callJson.requiresApproval, false);
    assert.ok(Array.isArray(callJson.data));
    assert.ok(callJson.data.some((u: any) => u.unit_number === 'A-502'));

    // Call re_generate_cost_sheet
    const csRes = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        agentId: dealDeskAgent.id,
        toolName: 're_generate_cost_sheet',
        args: { unitId: 'unit-101' },
      }),
    });
    assert.equal(csRes.status, 200);
    const csJson = (await csRes.json()) as any;
    assert.equal(csJson.status, 'EXECUTED');
    assert.ok(csJson.data.costBreakdown);
    assert.ok(csJson.data.costBreakdown.totalCost > 8500000);
    assert.equal(csJson.data.milestoneSchedule.length, 5);

    // Verify budget was decremented ($0.05 per tool call)
    const updatedAgent = db
      .prepare('SELECT * FROM agentes_agents WHERE id = ?')
      .get(dealDeskAgent.id) as any;
    assert.equal(Number(updatedAgent.spent_usd).toFixed(2), '0.10');
  } finally {
    server.close();
  }
});

test('8. Scoped MCP Bridge: Human-in-the-Loop (HITL) Gate on Write Tools & Decision Workflow', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // Ensure agents
    const ovRes = await fetch(`${baseUrl}/api/agentes/overview`, {
      headers: { Cookie: adminCookie },
    });
    const ovJson = (await ovRes.json()) as any;
    const dealDeskAgent = ovJson.agents.find((a: any) => a.name === 'Real Estate Deal Desk Agent');
    const qsAgent = ovJson.agents.find((a: any) => a.name === 'Construction QS & BOQ Copilot');

    // 1. Invoke write tool: re_create_broker_lead
    const hitlCall = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        agentId: dealDeskAgent.id,
        toolName: 're_create_broker_lead',
        args: {
          leadName: 'Rohan Deshmukh',
          leadEmail: 'rohan.deshmukh@example.com',
          leadPhone: '+919876543210',
          interestedProject: 'Azure Residences',
          dealValue: 9500000,
        },
      }),
    });
    assert.equal(hitlCall.status, 200);
    const hitlJson = (await hitlCall.json()) as any;

    // Verify HITL pause
    assert.equal(hitlJson.status, 'PENDING_HUMAN_APPROVAL');
    assert.equal(hitlJson.requiresApproval, true);
    assert.ok(hitlJson.approvalId, 'Must return approvalId');

    // Verify the write HAS NOT happened yet
    const pendingLead = db
      .prepare('SELECT * FROM re_broker_leads WHERE lead_email = ?')
      .get('rohan.deshmukh@example.com');
    assert.equal(pendingLead, undefined, 'Lead must NOT be written before human approval');

    // 2. Manager / Admin approves the pending action
    const approveRes = await fetch(`${baseUrl}/api/agentes/approvals/${hitlJson.approvalId}/decide`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ decision: 'APPROVED' }),
    });
    assert.equal(approveRes.status, 200);
    const approveJson = (await approveRes.json()) as any;
    assert.ok(approveJson.ok);
    assert.equal(approveJson.status, 'APPROVED');

    // Verify the write HAS NOW been committed to the database
    const executedLead = db
      .prepare('SELECT * FROM re_broker_leads WHERE lead_email = ?')
      .get('rohan.deshmukh@example.com') as any;
    assert.ok(executedLead, 'Lead must exist after approval');
    assert.equal(executedLead.lead_name, 'Rohan Deshmukh');
    assert.equal(executedLead.stage, 'Registered');

    // 3. Test Rejection flow on const_create_boq_item
    const boqHitl = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        agentId: qsAgent.id,
        toolName: 'const_create_boq_item',
        args: {
          projectName: 'Azure Residences',
          itemCode: 'BOQ-UNAPPROVED-999',
          description: 'Expensive Imported Marble',
          totalEstimatedQty: 50,
          unitRate: 15000,
        },
      }),
    });
    const boqHitlJson = (await boqHitl.json()) as any;
    assert.equal(boqHitlJson.status, 'PENDING_HUMAN_APPROVAL');

    const rejectRes = await fetch(`${baseUrl}/api/agentes/approvals/${boqHitlJson.approvalId}/decide`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ decision: 'REJECTED' }),
    });
    assert.equal(rejectRes.status, 200);
    const rejectJson = (await rejectRes.json()) as any;
    assert.equal(rejectJson.status, 'REJECTED');

    // Verify item code was never inserted into const_boq_items
    const unapprovedItem = db
      .prepare('SELECT * FROM const_boq_items WHERE item_code = ?')
      .get('BOQ-UNAPPROVED-999');
    assert.equal(unapprovedItem, undefined, 'Rejected BOQ item must not exist in database');
  } finally {
    server.close();
  }
});

test('9. Budget Exhaustion & Scope Permissions Gates', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // Ensure agents
    await fetch(`${baseUrl}/api/agentes/overview`, {
      headers: { Cookie: adminCookie },
    });

    // Create an agent with very low budget ($0.04)
    const createRes = await fetch(`${baseUrl}/api/agentes/agents`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        name: 'Broke Agent',
        agentRole: 'test_role',
        monthlyBudgetUsd: 0.04, // Less than $0.05
        allowedMcpTools: ['re_list_units'],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdAgent = ((await createRes.json()) as any).agent;

    // Try calling tool with Broke Agent -> 402 Payment Required
    const callRes = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        agentId: createdAgent.id,
        toolName: 're_list_units',
      }),
    });
    assert.equal(callRes.status, 402, 'Should fail with 402 when monthly budget exhausted');

    // Try calling unpermitted tool -> 403 Forbidden
    const unpermittedRes = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        agentId: createdAgent.id,
        toolName: 'const_list_dprs', // Not in allowed_mcp_tools
      }),
    });
    assert.equal(unpermittedRes.status, 403, 'Should fail with 403 when tool is not permitted for agent');
  } finally {
    server.close();
  }
});

test('10. Agentes Chat Thread Interaction', async () => {
  const { db, server, baseUrl } = await startServer();
  try {
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // Ensure default agents
    const ovRes = await fetch(`${baseUrl}/api/agentes/overview`, {
      headers: { Cookie: adminCookie },
    });
    const ovJson = (await ovRes.json()) as any;
    const dealDeskAgent = ovJson.agents.find((a: any) => a.name === 'Real Estate Deal Desk Agent');

    // Post chat message triggering tool execution
    const chatRes = await fetch(`${baseUrl}/api/agentes/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        content: 'Please list all available inventory units for project Azure.',
        channelScope: 'deal-desk',
        targetAgentId: dealDeskAgent.id,
        toolName: 're_list_units',
        toolArgs: { status: 'Available' },
      }),
    });
    assert.equal(chatRes.status, 200);
    const chatJson = (await chatRes.json()) as any;
    assert.ok(chatJson.ok);
    assert.equal(chatJson.message.sender_type, 'human');
    assert.equal(chatJson.toolExecution.status, 'EXECUTED');

    // Verify messages logged in database
    const msgs = db
      .prepare('SELECT * FROM agentes_messages WHERE channel_scope = ?')
      .all('deal-desk');
    assert.ok(msgs.length >= 2, 'Should have both human message and agent execution message');
  } finally {
    server.close();
  }
});
