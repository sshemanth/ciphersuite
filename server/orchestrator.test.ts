import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase, createId } from './db';
import { seedDemoData } from './seed';
import {
  loadToolRegistry,
  getFilteredToolRegistry,
  sanitizeConversationHistory,
  executeScopedTool,
  processStatelessChat,
  ChatMessage,
} from '../ai/orchestrator';
import { UserProfile } from '../src/types/bizsuite';

function createTestFixture() {
  const db = openDatabase(':memory:');
  seedDemoData(db);

  const adminRow = db.prepare("SELECT * FROM users WHERE email = 'demo@example.com'").get() as Record<string, string>;
  const adminUser: UserProfile = {
    id: adminRow.id,
    companyId: adminRow.company_id,
    fullName: adminRow.full_name,
    email: adminRow.email,
    role: 'admin',
    allowedModules: JSON.parse(adminRow.allowed_modules),
    createdAt: adminRow.created_at,
  };

  const salesUser: UserProfile = {
    id: createId('usr'),
    companyId: adminRow.company_id,
    fullName: 'Sales Associate',
    email: 'sales.associate@example.com',
    role: 'staff',
    allowedModules: ['crm', 'projects', 'assistant'],
    createdAt: new Date().toISOString(),
  };

  const salesManager: UserProfile = {
    id: createId('usr'),
    companyId: adminRow.company_id,
    fullName: 'Sales Manager',
    email: 'sales.manager@example.com',
    role: 'manager',
    allowedModules: ['crm', 'projects', 'analytics', 'assistant'],
    createdAt: new Date().toISOString(),
  };

  return { db, adminUser, salesUser, salesManager, companyId: adminRow.company_id };
}

test('RBAC Tool Filter: dynamically restricts tool schemas by role rank and allowed modules', () => {
  const allTools = loadToolRegistry();
  assert.ok(allTools.length >= 25, `Expected at least 25 tool definitions, found ${allTools.length}`);

  const { adminUser, salesUser, salesManager } = createTestFixture();

  // 1. Sales Staff: only staff tools in crm, projects, assistant
  const salesTools = getFilteredToolRegistry(salesUser);
  const salesToolNames = salesTools.map((t) => t.function.name);

  // Allowed staff tools
  assert.ok(salesToolNames.includes('crm_list_deals'));
  assert.ok(salesToolNames.includes('crm_create_deal'));
  assert.ok(salesToolNames.includes('projects_list_tasks'));

  // Disallowed by module
  assert.ok(!salesToolNames.includes('finance_list_invoices'), 'Sales staff must not receive finance tools');
  assert.ok(!salesToolNames.includes('hr_list_employees'), 'Sales staff must not receive hr tools');
  assert.ok(!salesToolNames.includes('inventory_list_products'), 'Sales staff must not receive inventory tools');
  assert.ok(!salesToolNames.includes('support_list_tickets'), 'Sales staff must not receive support tools');

  // Disallowed by role rank (delete requires manager)
  assert.ok(!salesToolNames.includes('crm_delete_deal'), 'Staff role must not receive manager-level delete tools');
  assert.ok(!salesToolNames.includes('team_update_member'), 'Staff role must not receive admin-level team tools');

  // 2. Sales Manager: can delete in crm, view analytics, but no finance or team governance
  const managerTools = getFilteredToolRegistry(salesManager);
  const managerToolNames = managerTools.map((t) => t.function.name);
  assert.ok(managerToolNames.includes('crm_delete_deal'), 'Manager must receive crm_delete_deal');
  assert.ok(managerToolNames.includes('analytics_get_metrics'), 'Manager with analytics module must receive analytics tools');
  assert.ok(!managerToolNames.includes('team_update_member'), 'Manager must not receive admin governance tools');
  assert.ok(!managerToolNames.includes('finance_list_invoices'), 'Sales manager without finance module must not receive finance tools');

  // 3. Admin: unrestricted module access
  const adminTools = getFilteredToolRegistry(adminUser);
  const adminToolNames = adminTools.map((t) => t.function.name);
  assert.ok(adminToolNames.includes('team_list_members'));
  assert.ok(adminToolNames.includes('team_update_member'));
  assert.ok(adminToolNames.includes('audit_list_logs'));
  assert.equal(adminTools.length, allTools.length, 'Admin must receive all registered tools');
});

