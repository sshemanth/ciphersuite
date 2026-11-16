import test from 'node:test';
import assert from 'node:assert/strict';
import {createGraphApp} from '../src/app';
import {registerTestApp,testFetch} from '../../../server/testSupport';
import {signPrincipalToken} from '../../../packages/contracts/src/node';
import type {Principal} from '../../../packages/contracts/src/index';
import type {GraphTransport} from '../src/transport';

const key=Buffer.from('graph-test-key-minimum-32-bytes-long');
const principal:Principal={tenantId:'tenant-a',subject:'actor-a',role:'manager',entitlements:['sales','inventory'],expiresAt:Math.floor(Date.now()/1000)+300};

test('graph HTTP service authenticates before database access and handles permission/input errors without disclosure',async()=>{
  let calls=0;
  const transport:GraphTransport={async commit(statements){calls++;return statements.map(()=>({columns:['id','type','status'],data:[{row:['deal-a','Deal','Qualified']}]}));}};
  const {baseUrl,unregister}=registerTestApp(createGraphApp(transport,key));
  const request=(token:string,params:unknown)=>testFetch(`${baseUrl}/rpc`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({jsonrpc:'2.0',id:'rpc-1',method:'graph.upsertNode',params})});
  try {
    const unauthenticated=await request('',{type:'Deal',id:'deal-a'});assert.equal(unauthenticated.status,401);assert.equal(calls,0);
    const forbidden=await request(signPrincipalToken({...principal,entitlements:['inventory']},key),{type:'Deal',id:'deal-a'});assert.equal(forbidden.status,403);assert.equal(calls,0);
    const invalid=await request(signPrincipalToken(principal,key),{type:'Deal',id:'deal-a',tenantId:'other'});assert.equal(invalid.status,400);assert.equal(calls,0);
    const valid=await request(signPrincipalToken(principal,key),{type:'Deal',id:'deal-a',status:'Lead'});assert.equal(valid.status,200);assert.equal(calls,1);
    assert.equal((await valid.json()).result.id,'deal-a');
    const tampered=signPrincipalToken(principal,key).replace(/.$/,'!');assert.equal((await request(tampered,{type:'Deal',id:'deal-a'})).status,401);assert.equal(calls,1);
  }finally{unregister();}
});
