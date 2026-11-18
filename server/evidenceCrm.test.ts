import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app';
import { initializeSchema, openDatabase } from './db';
import { seedDemoData } from './seed';
import { registerTestApp, testFetch as fetch } from './testSupport';
import { createInvoice, createPaymentIntent, recordPaymentSettlement } from './invoicing/invoicingEngine';
import { verifyProofBundleInBrowser } from '../src/utils/proofVerifier';
import {
  clearProofPin,
  getStoredProofPin,
  resolveCompanyBannerState,
  storeProofPin,
  verifyBundleWithStoredPin,
  verifyCompanyBundleWithStoredPin,
} from '../src/utils/proofPin';
import type { ProofBundle } from '../src/types/evidence';
import { verifyBundleObject } from '../scripts/verify-proof.mjs';
import {
  canonicalCheckpointMessage,
  getOrCreateCompanySigningKey,
  verifyCompanyProofChain,
  verifyProofBundle,
} from './evidence/proofEngine';
import { canonicalJson } from './execution/canonical';
import {
  createSignedPolicySnapshot,
  verifyPolicySnapshot,
} from './evidence/aiAccountability';
import {
  decryptByokPayload,
  encryptByokPayload,
  generateByokKeyBundle,
} from '../src/utils/byokCrypto';
import { parseIntent } from './execution/parser';
import { executePlan } from './execution/engine';
import { verifyProofReceipt } from './execution/proofGenerator';
import { computeTotpCode } from './auth/totp';
import type { UserProfile } from '../src/types/bizsuite';

async function setup() {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db, { authRateLimit: 1000 });
  const { baseUrl, unregister } = registerTestApp(app);
  return {
    db,
    baseUrl,
    close: () => {
      unregister();
      db.close();
    },
  };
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
  return `bizsuite_sid=${match[1]}`;
}

