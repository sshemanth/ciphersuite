import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp } from './app';
import { openDatabase, hashPassword } from './db';
import { seedDemoData } from './seed';
import { seedVerticalWorkspace } from './verticalService';
import type { UserRole } from '../src/types/bizsuite';

async function startVerticalTestServer() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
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

test('Vertical schema migration: all 9 tables exist and companies/users have vertical columns and 8 roles', async () => {
  const { db, server } = await startVerticalTestServer();
  try {
    // 1. Check companies columns
    const companyCols = db.prepare('PRAGMA table_info(companies)').all() as Array<{ name: string }>;
    const colNames = companyCols.map((c) => c.name);
    assert.ok(colNames.includes('industry_vertical'), 'companies must have industry_vertical');
    assert.ok(colNames.includes('terminology_map'), 'companies must have terminology_map');
    assert.ok(colNames.includes('custom_fields_schema'), 'companies must have custom_fields_schema');

    // 2. Check 9 vertical tables exist
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as Array<{ name: string }>;
    const tableNames = tables.map((t) => t.name);
    const expectedTables = [
      're_units',
      're_broker_leads',
      're_payment_schedules',
      're_snag_tickets',
      'const_boq_items',
      'const_dprs',
      'const_ra_bills',
      'const_rfis',
      'doc_templates',
    ];
    for (const t of expectedTables) {
      assert.ok(tableNames.includes(t), `Table ${t} must exist in database`);
    }

    // 3. Check users table role constraint supports all 8 roles
    const allRoles: UserRole[] = [
      'admin',
      'manager',
      'staff',
      'broker',
      'buyer',
      'site_engineer',
      'vendor_subcontractor',
      'architect_consultant',
    ];
    for (const role of allRoles) {
      const email = `test-${role}@example.com`;
      db.prepare(
        'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        `usr-test-${role}`,
        'comp-meridian',
        email,
        hashPassword('demo-pass-2468'),
        `Test ${role}`,
        role,
        JSON.stringify(['analytics']),
        new Date().toISOString()
      );
      const inserted = db.prepare('SELECT role FROM users WHERE email = ?').get(email) as { role: string };
      assert.equal(inserted.role, role);
    }
  } finally {
    server.close();
  }
});

test('Zero-Trust RBAC: External roles are strictly blocked (403) from generic modules and internal APIs', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate');

    // Login as external broker
    const brokerCookie = await loginAs(baseUrl, 'broker-dian@ciphersuite.software');

    // 1. Generic module read should be 403 Forbidden
    const crmRead = await fetch(`${baseUrl}/api/modules/crm/contacts`, {
      headers: { Cookie: brokerCookie },
    });
    assert.equal(crmRead.status, 403, 'External broker must not access generic CRM contacts');

    // 2. Generic module export should be 403 Forbidden
    const exportRead = await fetch(`${baseUrl}/api/modules/crm/deals/export`, {
      headers: { Cookie: brokerCookie },
    });
    assert.equal(exportRead.status, 403, 'External broker must not export generic module CSV');

    // 3. Analytics executive brief should be 403 Forbidden
    const briefRead = await fetch(`${baseUrl}/api/analytics/executive-brief`, {
      headers: { Cookie: brokerCookie },
    });
    assert.equal(briefRead.status, 403, 'External broker must not access executive brief');

    // 4. Team management should be 403 Forbidden
    const teamRead = await fetch(`${baseUrl}/api/team`, {
      headers: { Cookie: brokerCookie },
    });
    assert.equal(teamRead.status, 403, 'External broker must not access team API');
  } finally {
    server.close();
  }
});

