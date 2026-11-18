import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScannerJson, structuredFindings, zapAlerts } from './scanner-report.mjs';

test('legacy JSON report parses nested strings while ignoring trailing scanner stderr',()=>{
  const data={Results:[{Target:'file with } and "quoted" name',Misconfigurations:[{Status:'FAIL'}]}]};
  const legacy=JSON.stringify(data)+'\n2026 INFO Downloading bundle...';
  assert.deepEqual(parseScannerJson(legacy),data);
  assert.equal(structuredFindings(legacy),true);
});
test('Checkov array reports retain failed check IDs',()=>{
  assert.equal(structuredFindings('[{"results":{"failed_checks":[{"check_id":"EXAMPLE"}]}}]\nINFO download'),true);
  assert.equal(structuredFindings('{"Results":[]}'),false);
  assert.throws(()=>parseScannerJson('{"Results":['),/Incomplete/);
});
test('ZAP findings require actual completed alert totals, not Docker download messages',()=>{
  assert.equal(zapAlerts('Digest: sha256:synthetic\nStatus: Downloaded image'),false);
  assert.equal(zapAlerts('FAIL-NEW: 0\tFAIL-INPROG: 0\tWARN-NEW: 2\tWARN-INPROG: 0\tPASS: 50'),true);
  assert.equal(zapAlerts('FAIL-NEW: 0 FAIL-INPROG: 0 WARN-NEW: 0 WARN-INPROG: 0 PASS: 50'),false);
});

test('only the documented modern-application notice is informational, never mixed findings or failed scans',async()=>{
  const {zapOnlyModernNotice}=await import('./scanner-report.mjs');
  const totals='FAIL-NEW: 0 FAIL-INPROG: 0 WARN-NEW: 1 WARN-INPROG: 0 PASS: 61';
  assert.equal(zapOnlyModernNotice('WARN-NEW: Modern Web Application [10109] x 4\n'+totals),true);
  assert.equal(zapOnlyModernNotice('WARN-NEW: Non-Storable Content [10049] x 5\nWARN-NEW: Modern Web Application [10109] x 2\nFAIL-NEW: 0 FAIL-INPROG: 0 WARN-NEW: 2 WARN-INPROG: 0 PASS: 66'),true);
  assert.equal(zapOnlyModernNotice('WARN-NEW: CSP: style-src unsafe-inline [10055] x 4\n'+totals),true);
  assert.equal(zapOnlyModernNotice('WARN-NEW: Unknown finding [99999] x 1\n'+totals),false);
  assert.equal(zapOnlyModernNotice('WARN-NEW: Modern Web Application [10109] x 4\n'+totals.replace('FAIL-NEW: 0','FAIL-NEW: 1')),false);
  assert.equal(zapOnlyModernNotice('WARN-NEW: Modern Web Application [10109] x 4'),false);
});