async function openAuditorPortal(baseUrl: string, rawToken: string, pin?: string) {
  const sessionRes = await fetch(`${baseUrl}/api/auditor/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: rawToken }),
  });
  if (!sessionRes.ok) return sessionRes;
  const match = (sessionRes.headers.get('set-cookie') ?? '').match(
    /ciphersuite_auditor_token=([^;]+)/
  );
  assert.ok(match);
  const query = pin ? `?pinnedKeyFingerprint=${encodeURIComponent(pin)}` : '';
  return fetch(`${baseUrl}/api/auditor/portal${query}`, {
    headers: { Cookie: `ciphersuite_auditor_token=${match[1]}` },
  });
}

test('Phase 1 migration preserves existing database rows and adds all 6 evidence tables + indexes', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(`
      CREATE TABLE companies (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        industry TEXT NOT NULL DEFAULT 'Enterprise Operations',
        created_at TEXT NOT NULL
      );
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL,
        allowed_modules TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE crm_deals (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        account_name TEXT NOT NULL,
        value REAL NOT NULL DEFAULT 0,
        stage TEXT NOT NULL DEFAULT 'Qualified',
        owner_name TEXT NOT NULL,
        close_date TEXT NOT NULL
      );
      CREATE TABLE fin_invoices (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        invoice_number TEXT NOT NULL,
        client_name TEXT NOT NULL,
        net_amount REAL NOT NULL DEFAULT 0,
        tax_rate_pct REAL NOT NULL DEFAULT 8,
        tax_amount REAL NOT NULL DEFAULT 0,
        total_amount REAL NOT NULL DEFAULT 0,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'sent'
      );
    `);

    const now = '2026-11-10T10:00:00Z';
    db.prepare('INSERT INTO companies (id, name, slug, created_at) VALUES (?, ?, ?, ?)').run(
      'comp-legacy',
      'Legacy Corp',
      'legacy-corp',
      now
    );
    db.prepare(
      'INSERT INTO users (id, company_id, email, password_hash, full_name, role, allowed_modules, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run('usr-legacy', 'comp-legacy', 'legacy@corp.test', 'salt:hash', 'Legacy Owner', 'admin', '["crm"]', now);
    db.prepare(
      'INSERT INTO crm_deals (id, company_id, title, account_name, value, stage, owner_name, close_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run('deal-legacy', 'comp-legacy', 'Legacy Renewal', 'Acme Co', 50000, 'Negotiation', 'Legacy Owner', '2026-12-30');
    db.prepare(
      'INSERT INTO fin_invoices (id, company_id, invoice_number, client_name, net_amount, tax_rate_pct, tax_amount, total_amount, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run('inv-legacy', 'comp-legacy', 'INV-LEGACY-1', 'Acme Co', 50000, 10, 5000, 55000, '2026-12-30', 'sent');

    // Run full schema migration over pre-existing database
    initializeSchema(db);

    const existingCompany = db.prepare('SELECT name FROM companies WHERE id = ?').get('comp-legacy') as { name: string };
    assert.equal(existingCompany.name, 'Legacy Corp');
    const existingDeal = db.prepare('SELECT title FROM crm_deals WHERE id = ?').get('deal-legacy') as { title: string };
    assert.equal(existingDeal.title, 'Legacy Renewal');

    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>
    ).map((t) => t.name);
    for (const expectedTable of [
      'commitments',
      'commitment_evidence',
      'proof_events',
      'proof_checkpoints',
      'auditor_grants',
      'tenant_keys',
    ]) {
      assert.ok(tables.includes(expectedTable), `Missing migrated table ${expectedTable}`);
    }

    const indexes = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as Array<{ name: string }>
    ).map((i) => i.name);
    for (const expectedIdx of [
      'idx_commitments_company_created',
      'idx_commitment_evidence_company_created',
      'idx_proof_events_company_created',
      'idx_proof_checkpoints_company_created',
      'idx_auditor_grants_company_created',
      'idx_tenant_keys_company_created',
    ]) {
      assert.ok(indexes.includes(expectedIdx), `Missing index ${expectedIdx}`);
    }
  } finally {
    db.close();
  }
});

test('Commitment lifecycle, evidence attachment, waive/dispute, and 6-stage Deal-to-Cash trace', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const salesCookie = await login(baseUrl, 'sales@example.com');

    // Settle an invoice linked to deal-2 so payment stage is populated
    const inv = createInvoice(db, {
      companyId: 'comp-meridian',
      clientName: 'Helios Clearing House',
      dealId: 'deal-2',
      dueDate: '2026-12-15',
      lineItems: [{ description: 'Clearing telemetry deployment', quantity: 1, unitPrice: 12000 }],
    });
    const intent = createPaymentIntent(db, inv.id, 'comp-meridian', 'hyperswitch');
    recordPaymentSettlement(db, {
      invoiceId: inv.id,
      companyId: 'comp-meridian',
      paymentIntentId: intent.paymentIntentId,
      actorUserId: 'usr-demo-admin',
    });

    // 1. Create commitment linked to deal, contact, project, task, invoice, and ticket
    const createRes = await fetch(`${baseUrl}/api/commitments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({
        title: 'Helios Go-Live & Sub-40ms SLA Guarantee',
        promiseStatement: 'Deliver production cutover with 40ms p99 latency.',
        promisedToName: 'Dr. Nadia Patel',
        promisedToEmail: 'n.patel@heliosclearing.com',
        dueDate: '2026-12-15',
        contactId: 'cnt-2',
        dealId: 'deal-2',
        projectId: 'prj-1',
        taskId: 'tsk-1',
        invoiceId: inv.id,
        ticketId: 'tkt-2',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as any;
    const commitmentId = createdBody.commitment.id as string;
    assert.equal(createdBody.commitment.status, 'promised');
    assert.equal(createdBody.commitment.account_name, 'Helios Clearing House');
    assert.equal(createdBody.events.length, 1);
    assert.equal(createdBody.events[0].event.event_type, 'commitment.created');

    // Verify 6-stage Deal-to-Cash trace
    assert.deepEqual(
      createdBody.trace.map((s: any) => s.stage),
      ['sales_promise', 'project_task', 'approval', 'invoice', 'payment', 'support_outcome']
    );
    assert.equal(createdBody.trace.find((s: any) => s.stage === 'invoice').present, true);
    assert.equal(createdBody.trace.find((s: any) => s.stage === 'payment').present, true);
    assert.equal(createdBody.trace.find((s: any) => s.stage === 'support_outcome').present, true);

    // 2. Transition status: promised -> in_progress -> kept
    const progressRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({ status: 'in_progress', note: 'Optical cross-connect provisioning started' }),
    });
    assert.equal(progressRes.status, 200);

    const attachRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({
        evidenceType: 'delivery_note',
        title: 'Cutover Acceptance Sign-Off',
        summary: 'Verified p99 latency at 32ms across primary and backup rings.',
      }),
    });
    assert.equal(attachRes.status, 201);
    const attachBody = (await attachRes.json()) as any;
    assert.equal(attachBody.evidence.length, 1);

    const keptRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({ status: 'kept', note: 'Customer accepted SLA delivery' }),
    });
    assert.equal(keptRes.status, 200);
    assert.equal(((await keptRes.json()) as any).commitment.status, 'kept');

    // 3. Staff cannot waive a commitment (403); admin can waive (200)
    const staffWaive = await fetch(`${baseUrl}/api/commitments/${commitmentId}/waive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({ reason: 'Unauthorized waive attempt' }),
    });
    assert.equal(staffWaive.status, 403);

    const adminWaive = await fetch(`${baseUrl}/api/commitments/${commitmentId}/waive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'Replaced by Q1 renewal addendum' }),
    });
    assert.equal(adminWaive.status, 200);
    assert.equal(((await adminWaive.json()) as any).commitment.status, 'waived');

    // 4. Dispute commitment
    const disputeRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/dispute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({ reason: 'Customer contested transition window timestamp' }),
    });
    assert.equal(disputeRes.status, 200);
    const disputed = (await disputeRes.json()) as any;
    assert.equal(disputed.commitment.status, 'disputed');
    assert.equal(disputed.events.length, 6);

    // 5. Verify chain integrity and checkpoint endpoints (requires pin; discovery key alone is unpinned)
    const unpinnedListRes = await fetch(`${baseUrl}/api/commitments`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(unpinnedListRes.status, 200);
    const unpinnedListJson = (await unpinnedListRes.json()) as any;
    assert.equal(unpinnedListJson.verification.verified, false);
    assert.ok(unpinnedListJson.verification.errors.some((e: any) => e.code === 'missing_pinned_key'));

    const unpinnedVerifyRes = await fetch(`${baseUrl}/api/proof/comp-meridian/verify`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(unpinnedVerifyRes.status, 200);
    const unpinnedVerifyJson = (await unpinnedVerifyRes.json()) as any;
    assert.equal(unpinnedVerifyJson.verified, false);
    assert.ok(unpinnedVerifyJson.errors.some((e: any) => e.code === 'missing_pinned_key'));

    const pubKeyRes = await fetch(`${baseUrl}/api/proof/comp-meridian/public-key`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(pubKeyRes.status, 200);
    const { keyFingerprint: pinnedFp } = (await pubKeyRes.json()) as { keyFingerprint: string };

    const verifyRes = await fetch(
      `${baseUrl}/api/proof/comp-meridian/verify?pinnedKeyFingerprint=${encodeURIComponent(pinnedFp)}`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as any;
    assert.equal(verifyJson.verified, true);
    assert.ok(verifyJson.eventCount >= 6);

    const checkpointsRes = await fetch(`${baseUrl}/api/proof/comp-meridian/checkpoints`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(checkpointsRes.status, 200);
    const cpJson = (await checkpointsRes.json()) as any;
    assert.ok(cpJson.checkpoints.length >= 1);
    assert.match(cpJson.signingKey.publicKeyPem, /BEGIN PUBLIC KEY/);

    const eventId = disputed.events[0].event.id as string;
    const eventDetailRes = await fetch(`${baseUrl}/api/proof/comp-meridian/events/${eventId}`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(eventDetailRes.status, 200);
    const eventDetailJson = (await eventDetailRes.json()) as any;
    assert.equal(eventDetailJson.merkleProof.eventId, eventId);
  } finally {
    close();
  }
});

test('Tampering with commitment, evidence, proof_events, or proof_checkpoints fails verification', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const pubKeyRes = await fetch(`${baseUrl}/api/proof/comp-meridian/public-key`, {
      headers: { Cookie: adminCookie },
    });
    const { keyFingerprint: pinnedFp } = (await pubKeyRes.json()) as { keyFingerprint: string };
    const verifyUrl = `${baseUrl}/api/proof/comp-meridian/verify?pinnedKeyFingerprint=${encodeURIComponent(pinnedFp)}`;

    // Baseline passes with customer-pinned key
    const initial = await (
      await fetch(verifyUrl, { headers: { Cookie: adminCookie } })
    ).json() as any;
    assert.equal(initial.verified, true);

    // 1. Tamper with commitments row (e.g., rewrite status silently in SQLite)
    db.exec('SAVEPOINT tamper_test');
    db.prepare("UPDATE commitments SET status = 'kept' WHERE id = 'cmt-1' AND company_id = 'comp-meridian'").run();
    const afterCommitTamper = await (
      await fetch(verifyUrl, { headers: { Cookie: adminCookie } })
    ).json() as any;
    assert.equal(afterCommitTamper.verified, false);
    assert.ok(afterCommitTamper.errors.some((e: any) => e.code === 'commitment_state_mismatch'));
    db.exec('ROLLBACK TO tamper_test');
    db.exec('RELEASE tamper_test');

    // 2. Tamper with commitment_evidence row
    db.exec('SAVEPOINT tamper_evd');
    db.prepare("UPDATE commitment_evidence SET summary = 'Forged delivery summary' WHERE id = 'evd-1'").run();
    const afterEvdTamper = await (
      await fetch(verifyUrl, { headers: { Cookie: adminCookie } })
    ).json() as any;
    assert.equal(afterEvdTamper.verified, false);
    assert.ok(afterEvdTamper.errors.some((e: any) => e.code === 'evidence_state_mismatch'));
    db.exec('ROLLBACK TO tamper_evd');
    db.exec('RELEASE tamper_evd');

    // 3. Tamper with proof_events canonical_payload
    db.exec('SAVEPOINT tamper_evt');
    db.prepare("UPDATE proof_events SET canonical_payload = '{\"forged\":true}' WHERE company_id = 'comp-meridian' AND sequence_num = 1").run();
    const afterEvtTamper = await (
      await fetch(verifyUrl, { headers: { Cookie: adminCookie } })
    ).json() as any;
    assert.equal(afterEvtTamper.verified, false);
    assert.ok(afterEvtTamper.errors.some((e: any) => e.code === 'payload_hash_mismatch'));
    db.exec('ROLLBACK TO tamper_evt');
    db.exec('RELEASE tamper_evt');

    // 4. Tamper with proof_checkpoints signature
    db.exec('SAVEPOINT tamper_cp');
    db.prepare("UPDATE proof_checkpoints SET signature = 'AAAA' WHERE company_id = 'comp-meridian'").run();
    const afterCpTamper = await (
      await fetch(verifyUrl, { headers: { Cookie: adminCookie } })
    ).json() as any;
    assert.equal(afterCpTamper.verified, false);
    assert.ok(afterCpTamper.errors.some((e: any) => e.code === 'invalid_ed25519_signature'));
    db.exec('ROLLBACK TO tamper_cp');
    db.exec('RELEASE tamper_cp');
  } finally {
    close();
  }
});

test('Offline ProofBundle passes WebCrypto & CLI verification with pinned key and rejects unpinned or altered Merkle/signature/state', async () => {
  const { baseUrl, close } = await setup();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-proof-cli-'));
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const pubKeyRes = await fetch(`${baseUrl}/api/proof/comp-meridian/public-key`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(pubKeyRes.status, 200);
    const pubKeyJson = (await pubKeyRes.json()) as {
      companyId: string;
      publicKeyPem: string;
      keyFingerprint: string;
    };
    assert.ok(pubKeyJson.publicKeyPem);
    assert.ok(pubKeyJson.keyFingerprint);

    const bundleRes = await fetch(`${baseUrl}/api/commitments/cmt-1/bundle`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(bundleRes.status, 200);
    const bundle = (await bundleRes.json()) as ProofBundle;
    const pinnedKeyFingerprint = pubKeyJson.keyFingerprint;
    assert.equal(bundle.signingKey.keyFingerprint, pinnedKeyFingerprint);

    // 0. Unpinned bundles must be rejected everywhere (missing_pinned_key)
    const unpinnedServer = verifyProofBundle(bundle);
    assert.equal(unpinnedServer.verified, false);
    assert.ok(unpinnedServer.errors.some((e) => e.code === 'missing_pinned_key'));
    const unpinnedBrowser = await verifyProofBundleInBrowser(bundle);
    assert.equal(unpinnedBrowser.verified, false);
    assert.ok(unpinnedBrowser.errors.some((e: any) => e.code === 'missing_pinned_key'));
    const unpinnedCli = verifyBundleObject(bundle);
    assert.equal(unpinnedCli.verified, false);
    assert.ok(unpinnedCli.errors.some((e: any) => e.code === 'missing_pinned_key'));

    // 1. Browser WebCrypto verifier passes when pinned
    const browserRes = await verifyProofBundleInBrowser(bundle, { pinnedKeyFingerprint });
    assert.equal(browserRes.verified, true, JSON.stringify(browserRes.errors));

    // 2. CLI script verifyBundleObject + subprocess exit 0 with --pinned-key (and exit 1 without --pinned-key)
    assert.equal(verifyBundleObject(bundle, { pinnedKeyFingerprint }).verified, true);
    const validFile = path.join(tmpDir, 'valid-bundle.json');
    fs.writeFileSync(validFile, JSON.stringify(bundle), 'utf8');
    assert.throws(
      () => execFileSync(process.execPath, ['scripts/verify-proof.mjs', validFile], { encoding: 'utf8' }),
      (err: any) => err.status === 1
    );
    const cliOut = execFileSync(
      process.execPath,
      ['scripts/verify-proof.mjs', validFile, '--pinned-key', pinnedKeyFingerprint],
      { encoding: 'utf8' }
    );
    assert.equal(JSON.parse(cliOut).verified, true);
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          ['scripts/verify-proof.mjs', validFile, '--pinned-key', '0'.repeat(64)],
          { encoding: 'utf8' }
        ),
      (err: any) => err.status === 1
    );

    // 3. Tamper with Merkle proof sibling hash -> fails in WebCrypto + CLI (exit code 1)
    const firstEventId = bundle.events[0].id;
    const tamperedMerkle = structuredClone(bundle);
    if (tamperedMerkle.merkleProofs[firstEventId].steps.length > 0) {
      tamperedMerkle.merkleProofs[firstEventId].steps[0].siblingHash = 'f'.repeat(64);
    } else {
      tamperedMerkle.merkleProofs[firstEventId].leafHash = 'f'.repeat(64);
    }
    assert.equal(
      (await verifyProofBundleInBrowser(tamperedMerkle, { pinnedKeyFingerprint })).verified,
      false
    );
    assert.equal(verifyBundleObject(tamperedMerkle, { pinnedKeyFingerprint }).verified, false);

    // 4. Tamper with commitment title -> fails in WebCrypto + CLI subprocess
    const tamperedCommitment = structuredClone(bundle);
    tamperedCommitment.commitments[0].title = 'Altered Customer SLA';
    assert.equal(
      (await verifyProofBundleInBrowser(tamperedCommitment, { pinnedKeyFingerprint })).verified,
      false
    );
    const badFile = path.join(tmpDir, 'bad-bundle.json');
    fs.writeFileSync(badFile, JSON.stringify(tamperedCommitment), 'utf8');
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          ['scripts/verify-proof.mjs', badFile, '--pinned-key', pinnedKeyFingerprint],
          { encoding: 'utf8' }
        ),
      (err: any) => err.status === 1
    );

    // 5. Public /verify HTML & /verify-proof.js script are served with strict CSP compatibility
    const verifyPage = await fetch(`${baseUrl}/verify`);
    assert.equal(verifyPage.status, 200);
    const html = await verifyPage.text();
    assert.match(html, /Verify a CipherSuite proof bundle/);
    assert.match(html, /src="\/verify-proof\.js"/);
    assert.doesNotMatch(html, /onclick=/i);

    const verifyScript = await fetch(`${baseUrl}/verify-proof.js`);
    assert.equal(verifyScript.status, 200);
    assert.match(verifyScript.headers.get('content-type') || '', /javascript/);
    const verifyScriptText = await verifyScript.text();
    assert.equal(verifyScriptText.includes("get('key')"), false);

    // 6. POST /api/proof/verify-bundle validates pinned bundles and rejects unpinned/altered bundles
    const apiVerifyUnpinned = await fetch(`${baseUrl}/api/proof/verify-bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle }),
    });
    assert.equal(apiVerifyUnpinned.status, 200);
    assert.equal(((await apiVerifyUnpinned.json()) as any).verified, false);

    const apiVerifyOk = await fetch(`${baseUrl}/api/proof/verify-bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle, pinnedKeyFingerprint }),
    });
    assert.equal(apiVerifyOk.status, 200);
    assert.equal(((await apiVerifyOk.json()) as any).verified, true);

    const apiVerifyBad = await fetch(`${baseUrl}/api/proof/verify-bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle: tamperedCommitment, pinnedKeyFingerprint }),
    });
    assert.equal(apiVerifyBad.status, 200);
    assert.equal(((await apiVerifyBad.json()) as any).verified, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    close();
  }
});

test('EVIDENCE_CRM_ENABLED=false disables commitment and proof routes cleanly with 503', async () => {
  const db = openDatabase(':memory:');
  seedDemoData(db);
  const app = createApp(db, { authRateLimit: 1000, evidenceCrmEnabled: false });
  const { baseUrl, unregister } = registerTestApp(app);
  try {
    const cookie = await login(baseUrl, 'demo@example.com');
    const cfg = (await (await fetch(`${baseUrl}/api/evidence/config`)).json()) as any;
    assert.equal(cfg.evidenceCrmEnabled, false);

    assert.equal((await fetch(`${baseUrl}/api/commitments`, { headers: { Cookie: cookie } })).status, 503);
    assert.equal(
      (await fetch(`${baseUrl}/api/proof/comp-meridian/verify`, { headers: { Cookie: cookie } })).status,
      503
    );
    assert.equal((await fetch(`${baseUrl}/verify`)).status, 503);
  } finally {
    unregister();
    db.close();
  }
});

test('Phase 2: Scoped read-only auditor portal enforces scope, hash-only token storage, expiry, revocation, and access logging', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const salesCookie = await login(baseUrl, 'sales@example.com');

    // 1. Staff role cannot create auditor grants
    const staffDenied = await fetch(`${baseUrl}/api/auditor/grants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({
        auditorEmail: 'auditor@external.test',
        scope: { type: 'company' },
      }),
    });
    assert.equal(staffDenied.status, 403);

    // 2. Issue an account-scoped grant for Helios Clearing House
    const acctRes = await fetch(`${baseUrl}/api/auditor/grants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        auditorEmail: 'helios.audit@external.test',
        scope: { type: 'account', accountName: 'Helios Clearing House' },
        expiresInHours: 48,
      }),
    });
    assert.equal(acctRes.status, 201);
    const acctBody = (await acctRes.json()) as any;
    assert.ok(acctBody.rawToken);
    assert.ok(acctBody.signingKeyFingerprint);
    assert.equal(acctBody.portalUrl, `/auditor#token=${acctBody.rawToken}`);
    assert.equal(acctBody.portalUrl.includes('&key='), false);

    // Raw token must NEVER be stored in auditor_grants
    const storedRow = db
      .prepare('SELECT token_hash FROM auditor_grants WHERE id = ?')
      .get(acctBody.grant.id) as { token_hash: string };
    assert.notEqual(storedRow.token_hash, acctBody.rawToken);
    assert.equal(storedRow.token_hash.length, 64);

    // 3. Exchange fragment token for HttpOnly cookie session + require auditor pin for verified authority
    const sessionRes = await fetch(`${baseUrl}/api/auditor/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: acctBody.rawToken }),
    });
    assert.equal(sessionRes.status, 200);
    const auditorCookieMatch = (sessionRes.headers.get('set-cookie') ?? '').match(
      /ciphersuite_auditor_token=([^;]+)/
    );
    assert.ok(auditorCookieMatch);
    const auditorCookie = `ciphersuite_auditor_token=${auditorCookieMatch[1]}`;

    // Without auditor pin -> NOT verified (missing_pinned_key)
    const portalNoPinRes = await fetch(`${baseUrl}/api/auditor/portal`, {
      headers: { Cookie: auditorCookie },
    });
    assert.equal(portalNoPinRes.status, 200);
    const portalNoPin = (await portalNoPinRes.json()) as any;
    assert.equal(portalNoPin.verification.verified, false);
    assert.ok(portalNoPin.verification.errors.some((e: any) => e.code === 'missing_pinned_key'));

    // Wrong auditor pin -> rejected (untrusted_signing_key)
    const portalWrongPinRes = await fetch(
      `${baseUrl}/api/auditor/portal?pinnedKeyFingerprint=${'0'.repeat(64)}`,
      { headers: { Cookie: auditorCookie } }
    );
    assert.equal(portalWrongPinRes.status, 200);
    const portalWrongPin = (await portalWrongPinRes.json()) as any;
    assert.equal(portalWrongPin.verification.verified, false);
    assert.ok(
      portalWrongPin.verification.errors.some((e: any) => e.code === 'untrusted_signing_key')
    );

    // Matching out-of-band auditor pin -> verified
    const portalCookieRes = await fetch(
      `${baseUrl}/api/auditor/portal?pinnedKeyFingerprint=${encodeURIComponent(acctBody.signingKeyFingerprint)}`,
      { headers: { Cookie: auditorCookie } }
    );
    assert.equal(portalCookieRes.status, 200);
    const portalJson = (await portalCookieRes.json()) as any;
    assert.equal(portalJson.company.id, 'comp-meridian');
    assert.equal(portalJson.commitments.length, 1);
    assert.equal(portalJson.commitments[0].account_name, 'Helios Clearing House');
    assert.equal(
      portalJson.commitments.some((c: any) => c.account_name === 'Nordics Freight AB' || c.company_id === 'comp-nordic'),
      false
    );
    assert.equal(portalJson.verification.verified, true);
    assert.ok(portalJson.proofBundle);
    const browserVerified = await verifyProofBundleInBrowser(portalJson.proofBundle, {
      pinnedKeyFingerprint: acctBody.signingKeyFingerprint,
    });
    assert.equal(browserVerified.verified, true);

    const portalHtmlRes = await fetch(`${baseUrl}/auditor`);
    assert.equal(portalHtmlRes.status, 200);
    assert.match(await portalHtmlRes.text(), /auditor-portal\.js/);

    // Access must be logged in audit_logs
    const accessLogs = db
      .prepare("SELECT * FROM audit_logs WHERE company_id = 'comp-meridian' AND action = 'auditor_portal_accessed' AND target_id = ?")
      .all(acctBody.grant.id);
    assert.equal(accessLogs.length, 3);

    // 4. Commitment-scoped grant and date-range grant work accurately
    const cmtGrantRes = await fetch(`${baseUrl}/api/auditor/grants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        auditorEmail: 'single.audit@external.test',
        scope: { type: 'commitment', commitmentId: 'cmt-2' },
      }),
    });
    assert.equal(cmtGrantRes.status, 201);
    const cmtGrant = (await cmtGrantRes.json()) as any;
    const cmtPortal = (await (await openAuditorPortal(baseUrl, cmtGrant.rawToken)).json()) as any;
    assert.deepEqual(
      cmtPortal.commitments.map((c: any) => c.id),
      ['cmt-2']
    );

    const rangeGrantRes = await fetch(`${baseUrl}/api/auditor/grants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        auditorEmail: 'range.audit@external.test',
        scope: { type: 'date_range', startDate: '2026-10-01', endDate: '2026-10-31' },
      }),
    });
    assert.equal(rangeGrantRes.status, 201);
    const rangeGrant = (await rangeGrantRes.json()) as any;
    const rangePortal = (await (await openAuditorPortal(baseUrl, rangeGrant.rawToken)).json()) as any;
    assert.deepEqual(
      rangePortal.commitments.map((c: any) => c.id),
      ['cmt-3']
    );

    // 5. Revocation takes effect immediately on cookie session and token exchange
    const revokeRes = await fetch(`${baseUrl}/api/auditor/grants/${acctBody.grant.id}/revoke`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
    });
    assert.equal(revokeRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/auditor/portal`, { headers: { Cookie: auditorCookie } })).status, 403);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auditor/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: acctBody.rawToken }),
        })
      ).status,
      403
    );

    // 6. Expired token fails closed with 403
    db.prepare('UPDATE auditor_grants SET expires_at = ? WHERE id = ?').run(
      '2020-01-01T00:00:00.000Z',
      cmtGrant.grant.id
    );
    assert.equal((await openAuditorPortal(baseUrl, cmtGrant.rawToken)).status, 403);
  } finally {
    close();
  }
});

