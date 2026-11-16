import test from 'node:test';
import assert from 'node:assert/strict';
import {GraphToolService,GraphConflictError} from '../src/service';
import {GraphInputError} from '../src/schema';
import type {GraphTransport,CypherStatement,QueryResult} from '../src/transport';
import type {Principal} from '../../../packages/contracts/src/index';
import {migrateGraph} from '../src/migrate';

const principal:Principal={tenantId:'tenant-a',subject:'actor-a',role:'manager',entitlements:['sales','inventory'],expiresAt:Math.floor(Date.now()/1000)+3600};
function fixture(result:QueryResult={columns:['id','type','status'],data:[{row:['deal-a','Deal','Qualified']}]}) {
  const calls:CypherStatement[][]=[];
  const transport:GraphTransport={async commit(statements){calls.push(statements);return statements.map(()=>result);}};
  return {calls,transport,service:new GraphToolService(transport)};
}

test('shared graph schema rejects extra tenant identity, arbitrary properties and Cypher labels before database access',async()=>{
  const f=fixture();
  for(const params of [{type:'Deal',id:'d',tenantId:'tenant-b'},{type:'Deal) MATCH (n) DELETE n //',id:'d'},{type:'Contact',id:'c',properties:{email:'secret@example.com'}},{type:'Deal',id:'d',status:'Invented'}]) {
    await assert.rejects(f.service.execute(principal,'graph.upsertNode',params),GraphInputError);
  }
  assert.equal(f.calls.length,0);
});

test('node upserts are tenant scoped and only initialize status once',async()=>{
  const f=fixture();await f.service.execute(principal,'graph.upsertNode',{type:'Deal',id:'deal-a',status:'Qualified'});
  const query=f.calls[0][0];assert.match(query.statement,/MERGE \(node:Deal \{tenantId: \$tenantId, id: \$id\}\)/);
  assert.match(query.statement,/ON CREATE SET node.status = \$status/);
  assert.doesNotMatch(query.statement,/ON MATCH SET/);assert.equal(query.parameters!.tenantId,'tenant-a');
  await assert.rejects(f.service.execute({...principal,entitlements:['inventory']},'graph.upsertNode',{type:'Deal',id:'deal-a'}),/Access denied/);
  assert.equal(f.calls.length,1);
});

test('relationship endpoints and every multi-hop node and edge are scoped and permission gated',async()=>{
  const f=fixture({columns:['accountId','supplierId','influencedAccountId'],data:[{row:['account-b','supplier-a','account-a']}]});
  await assert.rejects(f.service.execute(principal,'graph.linkNodes',{type:'INFLUENCES',from:{type:'Account',id:'a'},to:{type:'Contact',id:'c'}}),GraphInputError);
  const result=await f.service.execute(principal,'graph.findInfluencedAccountsSharingSupplier',{contactId:'contact-a',limit:10});
  assert.deepEqual(result,[{accountId:'account-b',supplierId:'supplier-a',influencedAccountId:'account-a'}]);
  const query=f.calls[0][0];assert.equal(query.parameters!.tenantId,'tenant-a');assert.equal(query.parameters!.limit,10);
  assert.equal((query.statement.match(/tenantId: \$tenantId/g)??[]).length,7);
  await assert.rejects(f.service.execute({...principal,entitlements:['sales']},'graph.findInfluencedAccountsSharingSupplier',{contactId:'contact-a'}),/Access denied/);
  assert.equal(f.calls.length,1);
});

test('deal close binds the mutation to tenant actor and request and refuses newer ownership',async()=>{
  const f=fixture({columns:['dealId','requestId','originalStage','status'],data:[{row:['deal-a','request-a','Qualified','Won']}]});
  await f.service.execute(principal,'graph.closeDeal',{dealId:'deal-a',requestId:'request-a'});
  const query=f.calls[0][0];assert.deepEqual(query.parameters,{tenantId:'tenant-a',actorId:'actor-a',dealId:'deal-a',requestId:'request-a'});
  assert.match(query.statement,/existing.actorId = \$actorId/);assert.match(query.statement,/deal.closeRequestId = \$requestId/);assert.match(query.statement,/mutation.originalStage/);
  const absent=fixture({columns:[],data:[]});await assert.rejects(absent.service.execute(principal,'graph.closeDeal',{dealId:'deal-a',requestId:'request-b'}),GraphConflictError);
});

test('compensation persists a tombstone even before forward execution and only restores its own unchanged deal',async()=>{
  const f=fixture({columns:['dealId','requestId','compensated'],data:[{row:['deal-a','request-a',true]}]});
  await f.service.execute(principal,'graph.restoreDeal',{dealId:'deal-a',requestId:'request-a'});
  const query=f.calls[0][0];assert.match(query.statement,/MERGE \(mutation:GraphMutation/);
  assert.match(query.statement,/ON CREATE SET mutation.dealId = \$dealId, mutation.state = 'compensated', mutation.actorId = \$actorId/);
  assert.match(query.statement,/deal.closeRequestId = \$requestId AND deal.status = 'Won'/);
  assert.match(query.statement,/mutation.actorId = \$actorId/);
  const conflict=fixture({columns:[],data:[]});await assert.rejects(conflict.service.execute(principal,'graph.restoreDeal',{dealId:'deal-a',requestId:'request-a'}),GraphConflictError);
});

test('graph migration reads checked-in schema and executes isolated composite constraints',async()=>{
  const f=fixture({columns:[],data:[]});await migrateGraph(f.transport);
  assert.equal(f.calls.length,12);assert.ok(f.calls.every(call=>call.length===1));
  const schema=f.calls.map(call=>call[0].statement).join('\n');
  for(const label of ['Account','Contact','Supplier','Invoice','Ticket','Employee','Product','Deal']) assert.match(schema,new RegExp(`FOR \\(n:${label}\\) REQUIRE \\(n.tenantId, n.id\\) IS UNIQUE`));
  assert.match(schema,/n.tenantId, n.requestId/);
});