test('Real Estate Suite: overview scoping, lead registration conflict check, and snag tickets', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate');

    const adminCookie = await loginAs(baseUrl, 'demo@example.com');
    const brokerCookie = await loginAs(baseUrl, 'broker-dian@ciphersuite.software');
    const buyerCookie = await loginAs(baseUrl, 'buyer-dian@ciphersuite.software');

    // 1. Admin overview sees all units, leads, schedules, and snags
    const adminOverviewRes = await fetch(`${baseUrl}/api/verticals/real-estate/overview`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminOverviewRes.status, 200);
    const adminData = await adminOverviewRes.json() as {
      units: unknown[];
      brokerLeads: unknown[];
      paymentSchedules: unknown[];
      snagTickets: unknown[];
    };
    assert.ok(adminData.units.length >= 8);
    assert.ok(adminData.brokerLeads.length >= 3);
    assert.ok(adminData.paymentSchedules.length >= 5);
    assert.ok(adminData.snagTickets.length >= 3);

    // 2. Broker overview sees units with buyer PII redacted and only own leads
    const brokerOverviewRes = await fetch(`${baseUrl}/api/verticals/real-estate/overview`, {
      headers: { Cookie: brokerCookie },
    });
    assert.equal(brokerOverviewRes.status, 200);
    const brokerData = await brokerOverviewRes.json() as {
      units: Array<{ booked_by_buyer_id: string; booked_by_buyer_name: string; status: string }>;
      brokerLeads: unknown[];
      paymentSchedules: unknown[];
      snagTickets: unknown[];
    };
    assert.ok(brokerData.units.length >= 8);
    // Check that buyer PII is redacted
    for (const u of brokerData.units) {
      assert.equal(u.booked_by_buyer_id, '', 'Buyer ID must be redacted for broker');
      if (u.status !== 'Available') {
        assert.equal(u.booked_by_buyer_name, 'Confidential Buyer', 'Buyer name must be redacted for broker');
      }
    }
    assert.equal(brokerData.paymentSchedules.length, 0, 'Broker must not see buyer payment schedules');
    assert.equal(brokerData.snagTickets.length, 0, 'Broker must not see buyer snag tickets');

    // 3. Buyer overview sees only own booked unit, own payment schedules, and own snag tickets
    const buyerOverviewRes = await fetch(`${baseUrl}/api/verticals/real-estate/overview`, {
      headers: { Cookie: buyerCookie },
    });
    assert.equal(buyerOverviewRes.status, 200);
    const buyerData = await buyerOverviewRes.json() as {
      units: Array<{ unit_number: string }>;
      brokerLeads: unknown[];
      paymentSchedules: unknown[];
      snagTickets: unknown[];
    };
    assert.equal(buyerData.units.length, 1);
    assert.equal(buyerData.units[0].unit_number, 'A-101');
    assert.equal(buyerData.brokerLeads.length, 0);
    assert.ok(buyerData.paymentSchedules.length >= 5);
    assert.ok(buyerData.snagTickets.length >= 3);

    // 4. Broker lead duplicate conflict gate
    // Attempt 1: duplicate phone matching existing lead (+1 415 555 0192)
    const dupPhoneRes = await fetch(`${baseUrl}/api/verticals/real-estate/broker-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: brokerCookie },
      body: JSON.stringify({
        leadName: 'Duplicate Person',
        leadEmail: 'brand-new-email@techcorp.com',
        leadPhone: '+1 (415) 555-0192',
        interestedProject: 'Skyline Heights',
      }),
    });
    assert.equal(dupPhoneRes.status, 409, 'Duplicate phone must return 409 Conflict');

    // Attempt 2: duplicate email matching existing CRM contact
    const dupEmailRes = await fetch(`${baseUrl}/api/verticals/real-estate/broker-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: brokerCookie },
      body: JSON.stringify({
        leadName: 'Henrik Duplicate',
        leadEmail: 'h.lindqvist@nordicsfreight.se',
        leadPhone: '+1 999 888 7777',
        interestedProject: 'Skyline Heights',
      }),
    });
    assert.equal(dupEmailRes.status, 409, 'Duplicate email matching CRM contact must return 409 Conflict');

    // Attempt 3: brand new lead succeeds
    const newLeadRes = await fetch(`${baseUrl}/api/verticals/real-estate/broker-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: brokerCookie },
      body: JSON.stringify({
        leadName: 'Fresh Client',
        leadEmail: 'fresh.client@unique-corp.org',
        leadPhone: '+1 702 555 0142',
        interestedProject: 'Skyline Heights',
        dealValue: 500000,
        commissionPct: 2.0,
      }),
    });
    assert.equal(newLeadRes.status, 201);
    const newLeadData = await newLeadRes.json() as { ok: boolean; lead: { commission_amount: number } };
    assert.equal(newLeadData.ok, true);
    assert.equal(newLeadData.lead.commission_amount, 10000);

    // 5. Snag ticket row-level ownership gate:
    // Buyer submitting for own unit (unit-dian-101) succeeds
    const validSnagRes = await fetch(`${baseUrl}/api/verticals/real-estate/snags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify({
        unitId: 'unit-dian-101',
        category: 'Plumbing',
        description: 'En-suite vanity basin tap cartridge washer drip.',
      }),
    });
    assert.equal(validSnagRes.status, 201);

    // Buyer submitting for unowned unit (unit-dian-102) is rejected (403)
    const invalidSnagRes = await fetch(`${baseUrl}/api/verticals/real-estate/snags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify({
        unitId: 'unit-dian-102',
        category: 'Plumbing',
        description: 'Unauthorized snag ticket attempt.',
      }),
    });
    assert.equal(invalidSnagRes.status, 403, 'Buyer submitting snag for another unit must be 403');
  } finally {
    server.close();
  }
});

test('Construction Suite: DPR atomically increments BOQ, RA bills compute retention, and Architect RFI sign-off', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'construction');

    const adminCookie = await loginAs(baseUrl, 'demo@example.com');
    const engineerCookie = await loginAs(baseUrl, 'engineer-dian@ciphersuite.software');
    const vendorCookie = await loginAs(baseUrl, 'vendor-dian@ciphersuite.software');
    const architectCookie = await loginAs(baseUrl, 'architect-dian@ciphersuite.software');

    // 1. Scoped overview for vendor: only sees own POs and own RA bills
    const vendorOverviewRes = await fetch(`${baseUrl}/api/verticals/construction/overview`, {
      headers: { Cookie: vendorCookie },
    });
    assert.equal(vendorOverviewRes.status, 200);
    const vendorData = await vendorOverviewRes.json() as {
      boqItems: unknown[];
      dprs: unknown[];
      raBills: unknown[];
      rfis: unknown[];
      purchaseOrders: unknown[];
    };
    assert.equal(vendorData.boqItems.length, 0, 'Vendor must not see general BOQ items');
    assert.equal(vendorData.dprs.length, 0, 'Vendor must not see DPRs');
    assert.ok(vendorData.purchaseOrders.length >= 2, 'Vendor must see assigned POs');
    assert.ok(vendorData.raBills.length >= 2, 'Vendor must see own RA bills');

    // 2. DPR submission atomically increments BOQ executed_qty
    const boqBefore = db
      .prepare('SELECT executed_qty FROM const_boq_items WHERE id = ?')
      .get('boq-dian-civ01') as { executed_qty: number };
    const prevQty = boqBefore.executed_qty;

    const dprRes = await fetch(`${baseUrl}/api/verticals/construction/dprs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: engineerCookie },
      body: JSON.stringify({
        projectName: 'Metro Central Commercial Hub',
        reportDate: '2026-11-16',
        weather: 'Sunny',
        workSummary: 'Poured 50 CUM concrete for shear wall SW-2.',
        completedQty: 50,
        boqItemId: 'boq-dian-civ01',
        skilledLabourCount: 15,
        unskilledLabourCount: 22,
        materialRequested: 'M25 RMC',
        materialQty: 50,
      }),
    });
    assert.equal(dprRes.status, 201);

    const boqAfter = db
      .prepare('SELECT executed_qty FROM const_boq_items WHERE id = ?')
      .get('boq-dian-civ01') as { executed_qty: number };
    assert.equal(boqAfter.executed_qty, prevQty + 50, 'BOQ executed_qty must be atomically incremented by completedQty');

    // 3. Subcontractor submits RA Bill with auto retention calculation
    const raBillRes = await fetch(`${baseUrl}/api/verticals/construction/ra-bills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        poNumber: 'PO-CONST-2026-01',
        projectName: 'Metro Central Commercial Hub',
        billNumber: 'RA-BILL-NEW-01',
        workDescription: 'Level 5 column rebar work',
        measuredQty: 20,
        uom: 'MT',
        grossAmount: 20000,
        retentionPct: 5.0,
      }),
    });
    assert.equal(raBillRes.status, 201);
    const raData = await raBillRes.json() as {
      ok: boolean;
      raBill: { id: string; gross_amount: number; retention_pct: number; net_payable: number; status: string };
    };
    assert.equal(raData.raBill.gross_amount, 20000);
    assert.equal(raData.raBill.retention_pct, 5.0);
    assert.equal(raData.raBill.net_payable, 19000, 'Net payable must reflect 5% retention deduction');
    assert.equal(raData.raBill.status, 'Submitted');

    // Manager/Admin approves RA Bill
    const approveRes = await fetch(`${baseUrl}/api/verticals/construction/ra-bills/${raData.raBill.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'Approved' }),
    });
    assert.equal(approveRes.status, 200);

    // 4. Architect RFI Sign-Off
    // Create new RFI first
    const rfiCreateRes = await fetch(`${baseUrl}/api/verticals/construction/rfis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: engineerCookie },
      body: JSON.stringify({
        projectName: 'Metro Central Commercial Hub',
        rfiCode: 'RFI-INSP-09',
        drawingNumber: 'DWG-S-205',
        revisionCode: 'Rev-2',
        title: 'Level 5 Slab Rebar & Electrical Conduit Verification',
        locationGrid: 'Grid E4-E8',
        checklistJson: [{ item: 'Cover blocks installed', passed: true }],
      }),
    });
    assert.equal(rfiCreateRes.status, 201);
    const rfiData = await rfiCreateRes.json() as { rfi: { id: string } };

    // Architect signs off RFI
    const signoffRes = await fetch(`${baseUrl}/api/verticals/construction/rfis/${rfiData.rfi.id}/signoff`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: architectCookie },
      body: JSON.stringify({
        status: 'Approved',
        signoffNotes: 'Rebar spacing and conduit sleeving inspected and approved on site.',
      }),
    });
    assert.equal(signoffRes.status, 200);
    const signoffData = await signoffRes.json() as {
      rfi: { status: string; signoff_notes: string; architect_name: string };
    };
    assert.equal(signoffData.rfi.status, 'Approved');
    assert.ok(signoffData.rfi.signoff_notes.includes('approved on site'));
    assert.ok(signoffData.rfi.architect_name.includes('Studio Form & Space'));
  } finally {
    server.close();
  }
});

test('Document rendering engine: renders template with record variable substitution', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate');

    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // Render Cost Sheet for unit-dian-101
    const costSheetRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        templateType: 'cost_sheet',
        recordId: 'unit-dian-101',
      }),
    });
    assert.equal(costSheetRes.status, 200);
    const docData = await costSheetRes.json() as { html: string; title: string; templateType: string };
    assert.equal(docData.templateType, 'cost_sheet');
    assert.ok(docData.html.includes('Skyline Heights'), 'Must contain project name');
    assert.ok(docData.html.includes('A-101'), 'Must contain unit number');
    assert.ok(docData.html.includes('Ananya Sharma'), 'Must contain buyer name');
    assert.ok(!docData.html.includes('{{projectName}}'), 'Must interpolate all placeholders');
  } finally {
    server.close();
  }
});

test('Team management & signup: supports all 8 roles and provisioning vertical metadata', async () => {
  const { server, baseUrl } = await startVerticalTestServer();
  try {
    const adminCookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. Provision new team member with external role 'broker'
    const teamRes = await fetch(`${baseUrl}/api/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        fullName: 'New Partner Broker',
        email: 'partner.broker@realestate.com',
        password: 'ValidPassword123!',
        role: 'broker',
        allowedModules: ['analytics'],
      }),
    });
    assert.equal(teamRes.status, 201);
    const teamData = await teamRes.json() as { member: { role: string; email: string } };
    assert.equal(teamData.member.role, 'broker');

    // 2. Signup new company with vertical 'real_estate'
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Apex Properties Ltd',
        industry: 'Real Estate Development',
        industryVertical: 'real_estate',
        fullName: 'Vikram Allottee',
        email: 'founder@apexproperties.com',
        password: 'ValidPassword123!',
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupData = await signupRes.json() as {
      company: { industryVertical: string; terminologyMap: Record<string, string> };
    };
    assert.equal(signupData.company.industryVertical, 'real_estate');
    assert.equal(signupData.company.terminologyMap.inventory, 'Unit & Tower Matrix');
  } finally {
    server.close();
  }
});

