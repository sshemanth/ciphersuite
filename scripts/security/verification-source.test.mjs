import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { snapshotVerificationSource, prepareScannerArchive } from './verification-source.mjs';

test('verification context includes server entrypoint and remains readable under restrictive umask',()=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'cs-context-test-'));
  const old=process.umask(0o077);
  try {
    const root=path.join(work,'root');fs.mkdirSync(root);
    const files=['server.ts','Dockerfile','package.json','package-lock.json','index.html','tsconfig.json','server/app.ts','scripts/security/sast-rules.yaml','.env','src/.env.local','data/bizsuite.db'];
    for(const file of files){const target=path.join(root,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,'synthetic fixture');}
    const destination=path.join(work,'copy');const result=snapshotVerificationSource(root,destination,files);
    assert.ok(result.copiedFiles>=8);
    assert.equal(fs.readFileSync(path.join(destination,'server.ts'),'utf8'),'synthetic fixture');
    for(const dir of ['', 'server', 'scripts', 'scripts/security'])assert.equal(fs.statSync(path.join(destination,dir)).mode&0o777,0o755);
    assert.equal(fs.statSync(path.join(destination,'scripts/security/sast-rules.yaml')).mode&0o777,0o644);
    assert.equal(fs.statSync(work).mode&0o777,0o700);
    for(const privateFile of ['.env','src/.env.local','data/bizsuite.db'])assert.equal(fs.existsSync(path.join(destination,privateFile)),false);
    assert.ok([0o700, 0o755, 0o775].includes(fs.statSync(path.join(root,'server')).mode&0o777));
  }finally{process.umask(old);fs.rmSync(work,{recursive:true,force:true});}
});

test('verification fails closed before Docker if its server entrypoint is missing',()=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'cs-context-test-'));
  try{assert.throws(()=>snapshotVerificationSource(work,path.join(work,'copy'),[]),/missing server.ts/);}
  finally{fs.rmSync(work,{recursive:true,force:true});}
});


test('scanner image archive is readable while its host temporary parent stays private',()=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'cs-archive-test-'));
  try{
    const archive=path.join(work,'image.tar');fs.writeFileSync(archive,'synthetic',{mode:0o600});
    prepareScannerArchive(archive);
    assert.equal(fs.statSync(archive).mode&0o777,0o644);
    assert.equal(fs.statSync(work).mode&0o777,0o700);
    const link=path.join(work,'link.tar');fs.symlinkSync(archive,link);
    assert.throws(()=>prepareScannerArchive(link),/regular/);
  }finally{fs.rmSync(work,{recursive:true,force:true});}
});
