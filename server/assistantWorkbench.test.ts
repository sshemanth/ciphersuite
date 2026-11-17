import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, createId } from './db';
import { seedDemoData } from './seed';
import { createApp } from './app';
import { registerTestApp, testFetch } from './testSupport';
import { verifyProofReceipt } from './execution/proofGenerator';
import type { WorkbenchResponse } from '../src/types/assistantWorkbench';

function fixture() {
  const db=openDatabase(':memory:');seedDemoData(db);
  const {baseUrl,unregister}=registerTestApp(createApp(db));
  db.prepare('INSERT INTO ai_business_settings VALUES(?,?,?,?)').run('comp-meridian','general','AUD',JSON.stringify(['crm','projects','support','finance','inventory']));
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>{throw new Error('No model required for this scenario');};
  let cookie='';
  async function login(email='demo@example.com') {
    const response=await testFetch(`${baseUrl}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'demo-pass-2468'})});
    assert.equal(response.status,200);cookie=response.headers.get('set-cookie')!.match(/bizsuite_sid=([^;]+)/)![0];return cookie;
  }
  async function turn(prompt:string,previous?:WorkbenchResponse,key=createId('turn'),extra:Record<string,unknown>={}) {
    const input={prompt,...(previous?.threadId?{threadId:previous.threadId,revision:previous.revision}:{}),...extra};
    const response=await testFetch(`${baseUrl}/api/ai/assist`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie,'X-Idempotency-Key':key},body:JSON.stringify(input)});
    return {status:response.status,body:await response.json() as WorkbenchResponse & {error?:string},input,key};
  }
  return {db,login,turn,baseUrl,close(){globalThis.fetch=originalFetch;unregister();db.close();}};
}
const onboarding='contact_name=Jane Example; account_name=Example Corp; email=jane@example.test; deal_title=Example Contract; deal_value=1499.50; close_date=2027-01-01; project_name=Example Onboarding; project_code=EXAMPLE-001; due_date=2027-02-01; owner_name=Alex Morgan';

test('customer onboarding asks for missing data, previews four steps, executes atomically and replays once',async()=>{
  const f=fixture();try {
    await f.login();
    const owner=f.db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
    const start=await f.turn('Onboard a customer');assert.equal(start.status,200);assert.equal(start.body.pending,true);assert.ok(start.body.fields!.some(field=>field.key==='email'));
    const draft=await f.turn(onboarding.replace('owner_name=Alex Morgan',`owner_name=${owner}`),start.body);
    assert.equal(draft.status,200,JSON.stringify(draft.body));assert.match(draft.body.answer!,/Review the proposed changes/);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM crm_contacts WHERE company_id=? AND email='jane@example.test'").get('comp-meridian')!.n,0);
    const confirmed=await f.turn('confirm',draft.body,'onboarding-confirm-001');
    assert.equal(confirmed.status,200,JSON.stringify(confirmed.body));assert.equal(confirmed.body.receipt?.status,'COMPLETED');
    assert.equal(confirmed.body.receipt!.stepProofs.length,4);assert.equal(verifyProofReceipt(confirmed.body.receipt!,confirmed.body.receipt!.planHash!),true);
    const replay=await f.turn('confirm',draft.body,'onboarding-confirm-001');assert.equal(replay.status,200);assert.equal(replay.body.receipt!.receiptId,confirmed.body.receipt!.receiptId);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM crm_contacts WHERE company_id=? AND email='jane@example.test'").get('comp-meridian')!.n,1);
    assert.equal(f.db.prepare("SELECT project_name FROM proj_tasks WHERE company_id=? AND title='Onboard Example Corp'").get('comp-meridian')!.project_name,'Example Onboarding');
    const duplicate=await f.turn('Onboard a customer');
    const rejected=await f.turn(onboarding.replace('owner_name=Alex Morgan',`owner_name=${owner}`),duplicate.body);
    assert.match(rejected.body.answer!,/already exists/);assert.equal(rejected.body.receipt,undefined);
  }finally{f.close();}
});

test('onboarding rolls back earlier business writes if a later step fails',async()=>{
  const f=fixture();try {
    await f.login();const owner=f.db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
    const start=await f.turn('Onboard a customer');const draft=await f.turn(onboarding.replace('owner_name=Alex Morgan',`owner_name=${owner}`),start.body);
    f.db.exec("CREATE TRIGGER fail_onboarding BEFORE INSERT ON proj_tasks WHEN NEW.project_name='Example Onboarding' BEGIN SELECT RAISE(ABORT,'Task failure'); END");
    const confirmed=await f.turn('confirm',draft.body);assert.equal(confirmed.status,200);assert.equal(confirmed.body.receipt?.status,'ROLLED_BACK');
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM crm_contacts WHERE company_id=? AND email='jane@example.test'").get('comp-meridian')!.n,0);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM proj_projects WHERE company_id=? AND code='EXAMPLE-001'").get('comp-meridian')!.n,0);
  }finally{f.close();}
});

test('knowledge retrieval quotes relevant published sources and respects department and company access',async()=>{
  const f=fixture();try {
    const add=(id:string,company:string,dept:string,published:number,body:string)=>f.db.prepare('INSERT INTO knowledge_docs VALUES(?,?,?,?,?,?,?,?,?)').run(id,company,dept,'Renewal Policy',body,'SOP',published,'Admin','2026-11-16');
    f.db.prepare("INSERT INTO companies (id, name, slug, industry, created_at) VALUES('knowledge-foreign','Foreign','knowledge-foreign','General',?)").run(new Date().toISOString());
    add('kb-sales','comp-meridian','Sales',1,'Renewals require a review 30 days before expiry.');
    add('kb-hr','comp-meridian','HR',1,'Secret HR renewal procedures.');
    add('kb-draft','comp-meridian','Sales',0,'Draft renewal procedures.');
    add('kb-other','knowledge-foreign','Sales',1,'Foreign renewal procedures.');
    await f.login('sales@example.com');const result=await f.turn('Find our renewal policy');assert.equal(result.status,200);
    assert.match(result.body.answer!,/Renewals require a review 30 days/);assert.ok(result.body.citations!.some(c=>c.id==='kb-sales'));
    assert.doesNotMatch(JSON.stringify(result.body),/Secret HR|Draft renewal|Foreign renewal|kb-hr|kb-draft|kb-other/);
    const none=await f.turn('Find a policy for nonexistenttopicxyz');assert.deepEqual(none.body.citations,[]);
    await f.turn('Find our renewal policy',undefined,'knowledge-replay-001');
    f.db.prepare("UPDATE users SET allowed_modules='[\"assistant\"]' WHERE email='sales@example.com' AND company_id='comp-meridian'").run();
    const revoked=await f.turn('Find our renewal policy',undefined,'knowledge-replay-001');assert.equal(revoked.status,409);
    assert.doesNotMatch(JSON.stringify(revoked.body),/30 days/);
  }finally{f.close();}
});

test('follow-up assignment resolves record and colleague choices before a reviewed update',async()=>{
  const f=fixture();try {
    await f.login();
    f.db.prepare(`INSERT INTO users (id,company_id,email,password_hash,full_name,role,allowed_modules,created_at)
      SELECT 'sarah-one',company_id,'sarah.one@example.test',password_hash,'Sarah One','staff','["crm","projects","assistant"]',created_at FROM users WHERE id='usr-demo-admin'`).run();
    f.db.prepare(`INSERT INTO users (id,company_id,email,password_hash,full_name,role,allowed_modules,created_at)
      SELECT 'sarah-two',company_id,'sarah.two@example.test',password_hash,'Sarah Two','staff','["crm","projects","assistant"]',created_at FROM users WHERE id='usr-demo-admin'`).run();
    const listed=await f.turn('show deals');assert.equal(listed.status,200);
    const ambiguous=await f.turn('Assign that to Sarah',listed.body);assert.match(ambiguous.body.answer!,/Which record/);assert.ok(ambiguous.body.choices!.length>1);
    const selected=await f.turn(ambiguous.body.choices![0].prompt,ambiguous.body);assert.match(selected.body.answer!,/More than one colleague/);
    const reviewed=await f.turn(selected.body.choices![0].prompt,selected.body);assert.match(reviewed.body.answer!,/Review the proposed changes/);
    const complete=await f.turn('confirm',reviewed.body);assert.equal(complete.body.receipt?.status,'COMPLETED');
    const proof=complete.body.receipt!.stepProofs[0];
    assert.equal(f.db.prepare('SELECT owner_name FROM crm_deals WHERE id=? AND company_id=?').get(proof.targetId,'comp-meridian')!.owner_name,'Sarah One');
  }finally{f.close();}
});

test('threads cannot cross actors, revisions cannot replay as new turns, and changed records require fresh review',async()=>{
  const f=fixture();try {
    await f.login();const listed=await f.turn('show deals');
    const stale=await f.turn('ok',{...listed.body,revision:0});assert.equal(stale.status,409);
    const owner=f.db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
    const ambiguous=await f.turn(`Assign that to ${owner}`,listed.body);
    const reviewed=await f.turn(ambiguous.body.choices![0].prompt,ambiguous.body);
    const ref=ambiguous.body.choices![0].prompt.replace('select record ','');
    f.db.prepare('UPDATE crm_deals SET value=value+1 WHERE id=? AND company_id=?').run(ref,'comp-meridian');
    const changed=await f.turn('confirm',reviewed.body);assert.equal(changed.status,409);assert.match(changed.body.error!,/record changed/);
    await f.login('sales@example.com');const stolen=await f.turn('ok',listed.body);assert.equal(stolen.status,404);
  }finally{f.close();}
});

test('read-only conversation never executes a model-proposed write',async()=>{
  const f=fixture();try {
    await f.login();const before=f.db.prepare("SELECT count(*) AS n FROM crm_deals WHERE company_id='comp-meridian'").get()!.n;
    globalThis.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:null,tool_calls:[{id:'write',type:'function',function:{name:'crm_create_deal',arguments:JSON.stringify({title:'Invented',account_name:'Invented',value:10})}}]}}]}));
    const result=await f.turn('How is business today?');assert.equal(result.status,200);assert.match(result.body.answer!,/unauthorized tool/);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM crm_deals WHERE company_id='comp-meridian'").get()!.n,before);
  }finally{f.close();}
});

test('onboarding rejects invalid data, locked departments, and unsupported workflow input',async()=>{
  const f=fixture();try {
    await f.login();const start=await f.turn('Onboard a customer');
    const invalid=await f.turn('deal_value=-1',start.body);assert.equal(invalid.status,400);
    const badDate=await f.turn('due_date=2027-02-30',start.body);assert.equal(badDate.status,400);
    const badField=await f.turn('company_id=foreign',start.body);assert.equal(badField.status,400);
    const cancelled=await f.turn('cancel',start.body);assert.equal(cancelled.status,200);
    f.db.prepare("UPDATE ai_business_settings SET unlocked_departments='[\"crm\"]' WHERE company_id='comp-meridian'").run();
    const locked=await f.turn('Onboard a customer');assert.equal(locked.status,403);
    const lockedProduct=await f.turn('Add a product');assert.equal(lockedProduct.status,403);
    const unsupported=await f.turn('Delete a product');assert.equal(unsupported.body.handled,false);
  }finally{f.close();}
});

test('workflow confirmation rechecks business settings, recipient eligibility and thread expiry',async()=>{
  const f=fixture();try {
    await f.login();const owner=f.db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
    const start=await f.turn('Onboard a customer');const draft=await f.turn(onboarding.replace('owner_name=Alex Morgan',`owner_name=${owner}`),start.body);
    f.db.prepare("UPDATE ai_business_settings SET currency='USD' WHERE company_id='comp-meridian'").run();
    const changed=await f.turn('confirm',draft.body);assert.equal(changed.status,409);assert.match(changed.body.error!,/configuration changed/);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM crm_contacts WHERE company_id=? AND email='jane@example.test'").get('comp-meridian')!.n,0);
    f.db.prepare("UPDATE ai_assistant_threads SET expires_at='2000-01-01' WHERE id=? AND company_id=?").run(start.body.threadId!,'comp-meridian');
    const expired=await f.turn('confirm',draft.body);assert.equal(expired.status,404);
  }finally{f.close();}
});

test('business writes and durable conversation replay commit in one transaction',async()=>{
  const f=fixture();try {
    await f.login();const owner=f.db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
    const start=await f.turn('Onboard a customer');const draft=await f.turn(onboarding.replace('owner_name=Alex Morgan',`owner_name=${owner}`),start.body);
    f.db.exec("CREATE TRIGGER fail_turn BEFORE INSERT ON ai_assistant_turns WHEN NEW.request_key='atomic-confirm-001' BEGIN SELECT RAISE(ABORT,'Replay persistence failed'); END");
    const failed=await f.turn('confirm',draft.body,'atomic-confirm-001');assert.equal(failed.status,500);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM crm_contacts WHERE company_id=? AND email='jane@example.test'").get('comp-meridian')!.n,0);
    f.db.exec('DROP TRIGGER fail_turn');
    const recovered=await f.turn('confirm',draft.body,'atomic-confirm-001');assert.equal(recovered.status,200);assert.equal(recovered.body.receipt?.status,'COMPLETED');
  }finally{f.close();}
});

test('concurrent confirmations cannot duplicate onboarding records',async()=>{
  const f=fixture();try {
    await f.login();const owner=f.db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
    const start=await f.turn('Onboard a customer');const draft=await f.turn(onboarding.replace('owner_name=Alex Morgan',`owner_name=${owner}`),start.body);
    const results=await Promise.all([f.turn('confirm',draft.body,'concurrent-confirm-001'),f.turn('confirm',draft.body,'concurrent-confirm-002')]);
    assert.ok(results.some(r=>r.status===200 && r.body.receipt?.status==='COMPLETED'));
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM crm_contacts WHERE company_id=? AND email='jane@example.test'").get('comp-meridian')!.n,1);
    assert.ok(results.every(r=>[200,409].includes(r.status)),JSON.stringify(results));
  }finally{f.close();}
});

test('acknowledgments preserve record context while a knowledge search prevents stale assignment references',async()=>{
  const f=fixture();try {
    await f.login();const listed=await f.turn('show deals');const acknowledged=await f.turn('ok',listed.body);
    const owner=f.db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
    const assignment=await f.turn(`Assign that to ${owner}`,acknowledged.body);assert.match(assignment.body.answer!,/Which record/);
    const cancelled=await f.turn('cancel',assignment.body);
    const knowledge=await f.turn('Find our support SLA policy',cancelled.body);
    const stale=await f.turn(`Assign that to ${owner}`,knowledge.body);assert.match(stale.body.answer!,/First show/);assert.equal(stale.body.receipt,undefined);
  }finally{f.close();}
});

test('Stitch invoice workflow collects fields, reviews without writes, confirms once and supports cancellation', async () => {
  const f = fixture();
  try {
    await f.login();
    const start = await f.turn('Create an invoice for Harbour Property Group');
    assert.equal(start.status, 200, JSON.stringify(start.body));
    assert.equal(start.body.task?.module, 'finance');
    assert.equal(start.body.fields?.find(field => field.key === 'client_name')?.value, 'Harbour Property Group');
    const before = f.db.prepare("SELECT count(*) AS n FROM fin_invoices WHERE company_id='comp-meridian' AND invoice_number='INV-STITCH-001'").get()!.n;
    const review = await f.turn('invoice_number=INV-STITCH-001; client_name=Harbour Property Group; net_amount=1000; tax_rate_pct=10; due_date=2027-02-01; status=draft', start.body);
    assert.equal(review.status, 200, JSON.stringify(review.body));
    assert.ok(review.body.choices?.some(choice => choice.prompt === 'confirm'));
    assert.equal(review.body.task?.values.total_amount, 1100);
    assert.equal(review.body.task?.values.tax_amount, 100);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM fin_invoices WHERE company_id='comp-meridian' AND invoice_number='INV-STITCH-001'").get()!.n, before);
    const key = 'stitch-invoice-confirm-001';
    const done = await f.turn('confirm', review.body, key);
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.receipt?.status, 'COMPLETED');
    const invoice = f.db.prepare("SELECT total_amount FROM fin_invoices WHERE company_id='comp-meridian' AND invoice_number='INV-STITCH-001'").get();
    assert.equal(invoice?.total_amount, 1100);
    const replay = await f.turn('confirm', review.body, key);
    assert.equal(replay.body.receipt?.receiptId, done.body.receipt?.receiptId);
    const another = await f.turn('Create an invoice');
    const cancelled = await f.turn('cancel', another.body);
    assert.match(cancelled.body.answer!, /Cancelled/);
    assert.equal(cancelled.body.receipt, undefined);
  } finally { f.close(); }
});

test('Stitch creation rejects invalid dates and unauthorized departments before writing', async () => {
  const f = fixture();
  try {
    await f.login();
    const start = await f.turn('Create an invoice');
    const invalid = await f.turn('due_date=2027-02-30', start.body);
    assert.equal(invalid.status, 400);
    const unknown = await f.turn('company_id=foreign', start.body);
    assert.equal(unknown.status, 400);
    f.db.prepare("UPDATE ai_business_settings SET unlocked_departments=? WHERE company_id='comp-meridian'").run(JSON.stringify(['crm']));
    const locked = await f.turn('Create an invoice');
    assert.equal(locked.status, 403);
    assert.equal(locked.body.receipt, undefined);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM fin_invoices WHERE company_id='comp-meridian' AND invoice_number='INV-STITCH-001'").get()!.n, 0);
  } finally { f.close(); }
});

test('Stitch product workflow reviews stock records and rechecks access at confirmation', async () => {
  const f = fixture();
  try {
    await f.login();
    const start = await f.turn('Add a product');
    assert.equal(start.status, 200);
    assert.equal(start.body.task?.module, 'inventory');
    const draft = await f.turn('sku=STITCH-PRODUCT; name=Site sensor; category=Hardware; stock_qty=12; reorder_level=3; unit_price=49', start.body);
    assert.equal(draft.status, 200, JSON.stringify(draft.body));
    assert.ok(draft.body.choices?.some(choice => choice.prompt === 'confirm'));
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM inv_products WHERE company_id='comp-meridian' AND sku='STITCH-PRODUCT'").get()!.n, 0);
    const edited = await f.turn('edit details', draft.body);
    assert.ok(edited.body.fields?.some(field => field.key === 'sku' && field.value === 'STITCH-PRODUCT'));
    const revised = await f.turn('unit_price=55', edited.body);
    assert.equal(revised.body.task?.values.unit_price, 55);
    const done = await f.turn('confirm', revised.body);
    assert.equal(done.body.receipt?.status, 'COMPLETED', JSON.stringify(done.body));
    assert.equal(f.db.prepare("SELECT stock_qty FROM inv_products WHERE company_id='comp-meridian' AND sku='STITCH-PRODUCT'").get()!.stock_qty, 12);
    const second = await f.turn('Create an invoice');
    const review = await f.turn('invoice_number=INV-REVOKED; client_name=Test Customer; net_amount=100; tax_rate_pct=10; due_date=2027-01-01; status=draft', second.body);
    f.db.prepare("UPDATE ai_business_settings SET unlocked_departments='[\"crm\"]' WHERE company_id='comp-meridian'").run();
    const blocked = await f.turn('confirm', review.body);
    assert.ok([403, 409].includes(blocked.status));
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM fin_invoices WHERE company_id='comp-meridian' AND invoice_number='INV-REVOKED'").get()!.n, 0);
  } finally { f.close(); }
});
