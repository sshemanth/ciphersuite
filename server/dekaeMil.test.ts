import test from 'node:test';
import assert from 'node:assert/strict';
import { levenshteinDistance, defaultColumnBKTree } from './dekaeMil/bkTree';
import { applyDatalogInference } from './dekaeMil/datalogEngine';
import { verifyTabularInvariants } from './dekaeMil/invariantSolver';
import { buildMerkleTree, canonicalizeJson, hashBytes } from './dekaeMil/merkleLedger';
import { parseDirective, executeCommandDirective } from './dekaeMil/commandEngine';
import { mintCapabilityToken, verifyCapabilityToken, runInWasmSandbox } from './dekaeMil/wasmSandbox';
import { parseDocumentCFG } from './dekaeMil/formalGrammarParser';
import { evaluateDatalogFixpoint } from './dekaeMil/souffleDatalog';
import { proveDocumentInvariants } from './dekaeMil/smtTheoremProver';
import { generatePlonky3ZKProof } from './dekaeMil/zkProver';
import { globalMerkleDAG, generateInclusionProof } from './dekaeMil/merkleDagLedger';
import { openDatabase } from './db';
import { seedDemoData } from './seed';

test('1. BK-Tree: Exact Metric Space & Levenshtein Distance', () => {
  assert.equal(levenshteinDistance('invoice', 'invoice'), 0);
  assert.equal(levenshteinDistance('invoce', 'invoice'), 1);
  assert.equal(levenshteinDistance('invoiceno', 'invoice_number'), 6);

  // Exact resolution from messy headers
  const match1 = defaultColumnBKTree.search('inv_num');
  assert.ok(match1);
  assert.equal(match1.canonical, 'invoice_number');

  const match2 = defaultColumnBKTree.search('unt_prc');
  assert.ok(match2);
  assert.equal(match2.canonical, 'unit_price');

  const match3 = defaultColumnBKTree.search('deliverable');
  assert.ok(match3);
  assert.equal(match3.canonical, 'description');
});

test('2. Datalog: First-Order Tabular Imputation', () => {
  // Test imputation: missing quantity with known UnitPrice and LineTotal
  const raw1 = { unit_price: 50, line_total: 200 };
  const res1 = applyDatalogInference(raw1, 0);
  assert.equal(res1.data.quantity, 4);
  assert.equal(res1.diagnostics.find((d) => d.field === 'quantity')?.status, 'IMPUTED');

  // Test imputation: missing tax amount with LineTotal and TaxRate
  const raw2 = { quantity: 2, unit_price: 100, line_total: 200, tax_rate_pct: 10 };
  const res2 = applyDatalogInference(raw2, 1);
  assert.equal(res2.data.tax_amount, 20);
});

test('3. Formal Invariant Solver: Z3-Style Mathematical Constraints', () => {
  // Valid row
  const validRec = applyDatalogInference({ quantity: 2, unit_price: 100, line_total: 200, tax_rate_pct: 10, tax_amount: 20 }, 0);
  const resultPass = verifyTabularInvariants([validRec]);
  assert.equal(resultPass.allPassed, true);
  assert.equal(resultPass.violationsCount, 0);
  assert.equal(resultPass.documentSummary.subtotal, 200);
  assert.equal(resultPass.documentSummary.totalTax, 20);
  assert.equal(resultPass.documentSummary.grandTotal, 220);

  // Broken invariant row: LineTotal doesn't match Quantity * UnitPrice
  const brokenRec = applyDatalogInference({ quantity: 2, unit_price: 100, line_total: 999, tax_rate_pct: 10, tax_amount: 20 }, 1);
  const resultFail = verifyTabularInvariants([brokenRec]);
  assert.equal(resultFail.allPassed, false);
  assert.ok(resultFail.violationsCount > 0);
});

test('4. Cryptographic Merkle-DAG Ledger: Content-Addressed Proofs', () => {
  const items = [
    { id: 1, name: 'Deliverable A', amount: 100 },
    { id: 2, name: 'Deliverable B', amount: 200 },
  ];

  const receipt = buildMerkleTree(items);
  assert.ok(receipt.merkleRoot);
  assert.equal(receipt.leafCount, 2);
  assert.equal(receipt.leaves.length, 2);

  // Canonicalization deterministic check
  assert.equal(
    canonicalizeJson({ b: 2, a: 1 }),
    canonicalizeJson({ a: 1, b: 2 })
  );
});

