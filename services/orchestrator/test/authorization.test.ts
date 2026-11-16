import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeIntent, closeInputFor, workflowIdFor, assertWorkflowOwner } from '../src/authorization.ts';
import type { Principal } from '../../../packages/contracts/src/index.ts';

const principal:Principal={tenantId:'tenant-a',subject:'user-a',role:'manager',entitlements:['sales','inventory','billing'],expiresAt:Math.floor(Date.now()/1000)+300};
const intent={version:1,requestId:'request-a',department:'sales',action:'close_deal',text:'close deal',slots:{dealId:'deal-a',productId:'product-a',quantity:3}};

test('workflow input derives actor and tenant exclusively from verified identity',()=>{
  const parsed=authorizeIntent(intent,principal);const input=closeInputFor(parsed,principal);
  assert.equal(input.tenantId,'tenant-a');assert.equal(input.actorId,'user-a');assert.equal(input.quantity,3);
  assert.throws(()=>authorizeIntent({...intent,tenantId:'tenant-b'},principal));
  assert.throws(()=>authorizeIntent({...intent,slots:{...intent.slots,tenantId:'tenant-b'}},principal));
});

test('deal close requires all three department entitlements and manager role',()=>{
  assert.throws(()=>authorizeIntent(intent,{...principal,role:'staff'}));
  assert.throws(()=>authorizeIntent(intent,{...principal,entitlements:['sales','inventory']}));
  assert.throws(()=>authorizeIntent(intent,{...principal,expiresAt:1}));
});

test('unredacted arbitrary text and financial slots never cross the API boundary',()=>{
  assert.throws(()=>authorizeIntent({...intent,text:'close deal for Jane at jane@example.com'},principal));
  assert.throws(()=>authorizeIntent({...intent,slots:{...intent.slots,amount:5000}},principal));
  assert.throws(()=>closeInputFor(authorizeIntent({...intent,slots:{...intent.slots,quantity:0}},principal),principal));
});

test('workflow identity is stable for retries and separated by tenant and actor',()=>{
  const id=workflowIdFor(principal,'request-a');assert.equal(id,workflowIdFor(principal,'request-a'));
  assert.notEqual(id,workflowIdFor({...principal,tenantId:'tenant-b'},'request-a'));
  assert.notEqual(id,workflowIdFor({...principal,subject:'user-b'},'request-a'));
});

test('workflow status requires ownership and current department access',()=>{
  assertWorkflowOwner({tenantId:'tenant-a',actorId:'user-a'},principal);
  assert.throws(()=>assertWorkflowOwner({tenantId:'tenant-b',actorId:'user-a'},principal));
  assert.throws(()=>assertWorkflowOwner({tenantId:'tenant-a',actorId:'user-b'},principal));
  assert.throws(()=>assertWorkflowOwner({tenantId:'tenant-a',actorId:'user-a'},{...principal,entitlements:['sales']}));
});
