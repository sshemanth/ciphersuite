import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {openDatabase} from '../db';
import {seedDemoData} from '../seed';
import {createApp} from '../app';
import {registerTestApp,testFetch} from '../testSupport';
import {runPlatformActivity,platformSession,configurePlatform} from './bridge';
import type {UserProfile} from '../../src/types/bizsuite';
import {verifyPrincipalToken} from '../../packages/contracts/src/node.js';

function fixture() {
  const db=openDatabase(':memory:');seedDemoData(db);const {baseUrl,unregister}=registerTestApp(createApp(db));
  const row=db.prepare("SELECT * FROM users WHERE email='demo@example.com'").get() as Record<string,string>;
  const user:UserProfile={id:row.id,companyId:row.company_id,fullName:row.full_name,email:row.email,role:'admin',allowedModules:JSON.parse(row.allowed_modules),createdAt:row.created_at};
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'cs-platform-'));const secret=crypto.randomBytes(32);fs.writeFileSync(path.join(work,'key'),secret,{mode:0o600});
  const prior=process.env.PLATFORM_SIGNING_KEY_FILE;process.env.PLATFORM_SIGNING_KEY_FILE=path.join(work,'key');
  db.prepare('INSERT INTO ai_business_settings VALUES(?,?,?,?)').run(user.companyId,'general','AUD',JSON.stringify(['crm','inventory','finance']));
  configurePlatform(db,user,{departments:['sales','inventory','billing','security','analytics','hr','support'],taxRatePct:10});
  const deal=db.prepare("SELECT id FROM crm_deals WHERE company_id=? AND stage NOT IN ('Won','Lost') LIMIT 1").get(user.companyId) as {id:string};
  const product=db.prepare('SELECT id,stock_qty FROM inv_products WHERE company_id=? AND stock_qty>=2 LIMIT 1').get(user.companyId) as {id:string;stock_qty:number};
  const input={tenantId:user.companyId,actorId:user.id,requestId:'platform-test-001',dealId:deal.id,productId:product.id,quantity:2};
  const principal=platformSession(db,user).principal;
  const activity=(operation:string,request=input)=>runPlatformActivity(db,principal,{operation,input:request});
  const stock=()=>Number(db.prepare('SELECT stock_qty FROM inv_products WHERE id=? AND company_id=?').get(product.id,user.companyId)!.stock_qty);
  return {db,user,principal,input,activity,stock,secret,baseUrl,close(){unregister();db.close();fs.rmSync(work,{recursive:true,force:true});if(prior===undefined)delete process.env.PLATFORM_SIGNING_KEY_FILE;else process.env.PLATFORM_SIGNING_KEY_FILE=prior;}};
}

test('platform saga activities mutate real business rows exactly once and restore inventory and deal on compensation',()=>{
  const f=fixture();try {
    const before=f.stock();const original=f.db.prepare('SELECT stage FROM crm_deals WHERE id=? AND company_id=?').get(f.input.dealId,f.user.companyId)!.stage;
    const reserve=f.activity('reserveInventory');assert.equal(reserve.dealId,f.input.dealId);f.activity('reserveInventory');assert.equal(f.stock(),before-2);
    f.activity('markDealWon');const invoice=f.activity('createInvoice');assert.ok(invoice.invoiceId);f.activity('createInvoice');f.activity('notify');
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM fin_invoices WHERE id=? AND company_id=?').get(String(invoice.invoiceId),f.user.companyId)!.n,1);
    f.activity('deleteNotification');f.activity('voidInvoice');f.activity('restoreDeal');f.activity('releaseInventory');f.activity('releaseInventory');
    assert.equal(f.stock(),before);assert.equal(f.db.prepare('SELECT stage FROM crm_deals WHERE id=? AND company_id=?').get(f.input.dealId,f.user.companyId)!.stage,original);
    assert.equal(f.db.prepare('SELECT count(*) AS n FROM fin_invoices WHERE id=? AND company_id=?').get(String(invoice.invoiceId),f.user.companyId)!.n,0);
    assert.throws(()=>f.activity('reserveInventory'),/compensated/);
  }finally{f.close();}
});

