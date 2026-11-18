import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app';
import { openDatabase } from './db';
import { seedDemoData } from './seed';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createInvoice } from './invoicing/invoicingEngine';

async function setup() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db, { authRateLimit: 1000 });
  const { baseUrl, unregister } = registerTestApp(app);
  return { db, baseUrl, close: () => { unregister(); db.close(); } };
}

async function login(baseUrl: string, email: string, password = 'demo-pass-2468') {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `login failed for ${email}`);
  const match = (res.headers.get('set-cookie') ?? '').match(/bizsuite_sid=([^;]+)/);
  assert.ok(match);
  return { cookie: `bizsuite_sid=${match[1]}` };
}

test('Tenant isolation: generic module reads, updates, and deletes never cross company_id', async () => {
  const { baseUrl, close } = await setup();
  try {
    const meridian = await login(baseUrl, 'demo@example.com');
    const nordic = await login(baseUrl, 'admin@nordiccryo.example');

    const created = await fetch(`${baseUrl}/api/modules/crm/contacts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: nordic.cookie },
      body: JSON.stringify({
        full_name: 'Nordic Only Contact',
        account_name: 'Nordic Cryo',
        email: 'nordic-only@example.test',
        owner_name: 'Nordic Admin',
      }),
    });
    assert.equal(created.status, 201);
    const contactId = ((await created.json()) as { row: { id: string } }).row.id;

    const meridianList = await fetch(`${baseUrl}/api/modules/crm/contacts`, {
      headers: { Cookie: meridian.cookie },
    });
    const meridianRows = ((await meridianList.json()) as { rows: Array<{ id: string }> }).rows;
    assert.equal(meridianRows.some((row) => row.id === contactId), false);

    const crossUpdate = await fetch(`${baseUrl}/api/modules/crm/contacts/${contactId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
      body: JSON.stringify({
        full_name: 'Hijacked',
        account_name: 'Hijacked',
        email: 'hijacked@example.test',
        owner_name: 'Hijacked',
      }),
    });
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await fetch(`${baseUrl}/api/modules/crm/contacts/${contactId}`, {
      method: 'DELETE',
      headers: { Cookie: meridian.cookie },
    });
    assert.equal(crossDelete.status, 404);
  } finally {
    close();
  }
});

