import { createHash } from 'node:crypto';
import { assertEntitled, parseDealCloseInput, parseOpaqueId, parseSanitizedIntent, type DealCloseInput, type Principal, type SanitizedIntent } from '../../../packages/contracts/src/index.js';

export function workflowIdFor(principal:Pick<Principal,'tenantId'|'subject'>,requestId:string):string {
  return `deal-close-${createHash('sha256').update(JSON.stringify([principal.tenantId,principal.subject,parseOpaqueId(requestId)])).digest('hex')}`;
}
export function authorizeIntent(raw:unknown,principal:Principal):SanitizedIntent {
  const intent=parseSanitizedIntent(raw);
  assertEntitled(principal,intent.department);
  if(intent.action==='close_deal') {
    if(intent.department!=='sales'||intent.text!=='close deal') throw new Error('Deal closure belongs to Sales.');
    for(const department of ['sales','inventory','billing'] as const) assertEntitled(principal,department,'manager');
  }
  if(intent.action==='transform') assertEntitled(principal,'security','manager');
  if(intent.text==='find related accounts') {
    assertEntitled(principal,'sales');assertEntitled(principal,'inventory');
  }
  return intent;
}
export function closeInputFor(intent:SanitizedIntent,principal:Principal):DealCloseInput {
  return parseDealCloseInput({tenantId:principal.tenantId,actorId:principal.subject,requestId:intent.requestId,
    dealId:intent.slots.dealId,productId:intent.slots.productId,quantity:intent.slots.quantity});
}
export function assertWorkflowOwner(memo:Record<string,unknown>|undefined,principal:Principal):void {
  if(!memo||memo.tenantId!==principal.tenantId||memo.actorId!==principal.subject) throw new Error('Workflow is unavailable.');
  for(const department of ['sales','inventory','billing'] as const) assertEntitled(principal,department,'manager');
}
