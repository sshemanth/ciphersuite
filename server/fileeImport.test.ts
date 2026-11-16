import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createApp } from './app';
import { openDatabase, hashPassword } from './db';
import { seedDemoData } from './seed';
import {
  FILEE_FORMAT_CATALOG,
  findFileeConversionRoute,
  convertWithFileeEngine,
  parseAndAutoMapMessyData,
  SAMPLE_MESSY_DOCUMENTS,
} from './fileeImportService';

async function startFileeTestServer() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db, { authRateLimit: 1000 });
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
  assert.equal(res.status, 200, `Login should succeed for ${email}`);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/bizsuite_sid=([^;]+)/);
  assert.ok(match, 'Session cookie must be returned on login');
  return `bizsuite_sid=${decodeURIComponent(match[1])}`;
}

test('Filee Format Catalog covers all 9 categories and finds direct & multi-hop conversion routes', () => {
  // 1. Verify 9 KnifeLemon/Filee format categories
  const categories = Object.keys(FILEE_FORMAT_CATALOG);
  assert.equal(categories.length, 9);
  assert.ok(categories.includes('documents'));
  assert.ok(categories.includes('spreadsheets'));
  assert.ok(categories.includes('images'));
  assert.ok(categories.includes('audio'));
  assert.ok(categories.includes('video'));
  assert.ok(categories.includes('archives'));
  assert.ok(categories.includes('ebooks_fonts'));
  assert.ok(categories.includes('cad_3d'));
  assert.ok(categories.includes('erp_ledger'));

  // 2. Direct conversion route
  const directRoute = findFileeConversionRoute('csv', 'sql');
  assert.equal(directRoute.mode, 'direct');
  assert.equal(directRoute.privacy, 'local-zero-cloud');
  assert.deepEqual(directRoute.hops, ['csv', 'sql']);

  // 3. Multi-hop conversion routes
  const pdfToErp = findFileeConversionRoute('pdf', 'erp_auto_fields');
  assert.equal(pdfToErp.mode, 'multi-hop');
  assert.equal(pdfToErp.privacy, 'local-zero-cloud');
  assert.ok(pdfToErp.hops.length >= 3);
  assert.equal(pdfToErp.hops[0], 'pdf');
  assert.equal(pdfToErp.hops[pdfToErp.hops.length - 1], 'erp_auto_fields');

  const heicToWebp = findFileeConversionRoute('heic', 'webp');
  assert.equal(heicToWebp.mode, 'multi-hop');
  assert.deepEqual(heicToWebp.hops, ['heic', 'png', 'webp']);

  const xlsxToJson = findFileeConversionRoute('xlsx', 'json');
  assert.equal(xlsxToJson.mode, 'multi-hop');
  assert.deepEqual(xlsxToJson.hops, ['xlsx', 'csv', 'json']);

  const docxToPdf = findFileeConversionRoute('docx', 'pdf');
  assert.ok(docxToPdf.hops.includes('docx'));
  assert.ok(docxToPdf.hops.includes('pdf'));
});