test('Phase 3: Signed AI policy snapshots, proof events, chat receipts, and fail-closed paused/revoked agents', async () => {
  const { db, baseUrl, close } = await setup();
  try {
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

    // 1. Execute plan -> receipt contains valid signed PolicySnapshot & proofEventIds
    const plan = parseIntent('Create deal Phase3 Sovereign Audit for $42000', { userId: adminUser.id });
    const execResult = await executePlan(db, adminUser.companyId, adminUser, plan);
    assert.equal(execResult.success, true);
    assert.ok(execResult.receipt.policySnapshot);
    assert.ok(execResult.receipt.proofEventIds && execResult.receipt.proofEventIds.length >= 2);
    assert.ok(execResult.receipt.checkpointMerkleRoot);
    assert.equal(verifyPolicySnapshot(execResult.receipt.policySnapshot), true);
    assert.equal(verifyProofReceipt(execResult.receipt, execResult.receipt.planHash!), true);

    // Tampering with policySnapshot fails verification
    const tamperedReceipt = structuredClone(execResult.receipt);
    tamperedReceipt.policySnapshot!.allowedTools = ['evil.tool.delete_everything'];
    assert.equal(verifyPolicySnapshot(tamperedReceipt.policySnapshot!), false);
    assert.equal(verifyProofReceipt(tamperedReceipt, tamperedReceipt.planHash!), false);

    // 2. Chat API enforces human approval on write and emits PolicySnapshot receipt once confirmed
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const hitlPause = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        prompt: 'Add an expense for Telemetry Backup, category Infrastructure, amount 450',
        hitlMode: 'destructive_only', // must still enforce strict HITL when AI_RECEIPTS_ENABLED is on
      }),
    });
    assert.equal(hitlPause.status, 200);
    const pauseJson = (await hitlPause.json()) as any;
    assert.ok(pauseJson.hitlCheckpoint, 'Write tool must pause for mandatory human approval');

    const hitlConfirm = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        prompt: 'Add an expense for Telemetry Backup, category Infrastructure, amount 450',
        confirmed: true,
      }),
    });
    assert.equal(hitlConfirm.status, 200);
    const confirmJson = (await hitlConfirm.json()) as any;
    assert.ok(confirmJson.receipt?.policySnapshot);
    assert.equal(verifyPolicySnapshot(confirmJson.receipt.policySnapshot), true);

    // 3. Queued MCP approval fails closed when agent is paused or revoked
    const overview = (await (
      await fetch(`${baseUrl}/api/agentes/overview`, { headers: { Cookie: adminCookie } })
    ).json()) as { agents: Array<{ id: string; allowed_mcp_tools: string }> };
    const financeAgent = overview.agents.find((a) =>
      a.allowed_mcp_tools.includes('const_create_purchase_order')
    )!;
    assert.ok(financeAgent);

    const mcpCallRes = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        agentId: financeAgent.id,
        toolName: 'const_create_purchase_order',
        args: { supplierName: 'Helios Steel', totalAmount: 9000 },
      }),
    });
    assert.equal(mcpCallRes.status, 200);
    const mcpCall = (await mcpCallRes.json()) as any;
    assert.equal(mcpCall.status, 'PENDING_HUMAN_APPROVAL');
    assert.ok(mcpCall.policySnapshot);
    assert.ok(mcpCall.proofEventId);

    // Pause agent -> queued approval must fail closed (409)
    const pauseRes = await fetch(`${baseUrl}/api/agentes/agents/${financeAgent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'paused' }),
    });
    assert.equal(pauseRes.status, 200);

    const approvePaused = await fetch(`${baseUrl}/api/agentes/approvals/${mcpCall.approvalId}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ decision: 'APPROVED' }),
    });
    assert.equal(approvePaused.status, 409);

    // Revoke agent -> queued approval must still fail closed (409)
    const revokeRes = await fetch(`${baseUrl}/api/agentes/agents/${financeAgent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'revoked' }),
    });
    assert.equal(revokeRes.status, 200);

    const approveRevoked = await fetch(`${baseUrl}/api/agentes/approvals/${mcpCall.approvalId}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ decision: 'APPROVED' }),
    });
    assert.equal(approveRevoked.status, 409);

    assert.equal(
      verifyCompanyProofChain(db, 'comp-meridian', {
        pinnedKeyFingerprint: execResult.receipt.policySnapshot!.keyFingerprint,
      }).verified,
      true
    );
  } finally {
    close();
  }
});