test('Zero Cross-Tenant (company_id) Leaks: Secondary tenant admin blocked from reading or mutating primary tenant vertical records', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    // 1. Seed comp-meridian with Real Estate and Construction data
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate');
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'construction');

    // Confirm that comp-meridian records exist
    const unit101 = db.prepare('SELECT id, status FROM re_units WHERE id = ? AND company_id = ?').get('unit-dian-101', 'comp-meridian');
    assert.ok(unit101, 'unit-dian-101 must exist in comp-meridian');

    const sched = db.prepare('SELECT id FROM re_payment_schedules WHERE company_id = ?').get('comp-meridian') as { id: string } | undefined;
    assert.ok(sched, 'Payment schedule must exist in comp-meridian');

    const raBill = db.prepare('SELECT id, status FROM const_ra_bills WHERE id = ? AND company_id = ?').get('ra-dian-01', 'comp-meridian');
    assert.ok(raBill, 'ra-dian-01 must exist in comp-meridian');

    const rfi = db.prepare('SELECT id, status FROM const_rfis WHERE id = ? AND company_id = ?').get('rfi-dian-01', 'comp-meridian');
    assert.ok(rfi, 'rfi-dian-01 must exist in comp-meridian');

    // 2. Authenticate as comp-nordic admin (nils@nordiccryo.io)
    const nordicCookie = await loginAs(baseUrl, 'nils@nordiccryo.io');

    // 3. Verify GET /api/verticals/real-estate/overview returns 0 records belonging to comp-meridian
    const reOverviewRes = await fetch(`${baseUrl}/api/verticals/real-estate/overview`, {
      headers: { Cookie: nordicCookie },
    });
    assert.equal(reOverviewRes.status, 200);
    const reOverview = await reOverviewRes.json() as {
      units: unknown[];
      brokerLeads: unknown[];
      paymentSchedules: unknown[];
      snagTickets: unknown[];
    };
    assert.equal(reOverview.units.length, 0, 'Nordic admin must see 0 real estate units');
    assert.equal(reOverview.brokerLeads.length, 0, 'Nordic admin must see 0 broker leads');
    assert.equal(reOverview.paymentSchedules.length, 0, 'Nordic admin must see 0 payment schedules');
    assert.equal(reOverview.snagTickets.length, 0, 'Nordic admin must see 0 snag tickets');

    // 4. Verify GET /api/verticals/construction/overview returns 0 records belonging to comp-meridian
    const constOverviewRes = await fetch(`${baseUrl}/api/verticals/construction/overview`, {
      headers: { Cookie: nordicCookie },
    });
    assert.equal(constOverviewRes.status, 200);
    const constOverview = await constOverviewRes.json() as {
      boqItems: unknown[];
      dprs: unknown[];
      raBills: unknown[];
      rfis: unknown[];
      purchaseOrders: unknown[];
    };
    assert.equal(constOverview.boqItems.length, 0, 'Nordic admin must see 0 BOQ items');
    assert.equal(constOverview.dprs.length, 0, 'Nordic admin must see 0 DPRs');
    assert.equal(constOverview.raBills.length, 0, 'Nordic admin must see 0 RA bills');
    assert.equal(constOverview.rfis.length, 0, 'Nordic admin must see 0 RFIs');
    assert.equal(constOverview.purchaseOrders.length, 0, 'Nordic admin must see 0 purchase orders');

    // 5. Cross-tenant mutation attempts must return 404:
    // PATCH /api/verticals/real-estate/units/unit-dian-101/status
    const patchUnitRes = await fetch(`${baseUrl}/api/verticals/real-estate/units/unit-dian-101/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: nordicCookie },
      body: JSON.stringify({ status: 'Sold' }),
    });
    assert.equal(patchUnitRes.status, 404, 'Mutating unit from another tenant must return 404');

    // PATCH /api/verticals/real-estate/payment-schedules/:id on a comp-meridian schedule
    const patchSchedRes = await fetch(`${baseUrl}/api/verticals/real-estate/payment-schedules/${sched.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: nordicCookie },
      body: JSON.stringify({ status: 'Paid' }),
    });
    assert.equal(patchSchedRes.status, 404, 'Mutating payment schedule from another tenant must return 404');

    // PATCH /api/verticals/construction/ra-bills/ra-dian-01/status
    const patchRaRes = await fetch(`${baseUrl}/api/verticals/construction/ra-bills/ra-dian-01/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: nordicCookie },
      body: JSON.stringify({ status: 'Approved' }),
    });
    assert.equal(patchRaRes.status, 404, 'Mutating RA bill from another tenant must return 404');

    // PUT /api/verticals/construction/rfis/rfi-dian-01/signoff
    const putRfiRes = await fetch(`${baseUrl}/api/verticals/construction/rfis/rfi-dian-01/signoff`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: nordicCookie },
      body: JSON.stringify({ status: 'Approved', signoffNotes: 'Cross-tenant breach test' }),
    });
    assert.equal(putRfiRes.status, 404, 'Signing off RFI from another tenant must return 404');

    // POST /api/verticals/render-document on unit-dian-101
    const renderUnitRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: nordicCookie },
      body: JSON.stringify({ templateType: 'cost_sheet', recordId: 'unit-dian-101' }),
    });
    assert.equal(renderUnitRes.status, 404, 'Rendering cost sheet for unit from another tenant must return 404');

    // POST /api/verticals/render-document on ra-dian-01
    const renderRaRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: nordicCookie },
      body: JSON.stringify({ templateType: 'ra_bill', recordId: 'ra-dian-01' }),
    });
    assert.equal(renderRaRes.status, 404, 'Rendering RA bill from another tenant must return 404');
  } finally {
    server.close();
  }
});

test('Peer External Stakeholder Isolation: Row-level boundary enforcement and search gate across brokers, buyers, and vendors', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'real_estate');
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'construction');

    // --- 1. Broker A vs Broker B Isolation ---
    // Create Broker B in comp-meridian
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-brk-b',
      'comp-meridian',
      'brokerB@example.com',
      hashPassword('demo-pass-2468'),
      'Broker B Channel Partner',
      'broker',
      JSON.stringify(['analytics']),
      new Date().toISOString()
    );

    const brokerACookie = await loginAs(baseUrl, 'broker-dian@ciphersuite.software');
    const brokerBCookie = await loginAs(baseUrl, 'brokerB@example.com');

    // Broker A registers leadA@client.com, +1 415 890 1111
    const leadARes = await fetch(`${baseUrl}/api/verticals/real-estate/broker-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: brokerACookie },
      body: JSON.stringify({
        leadName: 'Lead Alpha',
        leadEmail: 'leadA@client.com',
        leadPhone: '+1 415 890 1111',
        interestedProject: 'Skyline Heights',
        dealValue: 600000,
        commissionPct: 2.5,
      }),
    });
    assert.equal(leadARes.status, 201);

    // Broker B overview must NOT include Broker A's leads
    const brokerBOverviewRes = await fetch(`${baseUrl}/api/verticals/real-estate/overview`, {
      headers: { Cookie: brokerBCookie },
    });
    assert.equal(brokerBOverviewRes.status, 200);
    const brokerBData = await brokerBOverviewRes.json() as {
      brokerLeads: Array<{ lead_email: string; lead_phone: string }>;
    };
    assert.equal(brokerBData.brokerLeads.length, 0, 'Broker B must see 0 leads');
    assert.ok(
      !brokerBData.brokerLeads.some((l) => l.lead_email === 'leadA@client.com'),
      'Broker A lead must not appear in Broker B overview'
    );

    // Broker B attempts duplicate lead registration with Broker A's phone
    const dupPhoneRes = await fetch(`${baseUrl}/api/verticals/real-estate/broker-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: brokerBCookie },
      body: JSON.stringify({
        leadName: 'Competitor Prospect',
        leadEmail: 'unique-email-123@example.com',
        leadPhone: '415-890-1111',
        interestedProject: 'Skyline Heights',
      }),
    });
    assert.equal(dupPhoneRes.status, 409, 'Duplicate phone across peer brokers must return 409 Conflict');

    // Broker B attempts duplicate lead registration with Broker A's email
    const dupEmailRes = await fetch(`${baseUrl}/api/verticals/real-estate/broker-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: brokerBCookie },
      body: JSON.stringify({
        leadName: 'Competitor Prospect 2',
        leadEmail: 'leadA@client.com',
        leadPhone: '+1 702 555 9999',
        interestedProject: 'Skyline Heights',
      }),
    });
    assert.equal(dupEmailRes.status, 409, 'Duplicate email across peer brokers must return 409 Conflict');

    // --- 2. Buyer A vs Buyer B Isolation ---
    // Create Buyer B in comp-meridian
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-buy-b',
      'comp-meridian',
      'buyerB@example.com',
      hashPassword('demo-pass-2468'),
      'Buyer B User',
      'buyer',
      JSON.stringify(['analytics']),
      new Date().toISOString()
    );

    const buyerBCookie = await loginAs(baseUrl, 'buyerB@example.com');

    // Buyer B overview returns 0 units, 0 payment schedules, 0 snags
    const buyerBOverviewRes = await fetch(`${baseUrl}/api/verticals/real-estate/overview`, {
      headers: { Cookie: buyerBCookie },
    });
    assert.equal(buyerBOverviewRes.status, 200);
    const buyerBData = await buyerBOverviewRes.json() as {
      units: unknown[];
      paymentSchedules: unknown[];
      snagTickets: unknown[];
    };
    assert.equal(buyerBData.units.length, 0, 'Buyer B must see 0 units');
    assert.equal(buyerBData.paymentSchedules.length, 0, 'Buyer B must see 0 payment schedules');
    assert.equal(buyerBData.snagTickets.length, 0, 'Buyer B must see 0 snag tickets');

    // Buyer B attempts render-document for Buyer A's unit (unit-dian-101) -> 403
    const buyerBRenderUnitRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerBCookie },
      body: JSON.stringify({
        templateType: 'cost_sheet',
        recordId: 'unit-dian-101',
      }),
    });
    assert.equal(buyerBRenderUnitRes.status, 403, 'Buyer B accessing Buyer A unit must return 403 Forbidden');

    // Buyer B attempts render-document for Buyer A's payment schedule (sch-dian-01) -> 403
    const buyerBRenderSchedRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerBCookie },
      body: JSON.stringify({
        templateType: 'demand_letter',
        recordId: 'sch-dian-01',
      }),
    });
    assert.equal(buyerBRenderSchedRes.status, 403, 'Buyer B accessing Buyer A schedule must return 403 Forbidden');

    // --- 3. Vendor A vs Vendor B Isolation ---
    // Create Vendor B in comp-meridian
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'usr-vnd-b',
      'comp-meridian',
      'vendorB@example.com',
      hashPassword('demo-pass-2468'),
      'Premier Concrete & Foundations',
      'vendor_subcontractor',
      JSON.stringify(['analytics']),
      new Date().toISOString()
    );

    const vendorBCookie = await loginAs(baseUrl, 'vendorB@example.com');

    // Vendor B overview returns 0 RA bills, 0 POs
    const vendorBOverviewRes = await fetch(`${baseUrl}/api/verticals/construction/overview`, {
      headers: { Cookie: vendorBCookie },
    });
    assert.equal(vendorBOverviewRes.status, 200);
    const vendorBData = await vendorBOverviewRes.json() as {
      raBills: unknown[];
      purchaseOrders: unknown[];
    };
    assert.equal(vendorBData.raBills.length, 0, 'Vendor B must see 0 of Vendor A RA bills');
    assert.equal(vendorBData.purchaseOrders.length, 0, 'Vendor B must see 0 of Vendor A POs');

    // Vendor B attempts render-document for Vendor A's RA bill (ra-dian-01) -> 403
    const vendorBRenderRaRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorBCookie },
      body: JSON.stringify({
        templateType: 'ra_bill',
        recordId: 'ra-dian-01',
      }),
    });
    assert.equal(vendorBRenderRaRes.status, 403, 'Vendor B accessing Vendor A RA bill must return 403 Forbidden');

    // --- 4. External Search Gate ---
    // Verify GET /api/search?q=a returns { results: [] } for broker, buyer, vendor
    for (const [roleName, cookie] of [
      ['broker', brokerACookie],
      ['buyer', buyerBCookie],
      ['vendor_subcontractor', vendorBCookie],
    ]) {
      const searchRes = await fetch(`${baseUrl}/api/search?q=a`, {
        headers: { Cookie: cookie },
      });
      assert.equal(searchRes.status, 200, `Search request for ${roleName} must succeed`);
      const searchData = await searchRes.json() as { results: unknown[] };
      assert.deepEqual(
        searchData,
        { results: [] },
        `Search for external role ${roleName} must return empty results array with zero ERP leakage`
      );
    }
  } finally {
    server.close();
  }
});