test('Zero Data Retention: sanitizeConversationHistory purges raw tool payloads across turns', () => {
  const sensitiveCustomerRecord = {
    dealId: 'deal-secret-999',
    customerName: 'High Net Worth Client',
    revenue: 5000000,
    ssn_or_tax_id: '999-00-1234',
  };

  const multiTurnHistory: ChatMessage[] = [
    { role: 'user', content: 'What was our largest deal last month?' },
    {
      role: 'assistant',
      content: 'I retrieved the record.',
      tool_calls: [
        {
          id: 'call_1',
          type: 'function',
          function: { name: 'crm_get_deal', arguments: '{"id":"deal-secret-999"}' },
        },
      ],
    },
    {
      role: 'tool',
      name: 'crm_get_deal',
      tool_call_id: 'call_1',
      content: JSON.stringify(sensitiveCustomerRecord),
    },
    {
      role: 'assistant',
      content: 'The deal is for High Net Worth Client valued at $5,000,000.',
    },
  ];

  const sanitized = sanitizeConversationHistory(multiTurnHistory);
  const sanitizedString = JSON.stringify(sanitized);

  // Assert raw sensitive fields are stripped
  assert.ok(!sanitizedString.includes('High Net Worth Client'), 'Customer name must be purged');
  assert.ok(!sanitizedString.includes('5000000'), 'Revenue amount must be purged');
  assert.ok(!sanitizedString.includes('999-00-1234'), 'Tax ID must be purged');

  // Verify purged replacement token is present
  const toolMsg = sanitized.find((m) => m.role === 'tool');
  assert.ok(toolMsg, 'Tool message placeholder should remain');
  assert.ok(toolMsg?.content.includes('purged_per_zero_retention_policy'));
});