test('Phase 4: BYOK field encryption keeps plaintext absent from DB, logs, and backups, and supports key rotation', async () => {
  const { db, baseUrl, close } = await setup();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-byok-test-'));
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const bundle1 = await generateByokKeyBundle();
    const secretText = 'CONFIDENTIAL_BYOK_PROMISE_ZX91_ZERO_OPERATOR_ACCESS';

    // 1. Server rejects any request carrying private key material
    const privateLeakAttempt = await fetch(`${baseUrl}/api/byok/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        algorithm: bundle1.algorithm,
        publicKeyPem: bundle1.publicKeyPem,
        privateKeyPem: bundle1.privateKeyPem,
        wrappedDek: bundle1.wrappedDek,
      }),
    });
    assert.equal(privateLeakAttempt.status, 400);

    // 2. Register public key + wrapped DEK
    const regRes = await fetch(`${baseUrl}/api/byok/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        algorithm: bundle1.algorithm,
        publicKeyPem: bundle1.publicKeyPem,
        wrappedDek: bundle1.wrappedDek,
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = (await regRes.json()) as any;
    assert.equal(regJson.status.enabled, true);
    assert.equal(regJson.key.keyFingerprint, bundle1.keyFingerprint);

    // 3. Unencrypted promiseStatement must be rejected once BYOK is active
    const plaintextRejected = await fetch(`${baseUrl}/api/commitments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        title: 'BYOK Enforcement Check',
        promiseStatement: secretText,
        promisedToName: 'Client',
        dueDate: '2026-12-30',
      }),
    });
    assert.equal(plaintextRejected.status, 400);

    // 4. Encrypt in browser WebCrypto before uploading
    const ciphertext = await encryptByokPayload(
      { promiseStatement: secretText },
      {
        keyFingerprint: bundle1.keyFingerprint,
        wrappedDek: bundle1.wrappedDek,
        privateKeyPem: bundle1.privateKeyPem,
      }
    );
    assert.match(ciphertext, /^v1:byok:/);
    assert.equal(ciphertext.includes(secretText), false);

    const createRes = await fetch(`${baseUrl}/api/commitments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        title: 'Customer-Encrypted Settlement Covenant',
        promiseStatement: '[BYOK_ENCRYPTED]',
        encryptedPayload: ciphertext,
        promisedToName: 'Nordics Treasury',
        dueDate: '2026-12-30',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as any;
    assert.equal(created.commitment.promise_statement, '[BYOK_ENCRYPTED]');
    assert.equal(created.commitment.encrypted_payload, ciphertext);

    // Customer decrypts locally using customer-held privateKeyPem
    const decrypted = await decryptByokPayload(created.commitment.encrypted_payload, {
      wrappedDek: bundle1.wrappedDek,
      privateKeyPem: bundle1.privateKeyPem,
    });
    assert.equal(decrypted.promiseStatement, secretText);

    // 5. Verify plaintext is absent from SQLite tables, tenant_keys, and backup file on disk
    const backupFile = path.join(tmpDir, 'byok-backup.db');
    db.exec(`VACUUM INTO '${backupFile.replace(/'/g, "''")}'`);
    const backupBytes = fs.readFileSync(backupFile);
    assert.equal(backupBytes.includes(Buffer.from(secretText, 'utf8')), false);
    const storedPrivateKeyRows = db
      .prepare("SELECT encrypted_private_key FROM tenant_keys WHERE company_id = 'comp-meridian' AND key_purpose = 'byok_encryption_rsa'")
      .all() as Array<{ encrypted_private_key: string }>;
    assert.ok(storedPrivateKeyRows.every((r) => r.encrypted_private_key === ''));

    // 6. Key rotation marks prior key rotated and activates new key
    const bundle2 = await generateByokKeyBundle();
    const rotRes = await fetch(`${baseUrl}/api/byok/rotate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        algorithm: bundle2.algorithm,
        publicKeyPem: bundle2.publicKeyPem,
        wrappedDek: bundle2.wrappedDek,
      }),
    });
    assert.equal(rotRes.status, 200);
    const rotJson = (await rotRes.json()) as any;
    assert.equal(rotJson.status.activeKey.keyFingerprint, bundle2.keyFingerprint);
    assert.equal(rotJson.status.keyHistory.filter((k: any) => k.status === 'rotated').length, 1);

    // Pre-rotation ciphertext must still decrypt using keyHistory + historical key A
    const decryptedAfterRot = await decryptByokPayload(created.commitment.encrypted_payload, {
      wrappedDek: rotJson.status.activeKey.wrappedDek,
      privateKeyPem: bundle2.privateKeyPem,
      keyHistory: rotJson.status.keyHistory,
      privateKeysByFingerprint: {
        [bundle1.keyFingerprint]: bundle1.privateKeyPem,
        [bundle2.keyFingerprint]: bundle2.privateKeyPem,
      },
    });
    assert.equal(decryptedAfterRot.promiseStatement, secretText);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    close();
  }
});

test('Phase 5: Admin TOTP MFA enforcement and SQLite backup/restore integrity drill after schema migration', async () => {
  const { db, baseUrl, close } = await setup();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-phase5-drill-'));
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');

    // 1. Admin TOTP setup while disabled without password must fail closed (403)
    const unauthDisabledSetupRes = await fetch(`${baseUrl}/api/auth/totp/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({}),
    });
    assert.equal(unauthDisabledSetupRes.status, 403);

    // TOTP setup with account password succeeds
    const setupRes = await fetch(`${baseUrl}/api/auth/totp/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ password: 'demo-pass-2468' }),
    });
    assert.equal(setupRes.status, 200);
    const setupBody = (await setupRes.json()) as { secret: string; otpauthUri: string };
    assert.ok(setupBody.secret);
    assert.match(setupBody.otpauthUri, /^otpauth:\/\/totp\/CipherSuite/);

    const badVerify = await fetch(`${baseUrl}/api/auth/totp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(badVerify.status, 400);

    const verifyCode = computeTotpCode(setupBody.secret, Date.now() - 30_000);
    const okVerify = await fetch(`${baseUrl}/api/auth/totp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ code: verifyCode }),
    });
    assert.equal(okVerify.status, 200);
    assert.equal(((await okVerify.json()) as any).enabled, true);

    // Calling /api/auth/totp/setup while TOTP is enabled without current factor must fail closed (403)
    const unauthSetupRes = await fetch(`${baseUrl}/api/auth/totp/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({}),
    });
    assert.equal(unauthSetupRes.status, 403);
    const totpRowAfterBlockedSetup = db
      .prepare("SELECT totp_enabled FROM users WHERE email = 'demo@example.com'")
      .get() as { totp_enabled: number };
    assert.equal(totpRowAfterBlockedSetup.totp_enabled, 1);

    // Initiating replacement setup with password stores pending secret without disabling enabled TOTP
    const pendingSetupRes = await fetch(`${baseUrl}/api/auth/totp/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ password: 'demo-pass-2468' }),
    });
    assert.equal(pendingSetupRes.status, 200);
    const totpRowDuringPending = db
      .prepare("SELECT totp_enabled, totp_pending_secret_encrypted FROM users WHERE email = 'demo@example.com'")
      .get() as { totp_enabled: number; totp_pending_secret_encrypted: string };
    assert.equal(totpRowDuringPending.totp_enabled, 1);
    assert.ok(totpRowDuringPending.totp_pending_secret_encrypted);

    // Login without TOTP fails closed with 401 totpRequired=true
    const missingTotpLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@example.com', password: 'demo-pass-2468' }),
    });
    assert.equal(missingTotpLogin.status, 401);
    assert.equal(((await missingTotpLogin.json()) as any).totpRequired, true);

    // Login with valid TOTP succeeds, and immediate replay of the same TOTP code fails with 401
    const loginTotpCode = computeTotpCode(setupBody.secret, Date.now());
    const validTotpLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'demo@example.com',
        password: 'demo-pass-2468',
        totpCode: loginTotpCode,
      }),
    });
    assert.equal(validTotpLogin.status, 200);

    const replayTotpLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'demo@example.com',
        password: 'demo-pass-2468',
        totpCode: loginTotpCode,
      }),
    });
    assert.equal(replayTotpLogin.status, 401);

    // Disable TOTP requires current/next step code
    const disableRes = await fetch(`${baseUrl}/api/auth/totp/disable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ code: computeTotpCode(setupBody.secret, Date.now() + 30_000) }),
    });
    assert.equal(disableRes.status, 200);

    // 2. SQLite backup & restore drill on disk-backed database
    const liveDbPath = path.join(tmpDir, 'live.db');
    const restoredDbPath = path.join(tmpDir, 'restored.db');
    const liveDb = openDatabase(liveDbPath);
    try {
      seedDemoData(liveDb);
      const { createCommitment } = await import('./evidence/commitmentEngine');
      createCommitment(
        liveDb,
        'comp-meridian',
        { userId: 'usr-demo-admin', name: 'Elena Rostova', role: 'admin' },
        {
          title: 'Pre-Backup Sovereign SLA',
          promisedToName: 'Restore Validator',
          dueDate: '2026-12-20',
        }
      );
      liveDb.exec(`VACUUM INTO '${restoredDbPath.replace(/'/g, "''")}'`);
    } finally {
      liveDb.close();
    }

    const restoredDb = openDatabase(restoredDbPath);
    try {
      const integrity = restoredDb.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
      assert.equal(integrity.integrity_check, 'ok');
      const meridianKey = getOrCreateCompanySigningKey(restoredDb, 'comp-meridian');
      const nordicKey = getOrCreateCompanySigningKey(restoredDb, 'comp-nordic');
      const verifyMeridian = verifyCompanyProofChain(restoredDb, 'comp-meridian', {
        pinnedKeyFingerprint: meridianKey.keyFingerprint,
      });
      const verifyNordic = verifyCompanyProofChain(restoredDb, 'comp-nordic', {
        pinnedKeyFingerprint: nordicKey.keyFingerprint,
      });
      assert.equal(verifyMeridian.verified, true, JSON.stringify(verifyMeridian.errors));
      assert.equal(verifyNordic.verified, true, JSON.stringify(verifyNordic.errors));
    } finally {
      restoredDb.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    close();
  }
});

