// Browser enforcement check using the built frontend and intercepted test-origin requests.
// No application database, real login, network listener or external provider is used.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { buildContentSecurityPolicy } from '../../server/security.ts';
const origin='https://ciphersuite-csp.invalid';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1280,height:900}});
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
await page.addInitScript(()=>{
  window.__cspViolations=[];
  document.addEventListener('securitypolicyviolation',event=>window.__cspViolations.push({directive:event.effectiveDirective,uri:event.blockedURI}));
});
await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin){await route.abort();return;}
  if(url.pathname.startsWith('/api/')) {
    const data=url.pathname==='/api/auth/config'?{sso:false,passwordLogin:true,demo:false}:{authenticated:false};
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});return;
  }
  let file=path.resolve('dist','.'+url.pathname);
  assert.ok(file.startsWith(path.resolve('dist')+path.sep) || file===path.resolve('dist'));
  if((!fs.existsSync(file)||!fs.statSync(file).isFile())&&!path.extname(url.pathname))file=path.resolve('dist/index.html');
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){await route.fulfill({status:404,body:'Not found'});return;}
  const types={'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.json':'application/json','.html':'text/html'};
  const type=types[path.extname(file)]||'application/octet-stream';
  await route.fulfill({status:200,contentType:type,headers:{'Content-Security-Policy':buildContentSecurityPolicy(true)},body:fs.readFileSync(file)});
});
try {
  await page.goto(origin+'/security');
  await page.getByRole('heading',{name:'Evidence before promises.'}).waitFor();
  assert.equal(await page.locator('article').count(),12);
  assert.deepEqual(await page.evaluate(()=>window.__cspViolations),[]);
  await page.goto(origin+'/');
  await page.getByRole('navigation',{name:'Footer Navigation'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__cspViolations),[]);
  // React and the UI use property assignments, which remain permitted by CSP.
  const color=await page.evaluate(()=>{
    const element=document.createElement('div');element.style.backgroundColor='rgb(1, 2, 3)';document.body.append(element);
    return getComputedStyle(element).backgroundColor;
  });
  assert.equal(color,'rgb(1, 2, 3)');
  await page.goto(origin+'/?view=login');
  await page.locator('input[type="email"]').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__cspViolations),[]);
  assert.deepEqual(errors,[]);
  await page.evaluate(()=>{
    const script=document.createElement('script');script.textContent='window.__untrustedInlineExecuted=true';document.head.append(script);
  });
  await page.waitForFunction(()=>window.__cspViolations.some(item=>item.directive==='script-src-elem'));
  assert.equal(await page.evaluate(()=>Boolean(window.__untrustedInlineExecuted)),false);
  console.log('PASS: built landing/security/login pages load without CSP violations; property styles work; injected inline script is blocked.');
  console.log('Scope: isolated browser asset/policy enforcement only; no real authentication, live proxy or production verification.');
}finally{await context.close();await browser.close();}
