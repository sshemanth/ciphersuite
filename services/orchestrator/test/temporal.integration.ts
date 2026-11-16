import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { ApplicationFailure } from '@temporalio/activity';
import type { DealCloseActivities } from '../src/saga.ts';

// Explicit integration command: no skip or substitute runtime if Temporal cannot start.
test('Temporal executes the real workflow and compensates a permanent billing failure', {timeout:120_000}, async()=>{
  const environment=await TestWorkflowEnvironment.createTimeSkipping();
  const state={stock:10,stage:'Qualified',invoices:0};const events:string[]=[];
  const activities:DealCloseActivities={
    async reserveInventory(){state.stock-=3;events.push('reserve');},
    async releaseInventory(){state.stock=10;events.push('release');},
    async updateCrmGraph(){state.stage='Won';events.push('graph');},
    async restoreCrmGraph(){state.stage='Qualified';events.push('restore');},
    async dispatchBillingInvoice(){state.invoices++;events.push('invoice');throw ApplicationFailure.nonRetryable('Billing failed','BillingFailure');},
    async voidBillingInvoice(){state.invoices=0;events.push('void');},
    async sendNotification(){events.push('notify');},
    async deleteNotification(){events.push('deleteNotification');},
  };
  try {
    const worker=await Worker.create({connection:environment.nativeConnection,namespace:'default',taskQueue:'deal-close-test',
      workflowsPath:fileURLToPath(new URL('../src/workflows.ts',import.meta.url)),activities});
    await assert.rejects(worker.runUntil(environment.client.workflow.execute('autonomousDealCloseWorkflow',{
      workflowId:'deal-close-rollback-integration',taskQueue:'deal-close-test',args:[{tenantId:'tenant-a',actorId:'actor-a',requestId:'request-a',dealId:'deal-a',productId:'product-a',quantity:3}],
    })));
    assert.deepEqual(state,{stock:10,stage:'Qualified',invoices:0});
    assert.deepEqual(events,['reserve','graph','invoice','void','restore','release']);
  } finally {await environment.teardown();}
});