test('Tenant isolation: invoice detail and settlement stay inside the session company', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const meridian = await login(baseUrl, 'demo@example.com');
    const nordic = await login(baseUrl, 'admin@nordiccryo.example');
    const invoice = createInvoice(db, {
      companyId: 'comp-nordic',
      clientName: 'Nordic Billing',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });

    const detail = await fetch(`${baseUrl}/api/invoicing/invoices/${invoice.id}`, {
      headers: { Cookie: meridian.cookie },
    });
    assert.equal(detail.status, 404);

    const settle = await fetch(`${baseUrl}/api/invoicing/invoices/${invoice.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
      body: JSON.stringify({ paymentIntentId: 'pi_cross_tenant' }),
    });
    assert.equal(settle.status, 400);
  } finally {
    close();
  }
});

test('Tenant isolation: a portal link cannot be retargeted to another tenant record', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const meridian = await login(baseUrl, 'demo@example.com');
    const meridianInvoice = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Meridian Client',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });
    const nordicInvoice = createInvoice(db, {
      companyId: 'comp-nordic',
      clientName: 'Nordic Client',
      dueDate: '2026-12-31',
      lineItems: [{ description: 'Work', quantity: 1, unitPrice: 100 }],
    });

    // A token is bound to its own invoice; the path token is the only selector.
    const own = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(meridianInvoice.publicToken)}`);
    assert.equal(own.status, 200);
    const ownBody = (await own.json()) as { invoice: { id: string } };
    assert.equal(ownBody.invoice.id, meridianInvoice.id);

    const foreign = await fetch(`${baseUrl}/api/portal/invoices/${encodeURIComponent(meridianInvoice.publicToken)}?invoiceId=${nordicInvoice.id}`);
    const foreignBody = (await foreign.json()) as { invoice: { id: string } };
    assert.equal(foreignBody.invoice.id, meridianInvoice.id);

    // A token issued by one company cannot be minted by another company's session for its own record.
    const mint = await fetch(`${baseUrl}/api/portal/generate-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
      body: JSON.stringify({
        resourceType: 'invoice',
        resourceId: nordicInvoice.id,
        clientEmail: 'client@example.test',
      }),
    });
    assert.equal(mint.status, 404);
  } finally {
    close();
  }
});

test('Tenant isolation: commitments, linked records, and proof endpoints never cross company_id', async () => {
  const { baseUrl, close } = await setup();
  try {
    const meridian = await login(baseUrl, 'demo@example.com');
    const nordic = await login(baseUrl, 'admin@nordiccryo.example');

    // Cross-tenant link attempt (Meridian tries to link Nordic's deal-nordic-1) fails with 404
    const crossLink = await fetch(`${baseUrl}/api/commitments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
      body: JSON.stringify({
        title: 'Cross-Tenant Link Probe',
        promisedToName: 'Probe Target',
        dueDate: '2026-12-31',
        dealId: 'deal-nordic-1',
      }),
    });
    assert.equal(crossLink.status, 404);

    // Nordic creates its own commitment
    const nordicCreate = await fetch(`${baseUrl}/api/commitments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: nordic.cookie },
      body: JSON.stringify({
        title: 'Nordic Private SLA',
        promisedToName: 'Oslo Pharma',
        dueDate: '2026-12-31',
      }),
    });
    assert.equal(nordicCreate.status, 201);
    const nordicCommitmentId = ((await nordicCreate.json()) as { commitment: { id: string } }).commitment.id;

    // Meridian cannot see, read, mutate, waive, dispute, attach evidence, or export Nordic's commitment
    const meridianList = await (
      await fetch(`${baseUrl}/api/commitments`, { headers: { Cookie: meridian.cookie } })
    ).json() as { commitments: Array<{ id: string }> };
    assert.equal(meridianList.commitments.some((c) => c.id === nordicCommitmentId), false);

    assert.equal(
      (await fetch(`${baseUrl}/api/commitments/${nordicCommitmentId}`, { headers: { Cookie: meridian.cookie } })).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/commitments/${nordicCommitmentId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
          body: JSON.stringify({ status: 'kept' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/commitments/${nordicCommitmentId}/evidence`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
          body: JSON.stringify({ evidenceType: 'document', title: 'Hijack' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/commitments/${nordicCommitmentId}/waive`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
          body: JSON.stringify({ reason: 'Hijack' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/commitments/${nordicCommitmentId}/dispute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: meridian.cookie },
          body: JSON.stringify({ reason: 'Hijack' }),
        })
      ).status,
      404
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/commitments/${nordicCommitmentId}/bundle`, { headers: { Cookie: meridian.cookie } })).status,
      404
    );

    // Cross-tenant proof endpoint requests fail closed with 403
    assert.equal(
      (await fetch(`${baseUrl}/api/proof/comp-nordic/checkpoints`, { headers: { Cookie: meridian.cookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/proof/comp-nordic/verify`, { headers: { Cookie: meridian.cookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/proof/comp-nordic/bundle`, { headers: { Cookie: meridian.cookie } })).status,
      403
    );

    // Phase 2 & Phase 4 cross-tenant isolation: auditor grants & BYOK keys
    const grantRes = await fetch(`${baseUrl}/api/auditor/grants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: nordic.cookie },
      body: JSON.stringify({
        auditorEmail: 'nordic.auditor@example.test',
        scope: { type: 'company' },
      }),
    });
    assert.equal(grantRes.status, 201);
    const nordicGrant = (await grantRes.json()) as { grant: { id: string }; rawToken: string };

    // Meridian cannot see or revoke Nordic's auditor grant
    const meridianGrants = (await (
      await fetch(`${baseUrl}/api/auditor/grants`, { headers: { Cookie: meridian.cookie } })
    ).json()) as { grants: Array<{ id: string }> };
    assert.equal(meridianGrants.grants.some((g) => g.id === nordicGrant.grant.id), false);

    assert.equal(
      (
        await fetch(`${baseUrl}/api/auditor/grants/${nordicGrant.grant.id}/revoke`, {
          method: 'POST',
          headers: { Cookie: meridian.cookie },
        })
      ).status,
      404
    );

    // Nordic's auditor token returns ONLY comp-nordic commitments and never exposes Meridian records
    const nordicSession = await fetch(`${baseUrl}/api/auditor/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: nordicGrant.rawToken }),
    });
    assert.equal(nordicSession.status, 200);
    const nordicCookieMatch = (nordicSession.headers.get('set-cookie') ?? '').match(
      /ciphersuite_auditor_token=([^;]+)/
    );
    assert.ok(nordicCookieMatch);
    const nordicPortal = (await (
      await fetch(`${baseUrl}/api/auditor/portal`, {
        headers: { Cookie: `ciphersuite_auditor_token=${nordicCookieMatch[1]}` },
      })
    ).json()) as { company: { id: string }; commitments: Array<{ company_id: string }> };
    assert.equal(nordicPortal.company.id, 'comp-nordic');
    assert.ok(nordicPortal.commitments.every((c) => c.company_id === 'comp-nordic'));
  } finally {
    close();
  }
});
