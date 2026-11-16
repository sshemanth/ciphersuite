import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  DEPARTMENTS, assertEntitled, parsePrincipal, parseSanitizedIntent, parseDealCloseInput,
  parseGraphNode, parseGraphEdge, parseGraphTraversal, parseJsonRpcRequest, type Principal,
} from '../src/index.ts';
import { signPrincipalToken, verifyPrincipalToken } from '../src/node.ts';
const principal:Principal={tenantId:'tenant-1',subject:'user-1',role:'admin',entitlements:[...DEPARTMENTS],expiresAt:2000};
const secret='test-only-key-with-at-least-32-bytes';

test('seven departments are explicit entitlements even for administrators',()=>{
  assert.equal(DEPARTMENTS.length,7);
  for(const department of DEPARTMENTS) assert.doesNotThrow(()=>assertEntitled(principal,department,'staff',1000));
  assert.throws(()=>assertEntitled({...principal,entitlements:['sales']},'billing','staff',1000));
  assert.throws(()=>assertEntitled({...principal,role:'staff'},'security','admin',1000));
  assert.throws(()=>assertEntitled(principal,'sales','staff',2000));
  assert.throws(()=>parsePrincipal({...principal,entitlements:['sales','sales']}));
  assert.throws(()=>parsePrincipal({...principal,tenantId:'tenant-1',role:'superadmin'}));
});
test('sanitized intent rejects free text, personal fields, financial values, scope injection and extra fields',()=>{
  const good={version:1,requestId:'request-1',department:'sales',action:'close_deal',text:'close deal',slots:{dealId:'deal-1',productId:'product-1',quantity:2,name:'[PII_NAME_1]',email:'[PII_EMAIL_1]',amount:'[PII_MONEY_1]'}};
  assert.deepEqual(parseSanitizedIntent(good),good);
  for(const input of [
    {...good,text:'close deal for Jane Smith'}, {...good,text:'email jane@example.com'},
    {...good,slots:{email:'jane@example.com'}},{...good,slots:{amount:100}},
    {...good,slots:{customerName:'Jane Smith'}},{...good,slots:{note:'jane smith'}},
    {...good,slots:{quantity:-1}},{...good,slots:{quantity:NaN}},
    {...good,slots:{tenantId:'other'}},{...good,role:'admin'},
  ]) assert.throws(()=>parseSanitizedIntent(input));
});
test('deal-close only contains opaque IDs and bounded quantity',()=>{
  const value={tenantId:'tenant-1',actorId:'user-1',requestId:'req-1',dealId:'deal-1',productId:'product-1',quantity:3};
  assert.deepEqual(parseDealCloseInput(value),value);
  assert.throws(()=>parseDealCloseInput({...value,quantity:1.1}));
  assert.throws(()=>parseDealCloseInput({...value,quantity:0}));
  assert.throws(()=>parseDealCloseInput({...value,amount:999}));
});
test('graph schemas enforce labels, reserved property boundaries and traversal bounds',()=>{
  assert.deepEqual(parseGraphNode({tenantId:'tenant-1',id:'contact-1',type:'Contact',properties:{display:'[PII_NAME_1]'}}).type,'Contact');
  assert.throws(()=>parseGraphNode({tenantId:'tenant-1',id:'contact-1',type:'Contact',properties:{tenantId:'other'}}));
  assert.throws(()=>parseGraphNode({tenantId:'tenant-1',id:'contact-1',type:'Unknown',properties:{}}));
  const edge={tenantId:'tenant-1',id:'edge-1',type:'INFLUENCES',from:{type:'Contact',id:'contact-1'},to:{type:'Account',id:'account-1'}};
  assert.deepEqual(parseGraphEdge(edge),edge);
  assert.throws(()=>parseGraphEdge({...edge,type:'INJECTED'}));
  assert.deepEqual(parseGraphTraversal({contactId:'contact-1'}),{contactId:'contact-1',maxHops:4,limit:25});
  assert.throws(()=>parseGraphTraversal({contactId:'contact-1',maxHops:5}));
  assert.throws(()=>parseGraphTraversal({contactId:'contact-1',limit:101}));
});
test('JSON-RPC only accepts known bounded requests',()=>{
  const request={jsonrpc:'2.0',id:'rpc-1',method:'graph.findInfluencedAccountsSharingSupplier',params:{contactId:'contact-1'}};
  assert.deepEqual(parseJsonRpcRequest(request),request);
  assert.throws(()=>parseJsonRpcRequest({...request,method:'eval'}));
  assert.throws(()=>parseJsonRpcRequest({...request,id:[] }));
});
test('signed sessions validate signature, expiry, algorithm, issuer and audience',()=>{
  const token=signPrincipalToken(principal,secret,{now:1000});
  assert.deepEqual(verifyPrincipalToken(token,secret,{now:1000}),principal);
  assert.throws(()=>verifyPrincipalToken(token,'another-key-that-is-at-least-32-bytes',{now:1000}));
  assert.throws(()=>verifyPrincipalToken(token,secret,{now:2000}));
  assert.throws(()=>verifyPrincipalToken(token,secret,{now:1000,audience:'different'}));
  assert.throws(()=>verifyPrincipalToken(token,secret,{now:1000,issuer:'different'}));
  assert.throws(()=>signPrincipalToken(principal,'short',{now:1000}));
  assert.throws(()=>signPrincipalToken({...principal,expiresAt:10000},secret,{now:1000}));
  const parts=token.split('.');const header=Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url');
  const signature=createHmac('sha256',secret).update(`${header}.${parts[1]}`).digest('base64url');
  assert.throws(()=>verifyPrincipalToken(`${header}.${parts[1]}.${signature}`,secret,{now:1000}));
});