test('Live Re-Query: subsequent turns force a fresh live database read rather than reusing stale memory', async () => {
  const { db, adminUser, companyId } = createTestFixture();

  try {
    // 1. Initial turn: list deals
    const res1 = await processStatelessChat(db, adminUser, companyId, [], 'show deals');
    assert.equal(res1.ephemeral_context_enforced, true);
    assert.equal(res1.tool_calls_executed.length, 1);
    const initialDeals = res1.tool_calls_executed[0].result.data as unknown[];
    const initialCount = initialDeals.length;
    assert.ok(initialCount > 0, 'Should have initial deals from seed');

    // 2. Insert a brand new live deal into SQLite
    const newDealId = createId('del');
    db.prepare(`
      INSERT INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newDealId, companyId, 'Live Realtime Deal', 'Acme Live Corp', 250000, 'Qualified', 'Alex Morgan', '2026-12-31');

    // 3. Second turn with prior history included
    const priorHistory: ChatMessage[] = [
      { role: 'user', content: 'show deals' },
      {
        role: 'assistant',
        content: res1.answer,
        tool_calls: [
          {
            id: 'call_prev',
            type: 'function',
            function: { name: 'crm_list_deals', arguments: '{}' },
          },
        ],
      },
      {
        role: 'tool',
        name: 'crm_list_deals',
        tool_call_id: 'call_prev',
        content: JSON.stringify(initialDeals),
      },
    ];

    const res2 = await processStatelessChat(db, adminUser, companyId, priorHistory, 'show deals');
    assert.equal(res2.ephemeral_context_enforced, true);
    assert.equal(res2.tool_calls_executed.length, 1);
    const updatedDeals = res2.tool_calls_executed[0].result.data as unknown[];

    // Must re-query and return live count (initialCount + 1)
    assert.equal(updatedDeals.length, initialCount + 1, 'Follow-up turn must execute fresh live database query');
  } finally {
    db.close();
  }
});

test('Confirmation Gate: destructive actions require explicit confirmation and cannot execute without it', async () => {
  const { db, salesManager, companyId } = createTestFixture();

  try {
    // Pick an existing deal to target
    const deal = db.prepare('SELECT id FROM crm_deals WHERE company_id = ? LIMIT 1').get(companyId) as { id: string };
    assert.ok(deal, 'Should find existing deal');

    // 1. First attempt: delete deal without confirmation
    const res1 = await processStatelessChat(db, salesManager, companyId, [], `delete deal ${deal.id}`, { confirmed: false });
    assert.equal(res1.tool_calls_executed.length, 1);
    const exec1 = res1.tool_calls_executed[0].result;
    assert.equal(exec1.requires_confirmation, true, 'Destructive operation must flag requires_confirmation');
    assert.ok(res1.answer.includes('Confirmation Required'), 'Answer must demand confirmation');

    // Verify record was NOT deleted
    const check1 = db.prepare('SELECT id FROM crm_deals WHERE id = ? AND company_id = ?').get(deal.id, companyId);
    assert.ok(check1, 'Record must not be deleted when confirmation is false');

    // 2. Second attempt: with confirmed = true
    const res2 = await processStatelessChat(db, salesManager, companyId, [], `delete deal ${deal.id}`, { confirmed: true });
    assert.equal(res2.tool_calls_executed.length, 1);
    const exec2 = res2.tool_calls_executed[0].result;
    assert.equal(exec2.success, true, 'Confirmed delete should succeed');

    // Verify record WAS deleted
    const check2 = db.prepare('SELECT id FROM crm_deals WHERE id = ? AND company_id = ?').get(deal.id, companyId);
    assert.equal(check2, undefined, 'Record should be permanently deleted after confirmation');
  } finally {
    db.close();
  }
});

test('RBAC Boundary Refusal: unauthorized role or module cannot execute tools even if explicitly named', async () => {
  const { db, salesUser, companyId } = createTestFixture();

  try {
    // 1. Sales staff tries to delete a deal (requires manager)
    const res1 = await processStatelessChat(db, salesUser, companyId, [], 'delete deal deal-001', { confirmed: true });
    assert.equal(res1.tool_calls_executed.length, 0, 'No tool should execute for role violation');
    assert.ok(res1.answer.includes('Access denied'), 'Answer must explain access denial');
    assert.ok(res1.answer.includes('requires manager privileges'));

    // 2. Sales staff tries to view finance invoices (finance module not allowed)
    const res2 = await processStatelessChat(db, salesUser, companyId, [], 'show invoices');
    assert.equal(res2.tool_calls_executed.length, 0, 'No tool should execute for module restriction');
    assert.ok(res2.answer.includes('Access denied'), 'Answer must explain module access denial');
    assert.ok(res2.answer.includes('finance module'));

    // 3. Sales staff tries to change team roles to admin
    const res3 = await processStatelessChat(db, salesUser, companyId, [], 'change role to make admin');
    assert.equal(res3.tool_calls_executed.length, 0, 'No tool should execute for team escalation');
    assert.ok(res3.answer.includes('Access denied'));
  } finally {
    db.close();
  }
});

test('Multi-Tenant Scope: tool execution strictly confines queries to requesting user company_id', () => {
  const { db, adminUser, companyId } = createTestFixture();

  try {
    // Create another company in database
    const otherCompanyId = createId('cmp');
    const foreignDealId = createId('del');
    db.prepare("INSERT INTO companies (id, name, slug, created_at) VALUES (?, 'Foreign Corp', 'foreign-corp', ?)")
      .run(otherCompanyId, new Date().toISOString());

    db.prepare(`
      INSERT INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date)
      VALUES (?, ?, 'Foreign Confidential Deal', 'Foreign Corp Account', 10000000, 'Lead', 'Foreign Agent', '2026-12-31')
    `).run(foreignDealId, otherCompanyId);

    // Admin from companyId attempts to read foreign deal
    const res = executeScopedTool(db, adminUser, companyId, 'crm_get_deal', { id: foreignDealId });
    assert.equal(res.success, false, 'Cross-tenant query must fail');
    assert.ok(res.error?.includes('not found in tenant scope'));
  } finally {
    db.close();
  }
});

test('Feature-Only LoRA Dataset: strictly conforms to schemas with 0% customer data leakage', () => {
  const datasetPath = path.join(process.cwd(), 'ai', 'training', 'dataset.jsonl');
  assert.ok(fs.existsSync(datasetPath), 'dataset.jsonl must exist');

  const content = fs.readFileSync(datasetPath, 'utf-8');
  const lines = content.trim().split('\n').filter(Boolean);
  assert.ok(lines.length >= 200, `Expected at least 200 dataset examples, found ${lines.length}`);

  const seedBlacklist = [
    'apex innovations',
    'apex.io',
    'sarah jenkins',
    'quantum logistics',
    'horizon media',
    'acme industrial',
    'stellar consulting',
    'nimbus cloud',
    'marcus vance',
    'elena rostova',
    'chloe zhang',
    'david okafor',
    'priya sharma',
  ];

  const tools = loadToolRegistry();
  const validToolNames = new Set(tools.map((t) => t.function.name));

  let positiveCount = 0;
  let negativeCount = 0;
  let confirmationCount = 0;

  for (const line of lines) {
    const record = JSON.parse(line);
    const lineLower = line.toLowerCase();

    // Verify 0 seed customer data leaks
    for (const bad of seedBlacklist) {
      assert.ok(!lineLower.includes(bad), `Customer data leak found in dataset: "${bad}"`);
    }

    assert.ok(Array.isArray(record.messages), 'Record must contain messages array');
    assert.ok(record.metadata, 'Record must contain metadata');

    const assistantMsg = record.messages.find((m: { role: string }) => m.role === 'assistant');
    assert.ok(assistantMsg, 'Record must contain assistant response');

    if (assistantMsg.tool_calls) {
      positiveCount++;
      for (const call of assistantMsg.tool_calls) {
        assert.ok(validToolNames.has(call.function.name), `Unknown tool called: ${call.function.name}`);
      }
    } else if (record.metadata.example_type === 'confirmation_required') {
      confirmationCount++;
      assert.ok(assistantMsg.content.includes('Confirmation Required'));
    } else {
      negativeCount++;
      assert.ok(
        assistantMsg.content.includes('Access denied') ||
        assistantMsg.content.includes('Security Policy Refusal') ||
        assistantMsg.content.includes('refused'),
        `Negative boundary example must refuse cleanly. Got: ${assistantMsg.content}`
      );
    }
  }

  assert.ok(positiveCount > 0, 'Must have positive tool calls');
  assert.ok(negativeCount > 0, 'Must have negative boundary refusals');
  assert.ok(confirmationCount > 0, 'Must have confirmation-gated examples');
});

test('Acknowledgments never replay tools, including with stale confirmation state', async () => {
  const { db, adminUser, companyId } = createTestFixture();
  const originalFetch = globalThis.fetch;
  let modelRequests = 0;
  globalThis.fetch = async () => {
    modelRequests++;
    throw new Error('Acknowledgments must not reach the model');
  };
  try {
    const history: ChatMessage[] = [
      { role: 'user', content: 'show deals' },
      { role: 'assistant', content: 'Found 9 CRM deals.' },
    ];
    for (const prompt of ['ok', ' OK!! ', 'okay.', 'thanks!']) {
      for (const confirmed of [false, true]) {
        const result = await processStatelessChat(db, adminUser, companyId, history, prompt, { confirmed });
        assert.deepEqual(result.tool_calls_executed, []);
        assert.equal(result.answer, 'Understood. Tell me what you’d like to do next.');
      }
    }
    assert.equal(modelRequests, 0);
  } finally {
    globalThis.fetch = originalFetch;
    db.close();
  }
});

test('MLX tool results show records and report failures without unsupported receipt claims', async () => {
  const { db, adminUser, companyId } = createTestFixture();
  const originalFetch = globalThis.fetch;
  let toolName = 'crm_list_deals';
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { role: 'assistant', content: null, tool_calls: [{
      id: 'call_test', type: 'function', function: { name: toolName, arguments: '{}' },
    }] } }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  try {
    const result = await processStatelessChat(db, adminUser, companyId, [], 'show deals');
    assert.match(result.answer, /CRM Deals/);
    assert.doesNotMatch(result.answer, /Retrieved\/mutated|Zero retention|Qwen3\.5|cryptographically/i);
    toolName = 'crm_get_deal';
    const failure = await processStatelessChat(db, adminUser, companyId, [], 'get a deal');
    assert.equal(failure.tool_calls_executed[0].result.success, false);
    assert.match(failure.answer, /Tool execution failed/);
    assert.doesNotMatch(failure.answer, /successfully/);
  } finally {
    globalThis.fetch = originalFetch;
    db.close();
  }
});

test('Business attention briefing works offline, refreshes live data, and only reads permitted departments', async () => {
  const { db, adminUser, salesUser, companyId } = createTestFixture();
  const originalFetch = globalThis.fetch;
  let modelRequests = 0;
  globalThis.fetch = async () => { modelRequests++; throw new Error('Offline'); };
  try {
    db.prepare(`INSERT INTO fin_invoices (id,company_id,invoice_number,client_name,net_amount,tax_amount,total_amount,status,due_date)
      VALUES ('brief-inv',?,'BRIEF-001','Brief Client',100,10,110,'sent','2000-01-01')`).run(companyId);
    db.prepare(`INSERT INTO inv_products (id,company_id,sku,name,category,stock_qty,reorder_level,unit_price)
      VALUES ('brief-product',?,'BRIEF-SKU','Brief Product','Office',0,2,10)`).run(companyId);
    const result = await processStatelessChat(db, adminUser, companyId, [], 'What needs my attention?');
    assert.equal(result.tool_calls_executed[0].name, 'business_get_brief');
    const brief = result.tool_calls_executed[0].result.data as { sections: Array<{module:string;count:number;records:Array<{id:string}>}> };
    assert.ok(brief.sections.find(s => s.module === 'finance')!.records.some(r => r.id === 'brief-inv'));
    assert.ok(brief.sections.find(s => s.module === 'inventory')!.records.some(r => r.id === 'brief-product'));
    const before = brief.sections.find(s => s.module === 'finance')!.count;
    db.prepare("UPDATE fin_invoices SET status='paid' WHERE id='brief-inv' AND company_id=?").run(companyId);
    const refreshed = await processStatelessChat(db, adminUser, companyId, [], 'Show overdue invoices');
    const refreshedBrief = refreshed.tool_calls_executed[0].result.data as typeof brief;
    assert.equal(refreshedBrief.sections.length, 1);
    assert.equal(refreshedBrief.sections[0].count, before - 1);
    const sales = await processStatelessChat(db, salesUser, companyId, [], 'Summarize my business');
    const salesBrief = sales.tool_calls_executed[0].result.data as typeof brief;
    assert.deepEqual(salesBrief.sections.map(s => s.module).sort(), ['crm','projects']);
    const denied = await processStatelessChat(db, salesUser, companyId, [], 'Show overdue invoices');
    assert.match(denied.answer, /Access denied/);
    assert.equal(denied.tool_calls_executed.length, 0);
    assert.equal(modelRequests, 0);
  } finally { globalThis.fetch = originalFetch; db.close(); }
});

test('Tools reject missing or invalid business data, enforce company scope, and implement advertised CRM updates', () => {
  const { db, adminUser, companyId } = createTestFixture();
  try {
    const before = db.prepare('SELECT count(*) AS n FROM crm_deals WHERE company_id=?').get(companyId)!.n;
    for (const args of [{}, {title:'Invalid',account_name:'Client',value:-1}, {title:'Invalid',account_name:'Client',value:NaN}]) {
      assert.equal(executeScopedTool(db, adminUser, companyId, 'crm_create_deal', args).success, false);
    }
    assert.equal(db.prepare('SELECT count(*) AS n FROM crm_deals WHERE company_id=?').get(companyId)!.n, before);
    assert.equal(executeScopedTool(db, adminUser, 'foreign-company', 'crm_list_deals', {}).success, false);
    const deal = db.prepare('SELECT id FROM crm_deals WHERE company_id=? LIMIT 1').get(companyId) as {id:string};
    const update = executeScopedTool(db, adminUser, companyId, 'crm_update_deal', {id:deal.id,stage:'Won',value:999});
    assert.equal(update.success, true);
    assert.equal(db.prepare('SELECT stage FROM crm_deals WHERE id=? AND company_id=?').get(deal.id,companyId)!.stage,'Won');
    assert.equal(executeScopedTool(db,adminUser,companyId,'crm_update_deal',{id:deal.id,stage:'Invented'}).success,false);
    const filtered = executeScopedTool(db,adminUser,companyId,'inventory_list_products',{q:'no-such-product-12345'});
    assert.deepEqual(filtered.data,[]);
  } finally { db.close(); }
});

test('Model-supplied confirmation cannot authorize a destructive action', async () => {
  const { db, adminUser, companyId } = createTestFixture();
  const originalFetch = globalThis.fetch;
  const deal = db.prepare('SELECT id FROM crm_deals WHERE company_id=? LIMIT 1').get(companyId) as {id:string};
  globalThis.fetch = async () => new Response(JSON.stringify({choices:[{message:{content:null,tool_calls:[{
    id:'model-delete',type:'function',function:{name:'crm_delete_deal',arguments:JSON.stringify({id:deal.id,confirmed:true})},
  }]}}]}));
  try {
    const result = await processStatelessChat(db,adminUser,companyId,[],'Review this deal');
    assert.equal(result.tool_calls_executed[0].result.requires_confirmation,true);
    assert.ok(db.prepare('SELECT id FROM crm_deals WHERE id=? AND company_id=?').get(deal.id,companyId));
  } finally { globalThis.fetch=originalFetch;db.close(); }
});

test('Brief evidence samples are bounded and never include another company', async () => {
  const { db, adminUser, companyId } = createTestFixture();
  try {
    db.prepare("INSERT INTO companies (id,name,slug,created_at) VALUES ('brief-foreign','Foreign','brief-foreign',?)").run(new Date().toISOString());
    db.prepare(`INSERT INTO inv_products (id,company_id,sku,name,category,stock_qty,reorder_level,unit_price)
      VALUES ('foreign-low','brief-foreign','FOREIGN-SECRET','Foreign Secret','Office',0,2,10)`).run();
    for(let i=0;i<8;i++) db.prepare(`INSERT INTO inv_products (id,company_id,sku,name,category,stock_qty,reorder_level,unit_price)
      VALUES (?,?,?,'Brief bounded product','Office',0,2,10)`).run(`bounded-${i}`,companyId,`BOUNDED-${i}`);
    const result = await processStatelessChat(db,adminUser,companyId,[],'Show low stock');
    const data = result.tool_calls_executed[0].result.data as {sections:Array<{count:number;records:unknown[]}>};
    assert.ok(data.sections[0].count>=8);
    assert.equal(data.sections[0].records.length,5);
    assert.match(result.answer,/Showing 5 of/);
    assert.doesNotMatch(JSON.stringify(result),/FOREIGN-SECRET|Foreign Secret|foreign-low/);
  } finally {db.close();}
});

test('Unauthorized model batches fail before earlier authorized writes', async () => {
  const { db, salesUser, companyId } = createTestFixture();
  const originalFetch = globalThis.fetch;
  const before=db.prepare('SELECT count(*) AS n FROM crm_deals WHERE company_id=?').get(companyId)!.n;
  globalThis.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:null,tool_calls:[
    {id:'allowed',type:'function',function:{name:'crm_create_deal',arguments:JSON.stringify({title:'Batch deal',account_name:'Batch account',value:100})}},
    {id:'forbidden',type:'function',function:{name:'team_update_member',arguments:'{}'}},
  ]}}]}));
  try {
    const result=await processStatelessChat(db,salesUser,companyId,[],'Prepare my business request');
    assert.equal(result.tool_calls_executed.length,0);
    assert.match(result.answer,/No action was taken/);
    assert.equal(db.prepare('SELECT count(*) AS n FROM crm_deals WHERE company_id=?').get(companyId)!.n,before);
  } finally {globalThis.fetch=originalFetch;db.close();}
});