test('Security regression: rejects attacker-signed bundles, invalid scopes, and commitment event omissions', async () => {
  const { baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');

    // Create a commitment with 4 lifecycle events (create -> in_progress -> evidence -> kept)
    const createRes = await fetch(`${baseUrl}/api/commitments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        title: 'Multi-Event Continuity Guarantee',
        promiseStatement: 'Complete 4 tracked milestones cleanly',
        promisedToName: 'Security Audit Reviewer',
        dueDate: '2026-12-28',
      }),
    });
    assert.equal(createRes.status, 201);
    const commitmentId = ((await createRes.json()) as any).commitment.id as string;

    const p1 = await fetch(`${baseUrl}/api/commitments/${commitmentId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'in_progress' }),
    });
    assert.equal(p1.status, 200);

    const evRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        evidenceType: 'delivery_note',
        title: 'Milestone Artifact',
        summary: 'Stage 2 verification note',
      }),
    });
    assert.equal(evRes.status, 201);

    const p2 = await fetch(`${baseUrl}/api/commitments/${commitmentId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'kept' }),
    });
    assert.equal(p2.status, 200);

    const bundleRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/bundle`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(bundleRes.status, 200);
    const validBundle = (await bundleRes.json()) as ProofBundle;
    const tenantFp = validBundle.signingKey.keyFingerprint;
    assert.ok(validBundle.events.length >= 4);

    assert.equal(verifyProofBundle(validBundle, { pinnedKeyFingerprint: tenantFp }).verified, true);
    assert.equal(
      (await verifyProofBundleInBrowser(validBundle, { pinnedKeyFingerprint: tenantFp })).verified,
      true
    );
    assert.equal(verifyBundleObject(validBundle, { pinnedKeyFingerprint: tenantFp }).verified, true);

    // 1. Critical 1: Self-consistent bundle signed with an attacker Ed25519 key
    const attackerKeys = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const attackerFp = crypto
      .createHash('sha256')
      .update(attackerKeys.publicKey.trim())
      .digest('hex');

    const rogueBundle = structuredClone(validBundle);
    rogueBundle.signingKey = {
      keyId: validBundle.signingKey.keyId,
      algorithm: 'Ed25519',
      publicKeyPem: attackerKeys.publicKey,
      keyFingerprint: attackerFp,
    };
    rogueBundle.checkpoints = rogueBundle.checkpoints.map((cp) => {
      const message = canonicalCheckpointMessage({
        id: cp.id,
        company_id: cp.company_id,
        checkpoint_date: cp.checkpoint_date,
        start_sequence: cp.start_sequence,
        end_sequence: cp.end_sequence,
        event_count: cp.event_count,
        first_event_hash: cp.first_event_hash,
        last_event_hash: cp.last_event_hash,
        merkle_root: cp.merkle_root,
        key_id: cp.key_id,
      });
      return {
        ...cp,
        public_key_pem: attackerKeys.publicKey,
        signature: crypto
          .sign(null, Buffer.from(message, 'utf8'), attackerKeys.privateKey)
          .toString('base64'),
      };
    });

    // Self-consistency check: passes only if explicitly pinned to attackerFp
    assert.equal(verifyProofBundle(rogueBundle, { pinnedKeyFingerprint: attackerFp }).verified, true);
    // Security check: unpinned or pinned to real tenant key MUST fail across all verifiers
    assert.ok(verifyProofBundle(rogueBundle).errors.some((e) => e.code === 'missing_pinned_key'));
    const srvUntrusted = verifyProofBundle(rogueBundle, { pinnedKeyFingerprint: tenantFp });
    assert.equal(srvUntrusted.verified, false);
    assert.ok(srvUntrusted.errors.some((e) => e.code === 'untrusted_signing_key'));

    const brUntrusted = await verifyProofBundleInBrowser(rogueBundle, {
      pinnedKeyFingerprint: tenantFp,
    });
    assert.equal(brUntrusted.verified, false);
    assert.ok(brUntrusted.errors.some((e: any) => e.code === 'untrusted_signing_key'));

    const cliUntrusted = verifyBundleObject(rogueBundle, { pinnedKeyFingerprint: tenantFp });
    assert.equal(cliUntrusted.verified, false);
    assert.ok(cliUntrusted.errors.some((e: any) => e.code === 'untrusted_signing_key'));

    const apiUntrustedRes = await fetch(`${baseUrl}/api/proof/verify-bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle: rogueBundle, pinnedKeyFingerprint: tenantFp }),
    });
    assert.equal(apiUntrustedRes.status, 200);
    const apiUntrustedJson = (await apiUntrustedRes.json()) as any;
    assert.equal(apiUntrustedJson.verified, false);
    assert.ok(apiUntrustedJson.errors.some((e: any) => e.code === 'untrusted_signing_key'));

    // App UI independent pin flow: unpinned -> missing_pinned_key, real pin -> rejects attacker bundle
    clearProofPin('comp-meridian');
    assert.equal(getStoredProofPin('comp-meridian'), '');
    const uiNoPin = await verifyBundleWithStoredPin('comp-meridian', validBundle);
    assert.equal(uiNoPin.verified, false);
    assert.equal(uiNoPin.errors[0].code, 'missing_pinned_key');

    storeProofPin('comp-meridian', tenantFp);
    assert.equal(getStoredProofPin('comp-meridian'), tenantFp);
    const uiValidPinned = await verifyBundleWithStoredPin('comp-meridian', validBundle);
    assert.equal(uiValidPinned.verified, true);
    const uiForgedPinned = await verifyBundleWithStoredPin('comp-meridian', rogueBundle);
    assert.equal(uiForgedPinned.verified, false);
    assert.ok(uiForgedPinned.errors.some((e) => e.code === 'untrusted_signing_key'));

    // The banner API no longer accepts or consults any server verification result.
    const forgedBannerResult = await verifyCompanyBundleWithStoredPin(
      'comp-meridian',
      async () => rogueBundle
    );
    assert.equal(forgedBannerResult.companyCheck?.verified, false);
    assert.equal(forgedBannerResult.banner.status, 'error');

    const pendingBanner = resolveCompanyBannerState({
      storedPin: tenantFp,
      companyCheck: null,
    });
    assert.notEqual(pendingBanner.status, 'success');

    const validBannerResult = await verifyCompanyBundleWithStoredPin(
      'comp-meridian',
      async () => validBundle
    );
    assert.equal(validBannerResult.banner.status, 'success');

    clearProofPin('comp-meridian');
    const unpinnedBannerResult = await verifyCompanyBundleWithStoredPin(
      'comp-meridian',
      async () => validBundle
    );
    assert.equal(unpinnedBannerResult.banner.status, 'warning');
    assert.equal(unpinnedBannerResult.banner.title, 'Not pinned — authenticity cannot be verified.');

    // 2. Critical 2: Unknown bundle scope rejected before checks
    for (const badScope of ['company2', 'x']) {
      const badScopeBundle = structuredClone(validBundle) as any;
      badScopeBundle.scope = badScope;
      const sRes = verifyProofBundle(badScopeBundle, { pinnedKeyFingerprint: tenantFp });
      assert.equal(sRes.verified, false);
      assert.equal(sRes.errors[0].code, 'invalid_bundle_scope');

      const bRes = await verifyProofBundleInBrowser(badScopeBundle, { pinnedKeyFingerprint: tenantFp });
      assert.equal(bRes.verified, false);
      assert.equal(bRes.errors[0].code, 'invalid_bundle_scope');

      const cRes = verifyBundleObject(badScopeBundle, { pinnedKeyFingerprint: tenantFp });
      assert.equal(cRes.verified, false);
      assert.equal(cRes.errors[0].code, 'invalid_bundle_scope');
    }

    // 3. Critical 3: Removing an intermediate event from a commitment bundle fails continuity verification
    const omittedBundle = structuredClone(validBundle);
    const [removedEvent] = omittedBundle.events.splice(1, 1);
    delete omittedBundle.merkleProofs[removedEvent.id];

    const omittedSrv = verifyProofBundle(omittedBundle, { pinnedKeyFingerprint: tenantFp });
    assert.equal(omittedSrv.verified, false);
    assert.ok(omittedSrv.errors.some((e) => e.code === 'commitment_event_omitted'));

    const omittedBr = await verifyProofBundleInBrowser(omittedBundle, {
      pinnedKeyFingerprint: tenantFp,
    });
    assert.equal(omittedBr.verified, false);
    assert.ok(omittedBr.errors.some((e: any) => e.code === 'commitment_event_omitted'));

    const omittedCli = verifyBundleObject(omittedBundle, { pinnedKeyFingerprint: tenantFp });
    assert.equal(omittedCli.verified, false);
    assert.ok(omittedCli.errors.some((e: any) => e.code === 'commitment_event_omitted'));
  } finally {
    close();
  }
});

test('Security regression: staff creation status RBAC and server-side evidence contentHash enforcement', async () => {
  const { baseUrl, close } = await setup();
  try {
    const salesCookie = await login(baseUrl, 'sales@example.com');

    // Critical 6: Staff cannot create already-waived/broken/kept/disputed commitments
    for (const restrictedStatus of ['waived', 'broken', 'kept', 'disputed']) {
      const res = await fetch(`${baseUrl}/api/commitments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
        body: JSON.stringify({
          title: `Unauthorized ${restrictedStatus} commitment`,
          promisedToName: 'Client Corp',
          dueDate: '2026-12-30',
          status: restrictedStatus,
        }),
      });
      assert.equal(res.status, 403, `Expected 403 for staff creating status=${restrictedStatus}`);
    }

    // Staff can create default promised commitment
    const okRes = await fetch(`${baseUrl}/api/commitments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({
        title: 'Standard Promised Commitment',
        promisedToName: 'Client Corp',
        dueDate: '2026-12-30',
      }),
    });
    assert.equal(okRes.status, 201);
    const commitmentId = ((await okRes.json()) as any).commitment.id as string;

    // High 11: Spoofed caller contentHash must be rejected with 400
    const spoofedRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({
        evidenceType: 'delivery_note',
        title: 'Signed Delivery Note',
        summary: 'Delivered pallet #12',
        contentHash: 'a'.repeat(64),
      }),
    });
    assert.equal(spoofedRes.status, 400);

    // Server computes SHA-256 content_hash deterministically from artifactContent when provided
    const artifact = 'delivery-receipt-payload-v1';
    const expectedDigest = crypto.createHash('sha256').update(artifact).digest('hex');
    const validEvRes = await fetch(`${baseUrl}/api/commitments/${commitmentId}/evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: salesCookie },
      body: JSON.stringify({
        evidenceType: 'delivery_note',
        title: 'Signed Delivery Note',
        summary: 'Delivered pallet #12',
        artifactContent: artifact,
      }),
    });
    assert.equal(validEvRes.status, 201);
    const evBody = (await validEvRes.json()) as any;
    assert.equal(evBody.evidence[evBody.evidence.length - 1].content_hash, expectedDigest);
  } finally {
    close();
  }
});

