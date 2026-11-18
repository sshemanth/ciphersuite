import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { CustomFieldDef, IndustryVertical, UserRole } from '../src/types/bizsuite';
import { createId, hashPassword } from './db';

// Demo personas are only password-authenticatable outside production. A production
// deployment gets an unknown random secret instead of the published demo password.
function seededPersonaPassword(): string {
  return process.env.NODE_ENV === 'production'
    ? crypto.randomBytes(32).toString('hex')
    : 'demo-pass-2468';
}

export const DEFAULT_TERMINOLOGY_MAP: Record<IndustryVertical, Record<string, string>> = {
  general: {},
  real_estate: {
    crm: 'Channel Partners & Bookings',
    inventory: 'Unit & Tower Matrix',
    finance: 'Demand Letters & Milestones',
    projects: 'Tower Development',
    support: 'Buyer Snag Desk',
  },
  construction: {
    crm: 'Tenders & Client Contracts',
    inventory: 'Site Store & Materials',
    finance: 'RA Bills & Subcontractor Ledger',
    projects: 'BOQ, DPR & Site Execution',
    support: 'RFI & Quality Checklists',
  },
};

export const DEFAULT_CUSTOM_FIELDS_SCHEMA: Record<IndustryVertical, Record<string, CustomFieldDef[]>> = {
  general: {},
  real_estate: {
    re_units: [
      { key: 'facing', label: 'Compass Facing', type: 'select', options: ['East', 'West', 'North', 'South'] },
      { key: 'rera_id', label: 'RERA Carpet ID', type: 'text' },
    ],
    re_broker_leads: [
      { key: 'rera_registration', label: 'Broker RERA Reg #', type: 'text' },
    ],
  },
  construction: {
    const_dprs: [
      { key: 'shift', label: 'Work Shift', type: 'select', options: ['Day', 'Night'] },
      { key: 'concrete_grade', label: 'Concrete Grade', type: 'text' },
    ],
    const_ra_bills: [
      { key: 'gstin', label: 'Vendor GSTIN', type: 'text' },
    ],
  },
};

export const DEFAULT_TEMPLATES: Record<
  'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill',
  { name: string; html: string }
