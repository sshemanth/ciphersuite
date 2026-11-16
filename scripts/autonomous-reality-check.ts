import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { openDatabase } from '../server/db';
import { seedDemoData } from '../server/seed';
import { createApp } from '../server/app';
import { ensureDialogueSchema } from '../server/execution/dialogueSchema';
import { verifyProofReceipt } from '../server/execution/proofGenerator';
import { registerTestApp, testFetch } from '../server/testSupport';
import type { DialogueResponse } from '../src/types/dialogue';

// Default runs the actual Express middleware in-process; --tcp also exercises a live HTTP listener.
const db=openDatabase(':memory:');seedDemoData(db);ensureDialogueSchema(db);
db.prepare('INSERT INTO ai_business_settings VALUES (?,?,?,?)').run('comp-meridian','saas','USD',JSON.stringify(['crm']));
db.prepare('INSERT INTO ai_catalogs VALUES (?,?,?)').run('reality-saas-tier','comp-meridian','SaaS Tier');
db.prepare('INSERT INTO companies (id, name, slug, industry, created_at) VALUES (?,?,?,?,?)').run('reality-retail','Retail Store','reality-retail','Retail',new Date().toISOString());
db.prepare(`INSERT INTO users (id,company_id,email,password_hash,full_name,role,allowed_modules,created_at)
  SELECT 'reality-retail-manager','reality-retail','retail-manager@example.com',password_hash,'Retail Inventory Manager','manager',?,created_at FROM users WHERE id='usr-demo-admin'`)
  .run(JSON.stringify(['inventory','assistant']));
db.prepare('INSERT INTO ai_business_settings VALUES (?,?,?,?)').run('reality-retail','retail','AUD',JSON.stringify(['inventory']));
db.prepare('INSERT INTO ai_warehouses VALUES (?,?,?)').run('reality-main-warehouse','reality-retail','Main Warehouse');
const app=createApp(db);
const tcp=process.argv.includes('--tcp');
const listener=tcp?createServer(app):undefined;
if(listener) await new Promise<void>((resolve,reject)=>{listener.once('error',reject);listener.listen(0,'127.0.0.1',resolve);});
const registration=listener?undefined:registerTestApp(app);
const address=listener?.address();
const baseUrl=listener && address && typeof address==='object'?`http://127.0.0.1:${address.port}`:registration!.baseUrl;
const request=tcp?fetch:testFetch;
async function login(email:string){
  const response=await request(`${baseUrl}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'demo-pass-2468'})});
  assert.equal(response.status,200);
  const cookie=response.headers.get('set-cookie')?.match(/bizsuite_sid=([^;]+)/)?.[1];assert.ok(cookie);return `bizsuite_sid=${cookie}`;
}
async function turn(cookie:string,key:string,body:Record<string,unknown>){
  const response=await request(`${baseUrl}/api/ai/execute`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie,'X-Idempotency-Key':key},body:JSON.stringify(body)});
  const result=await response.json() as DialogueResponse;
  assert.equal(response.status,200,JSON.stringify(result));return result;
}
try {
  const sales=await login('sales@example.com');
  const initial=await turn(sales,'reality-saas-001',{prompt:'Add a product',activeDepartment:'crm'});
  assert.equal(initial.dialogue.status,'INCOMPLETE');assert.equal(initial.receipt,undefined);
  const answers:Record<string,string|number>={plan_name:'Enterprise API',price:499,billing_cycle:'monthly',catalog:'reality-saas-tier'};
  let current=initial;
  const saasTurns:Array<{status:string;question:string;hints:string[]}>= [{status:initial.dialogue.status,question:initial.dialogue.question,hints:initial.dialogue.hints.map(h=>h.label)}];
  for(const [slot,value] of Object.entries(answers)){
    current=await turn(sales,'reality-saas-001',{prompt:String(value),activeDepartment:'crm',dialogueId:current.dialogue.dialogueId,revision:current.dialogue.revision,
      ...(['catalog','billing_cycle'].includes(slot)?{answers:{[slot]:value}}:{})});
    saasTurns.push({status:current.dialogue.status,question:current.dialogue.question,hints:current.dialogue.hints.map(h=>h.label)});
  }
  assert.equal(current.receipt?.status,'COMPLETED');assert.ok(verifyProofReceipt(current.receipt!,current.receipt!.planHash!));
  const full=await turn(sales,'reality-saas-full-001',{prompt:'Add Enterprise API Complete at $499/mo to SaaS Tier',activeDepartment:'crm'});
  assert.equal(full.dialogue.status,'READY');assert.equal(full.receipt?.status,'COMPLETED');
  const retail=await login('retail-manager@example.com');
  let inventory=await turn(retail,'reality-retail-001',{prompt:'Add a product',activeDepartment:'inventory'});
  const retailTurns=[{status:inventory.dialogue.status,question:inventory.dialogue.question,hints:inventory.dialogue.hints.map(h=>h.label)}];
  const retailAnswers:Record<string,string|number>={item_name:'Wireless Keyboard',sku:'KEY-REALITY-001',stock_qty:12,warehouse:'reality-main-warehouse',unit_price:49.95,category:'Office Equipment'};
  for(const [slot,value] of Object.entries(retailAnswers)){
    inventory=await turn(retail,'reality-retail-001',{prompt:String(value),activeDepartment:'inventory',dialogueId:inventory.dialogue.dialogueId,revision:inventory.dialogue.revision,
      ...(slot==='warehouse'?{answers:{[slot]:value}}:{})});
    retailTurns.push({status:inventory.dialogue.status,question:inventory.dialogue.question,hints:inventory.dialogue.hints.map(h=>h.label)});
  }
  assert.equal(inventory.receipt?.status,'COMPLETED');assert.ok(verifyProofReceipt(inventory.receipt!,inventory.receipt!.planHash!));
  console.log(JSON.stringify({transport:tcp?'live loopback HTTP listener':'in-process Express HTTP request/response stack',scenarios:[
    {actor:'SaaS Sales Rep',turns:saasTurns,receiptId:current.receipt!.receiptId,receiptHash:current.receipt!.receiptHash,verified:true,completeCommandExecutedWithoutFollowup:full.dialogue.status==='READY'},
    {actor:'Retail Inventory Manager',turns:retailTurns,receiptId:inventory.receipt!.receiptId,receiptHash:inventory.receipt!.receiptHash,verified:true},
  ],limitations:[tcp?'No production TLS or browser in this audit.':'No live TCP/TLS listener or browser in this audit.','External Ruflo/SkillSpector/Claude-Mem/OmniRoute deployments are not exercised.']},null,2));
} finally {registration?.unregister();if(listener)await new Promise<void>((resolve,reject)=>listener.close(error=>error?reject(error):resolve()));db.close();}
