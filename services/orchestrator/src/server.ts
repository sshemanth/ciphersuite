import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { ContractError, assertEntitled, parseGraphTraversalParams, type Principal } from '../../../packages/contracts/src/index.js';
import { verifyPrincipalToken } from '../../../packages/contracts/src/node.js';
import { authorizeIntent, closeInputFor } from './authorization.js';
import type { OrchestratorConfig } from './config.js';
import type { WorkflowGateway } from './client.js';

export function createOrchestratorApp(config:OrchestratorConfig,gateway:WorkflowGateway) {
  const app=express();app.disable('x-powered-by');app.use(express.json({limit:'16kb'}));
  const limits=new Map<string,{count:number;until:number}>();
  app.use((_req,res,next)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");next();
  });
  app.get('/healthz',(_req,res)=>res.json({status:'ready',service:'orchestrator'}));
  app.use((req:Request,res:Response,next:NextFunction)=>{
    try {
      const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization??'')?.[1];
      if(!token) {res.status(401).json({error:'Authentication required.'});return;}
      const principal=verifyPrincipalToken(token,config.key);res.locals.principal=principal;
      const id=JSON.stringify([principal.tenantId,principal.subject]);const now=Date.now();
      let limit=limits.get(id);
      if(!limit||limit.until<=now) {
        if(limits.size>=10_000) for(const [key,value] of limits) if(value.until<=now) limits.delete(key);
        if(!limit&&limits.size>=10_000) {res.status(429).json({error:'Request capacity exceeded.'});return;}
        limit={count:0,until:now+60_000};limits.set(id,limit);
      }
      if(++limit.count>60) {res.setHeader('Retry-After','60');res.status(429).json({error:'Request limit exceeded.'});return;}
      if(limits.size>10_000) for(const [key,value] of limits) if(value.until<=now) limits.delete(key);
      next();
    } catch {res.status(401).json({error:'Invalid or expired authentication.'});}
  });
  const forward=async(url:URL,req:Request,method='GET',body?:unknown)=>{
    const response=await fetch(url,{method,headers:{Authorization:req.headers.authorization!,'Content-Type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(20_000)});
    if(!response.ok) throw new Error('An authorized business service is unavailable.');
    const text=await response.text();if(text.length>256_000) throw new Error('Service response exceeded its bound.');return JSON.parse(text);
  };
  app.post('/intents',(req,res,next)=>void(async()=>{
    const principal=res.locals.principal as Principal;const intent=authorizeIntent(req.body,principal);
    if(intent.action==='close_deal') {res.status(202).json(await gateway.start(closeInputFor(intent,principal),principal));return;}
    if(intent.action==='transform') {
      const pluginId=intent.slots.pluginId;
      if(pluginId!=='uppercase-v1'||intent.text!=='transform data') throw new ContractError('Unknown registered transformation.');
      const result=await forward(new URL('/rpc',config.sandboxUrl),req,'POST',{
        jsonrpc:'2.0',id:intent.requestId,method:'sandbox.transform',
        params:{department:intent.department,pluginId,input:JSON.stringify(intent.slots),entrypoint:'transform'},
      });
      if(result.error) throw new Error('Sandbox transformation failed its execution policy.');
      res.json({requestId:intent.requestId,department:intent.department,result:result.result});return;
    }
    if(intent.text==='find related accounts') {
      const params=parseGraphTraversalParams({contactId:intent.slots.contactId,
        ...(intent.slots.limit===undefined?{}:{limit:intent.slots.limit})});
      const result=await forward(new URL('/rpc',config.graphUrl),req,'POST',{jsonrpc:'2.0',id:intent.requestId,method:'graph.findInfluencedAccountsSharingSupplier',params});
      if(result.error) throw new Error('The graph traversal could not complete.');
      res.json({requestId:intent.requestId,department:intent.department,records:result.result});return;
    }
    assertEntitled(principal,intent.department);
    const url=new URL('/api/platform/service-records',config.erpUrl);url.searchParams.set('department',intent.department);
    res.json(await forward(url,req));
  })().catch(next));
  app.get('/workflows/:id',(req,res,next)=>void(async()=>{
    try {res.json(await gateway.status(String(req.params.id),res.locals.principal as Principal));}
    catch {res.status(404).json({error:'Workflow is unavailable to your account.'});}
  })().catch(next));
  app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
    if(error instanceof ContractError || error instanceof SyntaxError) {res.status(400).json({error:'Invalid or unauthorized request.'});return;}
    res.status(503).json({error:'The request could not be completed. Retry using the same request identifier.'});
  });
  return app;
}
