import assert from 'node:assert/strict';
import { openDatabase } from '../server/db';
import { seedDemoData } from '../server/seed';
import { ensureDialogueSchema } from '../server/execution/dialogueSchema';
import { writeBusinessConfiguration } from '../server/execution/businessConfiguration';
import { extractGroundedSlots } from '../server/execution/modelRouter';
import type { UserProfile } from '../src/types/bizsuite';

// Explicit diagnostic: sends only synthetic data, never opens the workspace database.
process.loadEnvFile();
assert.equal(process.env.AI_ALLOW_MODEL_ROUTING, 'true', 'Enable model routing in .env.');
assert.ok(process.env.AI_OMNIROUTE_KEY, 'Configure the provider key in .env.');
const extended = process.argv.includes('--extended-timeout');
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const started = Date.now();
  try {
    const response = await originalFetch(url, {
      ...options,
      ...(extended ? { signal: AbortSignal.timeout(30_000) } : {}),
    });
    const copy = response.clone();
    const raw = await copy.text();
    console.log(JSON.stringify({ httpStatus: response.status, elapsedMs: Date.now() - started,
      diagnosticTimeoutMs: extended ? 30_000 : Number(process.env.AI_MODEL_TIMEOUT_MS || 5000) }));
    try {
      const packet = JSON.parse(raw);
      console.log(JSON.stringify({ finishReason: packet.choices?.[0]?.finish_reason,
        // Only the synthetic extraction response; never print headers, credentials or reasoning.
        content: String(packet.choices?.[0]?.message?.content ?? '').slice(0, 2000),
        usage: packet.usage }));
    } catch { console.log('Provider returned a non-JSON response.'); }
    return response;
  } catch (error) {
    console.log(JSON.stringify({ transportError: error instanceof Error ? error.name : 'UnknownError',
      elapsedMs: Date.now() - started }));
    throw error;
  }
};
const db = openDatabase(':memory:');
try {
  seedDemoData(db);
  ensureDialogueSchema(db);
  const row = db.prepare('SELECT allowed_modules FROM users WHERE id=? AND company_id=?')
    .get('usr-demo-admin', 'comp-meridian') as { allowed_modules: string };
  const user: UserProfile = { id: 'usr-demo-admin', companyId: 'comp-meridian',
    fullName: 'Demo Administrator', email: 'demo@example.com', role: 'admin',
    allowedModules: JSON.parse(row.allowed_modules), createdAt: '' };
  writeBusinessConfiguration(db, user, { businessType: 'saas', currency: 'USD',
    unlockedDepartments: ['crm'], catalogs: [{ name: 'SaaS Tier' }] });
  const slots = await extractGroundedSlots(db, user, {
    prompt: 'Add Enterprise API at $499/mo to SaaS Tier', activeDepartment: 'crm',
    idempotencyKey: 'deploy-extractor-check-001',
  });
  console.log('Extracted slots:', JSON.stringify(slots));
  assert.equal(slots.plan_name, 'Enterprise API');
  assert.equal(slots.price, 499);
  assert.equal(slots.billing_cycle, 'monthly');
  console.log(extended ? 'PASS with diagnostic 30-second timeout; production timeout unchanged.' : 'Grounded extraction: PASS');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Extraction failed.');
  process.exitCode = 1;
} finally {
  globalThis.fetch = originalFetch;
  db.close();
}