test('Security regression: scoped auditor portal isolates verification metadata and errors', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const grantRes = await fetch(`${baseUrl}/api/auditor/grants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        auditorEmail: 'scoped-isolation@external.test',
        scope: { type: 'commitment', commitmentId: 'cmt-2' },
      }),
    });
    assert.equal(grantRes.status, 201);
    const grant = (await grantRes.json()) as any;

    // Tamper out-of-scope cmt-1 directly in SQLite
    db.prepare("UPDATE commitments SET title = 'TAMPERED_OUT_OF_SCOPE_CMT1' WHERE id = 'cmt-1'").run();

    const portalRes = await openAuditorPortal(
      baseUrl,
      grant.rawToken,
      grant.signingKeyFingerprint
    );
    assert.equal(portalRes.status, 200);
    const portal = (await portalRes.json()) as any;

    assert.deepEqual(
      portal.commitments.map((c: any) => c.id),
      ['cmt-2']
    );
    assert.equal(portal.verification.commitmentCount, 1);
    assert.equal(portal.verification.verified, true);
    assert.equal(portal.verification.errors.length, 0);
    assert.equal(
      portal.verification.latestEventHash,
      portal.proofBundle.events[portal.proofBundle.events.length - 1].event_hash
    );
    assert.equal(JSON.stringify(portal.verification).includes('cmt-1'), false);
  } finally {
    close();
  }
});

test('Security regression: BYOK backfill encrypts existing plaintext and keyHistory decrypts pre-rotation ciphertext', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');

    // 1. High 10: unencrypted counts reported accurately before backfill
    const preStatusRes = await fetch(`${baseUrl}/api/byok/status`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(preStatusRes.status, 200);
    const preStatus = (await preStatusRes.json()) as any;
    assert.ok(preStatus.unencryptedCommitmentCount >= 3);

    const bundle1 = await generateByokKeyBundle();
    const regRes = await fetch(`${baseUrl}/api/byok/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        algorithm: bundle1.algorithm,
        publicKeyPem: bundle1.publicKeyPem,
        wrappedDek: bundle1.wrappedDek,
      }),
    });
    assert.equal(regRes.status, 201);

    // Client fetches plaintext commitments & evidence, encrypts locally with key1, and calls /api/byok/backfill
    const listRes = await fetch(`${baseUrl}/api/commitments`, {
      headers: { Cookie: adminCookie },
    });
    const listJson = (await listRes.json()) as { commitments: Array<{ id: string; promise_statement: string }> };
    const sampleCommitment = listJson.commitments[0];
    const originalStatement = sampleCommitment.promise_statement;

    const commitmentsPayload: Array<{ id: string; encryptedPayload: string }> = [];
    const evidencePayload: Array<{ id: string; encryptedSummary: string }> = [];
    for (const c of listJson.commitments) {
      if (c.promise_statement !== '[BYOK_ENCRYPTED]') {
        commitmentsPayload.push({
          id: c.id,
          encryptedPayload: await encryptByokPayload(
            { promiseStatement: c.promise_statement },
            {
              keyFingerprint: bundle1.keyFingerprint,
              wrappedDek: bundle1.wrappedDek,
              privateKeyPem: bundle1.privateKeyPem,
            }
          ),
        });
      }
      const detailRes = await fetch(`${baseUrl}/api/commitments/${c.id}`, {
        headers: { Cookie: adminCookie },
      });
      const detailJson = (await detailRes.json()) as {
        evidence: Array<{ id: string; summary: string }>;
      };
      for (const ev of detailJson.evidence) {
        if (ev.summary !== '[BYOK_ENCRYPTED]') {
          evidencePayload.push({
            id: ev.id,
            encryptedSummary: await encryptByokPayload(
              { promiseStatement: ev.summary },
              {
                keyFingerprint: bundle1.keyFingerprint,
                wrappedDek: bundle1.wrappedDek,
                privateKeyPem: bundle1.privateKeyPem,
              }
            ),
          });
        }
      }
    }

    // Malformed BYOK backfill envelope must be rejected with 400
    const badEnvBackfill = await fetch(`${baseUrl}/api/byok/backfill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        commitments: [{ id: sampleCommitment.id, encryptedPayload: 'v1:byok:malformed' }],
      }),
    });
    assert.equal(badEnvBackfill.status, 400);

    const backfillRes = await fetch(`${baseUrl}/api/byok/backfill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ commitments: commitmentsPayload, evidence: evidencePayload }),
    });
    assert.equal(backfillRes.status, 200);
    const backfillJson = (await backfillRes.json()) as any;
    assert.ok(backfillJson.commitmentsUpdated >= 3);
    assert.equal(backfillJson.status.unencryptedCommitmentCount, 0);
    assert.equal(backfillJson.status.unencryptedEvidenceCount, 0);
    const tenantSigning = getOrCreateCompanySigningKey(db, 'comp-meridian');
    assert.equal(
      verifyCompanyProofChain(db, 'comp-meridian', {
        pinnedKeyFingerprint: tenantSigning.keyFingerprint,
      }).verified,
      true
    );

    // 2. High 9: Rotate to bundle2 and still decrypt pre-rotation ciphertext via keyHistory
    const bundle2 = await generateByokKeyBundle();
    const rotRes = await fetch(`${baseUrl}/api/byok/rotate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        algorithm: bundle2.algorithm,
        publicKeyPem: bundle2.publicKeyPem,
        wrappedDek: bundle2.wrappedDek,
      }),
    });
    assert.equal(rotRes.status, 200);
    const rotJson = (await rotRes.json()) as any;

    // Backfill with non-active (rotated) key fingerprint must be rejected with 400
    const staleKeyBackfill = await fetch(`${baseUrl}/api/byok/backfill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        commitments: [commitmentsPayload[0]],
      }),
    });
    assert.equal(staleKeyBackfill.status, 400);

    const afterRotDetail = (await (
      await fetch(`${baseUrl}/api/commitments/${sampleCommitment.id}`, {
        headers: { Cookie: adminCookie },
      })
    ).json()) as any;
    const preRotCiphertext = afterRotDetail.commitment.encrypted_payload as string;

    const decryptedAfterRot = await decryptByokPayload(preRotCiphertext, {
      wrappedDek: rotJson.status.activeKey.wrappedDek,
      privateKeyPem: bundle2.privateKeyPem,
      keyHistory: rotJson.status.keyHistory,
      privateKeysByFingerprint: {
        [bundle1.keyFingerprint]: bundle1.privateKeyPem,
        [bundle2.keyFingerprint]: bundle2.privateKeyPem,
      },
    });
    assert.equal(decryptedAfterRot.promiseStatement, originalStatement);
  } finally {
    close();
  }
});

