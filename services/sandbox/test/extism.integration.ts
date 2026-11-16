import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {runPlugin} from '../src/runner.js';
test('actual Extism worker executes the compiled byte transformation with no guest host capabilities',async()=>{
  // Run after npm run build: the Worker entry is compiled JavaScript, not a loader-dependent TS file.
  const {runPlugin:runBuilt}=await import('../dist/services/sandbox/src/runner.js');
  const binary=fs.readFileSync(new URL('../plugins/uppercase.wasm',import.meta.url));
  assert.equal(await runBuilt(binary,'Acme invoice abc 123'),'ACME INVOICE ABC 123');
});
