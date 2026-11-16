import { heartbeat, ApplicationFailure } from '@temporalio/activity';
import { parseDealCloseInput, type DealCloseInput, type Principal } from '../../../packages/contracts/src/index.js';
import { signPrincipalToken } from '../../../packages/contracts/src/node.js';
import type { DealCloseActivities } from './saga.js';

interface Config { erpUrl:string;graphUrl:string;serviceAuthSecret:string|Uint8Array;timeoutMs?:number }
function endpoint(raw:string):URL {
  const url=new URL(raw);
  if(url.username||url.password||!['http:','https:'].includes(url.protocol)) throw new Error('Invalid internal service URL.');
  return url;
}
/** Only identity/opaque references enter history. A new expiring token is minted for each activity attempt. */
export function createActivities(config:Config):DealCloseActivities {
  const erp=endpoint(config.erpUrl);const graph=endpoint(config.graphUrl);
  if(Buffer.byteLength(config.serviceAuthSecret)<32) throw new Error('A service signing key of at least 32 bytes is required.');
  const headers=(input:DealCloseInput)=>{
    const principal:Principal={tenantId:input.tenantId,subject:input.actorId,role:'manager',
      entitlements:['sales','inventory','billing'],expiresAt:Math.floor(Date.now()/1000)+60};
    return {'Content-Type':'application/json',Authorization:`Bearer ${signPrincipalToken(principal,config.serviceAuthSecret)}`};
  };
  const post=async(url:URL,body:unknown,input:DealCloseInput)=>{
    parseDealCloseInput(input);heartbeat({requestId:input.requestId});
    const response=await fetch(url,{method:'POST',headers:headers(input),body:JSON.stringify(body),
      redirect:'error',signal:AbortSignal.timeout(config.timeoutMs??20_000)});
    if(!response.ok) throw ApplicationFailure.create({message:'A business service rejected the workflow activity.',
      type:`BusinessServiceHTTP${response.status}`,nonRetryable:[400,401,403,404,409,422].includes(response.status)});
    const raw=await response.text();if(raw.length>128_000) throw new Error('Oversized business service response.');
    return raw?JSON.parse(raw) as Record<string,unknown>:{};
  };
  const erpOperation=async(operation:string,input:DealCloseInput)=>{await post(new URL('/api/platform/activity',erp),{operation,input},input);};
  const graphOperation=async(method:string,input:DealCloseInput)=>{
    const result=await post(new URL('/rpc',graph),{jsonrpc:'2.0',id:input.requestId,method,params:{dealId:input.dealId,requestId:input.requestId}},input);
    if(result.error) throw new Error('Graph activity failed.');
  };
  return {
    reserveInventory:input=>erpOperation('reserveInventory',input),
    releaseInventory:input=>erpOperation('releaseInventory',input),
    updateCrmGraph:async input=>{
      // The ERP reservation validates the actual tenant deal before projecting its ID/state.
      const reservation=await post(new URL('/api/platform/activity',erp),{operation:'reserveInventory',input},input);
      const allowedStages=['Lead','Qualified','Proposal','Negotiation','Won','Lost'];
      if(typeof reservation.dealStage!=='string'||!allowedStages.includes(reservation.dealStage)) throw new Error('ERP returned an invalid deal stage.');
      // Projection only initializes a missing graph node; it cannot overwrite a newer stage.
      const projected=await post(new URL('/rpc',graph),{jsonrpc:'2.0',id:input.requestId,method:'graph.upsertNode',params:{type:'Deal',id:input.dealId,status:reservation.dealStage}},input);
      if(projected.error) throw new Error('Graph projection failed.');
      await graphOperation('graph.closeDeal',input);await erpOperation('markDealWon',input);
    },
    restoreCrmGraph:async input=>{
      // Attempt both independent compensations even if one service is unavailable.
      const results=await Promise.allSettled([graphOperation('graph.restoreDeal',input),erpOperation('restoreDeal',input)]);
      if(results.some(result=>result.status==='rejected')) throw new Error('Graph/CRM compensation is incomplete.');
    },
    dispatchBillingInvoice:input=>erpOperation('createInvoice',input),
    voidBillingInvoice:input=>erpOperation('voidInvoice',input),
    sendNotification:input=>erpOperation('notify',input),
    deleteNotification:input=>erpOperation('deleteNotification',input),
  };
}