test('convertWithFileeEngine converts tabular data across formats locally and calculates stats', () => {
  const csvData = 'client,value,stage\nAcme Corp,$125000,Won\nGlobex Corp,$45000,Proposal';

  // CSV -> JSON
  const jsonRes = convertWithFileeEngine({
    fileName: 'deals.csv',
    targetFormat: 'json',
    content: csvData,
  });
  assert.equal(jsonRes.mimeType, 'application/json');
  assert.equal(jsonRes.outputFileName, 'deals.json');
  assert.ok(jsonRes.stats.bytesIn > 0);
  assert.ok(jsonRes.stats.bytesOut > 0);
  const parsedJson = JSON.parse(jsonRes.convertedContent);
  assert.equal(parsedJson.length, 2);
  assert.equal(parsedJson[0].client, 'Acme Corp');

  // CSV -> SQL
  const sqlRes = convertWithFileeEngine({
    fileName: 'deals.csv',
    targetFormat: 'sql',
    content: csvData,
  });
  assert.equal(sqlRes.mimeType, 'application/sql');
  assert.ok(sqlRes.convertedContent.includes('INSERT INTO deals'));
  assert.ok(sqlRes.convertedContent.includes('Acme Corp'));

  // CSV -> Markdown table
  const mdRes = convertWithFileeEngine({
    fileName: 'deals.csv',
    targetFormat: 'md',
    content: csvData,
  });
  assert.equal(mdRes.mimeType, 'text/markdown');
  assert.ok(mdRes.convertedContent.includes('| client | value | stage |'));

  // CSV -> Xero CSV
  const xeroRes = convertWithFileeEngine({
    fileName: 'invoices.csv',
    targetFormat: 'xero_csv',
    content: 'client_name,invoice_number,net_amount\nNordics Freight,INV-101,15000',
  });
  assert.ok(xeroRes.convertedContent.includes('*ContactName,*InvoiceNumber'));
  assert.ok(xeroRes.convertedContent.includes('Nordics Freight'));

  // CSV -> SVG Vector Render
  const svgRes = convertWithFileeEngine({
    fileName: 'metrics.csv',
    targetFormat: 'svg',
    content: 'metric,val\nvelocity,95',
  });
  assert.equal(svgRes.mimeType, 'image/svg+xml');
  assert.ok(svgRes.convertedContent.includes('<svg'));
  assert.ok(svgRes.convertedContent.includes('Filee Vector Render'));
});

test('parseAndAutoMapMessyData cleans damaged CSVs, strips currency/noise, and auto-fills missing fields', () => {
  const damagedCsv = `Item Name,SKU,Category,In Stock,Price,Reorder
"Industrial Sensor X-100",SKU-IND-100,Hardware,"1,250 units","$ 149.99/-",100
Quantum Gateway,,Electronics,450 pcs,approx $899.00,50
Thermal Core Module,SKU-THM-50,Hardware,"2,100","$ 45.50",250`;

  const parsed = parseAndAutoMapMessyData({
    moduleKey: 'inventory',
    entityKey: 'products',
    rawText: damagedCsv,
  });

  assert.equal(parsed.entityKey, 'products');
  assert.equal(parsed.mappedRows.length, 3);
  assert.ok(parsed.cleaningReport.messyCellsRepaired > 0);
  assert.ok(parsed.cleaningReport.autoFilledDefaults > 0); // Missing SKU for Quantum Gateway filled!

  // Check Row 1: cleaned unit price and quantity
  const row1 = parsed.mappedRows[0];
  assert.equal(row1.sku, 'SKU-IND-100');
  assert.equal(row1.name, 'Industrial Sensor X-100');
  assert.equal(row1.unit_price, 149.99);
  assert.equal(row1.stock_qty, 1250);

  // Check Row 2: auto-filled SKU and stripped approx prefix
  const row2 = parsed.mappedRows[1];
  assert.ok(String(row2.sku).startsWith('SKU-'), 'Missing SKU should be auto-filled with valid SKU prefix');
  assert.equal(row2.unit_price, 899);
  assert.equal(row2.stock_qty, 450);

  // Check Row 3
  const row3 = parsed.mappedRows[2];
  assert.equal(row3.stock_qty, 2100);
  assert.equal(row3.unit_price, 45.5);
});

