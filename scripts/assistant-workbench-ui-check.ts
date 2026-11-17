import assert from 'node:assert/strict';
import path from 'node:path';
import express from 'express';
import { chromium } from 'playwright';
import { createApp } from '../server/app';
import { openDatabase } from '../server/db';
import { seedDemoData } from '../server/seed';
import { registerTestApp, testFetch } from '../server/testSupport';
import { readFile } from 'node:fs/promises';

// Synthetic fixture only: never load .env or the user's database.
process.env.MLX_SERVER_URL='http://127.0.0.1:1/v1/chat/completions';
const db=openDatabase(':memory:');seedDemoData(db);
const app=createApp(db);app.use(express.static(path.resolve('dist')));
const {baseUrl,unregister}=registerTestApp(app);
const origin='http://localhost:3000';
let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
try {
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const login=await testFetch(`${baseUrl}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'demo@example.com',password:'demo-pass-2468'})});
  assert.equal(login.status,200);
  const token=login.headers.get('set-cookie')!.match(/bizsuite_sid=([^;]+)/)![1];
  await context.addCookies([{name:'bizsuite_sid',value:token,url:origin}]);
  const configuration=await testFetch(`${baseUrl}/api/ai/context`,{method:'PUT',headers:{'Content-Type':'application/json',Cookie:`bizsuite_sid=${token}`},body:JSON.stringify({businessType:'general',currency:'AUD',unlockedDepartments:['crm','projects','support']})});
  assert.equal(configuration.status,200,await configuration.text());
  const owner=db.prepare("SELECT full_name FROM users WHERE id='usr-demo-admin'").get()!.full_name as string;
  const page=await context.newPage();const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  // In-process HTTP bridge avoids opening a listening port in restricted environments.
  await page.route('**/*',async route=>{
    const request=route.request();const url=new URL(request.url());
    if(url.origin!==origin) {await route.abort();return;}
    if(!url.pathname.startsWith('/api/') && url.pathname!=='/healthz') {
      const relative=url.pathname==='/'?'index.html':url.pathname.slice(1);
      const file=path.resolve('dist',relative);
      if(!file.startsWith(path.resolve('dist')+path.sep)) {await route.abort();return;}
      const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html';
      await route.fulfill({status:200,contentType:type,body:await readFile(file)});return;
    }
    const rawHeaders = { ...request.headers() };
    delete rawHeaders.origin;
    const headers = { ...rawHeaders, origin: baseUrl, Cookie: `bizsuite_sid=${token}` };
    const response=await testFetch(baseUrl+url.pathname+url.search,{method:request.method(),headers,body:request.postData()??undefined});
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers.entries()),body:Buffer.from(await response.arrayBuffer())});
  });
  await page.goto(origin,{waitUntil:'networkidle'});await page.getByRole('button',{name:'AI workspace',exact:true}).first().click();
  const waitTurn=()=>page.waitForResponse(response=>response.url().endsWith('/api/ai/assist')&&response.request().method()==='POST');
  const ask=async(prompt:string)=>{
    await page.locator('#assistant-question').fill(prompt);const waiting=waitTurn();
    await page.getByRole('button',{name:'Send message',exact:true}).click();const response=await waiting;
    assert.equal(response.status(),200,await response.text());return response.json();
  };
  const started=waitTurn();await page.getByRole('button',{name:'Onboard a customer',exact:true}).click();assert.equal((await started).status(),200);
  const form=page.getByRole('form',{name:'Customer onboarding details'});await form.waitFor();
  const values:Record<string,string>={'Contact name':'Browser Customer','Customer / account':'Browser Corp','Contact email':'browser@example.test','Deal title':'Browser Contract','Deal value':'2499.50','Expected close date':'2027-01-01','Project name':'Browser Onboarding','Project code':'BROWSER-001','Onboarding due date':'2027-02-01','Owner':owner};
  for(const [label,value] of Object.entries(values)) await form.getByLabel(label,{exact:true}).fill(value);
  const draft=waitTurn();await form.getByRole('button',{name:'Review onboarding',exact:true}).click();assert.equal((await draft).status(),200);
  await page.getByText(/Review the proposed changes/).waitFor();
  assert.equal(db.prepare("SELECT count(*) AS n FROM crm_contacts WHERE company_id='comp-meridian' AND email='browser@example.test'").get()!.n,0);
  const confirmed=waitTurn();await page.getByRole('button',{name:'Confirm changes',exact:true}).click();const result=await (await confirmed).json();assert.equal(result.receipt.status,'COMPLETED');assert.equal(result.receipt.stepProofs.length,4);
  await page.getByText('Completed the reviewed changes.',{exact:true}).waitFor();
  const assignment=await ask(`Assign that to ${owner}`);assert.ok(assignment.choices.length>1);
  const selected=waitTurn();await page.getByRole('button',{name:assignment.choices.find((c:{label:string})=>c.label.includes('Onboard Browser Corp')).label,exact:true}).click();assert.equal((await selected).status(),200);
  const changed=waitTurn();await page.getByRole('button',{name:'Confirm changes',exact:true}).click();assert.equal((await (await changed).json()).receipt.status,'COMPLETED');
  const knowledge=await ask('Find our support SLA policy');assert.ok(knowledge.citations.length>0);await page.getByText(/Published company knowledge/).waitFor();
  await page.setViewportSize({width:390,height:844});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);assert.equal(overflow,false);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'PASS',checks:['labelled onboarding form','zero writes before review','four-step completion','published knowledge citations','record disambiguation','reviewed assignment','mobile layout','no browser exceptions']}));
} finally {
  await browser?.close();unregister();db.close();
}
