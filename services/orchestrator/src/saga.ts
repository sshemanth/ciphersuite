import type { DealCloseInput } from '../../../packages/contracts/src/index.js';

export interface DealCloseActivities {
  reserveInventory(input: DealCloseInput): Promise<void>;
  releaseInventory(input: DealCloseInput): Promise<void>;
  updateCrmGraph(input: DealCloseInput): Promise<void>;
  restoreCrmGraph(input: DealCloseInput): Promise<void>;
  dispatchBillingInvoice(input: DealCloseInput): Promise<void>;
  voidBillingInvoice(input: DealCloseInput): Promise<void>;
  sendNotification(input: DealCloseInput): Promise<void>;
  deleteNotification(input: DealCloseInput): Promise<void>;
}
export interface DealCloseResult { status: 'COMPLETED'; requestId: string }
export interface CompensationFailure { activity: string; reason: string }
export class SagaFailure extends Error {
  constructor(public readonly failedStep: string, public readonly compensationFailures: CompensationFailure[], options: { cause: unknown }) {
    super(compensationFailures.length ? 'Workflow failed and compensation requires intervention.' : 'Workflow failed; completed business changes were compensated.', options);
    this.name='SagaFailure';
  }
}

/** No clock, I/O, randomness or process globals: safe for deterministic Temporal replay. */
export async function runDealCloseSaga(
  input: DealCloseInput,
  forward: DealCloseActivities,
  rollback: DealCloseActivities = forward,
  nonCancellable: <T>(operation: () => Promise<T>) => Promise<T> = operation => operation(),
): Promise<DealCloseResult> {
  const compensations: Array<{ name: string; run: () => Promise<void> }> = [];
  let failedStep='reserveInventory';
  try {
    // Register first: an activity may commit remotely and lose its success response.
    compensations.push({name:'releaseInventory',run:()=>rollback.releaseInventory(input)});
    await forward.reserveInventory(input);
    failedStep='updateCrmGraph';
    compensations.push({name:'restoreCrmGraph',run:()=>rollback.restoreCrmGraph(input)});
    await forward.updateCrmGraph(input);
    failedStep='dispatchBillingInvoice';
    compensations.push({name:'voidBillingInvoice',run:()=>rollback.voidBillingInvoice(input)});
    await forward.dispatchBillingInvoice(input);
    failedStep='sendNotification';
    compensations.push({name:'deleteNotification',run:()=>rollback.deleteNotification(input)});
    await forward.sendNotification(input);
    return {status:'COMPLETED',requestId:input.requestId};
  } catch(cause) {
    const failures: CompensationFailure[]=[];
    await nonCancellable(async()=>{
      for(const compensation of compensations.reverse()) {
        try { await compensation.run(); }
        catch { failures.push({activity:compensation.name,reason:'Compensation exhausted its retry policy.'}); }
      }
    });
    throw new SagaFailure(failedStep,failures,{cause});
  }
}