test('parseAndAutoMapMessyData parses unstructured WhatsApp/Slack notes into CRM Deals', () => {
  const messyText = `Client: Apex Logistics | Amount: $145,000.00/- | Stage: won | Close: 15/12/2026 | Owner: Jordan Reed | Title: Enterprise Fleet Expansion
Client: Zenith Health | Value: approx $85,000 | Stage: qualified | Close: 2026-11-30 | Owner: Alex Morgan | Title: Clinical Telemetry System
Client: Horizon Retail | Val: 62,500 USD | Stage: proposal | Close: 10-01-2027 | Owner: Jordan Reed | Title: POS Terminal Upgrades`;

  const parsed = parseAndAutoMapMessyData({
    moduleKey: 'crm',
    entityKey: 'deals',
    rawText: messyText,
  });

  assert.equal(parsed.mappedRows.length, 3);

  // Row 1
  const r1 = parsed.mappedRows[0];
  assert.equal(r1.account_name, 'Apex Logistics');
  assert.equal(r1.value, 145000);
  assert.equal(r1.stage, 'Won');
  assert.equal(r1.close_date, '2026-12-15');
  assert.equal(r1.owner_name, 'Jordan Reed');
  assert.equal(r1.title, 'Enterprise Fleet Expansion');

  // Row 2
  const r2 = parsed.mappedRows[1];
  assert.equal(r2.account_name, 'Zenith Health');
  assert.equal(r2.value, 85000);
  assert.equal(r2.stage, 'Qualified');
  assert.equal(r2.close_date, '2026-11-30');

  // Row 3
  const r3 = parsed.mappedRows[2];
  assert.equal(r3.account_name, 'Horizon Retail');
  assert.equal(r3.value, 62500);
  assert.equal(r3.stage, 'Proposal');
  assert.equal(r3.close_date, '2027-01-10');
});

test('parseAndAutoMapMessyData auto-maps vertical tables (Real Estate & Construction)', () => {
  // Real Estate Units
  const reText = `Project: Grand Meridian | Tower: Tower A | Unit: A-402 | Type: 3BHK | Area: 1,850 sqft | Price: $ 1,450,000/- | Status: Available`;
  const reParsed = parseAndAutoMapMessyData({
    entityKey: 're_units',
    rawText: reText,
  });
  assert.equal(reParsed.mappedRows.length, 1);
  const u1 = reParsed.mappedRows[0];
  assert.equal(u1.project_name, 'Grand Meridian');
  assert.equal(u1.tower_name, 'Tower A');
  assert.equal(u1.unit_number, 'A-402');
  assert.equal(u1.carpet_area_sqft, 1850);
  assert.equal(u1.base_price, 1450000);
  assert.equal(u1.status, 'Available');

  // Construction BOQ items
  const boqText = `Project: Metro Viaduct Phase 2 | Code: BOQ-CIV-01 | Description: Ready Mix Concrete M30 Grade | Qty: 4,500 CUM | Rate: $ 120.00/CUM`;
  const boqParsed = parseAndAutoMapMessyData({
    entityKey: 'const_boq_items',
    rawText: boqText,
  });
  assert.equal(boqParsed.mappedRows.length, 1);
  const b1 = boqParsed.mappedRows[0];
  assert.equal(b1.project_name, 'Metro Viaduct Phase 2');
  assert.equal(b1.item_code, 'BOQ-CIV-01');
  assert.equal(b1.description, 'Ready Mix Concrete M30 Grade');
  assert.equal(b1.total_estimated_qty, 4500);
  assert.equal(b1.unit_rate, 120);
});