test('5. Deterministic Command Engine: Zero Conversational Latency', () => {
  const db = openDatabase(':memory:');
  seedDemoData(db);

  const res1 = executeCommandDirective(db, 'comp-meridian', 'usr-admin', 'download invoice');
  assert.equal(res1.success, true);
  assert.equal(res1.actionType, 'DOWNLOAD');
  assert.ok(res1.actionPayload?.portalUrl);

  const res2 = executeCommandDirective(db, 'comp-meridian', 'usr-admin', 'verify seals');
  assert.equal(res2.success, true);
  assert.equal(res2.actionType, 'VERIFY');

  const res3 = executeCommandDirective(db, 'comp-meridian', 'usr-admin', 'open crm');
  assert.equal(res3.success, true);
  assert.equal(res3.actionType, 'NAVIGATE');

  db.close();
});

test('6. seL4 Capability Tokens & Memory-Bounded Wasm Sandbox', () => {
  const token = mintCapabilityToken('comp-meridian', ['READ', 'PROVE'], 1024 * 1024, 50_000);
  assert.equal(verifyCapabilityToken(token), true);

  // Successful sandboxed run
  const res = runInWasmSandbox(token, 'PROVE', () => 42 * 2);
  assert.equal(res.success, true);
  assert.equal(res.output, 84);
  assert.ok(res.cyclesConsumed > 0);

  // Capability boundary check: token lacks 'WRITE' right
  assert.throws(() => {
    runInWasmSandbox(token, 'WRITE', () => 'fail');
  }, /Capability Fault/);
});

test('7. Formal Grammar CFG Parser & AST Coordinates', () => {
  const sampleDoc = `invoice_number,client_name,quantity,unit_price
INV-001,Acme Corp,2,150.00
INV-002,Global Tech,5,200.00`;

  const parseResult = parseDocumentCFG(sampleDoc);
  assert.equal(parseResult.ast.type, 'DOCUMENT_ROOT');
  assert.equal(parseResult.ast.children.length, 3); // 1 header + 2 data rows
  assert.equal(parseResult.extractedRows.length, 2);
  assert.equal(parseResult.extractedRows[0].client_name, 'Acme Corp');
  assert.equal(parseResult.extractedRows[1].quantity, 5);
  assert.equal(parseResult.syntaxErrors.length, 0);
});

test('8. Soufflé-Style Datalog Fixed-Point Engine', () => {
  const rawData = [
    { quantity: 3, unit_price: 100, line_total: 300, tax_rate_pct: 10 },
    { quantity: '', unit_price: 50, line_total: 100, tax_rate_pct: 10 },
  ];

  const fixpoint = evaluateDatalogFixpoint(rawData);
  assert.equal(fixpoint.stratumCount, 3);
  assert.ok(fixpoint.iterationsToFixpoint >= 2);
  assert.equal(fixpoint.cleanedRows[1].quantity, 2); // Inferred by Datalog
  assert.equal(fixpoint.cleanedRows[1].tax_amount, 10);
});

test('9. SMT Theorem Prover (Lean 4 & Z3 SMT-LIB2 Generation)', () => {
  const rows = [
    { quantity: 2, unit_price: 500, line_total: 1000, tax_amount: 100 },
  ];
  const grandTotal = 1100;

  const witness = proveDocumentInvariants(rows, grandTotal);
  assert.equal(witness.satisfiable, true);
  assert.equal(witness.verificationStatus, 'INVARIANT_HOLD');
  assert.ok(witness.smtLib2Script.includes('(set-logic QF_LRA)'));
  assert.ok(witness.lean4Theorem.includes('theorem dekae_mil_financial_invariance'));
  assert.equal(witness.invariantsProved.length, 4);
});

test('10. Plonky3 / Halo2 Zero-Knowledge Proof Layer', () => {
  const rows = [
    { quantity: 4, unit_price: 250, line_total: 1000, tax_amount: 100 },
  ];
  const grandTotal = 1100;

  const zk = generatePlonky3ZKProof(rows, grandTotal);
  assert.equal(zk.proofType, 'PLONKY3_RECURSIVE_STARK');
  assert.equal(zk.verified, true);
  assert.ok(zk.publicInputs.datasetCommitment.startsWith('0x'));
  assert.ok(zk.proofCommitments.quotientCommitment.startsWith('0x'));
  assert.ok(zk.verificationKey.startsWith('0x'));
});

test('11. Content-Addressed Merkle-DAG & Inclusion Proofs', () => {
  const leafHashes = ['hash_a', 'hash_b', 'hash_c', 'hash_d'];
  const proof = generateInclusionProof(leafHashes, 2);

  assert.equal(proof.leafIndex, 2);
  assert.equal(proof.leafHash, 'hash_c');
  assert.ok(proof.merkleRoot);
  assert.ok(proof.auditPath.length > 0);
  assert.equal(proof.verified, true);

  const dagNode = globalMerkleDAG.addNode({ title: 'Audit Test' });
  assert.ok(dagNode.cid.startsWith('bafy_'));
});
