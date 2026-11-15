// One-command evidence runner. Never claims complete assurance from automated checks.
// Ubuntu host: no sudo, .env import, production DB mutation, firewall changes or service restart.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const root=process.cwd();
const quick=process.argv.includes('--quick');
const id=crypto.randomBytes(6).toString('hex');
const work=fs.mkdtempSync(path.join(os.tmpdir(),'ciphersuite-verify-'));
const source=path.join(work,'source');fs.mkdirSync(source,{mode:0o700});
const output=path.join(root,'.security-evidence',`verify-${new Date().toISOString().replace(/[:.]/g,'-')}`);
fs.mkdirSync(output,{recursive:true,mode:0o700});
const env={PATH:process.env.PATH,HOME:process.env.HOME,LANG:'C.UTF-8',NODE_ENV:'test',PAYMENTS_ENABLED:'0',CI:'true'};
const report={startedAt:new Date().toISOString(),scope:'Automated scoped verification. Active scans only against a disposable synthetic-data container. Live host checks are read-only.',allControlsVerified:false,checks:[],limitations:[]};
const image=`ciphersuite-verify:${id}`, container=`cs-verify-${id}`, network=`cs-verify-${id}`;
let dockerReady=false;
const flags=['--rm','--cpus','1','--memory','1536m','--pids-limit','256','--cap-drop','ALL','--security-opt','no-new-privileges'];
function record(name,status,scope,extra={}) {report.checks.push({name,status,scope,...extra});console.log(`${status.toUpperCase()}: ${name}`);}
function run(name,command,args,scope,timeout=180000,cwd=source,findingCodes=[]) {
  const result=spawnSync(command,args,{cwd,env,encoding:'utf8',timeout,maxBuffer:16*1024*1024});
  const log=`${report.checks.length}-${name.replace(/[^a-z0-9]+/gi,'-').toLowerCase()}.log`;
  fs.writeFileSync(path.join(output,log),`${result.stdout||''}\n${result.stderr||''}`,{mode:0o600});
  let hasFindings=false;
  if(findingCodes.includes(result.status)) {
    if(name==='ZAP passive baseline')hasFindings=true; // ZAP documents alert exits 1/2.
    else try {
      const parsed=JSON.parse(result.stdout);
      hasFindings=Boolean(
        parsed.Results?.some(item=>(item.Vulnerabilities?.length||item.Secrets?.length||item.Misconfigurations?.some(m=>m.Status==='FAIL'))) ||
        (parsed.results?.length&&!parsed.errors?.length) || parsed.results?.failed_checks?.length
      );
    } catch {} // Download/configuration failures are BLOCKED, never a clean scan.
  }
  const status=result.status===0?'passed':hasFindings?'findings':'blocked';
  record(name,status,scope,{exitCode:result.status,log,error:result.error?.code||null});
  return {ok:result.status===0,result};
}
function blocked(name,reason) {record(name,'blocked',reason);}
async function observe(route) {
  const response=await fetch(`https://ciphersuite.software${route}`,{redirect:'manual',signal:AbortSignal.timeout(15000)});
  return response;
}
try {
  const listed=spawnSync('git',['ls-files','-co','--exclude-standard','-z'],{cwd:root,env,encoding:'utf8'});
  if(listed.status!==0)throw new Error('Cannot inventory checkout');
  const allowed=/^(src\/|server\/|scripts\/security\/|infra\/|deploy\/|package(-lock)?\.json$|Dockerfile$|\.dockerignore$|index\.html$|tsconfig\.json$|vite\.config\.|postcss\.config\.|tailwind\.config\.)/;
  const digest=crypto.createHash('sha256');
  for(const file of [...new Set(listed.stdout.split('\0').filter(Boolean))].sort()) {
    if(!allowed.test(file)||!fs.existsSync(path.join(root,file)))continue;
    const stat=fs.lstatSync(path.join(root,file));if(!stat.isFile())continue;
    const data=fs.readFileSync(path.join(root,file));digest.update(file).update('\0').update(data).update('\0');
    const dest=path.join(source,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,data,{mode:stat.mode&0o777});
  }
  report.sourceDigestSha256=digest.digest('hex');
  report.commit=spawnSync('git',['rev-parse','HEAD'],{cwd:root,env,encoding:'utf8'}).stdout.trim();
  // Dependencies are read through a symlink; build outputs remain in the disposable copy.
  if(fs.existsSync(path.join(root,'node_modules'))) {
    fs.symlinkSync(path.join(root,'node_modules'),path.join(source,'node_modules'),'dir');
    run('Application regressions','npm',['test'],'Selected isolated tenant, RBAC, auth, input, payment and disclosure tests');
    run('Type checking','npm',['run','lint'],'TypeScript check, not security certification');
    run('Production frontend build','npm',['run','build'],'Disposable build; live dist and PM2 unchanged');
  } else blocked('Application tests/build','node_modules missing; run npm ci through the normal reviewed deployment process');
  for(const route of ['/healthz','/.well-known/security.txt','/api/auth/config','/api/payments/hyperswitch/config']) {
    try {
      const response=await observe(route);let details={httpStatus:response.status};
      if(route.endsWith('/config')&&response.ok) {
        const body=await response.json();
        details=route.includes('payments')?{...details,enabled:body.enabled,isConfigured:body.isConfigured}:{...details,sso:body.sso,passwordLogin:body.passwordLogin,demo:body.demo};
        record(`Live ${route}`,route.includes('payments')&&body.enabled!==false?'findings':route.includes('auth')&&body.demo!==false?'findings':'passed','Single unauthenticated HTTPS observation; not full configuration validation',details);
      } else record(`Live ${route}`,response.ok?'passed':'findings','Single unauthenticated HTTPS observation',details);
    } catch {blocked(`Live ${route}`,'HTTPS observation could not complete');}
  }
  try {
    const response=await observe('/');
    const names=['content-security-policy','strict-transport-security','x-content-type-options','x-frame-options','referrer-policy','permissions-policy'];
    const headers=Object.fromEntries(names.map(n=>[n,response.headers.get(n)]));
    record('Public HTML security headers',names.every(n=>headers[n])?'passed':'findings','Presence check only; values, browser compatibility and TLS protocols need review',{httpStatus:response.status,headers});
  } catch {blocked('Public HTML headers','HTTPS observation could not complete');}
  run('Host listening sockets','ss',['-ltn'],'Read-only TCP listener inventory; does not establish effective external reachability',15000,root);
  run('Cloud firewall inventory','gcloud',['compute','firewall-rules','list','--project=project-a7d546a3-d035-498d-8d8','--format=json'],'Read-only configuration; insufficient VM scopes are BLOCKED, not passed; effective rule review still required',20000,root);
  if(process.env.RECOVERY_DB) run('Offline restored-database exercise','node',['--import','tsx',path.join(source,'scripts/security/test-recovery.ts'),path.resolve(process.env.RECOVERY_DB)],'Disposable copy of an existing offline restore; no private key or production database used',180000,source);
  else blocked('Recovery exercise in this run','No RECOVERY_DB supplied. Earlier recovery evidence is separate; no new restore or RPO/RTO result is claimed.');
  const disk=fs.statfsSync(work);const enoughDisk=Number(disk.bavail)*Number(disk.bsize)>10*1024**3;
  let enoughMemory=false;
  try {enoughMemory=Number(fs.readFileSync('/proc/meminfo','utf8').match(/MemAvailable:\s+(\d+)/)?.[1])>3*1024**2;}catch{}
  if(!quick&&enoughDisk&&enoughMemory) {
    dockerReady=run('Docker availability','docker',['info','--format','{{.ServerVersion}}'],'Existing Docker only; never installs or starts the daemon',15000,root).ok;
  } else blocked('Container scan prerequisites',quick?'Quick mode: scanner/container checks not run':'Requires Ubuntu memory availability >3 GiB and free disk >10 GiB to protect the live host');
  if(dockerReady) {
    const mounted=['-v',`${source}:/src:ro`];
    const scans=[
      ['Dependency and source secret scan','aquasec/trivy:0.76.2',['fs','--scanners','vuln,secret','--format','json','--severity','HIGH,CRITICAL','--exit-code','1','--skip-dirs','/src/node_modules','/src'],'Current copied source/lockfile only, not Git history, live secrets or all severities'],
      ['Targeted SAST','semgrep/semgrep:1.185.0',['semgrep','scan','--config','/src/scripts/security/sast-rules.yaml','--error','--metrics=off','--json','/src/server','/src/src'],'Three local rules only, not complete source review'],
      ['Terraform configuration scan','bridgecrew/checkov:3.3.26',['--directory','/src/infra','--framework','terraform','--output','json'],'Cloud templates, not the actual deployed VM'],
      ['Kubernetes configuration scan','aquasec/trivy:0.76.2',['config','--format','json','--severity','HIGH,CRITICAL','--exit-code','1','/src/deploy'],'Prepared manifests; Kubernetes is not claimed as deployed'],
    ];
    for(const [name,tool,args,scope] of scans) run(name,'docker',['run',...flags,...mounted,tool,...args],scope,600000,root,[1]);
    const built=run('Disposable application image build','docker',['build','-t',image,source],'Clean source context without .env, backups, .git or production records',900000,root).ok;
    if(built) {
      run('Save tested image','docker',['save',image,'-o',path.join(work,'image.tar')],'Temporary image archive, removed after run',180000,root);
      run('Image vulnerabilities','docker',['run',...flags,'-v',`${path.join(work,'image.tar')}:/image.tar:ro`,'aquasec/trivy:0.76.2','image','--input','/image.tar','--format','json','--severity','HIGH,CRITICAL','--exit-code','1'],'Built candidate only, not deployed PM2 host/package assessment',600000,root,[1]);
      const net=run('Create isolated test network','docker',['network','create','--internal',network],'No host published ports; no external routing from test network',30000,root).ok;
      if(net) {
        const started=run('Start synthetic staging','docker',['run','-d','--name',container,'--network',network,'--cpus','1','--memory','768m','--pids-limit','256','--cap-drop','ALL','--security-opt','no-new-privileges','--read-only','--tmpfs','/tmp:rw,size=64m,mode=1777','--tmpfs','/app/data:rw,size=64m,uid=1000,gid=1000','-e','HOST=0.0.0.0','-e','PAYMENTS_ENABLED=0',image],'Disposable empty SQLite; no production mounts or credentials',30000,root).ok;
        if(started) {
          let ready=false;
          for(let n=0;n<30;n++) {
            const r=spawnSync('docker',['exec',container,'node','-e',"fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],{env,encoding:'utf8',timeout:10000});
            if(r.status===0){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,1000));
          }
          if(ready) {
            run('Real HTTP tenant and role smoke tests','docker',['exec',container,'node','--input-type=module','-e',fs.readFileSync(path.join(source,'scripts/security/staging-smoke.mjs'),'utf8')],'Synthetic two-company admin/manager/staff scenarios; selected endpoints, not a full matrix',120000,root,[1]);
            run('ZAP passive baseline','docker',['run',...flags,'--network',network,'ghcr.io/zaproxy/zaproxy:2.17.0','zap-baseline.py','-t',`http://${container}:3000`,'-m','1','-z','-config autoupdate.checkOnStart=false'],'Only disposable container. Baseline spider/passive rules; no authenticated active attack scan or live-site scanning',600000,root,[1,2]);
          } else blocked('HTTP/ZAP staging checks','Disposable container did not become healthy');
        }
      }
    }
  } else for(const name of ['Dependency and secret scan','SAST','IaC scans','Image scan','Real HTTP staging','ZAP baseline']) blocked(name,'Container prerequisites unavailable or quick mode; no clean result claimed');
  for(const [name,reason] of [
    ['Full ASVS assessment','Requirement applicability, exact mappings, human review and retesting remain required'],
    ['Full role/tenant endpoint matrix','Smoke/regression cases do not cover every endpoint, workflow and role'],
    ['Password recovery/MFA/browser lifecycle','Requires configured identity/recovery flows and interactive staging verification'],
    ['Incident/privacy/retention exercise','Requires owner decisions, actual contact monitoring and exercise evidence'],
    ['GitHub protection and alert settings','Requires account-plan/settings verification; configuration files do not prove enablement'],
    ['TLS protocols/effective firewall/host patch review','Header/listener/rule observations alone do not prove these controls'],
    ['Measured recovery objectives','Requires a timed, representative restore/cutover rehearsal and agreed RPO/RTO'],
  ])blocked(name,reason);
} catch(error) {record('Runner completion','blocked','Unexpected execution failure',{errorType:error?.name||'Error'});}
finally {
  if(dockerReady) {
    for(const args of [['rm','-f',container],['network','rm',network],['image','rm',image]])spawnSync('docker',args,{env,encoding:'utf8',timeout:30000});
  }
  fs.rmSync(work,{recursive:true,force:true});
  report.finishedAt=new Date().toISOString();
  report.status='incomplete';
  report.counts=Object.fromEntries(['passed','findings','blocked'].map(status=>[status,report.checks.filter(check=>check.status===status).length]));
  report.limitations.push('No paid service or new cloud resource created. Scanner downloads/CPU/disk use existing infrastructure. Raw logs are private and must not be posted publicly. Passed applies only to stated scope; all-controls verification remains false.');
  fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log(`\nREPORT: ${path.join(output,'summary.json')}`);
  console.log(`PASSED=${report.counts.passed} FINDINGS=${report.counts.findings} BLOCKED=${report.counts.blocked}`);
  console.log('ALL CONTROLS VERIFIED: NO — see scoped evidence and remaining manual checks.');
  process.exitCode=2;
}
