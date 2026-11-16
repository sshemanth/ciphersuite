import test from 'node:test';
import assert from 'node:assert/strict';
import { runDealCloseSaga, SagaFailure, type DealCloseActivities } from '../src/saga.ts';

const input={tenantId:'tenant-a',actorId:'actor-a',requestId:'request-a',dealId:'deal-a',productId:'product-a',quantity:3};
function fixture(failAt?:string,compensationFails?:string) {
  const events:string[]=[];const state={stock:10,stage:'Qualified',invoices:0,notifications:0};
  const actions:DealCloseActivities={
    async reserveInventory(){events.push('reserve');state.stock-=3;if(failAt==='reserve')throw new Error('Lost reservation response');},
    async releaseInventory(){events.push('release');if(compensationFails==='release')throw new Error('Inventory unavailable');state.stock=10;},
    async updateCrmGraph(){events.push('graph');state.stage='Won';if(failAt==='graph')throw new Error('Lost graph response');},
    async restoreCrmGraph(){events.push('restore');if(compensationFails==='restore')throw new Error('Graph unavailable');state.stage='Qualified';},
    async dispatchBillingInvoice(){events.push('invoice');state.invoices++;if(failAt==='invoice')throw new Error('Billing failed after committing');},
    async voidBillingInvoice(){events.push('void');state.invoices=0;},
    async sendNotification(){events.push('notify');state.notifications++;if(failAt==='notify')throw new Error('Lost notification response');},
    async deleteNotification(){events.push('deleteNotification');state.notifications=0;},
  };
  return {actions,state,events};
}

test('deal close completes inventory, graph, billing and notification in order',async()=>{
  const fixtureState=fixture();const result=await runDealCloseSaga(input,fixtureState.actions);
  assert.deepEqual(result,{status:'COMPLETED',requestId:'request-a'});
  assert.deepEqual(fixtureState.events,['reserve','graph','invoice','notify']);
  assert.deepEqual(fixtureState.state,{stock:7,stage:'Won',invoices:1,notifications:1});
});

test('billing failure rolls back graph and inventory, including a committed invoice with lost response',async()=>{
  const f=fixture('invoice');let uncancellable=false;
  await assert.rejects(runDealCloseSaga(input,f.actions,f.actions,async operation=>{uncancellable=true;return operation();}),error=>{
    assert.ok(error instanceof SagaFailure);assert.equal(error.failedStep,'dispatchBillingInvoice');assert.deepEqual(error.compensationFailures,[]);return true;
  });
  assert.equal(uncancellable,true);assert.deepEqual(f.events,['reserve','graph','invoice','void','restore','release']);
  assert.deepEqual(f.state,{stock:10,stage:'Qualified',invoices:0,notifications:0});
});

test('reserve compensation is registered before forward activity acknowledgement',async()=>{
  const f=fixture('reserve');await assert.rejects(runDealCloseSaga(input,f.actions),SagaFailure);
  assert.deepEqual(f.events,['reserve','release']);assert.equal(f.state.stock,10);
});

test('notification failure compensates every preceding department in reverse order',async()=>{
  const f=fixture('notify');await assert.rejects(runDealCloseSaga(input,f.actions),SagaFailure);
  assert.deepEqual(f.events,['reserve','graph','invoice','notify','deleteNotification','void','restore','release']);
  assert.deepEqual(f.state,{stock:10,stage:'Qualified',invoices:0,notifications:0});
});

test('compensation failure is surfaced while other compensations still run',async()=>{
  const f=fixture('invoice','restore');await assert.rejects(runDealCloseSaga(input,f.actions),error=>{
    assert.ok(error instanceof SagaFailure);assert.equal(error.compensationFailures[0].activity,'restoreCrmGraph');return true;
  });
  assert.equal(f.state.stock,10);assert.equal(f.state.invoices,0);assert.equal(f.state.stage,'Won');assert.equal(f.events.at(-1),'release');
});
