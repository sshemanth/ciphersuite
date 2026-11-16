import type { DatabaseSync } from 'node:sqlite';
import type { UserProfile } from '../../src/types/bizsuite';
import type { ExecutionPlan } from '../../src/types/execution';
import type { DialogueState } from '../../src/types/dialogue';
import { executePlan, type ExecutePlanOptions } from './engine';
import { createRufloSession, scanWithSkillSpector } from './runtimeIntegrations';
import { rememberTrajectory } from './trajectoryMemory';
import { PolicyGateError } from './policyGate';

/** External coordination receives hashes/IDs only; trusted local workers own all writes. */
export async function executeReadyDialogue(db: DatabaseSync, user: UserProfile, dialogue: DialogueState,
  plan: ExecutionPlan, options: ExecutePlanOptions = {}) {
  if (dialogue.status !== 'READY' || dialogue.context.tenantId !== user.companyId || dialogue.context.userId !== user.id) {
    throw new PolicyGateError('Only an authenticated READY conversation can execute.');
  }
  await scanWithSkillSpector({ prompt: plan.prompt, steps: plan.steps });
  let trajectory: unknown;
  let coordinator: Awaited<ReturnType<typeof createRufloSession>> | undefined;
  if (process.env.AI_RUFLO_MCP_URL) {
    try {
      coordinator = await createRufloSession();
      await coordinator.call('swarm_init', { topology: 'hierarchical', maxAgents: 1, strategy: 'specialized' });
      trajectory = await coordinator.call('hooks_intelligence_trajectory-start', {
        task: `CRM ${dialogue.intent}`, agent: dialogue.context.activeDepartment,
      });
      if(typeof (trajectory as {trajectoryId?:unknown})?.trajectoryId !== 'string') throw new Error('No trajectory identifier.');
    } catch {
      await coordinator?.close();
      throw new PolicyGateError('Configured Ruflo coordinator is unavailable. No business action was executed.', 503);
    }
  }
  let result: Awaited<ReturnType<typeof executePlan>>;
  try { result = await executePlan(db, user.companyId, user, plan, options); }
  catch(error) { await coordinator?.close(); throw error; }
  if (!options.dryRun) {
    try { rememberTrajectory(db, dialogue, result.receipt); }
    catch { /* Optional memory cannot turn an already committed execution into a failed retry. */ }
  }
  if (trajectory) {
    // Coordination acknowledgement is best effort after the durable local proof commits.
    // Never re-execute a committed business action because telemetry is unavailable.
    try { await coordinator!.call('hooks_intelligence_trajectory-end', {
      trajectoryId: (trajectory as { trajectoryId?: string }).trajectoryId,
      success: result.success, receiptId: result.receipt.receiptId,
    }); } catch { /* Durable execution/proof remain the source of truth. */ }
  }
  await coordinator?.close();
  return result;
}
