import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { verifyProofBundleInBrowser } from '../src/utils/proofVerifier';
import type { ProofBundle } from '../src/types/evidence';

function loadSample(): ProofBundle {
  return JSON.parse(fs.readFileSync('public/demo-proof-bundle.json', 'utf8')) as ProofBundle;
}

test('published demo proof bundle verifies against its published key', async () => {
  const bundle = loadSample();
  const result = await verifyProofBundleInBrowser(bundle, {
    pinnedKeyFingerprint: bundle.signingKey.keyFingerprint,
  });
  assert.equal(result.verified, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.summary.commitmentsChecked, 1);
  assert.equal(result.summary.evidenceChecked, 1);
  assert.equal(result.summary.checkpointsChecked, 1);
});

test('published demo proof bundle fails without or with a wrong pin', async () => {
  const bundle = loadSample();
  const missing = await verifyProofBundleInBrowser(bundle);
  assert.equal(missing.verified, false);
  assert.ok(missing.errors.some((e) => e.code === 'missing_pinned_key'));

  const wrong = await verifyProofBundleInBrowser(bundle, {
    pinnedKeyFingerprint: '0'.repeat(64),
  });
  assert.equal(wrong.verified, false);
  assert.ok(wrong.errors.some((e) => e.code === 'untrusted_signing_key'));
});

test('published demo proof bundle detects commitment tampering', async () => {
  const bundle = loadSample();
  bundle.commitments[0].title = 'Tampered title';
  const result = await verifyProofBundleInBrowser(bundle, {
    pinnedKeyFingerprint: bundle.signingKey.keyFingerprint,
  });
  assert.equal(result.verified, false);
  assert.ok(result.errors.some((e) => e.code === 'commitment_state_mismatch'));
});
