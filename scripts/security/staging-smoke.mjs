// Executed inside a disposable, network-isolated container containing synthetic data only.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const base = 'http://127.0.0.1:3000';
const password = crypto.randomBytes(24).toString('hex');
const suffix = crypto.randomBytes(6).toString('hex');
let checks = 0;
async function call(route, cookie='', method='GET', body) {
  return fetch(base+route, {method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
}
const cookieOf = (response) => response.headers.get('set-cookie')?.split(';')[0];
const policy=await call('/healthz');
assert.ok(policy.headers.get('content-security-policy')?.includes("default-src 'self'"),'Synthetic staging must enforce the strict candidate');
assert.equal(policy.headers.get('content-security-policy-report-only'),null);
checks++;
const tenants=[];
for(const label of ['a','b']) {
  const email=`${label}-${suffix}@example.invalid`;
  const response=await call('/api/auth/signup','','POST',{companyName:`Synthetic ${label}`,fullName:'Synthetic admin',email,password});
  assert.equal(response.status,201);tenants.push({cookie:cookieOf(response),email});checks++;
}
const [a,b]=tenants;
assert.equal((await call('/api/modules/crm/deals')).status,401);checks++;
const created=await call('/api/modules/crm/deals',a.cookie,'POST',{title:'Synthetic verification deal',account_name:'Synthetic account',owner_name:'Synthetic owner',value:100,stage:'Lead',close_date:'2026-12-15'});
assert.equal(created.status,201);
const rows=(await (await call('/api/modules/crm/deals',a.cookie)).json()).rows;
assert.equal(rows.length,1);const id=rows[0].id;checks++;
assert.equal((await (await call('/api/modules/crm/deals',b.cookie)).json()).rows.length,0);
assert.equal((await call(`/api/modules/crm/deals/${id}`,b.cookie,'PUT',{title:'Forbidden'})).status,404);
assert.equal((await call(`/api/modules/crm/deals/${id}`,b.cookie,'DELETE')).status,404);checks++;
for(const role of ['manager','staff']) {
  const email=`${role}-${suffix}@example.invalid`;
  assert.equal((await call('/api/team',a.cookie,'POST',{fullName:`Synthetic ${role}`,email,password,role,allowedModules:['crm']})).status,201);
  const login=await call('/api/auth/login','','POST',{email,password});assert.equal(login.status,200);
  const cookie=cookieOf(login);
  assert.equal((await call('/api/team',cookie)).status,403);
  assert.equal((await call('/api/modules/finance/invoices',cookie)).status,403);
  assert.equal((await call('/api/modules/finance/invoices/export',cookie)).status,403);
  if(role==='staff')assert.equal((await call(`/api/modules/crm/deals/${id}`,cookie,'DELETE')).status,403);
  checks++;
}
assert.equal((await call('/api/modules/crm/deals/export',a.cookie)).status,200);
assert.equal((await call('/api/analytics',a.cookie)).status,200);
const assistant=await call('/api/assistant/ask',a.cookie,'POST',{question:'Company summary'});
assert.equal(assistant.status,200);assert.equal((await assistant.json()).source,'deterministic');checks++;
assert.equal((await (await call('/api/search?q=Synthetic',b.cookie)).json()).results.length,0);checks++;
assert.equal((await call('/api/contact','','POST',{name:'Synthetic',email:'test@example.invalid' })).status,201);checks++;
assert.equal((await (await call('/api/payments/hyperswitch/config')).json()).enabled,false);
for(const endpoint of ['create-intent','confirm','webhook'])assert.equal((await call(`/api/payments/hyperswitch/${endpoint}`,'','POST',{name:'Synthetic',email:'test@example.invalid',inquiryId:'synthetic',paymentId:'synthetic'})).status,503);checks++;
assert.equal((await call('/api/assistant/ask',a.cookie,'POST',{question:123})).status,400);
assert.equal((await call('/healthz')).status,200);checks++;
assert.equal((await call('/api/auth/logout',a.cookie,'POST',{})).status,200);
assert.equal((await (await call('/api/auth/me',a.cookie)).json()).authenticated,false);checks++;
console.log(JSON.stringify({status:'passed',scenarioGroups:checks,scope:'Real HTTP inside disposable container, synthetic data only; selected routes/roles, not full endpoint matrix or browser/TLS.'}));