test('Security regression: AI writes roll back atomically on proof failure and bind PolicySnapshot to tenant key', async () => {
  const { db, baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const overview = (await (
      await fetch(`${baseUrl}/api/agentes/overview`, { headers: { Cookie: adminCookie } })
    ).json()) as { agents: Array<{ id: string; allowed_mcp_tools: string }> };
    const financeAgent = overview.agents.find((a) =>
      a.allowed_mcp_tools.includes('const_create_purchase_order')
    )!;
    assert.ok(financeAgent);

    const mcpCallRes = await fetch(`${baseUrl}/api/mcp/verticals/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        agentId: financeAgent.id,
        toolName: 'const_create_purchase_order',
        args: { supplierName: 'Atomic Rollback Vendor', totalAmount: 7777 },
      }),
    });
    assert.equal(mcpCallRes.status, 200);
    const mcpCall = (await mcpCallRes.json()) as any;

    // Simulate proof ledger failure inside SQLite
    db.exec(`
      CREATE TEMP TRIGGER fail_proof_insert BEFORE INSERT ON proof_events
      BEGIN
        SELECT RAISE(ABORT, 'simulated proof ledger failure');
      END;
    `);

    const decideRes = await fetch(`${baseUrl}/api/agentes/approvals/${mcpCall.approvalId}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ decision: 'APPROVED' }),
    });
    assert.ok(decideRes.status >= 400);

    const poCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM inv_purchase_orders WHERE supplier_name = 'Atomic Rollback Vendor'")
        .get() as { c: number }
    ).c;
    assert.equal(poCount, 0, 'Purchase order write must roll back if proof event insertion fails');

    const chatFailRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        prompt: 'Add an expense for Atomic Chat Rollback, category Infrastructure, amount 888',
        confirmed: true,
      }),
    });
    assert.equal(chatFailRes.status, 200);
    const chatFailBody = (await chatFailRes.json()) as any;
    assert.equal(chatFailBody.receipt, undefined);
    assert.ok(Array.isArray(chatFailBody.toolCallsExecuted));
    assert.equal(
      chatFailBody.toolCallsExecuted.every((c: any) => c.result?.success === false),
      true
    );
    const expFailCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM fin_expenses WHERE description LIKE '%Atomic Chat Rollback%'")
        .get() as { c: number }
    ).c;
    assert.equal(expFailCount, 0, 'Deterministic chat write must roll back on proof failure');

    // Drop failure trigger and verify deterministic vertical chat write emits ai.tool_executed proof event
    db.exec('DROP TRIGGER fail_proof_insert;');
    const dprRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        prompt: 'Submit dpr for Sovereign Tower: Concrete curing completed, completed qty 15',
        confirmed: true,
      }),
    });
    assert.equal(dprRes.status, 200);
    const dprProofCount = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM proof_events WHERE company_id = 'comp-meridian' AND event_type = 'ai.tool_executed'"
        )
        .get() as { c: number }
    ).c;
    assert.ok(dprProofCount >= 1, 'Deterministic write must record ai.tool_executed proof event');
    const adminRow = db
      .prepare("SELECT * FROM users WHERE email = 'demo@example.com'")
      .get() as Record<string, string>;
    const adminUser: UserProfile = {
      id: adminRow.id,
      companyId: adminRow.company_id,
      fullName: adminRow.full_name,
      email: adminRow.email,
      role: 'admin',
      allowedModules: JSON.parse(adminRow.allowed_modules),
      createdAt: adminRow.created_at,
    };
    const plan = parseIntent('Create deal KeyBinding Audit for $51000', { userId: adminUser.id });
    const execResult = await executePlan(db, adminUser.companyId, adminUser, plan);
    assert.equal(execResult.success, true);
    assert.equal(verifyPolicySnapshot(execResult.receipt.policySnapshot!, { db }), true);

    // Pre-execution PolicySnapshot timestamp must precede/equal first step timestamp & bind into every step proof
    assert.ok(execResult.receipt.stepProofs[0].timestamp);
    assert.ok(
      Date.parse(execResult.receipt.policySnapshot!.issuedAt) <=
        Date.parse(execResult.receipt.stepProofs[0].timestamp!)
    );
    assert.equal(
      execResult.receipt.stepProofs[0].policySnapshotHash,
      execResult.receipt.policySnapshot!.snapshotHash
    );
    const stepEvtRow = db
      .prepare(
        "SELECT canonical_payload FROM proof_events WHERE company_id = ? AND event_type = 'ai.step_mutated' AND subject_id = ?"
      )
      .get(adminUser.companyId, plan.id) as { canonical_payload: string } | undefined;
    assert.ok(stepEvtRow);
    const stepEvtPayload = JSON.parse(stepEvtRow.canonical_payload) as Record<string, unknown>;
    assert.equal(
      stepEvtPayload.policy_snapshot_hash,
      execResult.receipt.policySnapshot!.snapshotHash
    );

    // Replacing receipt.policySnapshot with another validly signed snapshot breaks receipt verification
    const altSnapshot = createSignedPolicySnapshot(db, {
      companyId: adminUser.companyId,
      user: adminUser,
      allowedTools: ['crm.deals.create'],
      maxSteps: 1,
      requiresHumanApproval: true,
    });
    const swappedValidReceipt = structuredClone(execResult.receipt);
    swappedValidReceipt.policySnapshot = altSnapshot;
    assert.equal(verifyProofReceipt(swappedValidReceipt, swappedValidReceipt.planHash!), false);

    // Swapping signingPublicKeyPem to an attacker key breaks verifyProofReceipt & verifyPolicySnapshot(db)
    const rogueKeys = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const swappedReceipt = structuredClone(execResult.receipt);
    swappedReceipt.signingPublicKeyPem = rogueKeys.publicKey;
    assert.equal(verifyProofReceipt(swappedReceipt, swappedReceipt.planHash!), false);

    const rogueSnapshot = structuredClone(execResult.receipt.policySnapshot!);
    rogueSnapshot.publicKeyPem = rogueKeys.publicKey;
    rogueSnapshot.keyFingerprint = crypto
      .createHash('sha256')
      .update(rogueKeys.publicKey.trim())
      .digest('hex');
    rogueSnapshot.signature = crypto
      .sign(null, Buffer.from(rogueSnapshot.snapshotHash, 'utf8'), rogueKeys.privateKey)
      .toString('base64');
    assert.equal(verifyPolicySnapshot(rogueSnapshot, { db }), false);
  } finally {
    close();
  }
});

