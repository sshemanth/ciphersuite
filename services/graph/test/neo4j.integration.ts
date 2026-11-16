import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readGraphConfiguration} from '../src/config';
import {migrateGraph} from '../src/migrate';
import {GraphToolService} from '../src/service';
import type {Principal} from '../../../packages/contracts/src/index';

// This is a real database integration test, deliberately separate from offline tests.
// Credentials must point at a disposable Neo4j database. No implicit skip or in-memory replacement.
if(process.env.GRAPH_INTEGRATION!=='1') throw new Error('Set GRAPH_INTEGRATION=1 and configure Neo4j secret files to run live graph verification.');
const {transport}=readGraphConfiguration();
const service=new GraphToolService(transport);
const tenantId=`graph-integration-${randomUUID()}`;
const foreignTenant=`graph-foreign-${randomUUID()}`;
const principal:Principal={tenantId,subject:'integration-actor',role:'manager',entitlements:['sales','inventory'],expiresAt:Math.floor(Date.now()/1000)+300};

test('real Neo4j migrates, traverses tenant-isolated relationships and durably compensates deal mutations',async()=>{
  await migrateGraph(transport);
  const rpc=(method:string,params:unknown,user=principal)=>service.execute(user,method,params);
  try {
    for(const node of [{type:'Contact',id:'contact-a'},{type:'Account',id:'account-a'},{type:'Account',id:'account-b'},{type:'Supplier',id:'supplier-a'},{type:'Deal',id:'deal-a',status:'Lead'},{type:'Deal',id:'deal-late',status:'Qualified'}]) await rpc('graph.upsertNode',node);
    for(const edge of [
      {type:'INFLUENCES',from:{type:'Contact',id:'contact-a'},to:{type:'Account',id:'account-a'}},
      {type:'BUYS_FROM',from:{type:'Account',id:'account-a'},to:{type:'Supplier',id:'supplier-a'}},
      {type:'BUYS_FROM',from:{type:'Account',id:'account-b'},to:{type:'Supplier',id:'supplier-a'}},
    ]) await rpc('graph.linkNodes',edge);
    const related=await rpc('graph.findInfluencedAccountsSharingSupplier',{contactId:'contact-a',limit:10});
    assert.deepEqual(related,[{accountId:'account-b',supplierId:'supplier-a',influencedAccountId:'account-a'}]);
    assert.deepEqual(await rpc('graph.findInfluencedAccountsSharingSupplier',{contactId:'contact-a'}, {...principal,tenantId:foreignTenant}),[]);
    const applied=await rpc('graph.closeDeal',{dealId:'deal-a',requestId:'close-a'});
    assert.equal((applied as {status:string}).status,'Won');
    assert.deepEqual(await rpc('graph.closeDeal',{dealId:'deal-a',requestId:'close-a'}),applied);
    await assert.rejects(rpc('graph.closeDeal',{dealId:'deal-a',requestId:'other-close'}));
    await assert.rejects(rpc('graph.restoreDeal',{dealId:'deal-a',requestId:'close-a'},{...principal,subject:'different-actor'}));
    await rpc('graph.restoreDeal',{dealId:'deal-a',requestId:'close-a'});
    await rpc('graph.restoreDeal',{dealId:'deal-a',requestId:'close-a'});
    await assert.rejects(rpc('graph.closeDeal',{dealId:'deal-a',requestId:'close-a'}));
    const restored=await transport.commit([{statement:'MATCH (d:Deal {tenantId:$tenantId,id:$id}) RETURN d.status AS status',parameters:{tenantId,id:'deal-a'}}]);
    assert.equal(restored[0].data[0].row[0],'Lead');
    await rpc('graph.restoreDeal',{dealId:'deal-late',requestId:'late-a'});
    await assert.rejects(rpc('graph.closeDeal',{dealId:'deal-late',requestId:'late-a'}));
  }finally{
    await transport.commit([{statement:'MATCH (n {tenantId:$tenantId}) DETACH DELETE n',parameters:{tenantId}}]);
    await transport.commit([{statement:'MATCH (n {tenantId:$tenantId}) DETACH DELETE n',parameters:{tenantId:foreignTenant}}]);
  }
});
