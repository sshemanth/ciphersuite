import { Client, Connection, WorkflowExecutionAlreadyStartedError } from '@temporalio/client';
import { WorkflowIdReusePolicy } from '@temporalio/common';
import { createHash } from 'node:crypto';
import type { DealCloseInput, Principal } from '../../../packages/contracts/src/index.js';
import { assertWorkflowOwner, workflowIdFor } from './authorization.js';
import type { DealCloseResult } from './saga.js';

export interface WorkflowGateway {
  start(input:DealCloseInput,principal:Principal):Promise<{workflowId:string;status:string;requestId:string;existing:boolean}>;
  status(id:string,principal:Principal):Promise<Record<string,unknown>>;
  close():Promise<void>;
}
export async function connectGateway(config:{address:string;namespace:string;taskQueue:string}):Promise<WorkflowGateway> {
  const connection=await Connection.connect({address:config.address});
  const client=new Client({connection,namespace:config.namespace});
  return {
    async start(input,principal) {
      const workflowId=workflowIdFor(principal,input.requestId);
      try {
        await client.workflow.start('autonomousDealCloseWorkflow',{
          workflowId,taskQueue:config.taskQueue,args:[input],
          memo:{tenantId:principal.tenantId,actorId:principal.subject,inputHash:createHash('sha256').update(JSON.stringify(input)).digest('hex')},
          workflowIdReusePolicy:WorkflowIdReusePolicy.REJECT_DUPLICATE,
          workflowExecutionTimeout:'2 hours',
        });
        return {workflowId,status:'RUNNING',requestId:input.requestId,existing:false};
      } catch(error) {
        if(!(error instanceof WorkflowExecutionAlreadyStartedError)) throw error;
        const description=await client.workflow.getHandle(workflowId).describe();
        assertWorkflowOwner(description.memo,principal);
        if(description.memo?.inputHash!==createHash('sha256').update(JSON.stringify(input)).digest('hex')) throw new Error('Request identifier is already bound to another workflow input.');
        return {workflowId,status:description.status.name,requestId:input.requestId,existing:true};
      }
    },
    async status(id,principal) {
      if(!/^deal-close-[a-f0-9]{64}$/.test(id)) throw new Error('Workflow is unavailable.');
      const handle=client.workflow.getHandle(id);const description=await handle.describe();
      assertWorkflowOwner(description.memo,principal);
      const result:Record<string,unknown>={workflowId:id,status:description.status.name};
      if(description.status.name==='COMPLETED') {
        const completed=await handle.result() as DealCloseResult;
        result.result={status:completed.status,requestId:completed.requestId};
      }
      if(description.status.name==='FAILED') result.error='The workflow failed. Review its compensation outcome in the authorized operations console.';
      return result;
    },
    async close(){await connection.close();},
  };
}