> = {
  cost_sheet: {
    name: 'Standard Unit Cost Sheet & Quotation',
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Unit Cost Sheet & Quotation</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; margin: 0; padding: 32px; font-size: 14px; line-height: 1.5; }
    .header { border-bottom: 2px solid #0284c7; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-start; }
    .title { font-size: 24px; font-weight: 700; color: #0f172a; margin: 0; }
    .company { font-size: 14px; color: #64748b; margin-top: 4px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; background: #e0f2fe; color: #0369a1; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
    .card h3 { margin-top: 0; margin-bottom: 8px; font-size: 14px; color: #475569; text-transform: uppercase; letter-spacing: 0.05em; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; margin-bottom: 24px; }
    th { text-align: left; padding: 10px 12px; background: #f1f5f9; border-bottom: 2px solid #cbd5e1; font-size: 12px; text-transform: uppercase; color: #475569; }
    td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
    .total-row { font-weight: 700; font-size: 16px; background: #f8fafc; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 12px; color: #94a3b8; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Unit Cost Sheet & Official Quotation</h1>
      <div class="company">{{companyName}} • Real Estate Operations</div>
    </div>
    <div style="text-align: right;">
      <span class="badge">{{status}}</span>
      <div style="margin-top: 6px; font-size: 12px; color: #64748b;">Generated: {{date}}</div>
    </div>
  </div>

  <div class="grid">
    <div class="card">
      <h3>Property Details</h3>
      <div><strong>Project:</strong> {{projectName}}</div>
      <div><strong>Tower:</strong> {{towerName}}</div>
      <div><strong>Unit Number:</strong> {{unitNumber}}</div>
      <div><strong>Configuration:</strong> {{unitType}}</div>
      <div><strong>Carpet Area:</strong> {{carpetAreaSqft}} sq.ft.</div>
    </div>
    <div class="card">
      <h3>Customer & Allotment</h3>
      <div><strong>Allottee / Buyer:</strong> {{buyerName}}</div>
      <div><strong>Compass Facing:</strong> {{facing}}</div>
      <div><strong>RERA Registration:</strong> {{reraId}}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Component Description</th>
        <th style="text-align: right;">Rate / Metric</th>
        <th style="text-align: right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Base Purchase Price (Carpet Area: {{carpetAreaSqft}} sq.ft.)</td>
        <td style="text-align: right;">Standard Tariff</td>
        <td style="text-align: right;">{{currencySymbol}}{{basePrice}}</td>
      </tr>
      <tr>
        <td>Infrastructure & Development Levies</td>
        <td style="text-align: right;">Included in Package</td>
        <td style="text-align: right;">{{currencySymbol}}0</td>
      </tr>
      <tr class="total-row">
        <td colspan="2">Total Consideration Value</td>
        <td style="text-align: right; color: #0369a1;">{{currencySymbol}}{{basePrice}}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    This document is an official estimation generated by {{companyName}}. Subject to terms of allotment and signed agreement.
  </div>
</body>
</html>`,
  },
  demand_letter: {
    name: 'Milestone Demand Notice',
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Milestone Payment Demand Notice</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; margin: 0; padding: 32px; font-size: 14px; line-height: 1.5; }
    .header { border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 24px; }
    .title { font-size: 24px; font-weight: 700; color: #0f172a; margin: 0; }
    .company { font-size: 14px; color: #64748b; margin-top: 4px; }
    .alert-box { background: #eff6ff; border-left: 4px solid #2563eb; padding: 16px; margin-bottom: 24px; border-radius: 0 8px 8px 0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; margin-bottom: 24px; }
    th { text-align: left; padding: 10px 12px; background: #f1f5f9; border-bottom: 2px solid #cbd5e1; font-size: 12px; text-transform: uppercase; color: #475569; }
    td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
    .total-row { font-weight: 700; font-size: 16px; background: #f8fafc; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 12px; color: #94a3b8; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <h1 class="title">Milestone Payment Demand Notice</h1>
    <div class="company">{{companyName}} • Finance & Collections</div>
  </div>

  <div class="alert-box">
    <strong>Notice:</strong> Construction milestone <strong>"{{milestoneName}}"</strong> has been certified by the structural engineer. Payment is due on or before <strong>{{dueDate}}</strong>.
  </div>

  <div class="grid">
    <div class="card">
      <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 600;">Bill To</div>
      <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">{{buyerName}}</div>
      <div style="margin-top: 4px;">Allotted Unit: <strong>{{unitNumber}}</strong></div>
    </div>
    <div class="card">
      <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 600;">Demand Details</div>
      <div style="margin-top: 4px;">Due Date: <strong>{{dueDate}}</strong></div>
      <div>Milestone Weight: <strong>{{percentage}}%</strong></div>
      <div>Current Status: <strong>{{status}}</strong></div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Milestone Item</th>
        <th style="text-align: right;">Percentage</th>
        <th style="text-align: right;">Amount Payable</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>{{milestoneName}} (Unit {{unitNumber}})</td>
        <td style="text-align: right;">{{percentage}}%</td>
        <td style="text-align: right;">{{currencySymbol}}{{amount}}</td>
      </tr>
      <tr class="total-row">
        <td colspan="2">Net Amount Due</td>
        <td style="text-align: right; color: #2563eb;">{{currencySymbol}}{{amount}}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    Payment can be remitted via wire transfer or through your {{companyName}} Buyer Portal. Reference receipt: {{receiptNumber}}.
  </div>
</body>
</html>`,
  },
  purchase_order: {
    name: 'Material Purchase Order',
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Material Purchase Order</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; margin: 0; padding: 32px; font-size: 14px; line-height: 1.5; }
    .header { border-bottom: 2px solid #059669; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; }
    .title { font-size: 24px; font-weight: 700; color: #0f172a; margin: 0; }
    .company { font-size: 14px; color: #64748b; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; margin-bottom: 24px; }
    th { text-align: left; padding: 10px 12px; background: #f1f5f9; border-bottom: 2px solid #cbd5e1; font-size: 12px; text-transform: uppercase; color: #475569; }
    td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
    .total-row { font-weight: 700; font-size: 16px; background: #f8fafc; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 12px; color: #94a3b8; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Material Purchase Order</h1>
      <div class="company">{{companyName}} • Procurement & Stores</div>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 18px; font-weight: 700; color: #059669;">{{poNumber}}</div>
      <div style="font-size: 12px; color: #64748b;">Expected: {{expectedDate}}</div>
    </div>
  </div>

  <div class="grid">
    <div class="card">
      <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 600;">Vendor / Supplier</div>
      <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">{{supplierName}}</div>
    </div>
    <div class="card">
      <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 600;">Delivery Destination</div>
      <div style="margin-top: 4px;">Site: <strong>{{projectName}}</strong></div>
      <div>Order Status: <strong>{{status}}</strong></div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Item & Specification</th>
        <th style="text-align: right;">Total Net Consideration</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Site Store Materials & Consumables as per requisition</td>
        <td style="text-align: right;">{{currencySymbol}}{{totalAmount}}</td>
      </tr>
      <tr class="total-row">
        <td>Total PO Amount</td>
        <td style="text-align: right; color: #059669;">{{currencySymbol}}{{totalAmount}}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    Authorized Purchase Order generated by {{companyName}}. Material gate pass required on site arrival.
  </div>
</body>
</html>`,
  },
  ra_bill: {
    name: 'Subcontractor Running Account (RA) Bill',
    html: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Running Account (RA) Measurement Bill</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; margin: 0; padding: 32px; font-size: 14px; line-height: 1.5; }
    .header { border-bottom: 2px solid #d97706; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; }
    .title { font-size: 24px; font-weight: 700; color: #0f172a; margin: 0; }
    .company { font-size: 14px; color: #64748b; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; margin-bottom: 24px; }
    th { text-align: left; padding: 10px 12px; background: #f1f5f9; border-bottom: 2px solid #cbd5e1; font-size: 12px; text-transform: uppercase; color: #475569; }
    td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
    .total-row { font-weight: 700; font-size: 16px; background: #f8fafc; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 12px; color: #94a3b8; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Subcontractor Running Account (RA) Bill</h1>
      <div class="company">{{companyName}} • Construction Contracts & Audit</div>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 18px; font-weight: 700; color: #d97706;">{{billNumber}}</div>
      <div style="font-size: 12px; color: #64748b;">Status: {{status}}</div>
    </div>
  </div>

  <div class="grid">
    <div class="card">
      <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 600;">Vendor / Subcontractor</div>
      <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">{{vendorName}}</div>
      <div style="margin-top: 4px;">Associated PO: <strong>{{poNumber}}</strong></div>
    </div>
    <div class="card">
      <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: 600;">Project Site</div>
      <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">{{projectName}}</div>
      <div style="margin-top: 4px;">Date: <strong>{{date}}</strong></div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Work Scope Description</th>
        <th style="text-align: right;">Measured Qty</th>
        <th style="text-align: right;">UoM</th>
        <th style="text-align: right;">Gross Value</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>{{workDescription}}</td>
        <td style="text-align: right;">{{measuredQty}}</td>
        <td style="text-align: right;">{{uom}}</td>
        <td style="text-align: right;">{{currencySymbol}}{{grossAmount}}</td>
      </tr>
      <tr>
        <td colspan="3">Retention Security Deducted ({{retentionPct}}%)</td>
        <td style="text-align: right; color: #dc2626;">-{{currencySymbol}}{{retentionAmount}}</td>
      </tr>
      <tr class="total-row">
        <td colspan="3">Net Certified Payable</td>
        <td style="text-align: right; color: #d97706;">{{currencySymbol}}{{netPayable}}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    Certified for payment subject to site measurements and engineering sign-off by {{companyName}}.
  </div>
</body>
</html>`,
  },
};

export function seedVerticalWorkspace(
  db: DatabaseSync,
  companyId: string,
  companyName: string,
  vertical: IndustryVertical,
  includeDemoData = true
): void {
  const now = new Date().toISOString();
  const terminology = DEFAULT_TERMINOLOGY_MAP[vertical] ?? {};
  const customFields = DEFAULT_CUSTOM_FIELDS_SCHEMA[vertical] ?? {};

  // 1. Update company settings
  db.prepare(
    'UPDATE companies SET industry_vertical = ?, terminology_map = ?, custom_fields_schema = ? WHERE id = ?'
  ).run(vertical, JSON.stringify(terminology), JSON.stringify(customFields), companyId);

  // 2. Seed document templates if missing
  const templateTypes: Array<'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill'> = [
    'cost_sheet',
    'demand_letter',
    'purchase_order',
    'ra_bill',
  ];
  for (const ttype of templateTypes) {
    const existing = db
      .prepare('SELECT id FROM doc_templates WHERE company_id = ? AND template_type = ?')
      .get(companyId, ttype);
    if (!existing) {
      const def = DEFAULT_TEMPLATES[ttype];
      db.prepare(
        'INSERT INTO doc_templates (id, company_id, template_type, name, html_template, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(createId('tpl'), companyId, ttype, def.name, def.html, now);
    }
  }

  // 3. Seed vertical-specific Floor 09 automation rules
  if (vertical === 'real_estate') {
    const rules = [
      {
        name: 'Auto-generate Milestone Demand Schedule when Unit is Booked',
        event: 'unit_booked',
        action: 'generate_payment_schedule',
        target: 'Milestone Engine',
      },
      {
        name: 'Notify Channel Partner on Commission Approval',
        event: 'commission_approved',
        action: 'notify_user',
        target: 'Channel Partner',
      },
    ];
    for (const r of rules) {
      const existing = db
        .prepare('SELECT id FROM auto_rules WHERE company_id = ? AND name = ?')
        .get(companyId, r.name);
      if (!existing) {
        db.prepare(
          'INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)'
        ).run(createId('rule'), companyId, r.name, r.event, r.action, r.target);
      }
    }

    if (includeDemoData) {
    // Helper to ensure user exists
    const ensureUser = (id: string, email: string, name: string, role: UserRole) => {
      const existing = db.prepare('SELECT id FROM users WHERE company_id = ? AND (id = ? OR email = ?)').get(companyId, id, email) as
        | { id: string }
        | undefined;
      if (existing) return existing.id;
      db.prepare(
        'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        id,
        companyId,
        email,
        hashPassword(seededPersonaPassword()),
        name,
        role,
        JSON.stringify(['analytics']),
        now
      );
      return id;
    };

    const prefix = companyId.replace(/[^a-zA-Z0-9]/g, '').slice(-4) || 're';
    const brokerUserId = ensureUser(
      `usr-brk-${prefix}`,
      `broker-${prefix}@ciphersuite.software`,
      'Apex Realty Channel Partners',
      'broker'
    );
    const buyerUserId = ensureUser(
      `usr-buy-${prefix}`,
      `buyer-${prefix}@ciphersuite.software`,
      'Ananya Sharma',
      'buyer'
    );

    // 4. Seed Real Estate Inventory Units (Tower A & Tower B)
    const existingUnits = db.prepare('SELECT COUNT(*) as c FROM re_units WHERE company_id = ?').get(companyId) as {
      c: number;
    };
    if (existingUnits.c === 0) {
      const units = [
        {
          id: `unit-${prefix}-101`,
          project: 'Skyline Heights',
          tower: 'Tower A',
          floor: 1,
          num: 'A-101',
          type: '3BHK',
          area: 1680,
          price: 480000,
          status: 'Booked',
          buyerId: buyerUserId,
          buyerName: 'Ananya Sharma',
          brokerId: brokerUserId,
          custom: { facing: 'East', rera_id: 'RERA-KAR-2026-A101' },
        },
        {
          id: `unit-${prefix}-102`,
          project: 'Skyline Heights',
          tower: 'Tower A',
          floor: 1,
          num: 'A-102',
          type: '2BHK',
          area: 1150,
          price: 320000,
          status: 'Sold',
          buyerId: '',
          buyerName: 'Dr. Vikram Malhotra',
          brokerId: brokerUserId,
          custom: { facing: 'North', rera_id: 'RERA-KAR-2026-A102' },
        },
        {
          id: `unit-${prefix}-201`,
          project: 'Skyline Heights',
          tower: 'Tower A',
          floor: 2,
          num: 'A-201',
          type: '3BHK',
          area: 1680,
          price: 495000,
          status: 'Available',
          buyerId: '',
          buyerName: '',
          brokerId: '',
          custom: { facing: 'East', rera_id: 'RERA-KAR-2026-A201' },
        },
        {
          id: `unit-${prefix}-301`,
          project: 'Skyline Heights',
          tower: 'Tower A',
          floor: 3,
          num: 'A-301',
          type: '4BHK Penthouse',
          area: 2850,
          price: 890000,
          status: 'Blocked',
          buyerId: '',
          buyerName: '',
          brokerId: brokerUserId,
          custom: { facing: 'North-East', rera_id: 'RERA-KAR-2026-A301' },
        },
        {
          id: `unit-${prefix}-b101`,
          project: 'Skyline Heights',
          tower: 'Tower B',
          floor: 1,
          num: 'B-101',
          type: '2BHK',
          area: 1180,
          price: 335000,
          status: 'Available',
          buyerId: '',
          buyerName: '',
          brokerId: '',
          custom: { facing: 'West', rera_id: 'RERA-KAR-2026-B101' },
        },
        {
          id: `unit-${prefix}-b102`,
          project: 'Skyline Heights',
          tower: 'Tower B',
          floor: 1,
          num: 'B-102',
          type: '3BHK',
          area: 1720,
          price: 510000,
          status: 'Available',
          buyerId: '',
          buyerName: '',
          brokerId: '',
          custom: { facing: 'East', rera_id: 'RERA-KAR-2026-B102' },
        },
        {
          id: `unit-${prefix}-b201`,
          project: 'Skyline Heights',
          tower: 'Tower B',
          floor: 2,
          num: 'B-201',
          type: '3BHK',
          area: 1720,
          price: 520000,
          status: 'Booked',
          buyerId: '',
          buyerName: 'Rahul & Priya Verma',
          brokerId: brokerUserId,
          custom: { facing: 'South', rera_id: 'RERA-KAR-2026-B201' },
        },
        {
          id: `unit-${prefix}-b301`,
          project: 'Skyline Heights',
          tower: 'Tower B',
          floor: 3,
          num: 'B-301',
          type: '4BHK Penthouse',
          area: 2900,
          price: 920000,
          status: 'Available',
          buyerId: '',
          buyerName: '',
          brokerId: '',
          custom: { facing: 'East', rera_id: 'RERA-KAR-2026-B301' },
        },
      ];

      for (const u of units) {
        db.prepare(
          `INSERT INTO re_units (
            id, company_id, project_name, tower_name, floor_number, unit_number, unit_type,
            carpet_area_sqft, base_price, status, booked_by_buyer_id, booked_by_buyer_name,
            broker_id, custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          u.id,
          companyId,
          u.project,
          u.tower,
          u.floor,
          u.num,
          u.type,
          u.area,
          u.price,
          u.status,
          u.buyerId,
          u.buyerName,
          u.brokerId,
          JSON.stringify(u.custom),
          now
        );
      }
    }

    // 5. Seed Broker Leads
    const existingLeads = db.prepare('SELECT COUNT(*) as c FROM re_broker_leads WHERE company_id = ?').get(companyId) as {
      c: number;
    };
    if (existingLeads.c === 0) {
      const leads = [
        {
          id: `lead-${prefix}-1`,
          brokerUserId,
          brokerName: 'Apex Realty Channel Partners',
          name: 'Rohan Mehra',
          email: 'rohan.mehra@techleads.io',
          phone: '+1 415 555 0192',
          project: 'Skyline Heights',
          stage: 'Negotiation',
          dealValue: 480000,
          commPct: 2.5,
          commStatus: 'Approved',
        },
        {
          id: `lead-${prefix}-2`,
          brokerUserId,
          brokerName: 'Apex Realty Channel Partners',
          name: 'Kavita Reddy',
          email: 'kavita.reddy@biocare.org',
          phone: '+1 212 555 0147',
          project: 'Skyline Heights',
          stage: 'Site_Visit',
          dealValue: 320000,
          commPct: 2.0,
          commStatus: 'Pending',
        },
        {
          id: `lead-${prefix}-3`,
          brokerUserId,
          brokerName: 'Apex Realty Channel Partners',
          name: 'Sameer Malhotra',
          email: 'sameer.m@horizoncap.com',
          phone: '+1 312 555 0199',
          project: 'Skyline Heights',
          stage: 'Booked',
          dealValue: 890000,
          commPct: 3.0,
          commStatus: 'Paid',
        },
      ];
      for (const l of leads) {
        const commAmount = l.dealValue * (l.commPct / 100);
        db.prepare(
          `INSERT INTO re_broker_leads (
            id, company_id, broker_user_id, broker_name, lead_name, lead_email, lead_phone,
            interested_project, stage, deal_value, commission_pct, commission_amount,
            commission_status, custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
        ).run(
          l.id,
          companyId,
          l.brokerUserId,
          l.brokerName,
          l.name,
          l.email,
          l.phone,
          l.project,
          l.stage,
          l.dealValue,
          l.commPct,
          commAmount,
          l.commStatus,
          now
        );
      }
    }

    // 6. Seed Payment Schedules for Unit A-101
    const existingSched = db
      .prepare('SELECT COUNT(*) as c FROM re_payment_schedules WHERE company_id = ?')
      .get(companyId) as { c: number };
    if (existingSched.c === 0) {
      const schedules = [
        {
          milestone: 'Booking Advance & Allotment Token',
          pct: 10,
          amt: 48000,
          due: '2026-10-01',
          status: 'Paid',
          receipt: 'REC-BK-91820',
        },
        {
          milestone: 'Foundation & Substructure Casting',
          pct: 20,
          amt: 96000,
          due: '2026-11-15',
          status: 'Paid',
          receipt: 'REC-FD-48211',
        },
        {
          milestone: '5th Floor Slab Casting Superstructure',
          pct: 20,
          amt: 96000,
          due: '2026-12-15',
          status: 'Demand_Raised',
          receipt: '',
        },
        {
          milestone: 'Internal Brickwork & MEP Services',
          pct: 25,
          amt: 120000,
          due: '2027-02-28',
          status: 'Pending',
          receipt: '',
        },
        {
          milestone: 'Final Finishing & Key Handover',
          pct: 25,
          amt: 120000,
          due: '2027-05-30',
          status: 'Pending',
          receipt: '',
        },
      ];
      let schIdx = 1;
      for (const s of schedules) {
        db.prepare(
          `INSERT INTO re_payment_schedules (
            id, company_id, unit_id, unit_number, buyer_user_id, buyer_name, milestone_name,
            percentage, amount, due_date, status, receipt_number, custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
        ).run(
          `sch-${prefix}-0${schIdx++}`,
          companyId,
          `unit-${prefix}-101`,
          'A-101',
          buyerUserId,
          'Ananya Sharma',
          s.milestone,
          s.pct,
          s.amt,
          s.due,
          s.status,
          s.receipt,
          now
        );
      }
    }

    // 7. Seed Snag Tickets for Unit A-101
    const existingSnags = db.prepare('SELECT COUNT(*) as c FROM re_snag_tickets WHERE company_id = ?').get(companyId) as {
      c: number;
    };
    if (existingSnags.c === 0) {
      const snags = [
        {
          cat: 'Civil & Hardware',
          desc: 'Master bedroom sliding window track alignment shows minor friction resistance.',
          status: 'Open',
        },
        {
          cat: 'Electrical',
          desc: 'Living room modular switch panel cover plate requires flush alignment.',
          status: 'In_Progress',
        },
        {
          cat: 'Finishing & Tiles',
          desc: 'Balcony floor tile perimeter grout sealant inspected and verified.',
          status: 'Resolved',
        },
      ];
      for (const sn of snags) {
        db.prepare(
          `INSERT INTO re_snag_tickets (
            id, company_id, unit_id, unit_number, buyer_user_id, buyer_name, category,
            description, status, custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
        ).run(
          createId('sng'),
          companyId,
          `unit-${prefix}-101`,
          'A-101',
          buyerUserId,
          'Ananya Sharma',
          sn.cat,
          sn.desc,
          sn.status,
          now
        );
      }
    }
    }
  } else if (vertical === 'construction') {
    const rules = [
      {
        name: 'Increment BOQ Executed Quantity on Site Engineer DPR Submission',
        event: 'dpr_submitted',
        action: 'increment_boq',
        target: 'BOQ Manager',
      },
      {
        name: 'Unlock Subcontractor RA Bill Payment on Architect RFI Sign-off',
        event: 'rfi_signed_off',
        action: 'approve_ra_bill',
        target: 'Finance Team',
      },
    ];
    for (const r of rules) {
      const existing = db
        .prepare('SELECT id FROM auto_rules WHERE company_id = ? AND name = ?')
        .get(companyId, r.name);
      if (!existing) {
        db.prepare(
          'INSERT INTO auto_rules (id, company_id, name, trigger_event, action_type, target_label, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)'
        ).run(createId('rule'), companyId, r.name, r.event, r.action, r.target);
      }
    }

    if (includeDemoData) {
    // Helper to ensure user exists
    const ensureUser = (id: string, email: string, name: string, role: UserRole) => {
      const existing = db.prepare('SELECT id FROM users WHERE company_id = ? AND (id = ? OR email = ?)').get(companyId, id, email) as
        | { id: string }
        | undefined;
      if (existing) return existing.id;
      db.prepare(
        'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        id,
        companyId,
        email,
        hashPassword(seededPersonaPassword()),
        name,
        role,
        JSON.stringify(['analytics']),
        now
      );
      return id;
    };

    const prefix = companyId.replace(/[^a-zA-Z0-9]/g, '').slice(-4) || 'const';
    const engineerUserId = ensureUser(
      `usr-eng-${prefix}`,
      `engineer-${prefix}@ciphersuite.software`,
      'Rajesh Kumar (Lead Site Eng)',
      'site_engineer'
    );
    const vendorUserId = ensureUser(
      `usr-vnd-${prefix}`,
      `vendor-${prefix}@ciphersuite.software`,
      'SteelCraft Infrastructure Pvt Ltd',
      'vendor_subcontractor'
    );
    const architectUserId = ensureUser(
      `usr-arc-${prefix}`,
      `architect-${prefix}@ciphersuite.software`,
      'Studio Form & Space Architecture',
      'architect_consultant'
    );

    // 4. Seed BOQ Items
    const existingBoq = db.prepare('SELECT COUNT(*) as c FROM const_boq_items WHERE company_id = ?').get(companyId) as {
      c: number;
    };
    let boqConcreteId = `boq-${prefix}-civ01`;
    let boqSteelId = `boq-${prefix}-civ02`;

    if (existingBoq.c === 0) {
      const boqItems = [
        {
          id: boqConcreteId,
          project: 'Metro Central Commercial Hub',
          code: 'BOQ-CIV-01',
          desc: 'Design Mix M25 Ready-Mix Concrete for Superstructure Columns & Slabs',
          uom: 'CUM',
          totalQty: 4800,
          execQty: 1950,
          rate: 125,
          stock: 450,
        },
        {
          id: boqSteelId,
          project: 'Metro Central Commercial Hub',
          code: 'BOQ-CIV-02',
          desc: 'High Yield TMT Steel Reinforcement Bars (Fe500D) including Cutting, Bending & Binding',
          uom: 'MT',
          totalQty: 420,
          execQty: 180,
          rate: 980,
          stock: 45,
        },
        {
          id: `boq-${prefix}-mas01`,
          project: 'Metro Central Commercial Hub',
          code: 'BOQ-MAS-01',
          desc: '200mm Autoclaved Aerated Concrete (AAC) Block Masonry in Cement Mortar 1:4',
          uom: 'SQM',
          totalQty: 14500,
          execQty: 4600,
          rate: 42,
          stock: 1200,
        },
        {
          id: `boq-${prefix}-fin01`,
          project: 'Metro Central Commercial Hub',
          code: 'BOQ-FIN-01',
          desc: 'Vitrified Tile Flooring 800x800mm Double Charged with Polymeric Grout Filling',
          uom: 'SQM',
          totalQty: 8500,
          execQty: 1200,
          rate: 38,
          stock: 650,
        },
      ];
      for (const b of boqItems) {
        db.prepare(
          `INSERT INTO const_boq_items (
            id, company_id, project_name, item_code, description, uom, total_estimated_qty,
            executed_qty, unit_rate, site_store_stock, custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
        ).run(
          b.id,
          companyId,
          b.project,
          b.code,
          b.desc,
          b.uom,
          b.totalQty,
          b.execQty,
          b.rate,
          b.stock,
          now
        );
      }
    } else {
      const first = db
        .prepare('SELECT id FROM const_boq_items WHERE company_id = ? ORDER BY item_code LIMIT 1')
        .get(companyId) as { id: string } | undefined;
      if (first) boqConcreteId = first.id;
    }

    // 5. Seed DPRs
    const existingDpr = db.prepare('SELECT COUNT(*) as c FROM const_dprs WHERE company_id = ?').get(companyId) as {
      c: number;
    };
    if (existingDpr.c === 0) {
      const dprs = [
        {
          project: 'Metro Central Commercial Hub',
          date: '2026-11-15',
          weather: 'Clear',
          summary: 'Completed 4th floor column shuttering and pre-pour reinforcement inspection with structural consultant. Commenced AAC block masonry on 2nd floor core perimeter.',
          completedQty: 45,
          boqId: boqConcreteId,
          skilled: 18,
          unskilled: 26,
          reqMat: 'Portland Slag Cement 53 Grade',
          reqQty: 150,
          photos: ['/docs/site-photos/slab-pour-01.jpg', '/docs/site-photos/rebar-cage-04.jpg'],
          custom: { shift: 'Day', concrete_grade: 'M25' },
        },
        {
          project: 'Metro Central Commercial Hub',
          date: '2026-11-14',
          weather: 'Partly Cloudy',
          summary: 'Structural rebar cage binding for Level 4 columns C12 through C18. Shuttering line and plumb checked within 3mm tolerance.',
          completedQty: 14,
          boqId: boqSteelId,
          skilled: 14,
          unskilled: 20,
          reqMat: '8mm TMT Stirrup Rods',
          reqQty: 6,
          photos: ['/docs/site-photos/rebar-stirrups.jpg'],
          custom: { shift: 'Day', concrete_grade: 'Fe500D' },
        },
      ];
      for (const d of dprs) {
        db.prepare(
          `INSERT INTO const_dprs (
            id, company_id, project_name, engineer_user_id, engineer_name, report_date,
            weather, work_summary, completed_qty, boq_item_id, skilled_labour_count,
            unskilled_labour_count, material_requested, material_qty, photo_urls,
            custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          createId('dpr'),
          companyId,
          d.project,
          engineerUserId,
          'Rajesh Kumar (Lead Site Eng)',
          d.date,
          d.weather,
          d.summary,
          d.completedQty,
          d.boqId,
          d.skilled,
          d.unskilled,
          d.reqMat,
          d.reqQty,
          JSON.stringify(d.photos),
          JSON.stringify(d.custom),
          now
        );
      }
    }

    // 6. Seed Matching Purchase Orders for Subcontractor
    const existingPo = db
      .prepare('SELECT COUNT(*) as c FROM inv_purchase_orders WHERE company_id = ? AND supplier_name = ?')
      .get(companyId, 'SteelCraft Infrastructure Pvt Ltd') as { c: number };
    if (existingPo.c === 0) {
      db.prepare(
        `INSERT INTO inv_purchase_orders (
          id, company_id, po_number, supplier_name, total_amount, expected_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        createId('po'),
        companyId,
        'PO-CONST-2026-01',
        'SteelCraft Infrastructure Pvt Ltd',
        185000,
        '2026-11-30',
        'ordered'
      );
      db.prepare(
        `INSERT INTO inv_purchase_orders (
          id, company_id, po_number, supplier_name, total_amount, expected_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        createId('po'),
        companyId,
        'PO-CONST-2026-02',
        'SteelCraft Infrastructure Pvt Ltd',
        92000,
        '2026-12-15',
        'ordered'
      );
    }

    // 7. Seed RA Bills for Subcontractor
    const existingRa = db.prepare('SELECT COUNT(*) as c FROM const_ra_bills WHERE company_id = ?').get(companyId) as {
      c: number;
    };
    if (existingRa.c === 0) {
      const raBills = [
        {
          po: 'PO-CONST-2026-01',
          project: 'Metro Central Commercial Hub',
          billNum: 'RA-BILL-001',
          desc: 'Fabrication, cutting, bending and placing of reinforcement steel for Levels 1 to 3',
          qty: 85,
          uom: 'MT',
          gross: 83300,
          retentionPct: 5.0,
          status: 'Approved',
        },
        {
          po: 'PO-CONST-2026-01',
          project: 'Metro Central Commercial Hub',
          billNum: 'RA-BILL-002',
          desc: 'Level 4 columns, shear walls and deck slab cage binding work',
          qty: 42,
          uom: 'MT',
          gross: 41160,
          retentionPct: 5.0,
          status: 'Submitted',
        },
      ];
      let raIdx = 1;
      for (const r of raBills) {
        const net = r.gross * (1 - r.retentionPct / 100);
        db.prepare(
          `INSERT INTO const_ra_bills (
            id, company_id, vendor_user_id, vendor_name, po_number, project_name,
            bill_number, work_description, measured_qty, uom, gross_amount, retention_pct,
            net_payable, status, custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
        ).run(
          `ra-${prefix}-0${raIdx++}`,
          companyId,
          vendorUserId,
          'SteelCraft Infrastructure Pvt Ltd',
          r.po,
          r.project,
          r.billNum,
          r.desc,
          r.qty,
          r.uom,
          r.gross,
          r.retentionPct,
          net,
          r.status,
          now
        );
      }
    }

    // 8. Seed RFIs
    const existingRfi = db.prepare('SELECT COUNT(*) as c FROM const_rfis WHERE company_id = ?').get(companyId) as {
      c: number;
    };
    if (existingRfi.c === 0) {
      const rfis = [
        {
          project: 'Metro Central Commercial Hub',
          code: 'RFI-STR-04',
          drawing: 'DWG-S-104',
          rev: 'Rev-1',
          title: 'Column Grid C3-C7 Reinforcement Lap Length & Crank Schedule Clarification',
          grid: 'Level 4 Grid C3-C7',
          checklists: [
            { item: 'Lap length 50d verified per structural schedule', passed: true },
            { item: 'Clear cover concrete spacer blocks (40mm) secured', passed: true },
            { item: 'Stirrup hook angle 135 deg seismic bends confirmed', passed: true },
          ],
          archId: architectUserId,
          archName: 'Studio Form & Space Architecture',
          status: 'Approved',
          notes: 'Approved as per IS 456-2000 lap provisions. Shuttering and concrete pour authorized.',
          signDate: '2026-11-15T14:30:00Z',
        },
        {
          project: 'Metro Central Commercial Hub',
          code: 'RFI-MEP-02',
          drawing: 'DWG-MEP-201',
          rev: 'Rev-0',
          title: 'Basement Conduit Core Cut Inspection & Waterproofing Sleeve Specification',
          grid: 'Basement 1 Electrical Room',
          checklists: [
            { item: 'Core drill diameter conforms to cable tray sleeve', passed: true },
            { item: 'Hydrophilic swelling bar sealant ring positioned', passed: false },
          ],
          archId: '',
          archName: '',
          status: 'Pending_Inspection',
          notes: '',
          signDate: '',
        },
      ];
      let rfiIdx = 1;
      for (const r of rfis) {
        db.prepare(
          `INSERT INTO const_rfis (
            id, company_id, project_name, rfi_code, drawing_number, revision_code,
            title, location_grid, checklist_json, architect_user_id, architect_name,
            status, signoff_notes, signed_off_at, custom_fields, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`
        ).run(
          `rfi-${prefix}-0${rfiIdx++}`,
          companyId,
          r.project,
          r.code,
          r.drawing,
          r.rev,
          r.title,
          r.grid,
          JSON.stringify(r.checklists),
          r.archId,
          r.archName,
          r.status,
          r.notes,
          r.signDate,
          now
        );
      }
    }
    }
  }
}
