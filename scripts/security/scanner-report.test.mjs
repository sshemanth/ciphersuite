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
