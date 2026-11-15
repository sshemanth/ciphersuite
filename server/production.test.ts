import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { openDatabase } from './db';
import { registerTestApp, testFetch } from './testSupport';
const { createProductionApp }=createRequire(import.meta.url)('../build/runtime/app.cjs');

test('bundled runtime serves frontend and isolated authenticated business workflow',async()=>{
  const previous=process.env.NODE_ENV;
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'cs-bundle-test-'));
  fs.writeFileSync(path.join(work,'index.html'),'<!doctype html><title>Synthetic frontend</title>');
  const db=openDatabase(':memory:');
  const {baseUrl,unregister}=registerTestApp(createProductionApp(db,work));
  const post=(route:string,body:unknown,cookie='')=>testFetch(baseUrl+route,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});
  try{
    assert.equal((await testFetch(baseUrl+'/healthz')).status,200);
    assert.match(await (await testFetch(baseUrl+'/')).text(),/Synthetic frontend/);
    assert.equal((await testFetch(baseUrl+'/api/modules/crm/deals')).status,401);
    const signup=await post('/api/auth/signup',{companyName:'Synthetic runtime',fullName:'Synthetic owner',email:'runtime@example.invalid',password:'test-runtime-password-123'});
    assert.equal(signup.status,201);
    assert.match(signup.headers.get('set-cookie')||'',/; Secure/);
    const cookie=signup.headers.get('set-cookie')!.split(';')[0];
    const created=await post('/api/modules/crm/deals',{title:'Bundled synthetic',account_name:'Synthetic',owner_name:'Synthetic',value:100,stage:'Lead',close_date:'2026-12-15'},cookie);
    assert.equal(created.status,201);
    const listed=await testFetch(baseUrl+'/api/modules/crm/deals',{headers:{Cookie:cookie}});
    assert.equal((await listed.json()).rows.length,1);
    const inventory=JSON.parse(fs.readFileSync('build/runtime/components.json','utf8'));
    assert.ok(inventory.components.some((p:any)=>p.name==='express'));
    assert.ok(inventory.components.some((p:any)=>p.name==='compression'));
    for(const absent of ['vite','tsx','npm','yarn','pacote','sigstore','brace-expansion'])assert.ok(!inventory.components.some((p:any)=>p.name===absent));
  }finally{unregister();db.close();fs.rmSync(work,{recursive:true,force:true});if(previous===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previous;}
});

test('bundled production fails closed if built frontend is absent',()=>{
  const previous=process.env.NODE_ENV;const db=openDatabase(':memory:');
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'cs-bundle-test-'));
  try{assert.throws(()=>createProductionApp(db,work),/frontend is missing/);}
  finally{db.close();fs.rmSync(work,{recursive:true,force:true});if(previous===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previous;}
});