test('HTTP API /api/filee/formats, /api/filee/convert, and /api/filee/parse-messy', async () => {
  const { server, baseUrl } = await startFileeTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. GET /api/filee/formats
    const formatsRes = await fetch(`${baseUrl}/api/filee/formats`, {
      headers: { Cookie: cookie },
    });
    assert.equal(formatsRes.status, 200);
    const formatsBody = await formatsRes.json();
    assert.ok(formatsBody.ok);
    assert.ok(formatsBody.catalog.documents);
    assert.ok(formatsBody.supportedRoutes.length > 0);
    assert.ok(formatsBody.sampleMessyDocuments.length >= 5);

    // 2. POST /api/filee/convert
    const convertRes = await fetch(`${baseUrl}/api/filee/convert`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        fileName: 'export.csv',
        targetFormat: 'json',
        content: 'name,score\nAlpha,98\nBeta,85',
      }),
    });
    assert.equal(convertRes.status, 200);
    const convertBody = await convertRes.json();
    assert.ok(convertBody.ok);
    assert.equal(convertBody.outputFileName, 'export.json');
    assert.equal(convertBody.route.privacy, 'local-zero-cloud');

    // 3. POST /api/filee/parse-messy (Preview Mode)
    const previewRes = await fetch(`${baseUrl}/api/filee/parse-messy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        moduleKey: 'crm',
        entityKey: 'deals',
        rawText: 'Client: Stellar Dynamics | Amount: $250,000 | Stage: won | Close: 2026-12-20',
      }),
    });
    assert.equal(previewRes.status, 200);
    const previewBody = await previewRes.json();
    assert.ok(previewBody.ok);
    assert.equal(previewBody.mappedRows.length, 1);
    assert.equal(previewBody.mappedRows[0].account_name, 'Stellar Dynamics');
    assert.equal(previewBody.mappedRows[0].value, 250000);
    assert.equal(previewBody.mappedRows[0].stage, 'Won');
  } finally {
    server.close();
  }
});

test('Bulk Import into ERP Modules via /api/filee/import and /api/modules/:moduleKey/:entityKey/import', async () => {
  const { db, server, baseUrl } = await startFileeTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. Bulk import messy CRM Deals via /api/filee/import
    const crmImportRes = await fetch(`${baseUrl}/api/filee/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        moduleKey: 'crm',
        entityKey: 'deals',
        rawText: `Client: Quantum Corp | Val: $180,000/- | Stage: won | Close: 15/12/2026 | Owner: Jordan Reed | Title: Quantum Mesh Network`,
      }),
    });
    assert.equal(crmImportRes.status, 201);
    const crmImportBody = await crmImportRes.json();
    assert.ok(crmImportBody.ok);
    assert.equal(crmImportBody.importedCount, 1);

    // Verify row was inserted into crm_deals with company_id = comp-meridian
    const deal = db.prepare("SELECT * FROM crm_deals WHERE account_name = 'Quantum Corp'").get() as any;
    assert.ok(deal, 'Deal record must be inserted in DB');
    assert.equal(deal.company_id, 'comp-meridian');
    assert.equal(deal.value, 180000);
    assert.equal(deal.stage, 'Won');

    // Verify audit log entry
    const audit = db.prepare("SELECT * FROM audit_logs WHERE action = 'filee_bulk_import' AND entity_key = 'deals'").get() as any;
    assert.ok(audit, 'Audit log entry must be recorded');
    assert.equal(audit.company_id, 'comp-meridian');

    // 2. Direct module-scoped import via POST /api/modules/finance/invoices/import with derived calculations
    const invImportRes = await fetch(`${baseUrl}/api/modules/finance/invoices/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        rawText: `Invoice: INV-FILEE-001 | Client: Nordics Freight AB | Net: $10,000.00 | Tax Rate: 10% | Due: 2026-12-15 | Status: sent`,
      }),
    });
    assert.equal(invImportRes.status, 201);
    const invImportBody = await invImportRes.json();
    assert.ok(invImportBody.ok);
    assert.equal(invImportBody.importedCount, 1);

    // Verify derived invoice fields: tax_amount = 1000, total_amount = 11000
    const invoice = db.prepare("SELECT * FROM fin_invoices WHERE invoice_number = 'INV-FILEE-001'").get() as any;
    assert.ok(invoice, 'Invoice record must exist in fin_invoices');
    assert.equal(invoice.company_id, 'comp-meridian');
    assert.equal(invoice.net_amount, 10000);
    assert.equal(invoice.tax_amount, 1000);
    assert.equal(invoice.total_amount, 11000);

    // 3. Module-scoped preview-only check (autoCommit: false)
    const previewRes = await fetch(`${baseUrl}/api/modules/crm/deals/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        autoCommit: false,
        rawText: `Client: Preview Only Co | Val: $50,000 | Stage: Lead`,
      }),
    });
    assert.equal(previewRes.status, 200);
    const previewBody = await previewRes.json();
    assert.ok(previewBody.previewOnly);
    assert.equal(previewBody.mappedRows.length, 1);

    // Verify record was NOT committed
    const previewDeal = db.prepare("SELECT * FROM crm_deals WHERE account_name = 'Preview Only Co'").get();
    assert.equal(previewDeal, undefined, 'Preview record must not be committed to DB');
  } finally {
    server.close();
  }
});

