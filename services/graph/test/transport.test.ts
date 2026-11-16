import test from 'node:test';
import assert from 'node:assert/strict';
import {Neo4jHttpTransport} from '../src/transport';

test('Neo4j transport allows only configured private HTTP hosts and fixed transactional paths',async()=>{
  assert.throws(()=>new Neo4jHttpTransport('http://attacker.example','neo4j','secret'),/HTTPS/);
  assert.throws(()=>new Neo4jHttpTransport('https://user:password@example.com','neo4j','secret'),/configuration/);
  assert.throws(()=>new Neo4jHttpTransport('http://neo4j:7474','neo4j','secret','../../system'),/configuration/);
  const original=globalThis.fetch;
  let requestUrl='';let request:RequestInit|undefined;
  globalThis.fetch=async(url,init)=>{requestUrl=String(url);request=init;return new Response(JSON.stringify({results:[{columns:['ready'],data:[{row:[1]}]}],errors:[]}));};
  try {
    const transport=new Neo4jHttpTransport('http://neo4j:7474/untrusted?x=1','neo4j','secret');
    const result=await transport.commit([{statement:'RETURN $value AS ready',parameters:{value:1}}]);
    assert.equal(requestUrl,'http://neo4j:7474/db/neo4j/tx/commit');assert.equal(request!.redirect,'error');assert.equal(result[0].data[0].row[0],1);
    assert.equal(JSON.parse(String(request!.body)).statements[0].parameters.value,1);
    globalThis.fetch=async()=>new Response(JSON.stringify({results:[],errors:[{code:'Neo.ClientError.Statement.SyntaxError',message:'Private schema detail'}]}));
    await assert.rejects(transport.commit([{statement:'RETURN 1'}]),/rejected/);
  }finally{globalThis.fetch=original;}
});

test('Neo4j transport bounds transaction and response sizes',async()=>{
  const original=globalThis.fetch;const transport=new Neo4jHttpTransport('http://neo4j:7474','neo4j','secret');
  try {
    await assert.rejects(transport.commit([]),/size/);
    await assert.rejects(transport.commit(Array.from({length:33},()=>({statement:'RETURN 1'}))),/size/);
    globalThis.fetch=async()=>new Response('x'.repeat(2_000_001));
    await assert.rejects(transport.commit([{statement:'RETURN 1'}]),/exceeds limit/);
  }finally{globalThis.fetch=original;}
});