test('public graph RPC payloads reject client tenant fields, arbitrary properties, invalid edge endpoints and non-fixed traversal',async()=>{
  const {parseGraphUpsertParams,parseGraphLinkParams,parseGraphTraversalParams,parseGraphMutationParams}=await import('../src/index.ts');
  assert.deepEqual(parseGraphUpsertParams({type:'Contact',id:'contact-1',status:'active'}),{type:'Contact',id:'contact-1',status:'active'});
  assert.throws(()=>parseGraphUpsertParams({type:'Contact',id:'contact-1',tenantId:'other'}));
  assert.throws(()=>parseGraphUpsertParams({type:'Contact',id:'contact-1',properties:{name:'Jane'}}));
  assert.throws(()=>parseGraphUpsertParams({type:'Contact',id:'contact-1',status:'Injected status'}));
  assert.deepEqual(parseGraphLinkParams({type:'INFLUENCES',from:{type:'Contact',id:'contact-1'},to:{type:'Account',id:'account-1'}}).type,'INFLUENCES');
  assert.throws(()=>parseGraphLinkParams({type:'INFLUENCES',from:{type:'Supplier',id:'supplier-1'},to:{type:'Account',id:'account-1'}}));
  assert.deepEqual(parseGraphTraversalParams({contactId:'contact-1'}),{contactId:'contact-1',limit:25});
  assert.throws(()=>parseGraphTraversalParams({contactId:'contact-1',maxHops:100}));
  assert.deepEqual(parseGraphMutationParams({dealId:'deal-1',requestId:'request-1'}),{dealId:'deal-1',requestId:'request-1'});
  assert.throws(()=>parseGraphMutationParams({dealId:'deal-1',requestId:'request-1',tenantId:'other'}));
});

test('canonical command and declared intent action must match',()=>{
  const base={version:1,requestId:'req-1',department:'sales',action:'query',text:'list records',slots:{}};
  assert.throws(()=>parseSanitizedIntent({...base,action:'close_deal'}));
  assert.throws(()=>parseSanitizedIntent({...base,text:'close deal'}));
  assert.throws(()=>parseSanitizedIntent({...base,action:'transform'}));
});

test('published graph RPC schemas and runtime validators remain aligned',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {GRAPH_EDGE_TYPES,GRAPH_STATUSES,GRAPH_RPC_METHODS,parseGraphRpcRequest}=await import('../src/index.ts');
  const openapi=JSON.parse(await readFile(new URL('../openapi.json',import.meta.url),'utf8'));
  const rpc=JSON.parse(await readFile(new URL('../json-rpc.schema.json',import.meta.url),'utf8'));
  assert.deepEqual(openapi.components.schemas.Department.enum,[...DEPARTMENTS]);
  assert.deepEqual(openapi.components.schemas.GraphEdge.properties.type.enum,[...GRAPH_EDGE_TYPES]);
  assert.deepEqual(openapi.components.schemas.GraphUpsertParams.properties.status.enum,[...GRAPH_STATUSES]);
  assert.equal(rpc.$defs.GraphRequest.oneOf.length,GRAPH_RPC_METHODS.length);
  const request={jsonrpc:'2.0',id:'rpc-1',method:'graph.upsertNode',params:{type:'Deal',id:'deal-1',status:'Lead'}};
  assert.deepEqual(parseGraphRpcRequest(request),request);
  assert.throws(()=>parseGraphRpcRequest({...request,params:{...request.params,tenantId:'other'}}));
  assert.throws(()=>parseGraphRpcRequest({...request,method:'graph.traverse'}));
  const visit=(value:unknown)=>{
    if(Array.isArray(value)) {value.forEach(visit);return;}
    if(!value||typeof value!=='object') return;
    for(const [key,item] of Object.entries(value)) {
      if(key==='$ref'&&typeof item==='string'&&item.startsWith('#/$defs/')) assert.ok(rpc.$defs[item.slice('#/$defs/'.length)],`Missing schema reference ${item}`);
      else visit(item);
    }
  };
  visit(rpc);
});