test('Zero-Fork Customizer & Template XSS Sanitization: Schema persistence, custom template updates, and HTML escaping', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    seedVerticalWorkspace(db, 'comp-meridian', 'Meridian Dynamics Corp', 'construction');

    const adminCookie = await loginAs(baseUrl, 'demo@example.com');
    const vendorCookie = await loginAs(baseUrl, 'vendor-dian@ciphersuite.software');

    // 1. PUT /api/verticals/config updating customFieldsSchema and terminologyMap
    const updateConfigRes = await fetch(`${baseUrl}/api/verticals/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        terminologyMap: {
          crm: 'Client Tenders & Contracts',
          inventory: 'Site Yard Materials',
          finance: 'Subcontractor Certificates',
        },
        customFieldsSchema: {
          re_units: [
            { key: 'vaastu_compliant', label: 'Vaastu Compliant', type: 'select', options: ['Yes', 'No'] },
          ],
          const_ra_bills: [
            { key: 'labour_cess_pct', label: 'BOCW Cess %', type: 'number' },
            { key: 'safety_clearance_id', label: 'Safety Clearance ID', type: 'text' },
          ],
        },
      }),
    });
    assert.equal(updateConfigRes.status, 200);

    // Verify GET /api/verticals/config confirms persistence
    const getConfigRes = await fetch(`${baseUrl}/api/verticals/config`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(getConfigRes.status, 200);
    const configData = await getConfigRes.json() as {
      terminologyMap: Record<string, string>;
      customFieldsSchema: Record<string, Array<{ key: string }>>;
      templates: Array<{ id: string; template_type: string; name: string }>;
    };
    assert.equal(configData.terminologyMap.finance, 'Subcontractor Certificates');
    assert.ok(
      configData.customFieldsSchema.const_ra_bills.some((f) => f.key === 'labour_cess_pct'),
      'customFieldsSchema must persist labour_cess_pct'
    );
    assert.ok(
      configData.customFieldsSchema.re_units.some((f) => f.key === 'vaastu_compliant'),
      'customFieldsSchema must persist vaastu_compliant'
    );

    // 2. PUT /api/verticals/templates/:id updating a company's HTML template
    const raTemplate = configData.templates.find((t) => t.template_type === 'ra_bill');
    assert.ok(raTemplate, 'RA bill template must exist in templates list');

    const customHtml = `<!DOCTYPE html>
<html>
<head><title>Custom RA Bill</title></head>
<body>
  <h1>{{companyName}} - Subcontractor Interim Certificate</h1>
  <p>Bill: {{billNumber}} | Work: {{workDescription}}</p>
  <p>Net Payable: \${{netPayable}}</p>
</body>
</html>`;

    const updateTplRes = await fetch(`${baseUrl}/api/verticals/templates/${raTemplate.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: 'Customized Subcontractor Payment Certificate',
        htmlTemplate: customHtml,
      }),
    });
    assert.equal(updateTplRes.status, 200);
    const tplData = await updateTplRes.json() as {
      ok: boolean;
      template: { name: string; html_template: string };
    };
    assert.equal(tplData.ok, true);
    assert.equal(tplData.template.name, 'Customized Subcontractor Payment Certificate');
    assert.equal(tplData.template.html_template, customHtml);

    // 3. XSS Sanitization: Create an RA bill containing <script>alert("xss")</script> in workDescription
    const xssBillRes = await fetch(`${baseUrl}/api/verticals/construction/ra-bills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        poNumber: 'PO-CONST-2026-01',
        projectName: 'Metro Central Commercial Hub',
        billNumber: 'RA-XSS-AUDIT-01',
        workDescription: '<script>alert("xss")</script><img src="x" onerror="alert(1)">',
        measuredQty: 10,
        uom: 'MT',
        grossAmount: 15000,
        retentionPct: 5.0,
      }),
    });
    assert.equal(xssBillRes.status, 201);
    const xssBillData = await xssBillRes.json() as { raBill: { id: string } };

    // Call POST /api/verticals/render-document on the record with the XSS payload
    const renderRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        templateType: 'ra_bill',
        recordId: xssBillData.raBill.id,
      }),
    });
    assert.equal(renderRes.status, 200);
    const renderData = await renderRes.json() as { html: string; title: string };

    // Verify the returned HTML escapes <script> and dangerous tags
    assert.ok(
      !renderData.html.includes('<script>'),
      'Rendered document HTML must not contain unescaped <script> tag'
    );
    assert.ok(
      !renderData.html.includes('</script>'),
      'Rendered document HTML must not contain unescaped </script> tag'
    );
    assert.ok(
      !renderData.html.includes('<img src="x"'),
      'Rendered document HTML must not contain unescaped <img> tag'
    );
    assert.ok(
      renderData.html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'),
      'Rendered document HTML must escape <script> to &lt;script&gt;'
    );
    assert.ok(
      renderData.html.includes('&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt;'),
      'Rendered document HTML must escape <img> to &lt;img ...&gt;'
    );
  } finally {
    server.close();
  }
});

test('Universal Multi-Currency & Category Isolation: Worldwide currency in signup, config & document rendering', async () => {
  const { db, server, baseUrl } = await startVerticalTestServer();
  try {
    // 1. Signup with real_estate vertical and EUR currency
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Bavaria Real Estate GmbH',
        industry: 'Real Estate & Property Development',
        industryVertical: 'real_estate',
        currency: 'EUR',
        fullName: 'Klaus Schmidt',
        email: 'klaus@bavaria-realestate.de',
        password: 'secure-pass-1234',
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupData = await signupRes.json() as {
      company: { id: string; industryVertical: string; currency: string };
    };
    assert.equal(signupData.company.industryVertical, 'real_estate');
    assert.equal(signupData.company.currency, 'EUR');

    const adminCookie = signupRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    assert.ok(adminCookie, 'Must return session cookie');

    // 2. GET /api/verticals/config returns EUR
    const getConfigRes = await fetch(`${baseUrl}/api/verticals/config`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(getConfigRes.status, 200);
    const configData = await getConfigRes.json() as {
      industryVertical: string;
      currency: string;
    };
    assert.equal(configData.industryVertical, 'real_estate');
    assert.equal(configData.currency, 'EUR');

    // 3. Render cost sheet with EUR and verify Euro symbol (€) is rendered
    const unitsRes = await fetch(`${baseUrl}/api/verticals/real-estate/overview`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(unitsRes.status, 200);
    const overviewData = await unitsRes.json() as {
      units: Array<{ id: string }>;
    };
    assert.ok(overviewData.units.length > 0, 'Real estate seeded units must exist');

    const renderEurRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        templateType: 'cost_sheet',
        recordId: overviewData.units[0].id,
      }),
    });
    assert.equal(renderEurRes.status, 200);
    const renderEurData = await renderEurRes.json() as { html: string };
    assert.ok(renderEurData.html.includes('€'), 'Rendered cost sheet must contain Euro symbol €');
    assert.ok(!renderEurData.html.includes('$'), 'Rendered cost sheet for EUR company must not contain $');

    // 4. Update operating currency to AED via PUT /api/verticals/config
    const updateRes = await fetch(`${baseUrl}/api/verticals/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        industryVertical: 'real_estate',
        currency: 'AED',
      }),
    });
    assert.equal(updateRes.status, 200);
    const updateData = await updateRes.json() as {
      ok: boolean;
      currency: string;
    };
    assert.equal(updateData.ok, true);
    assert.equal(updateData.currency, 'AED');

    // 5. Render cost sheet with AED and verify AED currency symbol is rendered
    const renderAedRes = await fetch(`${baseUrl}/api/verticals/render-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        templateType: 'cost_sheet',
        recordId: overviewData.units[0].id,
      }),
    });
    assert.equal(renderAedRes.status, 200);
    const renderAedData = await renderAedRes.json() as { html: string };
    assert.ok(renderAedData.html.includes('AED '), 'Rendered cost sheet must contain AED symbol');
  } finally {
    server.close();
  }
});
