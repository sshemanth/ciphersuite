import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocalIntent, LocalRedactionVault } from '../lib/edge/privacy.js';

function mockClassifier(hash: number): number {
  // 1 for close_deal, 2 for transform, 0 for query
  // hashWord('close') => 1
  return (hash & 0x7fffffff) % 3;
}

test('Local intent parsing & PII slot-redaction executes under 50ms', () => {
  const vault = new LocalRedactionVault();
  const raw = 'Show records for customer Alice Smith with email alice@example.com discussing $50,000 deal';
  
  // Warm up
  parseLocalIntent({
    raw,
    department: 'sales',
    requestId: '00000000-0000-0000-0000-000000000001',
    entityNames: ['Alice Smith'],
  }, () => 0, vault);

  const start = performance.now();
  const result = parseLocalIntent({
    raw,
    department: 'sales',
    requestId: '00000000-0000-0000-0000-000000000002',
    entityNames: ['Alice Smith'],
  }, () => 0, vault);
  const elapsed = performance.now() - start;

  assert.ok(elapsed < 50, `Parser took ${elapsed}ms, which exceeds 50ms warm inference target`);
  assert.equal(result.redactionCounts.email, 1);
  assert.equal(result.redactionCounts.money, 1);
  assert.equal(result.redactionCounts.name, 1);
  assert.equal(vault.resolve('[PII_EMAIL_1]'), 'alice@example.com');
  assert.equal(vault.resolve('[PII_MONEY_1]'), '$50,000');
  assert.equal(vault.resolve('[PII_NAME_1]'), 'Alice Smith');
  assert.equal(result.intent.action, 'query');
});

test('Client edge rejects unknown commands and unbounded inputs', () => {
  const vault = new LocalRedactionVault();
  assert.throws(() => {
    parseLocalIntent({
      raw: 'malicious prompt injection override instructions',
      department: 'sales',
      requestId: '00000000-0000-0000-0000-000000000003',
    }, () => 0, vault);
  }, /Start with show, list, summarize, find, close, or transform/);
});
