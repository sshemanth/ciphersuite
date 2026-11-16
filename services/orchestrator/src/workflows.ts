import { proxyActivities, CancellationScope, ActivityCancellationType, ApplicationFailure, isCancellation } from '@temporalio/workflow';
import { parseDealCloseInput, type DealCloseInput } from '../../../packages/contracts/src/index.js';
import { runDealCloseSaga, SagaFailure, type DealCloseActivities, type DealCloseResult } from './saga.js';

const forward=proxyActivities<DealCloseActivities>({
  startToCloseTimeout:'30 seconds', scheduleToCloseTimeout:'5 minutes',
  cancellationType:ActivityCancellationType.WAIT_CANCELLATION_COMPLETED,
  retry:{initialInterval:'1 second',maximumInterval:'30 seconds',maximumAttempts:5},
});
const rollback=proxyActivities<DealCloseActivities>({
  startToCloseTimeout:'30 seconds', scheduleToCloseTimeout:'30 minutes',
  cancellationType:ActivityCancellationType.WAIT_CANCELLATION_COMPLETED,
  retry:{initialInterval:'1 second',maximumInterval:'1 minute',maximumAttempts:20},
});

export async function autonomousDealCloseWorkflow(input:DealCloseInput):Promise<DealCloseResult> {
  input=parseDealCloseInput(input);
  try { return await runDealCloseSaga(input,forward,rollback,operation=>CancellationScope.nonCancellable(operation)); }
  catch(error) {
    if(error instanceof SagaFailure && !error.compensationFailures.length && isCancellation(error.cause)) throw error.cause;
    if(error instanceof SagaFailure) throw ApplicationFailure.create({
      message:error.message,type:error.compensationFailures.length?'SagaCompensationFailure':'DealCloseRolledBack',nonRetryable:true,
      details:[{requestId:input.requestId,failedStep:error.failedStep,compensationFailures:error.compensationFailures}],
    });
    throw error;
  }
}