test('activity identity and live entitlements fail closed, while precise compensation survives revocation',()=>{
  const f=fixture();try {
    assert.throws(()=>f.activity('reserveInventory',{...f.input,tenantId:'foreign'}),/identity/);
    const before=f.stock();f.activity('reserveInventory');
    configurePlatform(f.db,f.user,{departments:['sales'],taxRatePct:10});
    assert.throws(()=>f.activity('markDealWon'),/requires Manager/);
    f.activity('releaseInventory');assert.equal(f.stock(),before);
    assert.throws(()=>f.activity('releaseInventory',{...f.input,quantity:3}),/bound to another input/);
  }finally{f.close();}
});

test('stock, invoice prerequisites, compensation tombstones and paid invoices protect business state',()=>{
  const f=fixture();try {
    const before=f.stock();assert.throws(()=>f.activity('createInvoice'),/Reserve inventory/);
    const cancelled={...f.input,requestId:'cancelled-request'};f.activity('releaseInventory',cancelled);assert.throws(()=>f.activity('reserveInventory',cancelled),/compensated/);assert.equal(f.stock(),before);
    f.activity('reserveInventory');f.activity('markDealWon');const invoice=f.activity('createInvoice');
    f.db.prepare("UPDATE fin_invoices SET status='paid' WHERE id=? AND company_id=?").run(String(invoice.invoiceId),f.user.companyId);
    assert.throws(()=>f.activity('voidInvoice'),/manual billing/);
    assert.ok(f.db.prepare('SELECT id FROM fin_invoices WHERE id=? AND company_id=?').get(String(invoice.invoiceId),f.user.companyId));
  }finally{f.close();}
});

test('company department selection gates legacy routes and signed sessions hide all raw PII',async()=>{
  const f=fixture();try {
    const response=await testFetch(`${f.baseUrl}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'demo@example.com',password:'demo-pass-2468'})});
    assert.equal(response.status,200);const cookie=response.headers.get('set-cookie')!.split(';')[0];
    const noProof=await testFetch(`${f.baseUrl}/api/platform/session`,{headers:{Cookie:cookie}});assert.equal(noProof.status,401);
    const time=String(Math.floor(Date.now()/1000));const proof=crypto.createHmac('sha256',f.secret).update(`${time}\n${cookie}`).digest('hex');
    const signed=await testFetch(`${f.baseUrl}/api/platform/session`,{headers:{Cookie:cookie,'X-Platform-Gateway-Time':time,'X-Platform-Gateway-Proof':proof}});assert.equal(signed.status,200);
    const body=await signed.json();assert.equal(verifyPrincipalToken(body.token,f.secret).tenantId,f.user.companyId);assert.doesNotMatch(JSON.stringify(body),/demo@example|fullName|Alex Morgan/);
    configurePlatform(f.db,f.user,{departments:['sales'],taxRatePct:10});
    const finance=await testFetch(`${f.baseUrl}/api/modules/finance/invoices`,{headers:{Cookie:cookie}});assert.equal(finance.status,403);
    const security=await testFetch(`${f.baseUrl}/api/audit-logs`,{headers:{Cookie:cookie}});assert.equal(security.status,403);
    const me=await (await testFetch(`${f.baseUrl}/api/auth/me`,{headers:{Cookie:cookie}})).json();assert.ok(!me.user.allowedModules.includes('finance'));
    const records=await testFetch(`${f.baseUrl}/api/platform/records?department=sales`,{headers:{Cookie:cookie}});assert.equal(records.status,200);const rows=await records.json();
    assert.ok(rows.records.length);assert.deepEqual(Object.keys(rows.records[0]).sort(),['id','kind','status']);
    const bad=await testFetch(`${f.baseUrl}/api/platform/records?department=billing`,{headers:{Cookie:cookie}});assert.equal(bad.status,403);
  }finally{f.close();}
});