test('Security regression: migration FK safety on error, RFC 8785 canonical JSON, bundle size caps, and verifier rate limiting', async () => {
  // 1. Critical 5: Broken agentes_agents migration surfaces error and restores PRAGMA foreign_keys = ON
  const brokenDb = new DatabaseSync(':memory:');
  try {
    brokenDb.exec('PRAGMA foreign_keys = ON;');
    brokenDb.exec(`
      CREATE TABLE companies (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        industry TEXT NOT NULL DEFAULT 'Enterprise Operations',
        created_at TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE agentes_agents (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        name TEXT NOT NULL,
        agent_role TEXT NOT NULL,
        owner_user_id TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
        created_at TEXT NOT NULL
      );
    `);
    assert.throws(() => initializeSchema(brokenDb));
    const fkPragma = brokenDb.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
    assert.equal(fkPragma.foreign_keys, 1);
  } finally {
    brokenDb.close();
  }

  // 2. M4: RFC 8785 (JCS) UTF-16 code-unit key ordering vector
  const rfcSample = {
    '\ue000': 'private-use',
    '\ud83d\ude00': 'surrogate-pair',
    '\u20ac': 'euro',
    '\u0080': 'ctrl',
    a: 1,
    B: 2,
    '10': 3,
    '1': 4,
    '\r': 5,
  };
  assert.equal(
    canonicalJson(rfcSample),
    '{"\\r":5,"1":4,"10":3,"B":2,"a":1,"\u0080":"ctrl","€":"euro","😀":"surrogate-pair","":"private-use"}'
  );

  // 3. High 13: Structural bundle caps & POST /api/proof/verify-bundle rate limiting
  const { baseUrl, close } = await setup();
  try {
    const adminCookie = await login(baseUrl, 'demo@example.com');
    const bundleRes = await fetch(`${baseUrl}/api/commitments/cmt-1/bundle`, {
      headers: { Cookie: adminCookie },
    });
    const baseBundle = (await bundleRes.json()) as ProofBundle;
    const oversized = structuredClone(baseBundle);
    oversized.events = Array.from({ length: 5001 }, () => baseBundle.events[0]);
    const capRes = verifyProofBundle(oversized, {
      pinnedKeyFingerprint: baseBundle.signingKey.keyFingerprint,
    });
    assert.equal(capRes.verified, false);
    assert.equal(capRes.errors[0].code, 'bundle_limits_exceeded');

    let hit429 = false;
    for (let i = 0; i < 35; i++) {
      const rlRes = await fetch(`${baseUrl}/api/proof/verify-bundle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bundle: baseBundle,
          pinnedKeyFingerprint: baseBundle.signingKey.keyFingerprint,
        }),
      });
      if (rlRes.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true, 'POST /api/proof/verify-bundle must enforce IP rate limiting (429)');
  } finally {
    close();
  }
});
