import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validatePlugin,validateLimits,DEFAULT_LIMITS} from '../src/policy.js';

const u=(n:number)=>{const out:number[]=[];do{let b=n&127;n>>>=7;if(n)b|=128;out.push(b);}while(n);return out;};
const str=(s:string)=>{const b=[...new TextEncoder().encode(s)];return [...u(b.length),...b];};
const section=(id:number,data:number[])=>[id,...u(data.length),...data];
function moduleWithImport(namespace:string,name:string) {
  return new Uint8Array([0,97,115,109,1,0,0,0,...section(1,[1,0x60,0,0]),...section(2,[1,...str(namespace),...str(name),0,0]),...section(3,[1,0]),...section(7,[1,...str('transform'),0,1]),...section(10,[1,2,0,0x0b])]);
}
function moduleWithMemory(flags:number,min:number,max?:number) {
  return new Uint8Array([0,97,115,109,1,0,0,0,...section(1,[1,0x60,0,0]),...section(3,[1,0]),...section(5,[1,flags,...u(min),...(max===undefined?[]:u(max))]),...section(7,[1,...str('transform'),0,0]),...section(10,[1,2,0,0x0b])]);
}

test('compiled sample validates and transforms real input through its declared byte ABI',()=>{
  const binary=fs.readFileSync(new URL('../plugins/uppercase.wasm',import.meta.url));const module=validatePlugin(binary);
  const input=Buffer.from('Invoice abc 123');const memory=new Uint8Array(65536);let output=new Uint8Array();
  // Test-only host implements the declared ABI; runtime execution uses the actual Extism SDK.
  const instance=new WebAssembly.Instance(module,{'extism:host/env':{
    input_length:()=>BigInt(input.length),input_load_u8:(i:bigint)=>input[Number(i)],alloc:()=>0n,
    store_u8:(i:bigint,byte:number)=>{memory[Number(i)]=byte;},
    output_set:(start:bigint,length:bigint)=>{output=memory.slice(Number(start),Number(start+length));},
  }});
  assert.equal((instance.exports.transform as ()=>number)(),0);assert.equal(Buffer.from(output).toString(),'INVOICE ABC 123');
});
test('sandbox escape attempts reject filesystem, process environment, network and arbitrary JS host imports',()=>{
  for(const [namespace,name] of [['wasi_snapshot_preview1','path_open'],['wasi_snapshot_preview1','environ_get'],['env','eval'],['extism:host/env','http_request'],['extism:host/env','config_get']]) {
    const binary=moduleWithImport(namespace,name);assert.equal(WebAssembly.validate(binary),true);assert.throws(()=>validatePlugin(binary),/forbidden host capability/);
  }
});
test('guest memories require small upper bounds and reject shared/unbounded memory',()=>{
  assert.throws(()=>validatePlugin(moduleWithMemory(0,1)),/fixed upper bound/);
  assert.throws(()=>validatePlugin(moduleWithMemory(1,1,1024)),/resource budget/);
  assert.throws(()=>validatePlugin(moduleWithMemory(3,1,2)),/shared and memory64/);
  assert.doesNotThrow(()=>validatePlugin(moduleWithMemory(1,1,2)));
});
test('network and runtime limits are default-deny and reject unsafe allowlists',()=>{
  assert.deepEqual(DEFAULT_LIMITS.allowedHosts,[]);
  for(const host of ['*','*.example.com','localhost','169.254.169.254','metadata.internal','https://example.com','example.com:443'])assert.throws(()=>validateLimits({...DEFAULT_LIMITS,allowedHosts:[host]}));
  assert.deepEqual(validateLimits({...DEFAULT_LIMITS,allowedHosts:['API.EXAMPLE.COM']}).allowedHosts,['api.example.com']);
  assert.throws(()=>validateLimits({...DEFAULT_LIMITS,maxPages:10000}));assert.throws(()=>validateLimits({...DEFAULT_LIMITS,timeoutMs:0}));
});