test('Bulk Import into Vertical Tables (Real Estate Broker Leads & Construction RA Bills)', async () => {
  const { db, server, baseUrl } = await startFileeTestServer();
  try {
    const cookie = await loginAs(baseUrl, 'demo@example.com');

    // 1. Bulk import Real Estate broker leads (calculates commission_amount)
    const leadRes = await fetch(`${baseUrl}/api/filee/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        entityKey: 're_broker_leads',
        rawText: `Lead: Vikram Singhania | Email: vikram@singhania.test | Phone: +91-98200-11223 | Value: $ 2,000,000/- | Comm: 2.5% | Stage: Registered`,
      }),
    });
    assert.equal(leadRes.status, 201);
    const leadBody = await leadRes.json();
    assert.ok(leadBody.ok);

    const leadRecord = db.prepare("SELECT * FROM re_broker_leads WHERE lead_name = 'Vikram Singhania'").get() as any;
    assert.ok(leadRecord);
    assert.equal(leadRecord.deal_value, 2000000);
    assert.equal(leadRecord.commission_pct, 2.5);
    assert.equal(leadRecord.commission_amount, 50000); // 2,000,000 * 2.5% = 50,000

    // 2. Bulk import Construction RA Bills (calculates net_payable = gross * (1 - retention_pct/100))
    const raRes = await fetch(`${baseUrl}/api/filee/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        entityKey: 'const_ra_bills',
        rawText: `Vendor: Apex Infra Ltd | PO: PO-CIVIL-99 | Project: Metro Phase 2 | Bill: RA-FILEE-01 | Work: Pier construction | Gross: $ 100,000 | Retention: 5%`,
      }),
    });
    assert.equal(raRes.status, 201);

    const raBill = db.prepare("SELECT * FROM const_ra_bills WHERE bill_number = 'RA-FILEE-01'").get() as any;
    assert.ok(raBill);
    assert.equal(raBill.gross_amount, 100000);
    assert.equal(raBill.retention_pct, 5);
    assert.equal(raBill.net_payable, 95000); // 100,000 * (1 - 5%) = 95,000
  } finally {
    server.close();
  }
});

test('Multi-tenant isolation: records imported by Tenant A are never accessible to Tenant B', async () => {
  const { db, server, baseUrl } = await startFileeTestServer();
  try {
    // Tenant A (comp-meridian) imports deals
    const cookieA = await loginAs(baseUrl, 'demo@example.com');
    const importResA = await fetch(`${baseUrl}/api/modules/crm/deals/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
      },
      body: JSON.stringify({
        rawText: `Client: Meridian Confidential Client | Value: $990,000 | Stage: Won | Close: 2026-12-31`,
      }),
    });
    assert.equal(importResA.status, 201);

    // Tenant B (comp-nordic / admin@nordiccryo.example) queries deals
    const cookieB = await loginAs(baseUrl, 'admin@nordiccryo.example');
    const getDealsB = await fetch(`${baseUrl}/api/modules/crm/deals?q=Meridian+Confidential`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(getDealsB.status, 200);
    const bodyB = await getDealsB.json();
    assert.equal(
      bodyB.rows.length,
      0,
      'Tenant B must never see Tenant A records imported via Filee engine!'
    );
  } finally {
    server.close();
  }
});
