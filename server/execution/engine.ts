import { DatabaseSync } from 'node:sqlite';
import { UserProfile } from '../../src/types/bizsuite';
import {
  ExecutionPlan,
  ExecutionResponse,
  ExecutionStep,
  ProofReceipt,
  StepProof,
} from '../../src/types/execution';
import { createId } from '../db';
import { computeInvoiceAmounts, executeStockMovement, hireCandidateToHr } from '../domainServices';
import { getEntityTableName } from '../entityTableMap';
import { calculatePlanHash } from './canonical';
import { ensureProofImmutability } from './securitySchema';
import { resolveStep } from './parser';
import { PolicyGateError, validatePlanPolicy } from './policyGate';
import { createAndSealReceipt, generateStepProof, linkReceiptToAuditLog } from './proofGenerator';
import {
  createSignedPolicySnapshot,
  isAiReceiptsEnabled,
  recordAiPlanExecutionProofs,
} from '../evidence/aiAccountability';

export class IdempotencyError extends Error {
  public statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'IdempotencyError';
    this.statusCode = statusCode;
  }
}

interface CompensatingAction {
  stepId: string;
  type: 'delete' | 'restore' | 'insert' | 'stock_movement' | 'notify_tombstone';
  tableName: string;
  targetId: string;
  companyId: string;
  snapshot?: Record<string, unknown> | null;
  invertedDelta?: number;
  productId?: string;
  notificationId?: string;
}

export interface ExecutePlanOptions {
  dryRun?: boolean;
  ipAddress?: string;
}

export interface EngineExecutionResult {
  receipt: ProofReceipt;
  cached?: boolean;
  success: boolean;
  error?: string;
}

/**
 * Autonomous AI Execution Engine.
 * Implements deterministic transactional state machine with compensating rollbacks (Saga pattern),
 * strict multi-tenant scoping, pre-flight policy gating, and cryptographically sealed proof receipts.
 */
function executePlanInternal(
  db: DatabaseSync,
  companyId: string,
  user: UserProfile,
  plan: ExecutionPlan,
  options: ExecutePlanOptions = {}
): EngineExecutionResult {
  const planHash = calculatePlanHash(plan);
  const nowIso = new Date().toISOString();
  const startTime = Date.now();

  validatePlanPolicy(db, companyId, user, plan);

  // --- Tier 1: Idempotency & Replay Protection ---
  const existingRecord = db
    .prepare('SELECT * FROM ai_idempotency_records WHERE company_id = ? AND idempotency_key = ?')
    .get(companyId, plan.idempotencyKey) as
    | {
        id: string;
        plan_hash: string;
        user_id: string;
        status: string;
        receipt_id?: string;
      }
    | undefined;

  if (existingRecord) {
    if (existingRecord.user_id !== user.id) {
      throw new IdempotencyError(409, 'Idempotency key belongs to another actor.');
    }
    // 1. Plan hash mismatch check
    if (existingRecord.plan_hash !== planHash) {
      throw new IdempotencyError(
        422,
        'Idempotency key reused with mismatched execution plan payload.'
      );
    }

    // 2. Concurrency lock check
    if (existingRecord.status === 'IN_PROGRESS') {
      throw new IdempotencyError(409, 'Execution already in progress for this idempotency key.');
    }

    // 3. Replay cache return
    if (existingRecord.receipt_id) {
      const receiptRow = db
        .prepare('SELECT receipt_json FROM ai_proof_receipts WHERE id = ? AND company_id = ?')
        .get(existingRecord.receipt_id, companyId) as { receipt_json: string } | undefined;

      if (receiptRow) {
        const cachedReceipt = JSON.parse(receiptRow.receipt_json) as ProofReceipt;
        return {
          receipt: cachedReceipt,
          cached: true,
          success: cachedReceipt.status === 'COMPLETED',
        };
      }
    }
  }

  // Prune expired idempotency records to prevent unbounded table growth
  db.prepare('DELETE FROM ai_idempotency_records WHERE company_id = ? AND expires_at < ? AND status != ?').run(companyId, nowIso, 'IN_PROGRESS');

  // Insert initial concurrency lock in ai_idempotency_records
  const idempRecordId = createId('idm');
  const expiresAt = new Date(Date.now() + 86400_000).toISOString();
  db.prepare(
    `INSERT INTO ai_idempotency_records 
      (id, company_id, user_id, idempotency_key, plan_hash, status, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, 'IN_PROGRESS', ?, ?)`
  ).run(idempRecordId, companyId, user.id, plan.idempotencyKey, planHash, nowIso, expiresAt);

  // Insert execution plan record
  db.prepare(
    `INSERT INTO ai_execution_plans
      (id, company_id, user_id, idempotency_key, prompt, status, plan_json, created_at)
     VALUES (?, ?, ?, ?, ?, 'VALIDATING', ?, ?)`
  ).run(plan.id, companyId, user.id, plan.idempotencyKey, plan.prompt, JSON.stringify(plan), nowIso);

  // --- Tier 2: Pre-flight Zero-Trust Policy & Permission Gate ---
  try {
    validatePlanPolicy(db, companyId, user, plan);
  } catch (err) {
    const errorMsg = (err as Error).message;
    db.prepare(
      'UPDATE ai_execution_plans SET status = ?, error_message = ?, completed_at = ? WHERE id = ?'
    ).run('FAILED', errorMsg, new Date().toISOString(), plan.id);
    db.prepare('DELETE FROM ai_idempotency_records WHERE id = ?').run(idempRecordId);
    throw err;
  }

  // If dryRun mode is requested, simulate and exit without mutations
  if (options.dryRun) {
    db.prepare('DELETE FROM ai_idempotency_records WHERE id = ?').run(idempRecordId);
    db.prepare('DELETE FROM ai_execution_plans WHERE id = ?').run(plan.id);
    const mockReceipt = createAndSealReceipt({
      executionId: plan.id,
      idempotencyKey: plan.idempotencyKey,
      status: 'COMPLETED',
      prompt: `[DRY_RUN] ${plan.prompt}`,
      companyId,
      actorUserId: user.id,
      actorName: user.fullName,
      planHash,
      context: plan.context,
      totalDurationMs: Date.now() - startTime,
      stepProofs: [],
    });
    return {
      receipt: mockReceipt,
      success: true,
    };
  }

  // --- Tier 3: Transactional State Machine & Saga Forward Execution ---
  db.prepare('UPDATE ai_execution_plans SET status = ? WHERE id = ?').run('EXECUTING', plan.id);

  db.exec('SAVEPOINT ai_business_changes');

  const preExecutionPolicySnapshot = isAiReceiptsEnabled()
    ? createSignedPolicySnapshot(db, {
        companyId,
        user,
        allowedTools: plan.steps.map((s) => `${s.moduleKey}.${s.entityKey}.${s.action}`),
        maxSteps: Math.max(1, plan.steps.length),
        requiresHumanApproval: true,
      })
    : undefined;

  const stepOutputs = new Map<string, Record<string, unknown>>();
  const completedStepProofs: StepProof[] = [];
  const compensatingActions: CompensatingAction[] = [];

  let executionFailed = false;
  let failedStepId = '';
  let failureReason = '';

  for (const rawStep of plan.steps) {
    const stepStart = Date.now();
    const stepTimestamp = new Date().toISOString();
    const step = resolveStep(rawStep, stepOutputs);
    validatePlanPolicy(db, companyId, user, { ...plan, steps: [step] });
    const tableName = getEntityTableName(step.moduleKey, step.entityKey)!;

    let beforeState: Record<string, unknown> | null = null;
    let afterState: Record<string, unknown> | null = null;
    let actualTargetId = step.targetId ?? '';

    try {
      // 1. Execute Action
      switch (step.action) {
        case 'create': {
          const newId = createId(step.entityKey.slice(0, 3));
          actualTargetId = newId;
          const record: Record<string, unknown> = {
            id: newId,
            company_id: companyId,
            ...step.payload,
          };

          // Domain-specific calculation rules
          if (step.moduleKey === 'finance' && step.entityKey === 'invoices') {
            const computed = computeInvoiceAmounts(
              Number(record.net_amount ?? 0),
              Number(record.tax_rate_pct ?? 8),
              String(record.due_date ?? ''),
              String(record.status ?? 'sent')
            );
            Object.assign(record, computed);
          }

          const columns = Object.keys(record);
          const placeholders = columns.map(() => '?').join(', ');
          const values = columns.map((col) => record[col] as string | number | null);

          db.prepare(
            `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`
          ).run(...values);

          afterState = db
            .prepare(`SELECT * FROM ${tableName} WHERE id = ? AND company_id = ?`)
            .get(newId, companyId) as Record<string, unknown>;

          // Compensating action: delete created record
          compensatingActions.push({
            stepId: step.stepId,
            type: 'delete',
            tableName,
            targetId: newId,
            companyId,
          });
          break;
        }

        case 'update': {
          // If updating candidate by name, resolve candidate ID
          if (step.moduleKey === 'recruitment' && step.entityKey === 'candidates') {
            const cand = db
              .prepare(
                'SELECT * FROM rec_candidates WHERE (id = ? OR full_name = ?) AND company_id = ?'
              )
              .get(actualTargetId, actualTargetId, companyId) as
              | Record<string, unknown>
              | undefined;
            if (cand) {
              actualTargetId = String(cand.id);
            }
          }

          // Pre-mutation snapshot
          beforeState = db
            .prepare(`SELECT * FROM ${tableName} WHERE id = ? AND company_id = ?`)
            .get(actualTargetId, companyId) as Record<string, unknown> | undefined ?? null;

          if (!beforeState) {
            throw new Error(`Record ${actualTargetId} not found in ${tableName} for update.`);
          }

          // If updating recruitment candidate to Hired, trigger domain onboarding workflow
          if (
            step.moduleKey === 'recruitment' &&
            step.entityKey === 'candidates' &&
            step.payload.stage === 'Hired'
          ) {
            hireCandidateToHr(db, companyId, actualTargetId);
          } else {
            const updates = { ...step.payload };
            if (step.moduleKey === 'finance' && step.entityKey === 'invoices') {
              const computed = computeInvoiceAmounts(
                Number(updates.net_amount ?? beforeState.net_amount),
                Number(updates.tax_rate_pct ?? beforeState.tax_rate_pct),
                String(updates.due_date ?? beforeState.due_date),
                String(updates.status ?? beforeState.status)
              );
              Object.assign(updates, computed);
            }

            const setClauses = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
            const updateValues = Object.keys(updates).map((k) => updates[k] as string | number | null);
            db.prepare(
              `UPDATE ${tableName} SET ${setClauses} WHERE id = ? AND company_id = ?`
            ).run(...updateValues, actualTargetId, companyId);
          }

          afterState = db
            .prepare(`SELECT * FROM ${tableName} WHERE id = ? AND company_id = ?`)
            .get(actualTargetId, companyId) as Record<string, unknown>;

          // Compensating action: restore previous snapshot
          compensatingActions.push({
            stepId: step.stepId,
            type: 'restore',
            tableName,
            targetId: actualTargetId,
            companyId,
            snapshot: beforeState,
          });
          break;
        }

        case 'delete': {
          beforeState = db
            .prepare(`SELECT * FROM ${tableName} WHERE id = ? AND company_id = ?`)
            .get(actualTargetId, companyId) as Record<string, unknown> | undefined ?? null;

          if (!beforeState) {
            throw new Error(`Record ${actualTargetId} not found in ${tableName} for deletion.`);
          }

          db.prepare(`DELETE FROM ${tableName} WHERE id = ? AND company_id = ?`).run(
            actualTargetId,
            companyId
          );
          afterState = null;

          // Compensating action: re-insert deleted snapshot
          compensatingActions.push({
            stepId: step.stepId,
            type: 'insert',
            tableName,
            targetId: actualTargetId,
            companyId,
            snapshot: beforeState,
          });
          break;
        }

        case 'stock_movement': {
          let productId = String(step.payload.product_id ?? '');
          const sku = String(step.payload.product_sku ?? '');

          if (!productId && sku) {
            const strippedSku = sku.replace(/^sku-/i, '');
            const prod = db
              .prepare(
                `SELECT id, stock_qty FROM inv_products 
                 WHERE (
                   UPPER(sku) = UPPER(?) 
                   OR UPPER(sku) = UPPER(?) 
                   OR UPPER('SKU-' || sku) = UPPER(?) 
                   OR UPPER(id) = UPPER(?)
                 ) AND company_id = ?`
              )
              .get(sku, strippedSku, sku, sku, companyId) as
              | { id: string; stock_qty: number }
              | undefined;
            if (!prod) {
              throw new Error(`Product with SKU "${sku}" not found in inventory.`);
            }
            productId = prod.id;
          }

          actualTargetId = productId;
          beforeState = db
            .prepare('SELECT * FROM inv_products WHERE id = ? AND company_id = ?')
            .get(productId, companyId) as Record<string, unknown> | undefined ?? null;

          if (!beforeState) {
            throw new Error(`Product ${productId} not found in company inventory.`);
          }

          const deltaQty = Number(step.payload.delta_qty);
          const reason = String(step.payload.reason || 'Autonomous stock movement');

          const movementResult = executeStockMovement(db, companyId, {
            product_id: productId,
            delta_qty: deltaQty,
            reason,
          });

          afterState = movementResult.updatedProduct;

          // Compensating action: reverse stock movement delta
          compensatingActions.push({
            stepId: step.stepId,
            type: 'stock_movement',
            tableName: 'inv_products',
            targetId: productId,
            companyId,
            invertedDelta: -deltaQty,
            productId,
          });
          break;
        }

        case 'notify': {
          const notifId = createId('not');
          actualTargetId = notifId;
          const notifTime = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
          const title = String(step.payload.title || 'AI System Notification');
          const message = String(step.payload.message || step.description);

          db.prepare(
            `INSERT INTO notifications
              (id, company_id, user_id, title, message, module_key, is_read, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
          ).run(notifId, companyId, user.id, title, message, step.moduleKey, notifTime);

          afterState = db
            .prepare('SELECT * FROM notifications WHERE id = ? AND company_id = ?')
            .get(notifId, companyId) as Record<string, unknown>;

          // Compensating action: remove notification tombstone
          compensatingActions.push({
            stepId: step.stepId,
            type: 'notify_tombstone',
            tableName: 'notifications',
            targetId: notifId,
            companyId,
            notificationId: notifId,
          });
          break;
        }

        default:
          throw new Error(`Unsupported execution action: "${step.action}"`);
      }

      // Store output for subsequent step references
      if (afterState) {
        stepOutputs.set(step.stepId, afterState);
      } else if (beforeState) {
        stepOutputs.set(step.stepId, beforeState);
      }

      // Generate step proof artifact
      const proof = generateStepProof({
        stepId: step.stepId,
        moduleKey: step.moduleKey,
        entityKey: step.entityKey,
        action: step.action,
        targetId: actualTargetId,
        targetTable: tableName,
        beforeState,
        afterState,
        durationMs: Date.now() - stepStart,
        timestamp: stepTimestamp,
        policySnapshotHash: preExecutionPolicySnapshot?.snapshotHash,
      });

      completedStepProofs.push(proof);
    } catch (stepErr) {
      executionFailed = true;
      failedStepId = step.stepId;
      failureReason = (stepErr as Error).message;
      break;
    }
  }

  // --- Tier 4: Saga Compensating Rollback or Successful Seal ---
  if (executionFailed) {
    db.prepare('UPDATE ai_execution_plans SET status = ? WHERE id = ?').run(
      'ROLLING_BACK',
      plan.id
    );

    // SQLite atomically restores every domain side effect, including nested service writes.
    db.exec('ROLLBACK TO ai_business_changes');
    db.exec('RELEASE ai_business_changes');

    // Mark plan as ROLLED_BACK
    const completedAt = new Date().toISOString();
    db.prepare(
      'UPDATE ai_execution_plans SET status = ?, error_message = ?, completed_at = ? WHERE id = ?'
    ).run('ROLLED_BACK', failureReason, completedAt, plan.id);

    const rollbackPolicyExtras = preExecutionPolicySnapshot
      ? (() => {
          const proofLinks = recordAiPlanExecutionProofs(db, {
            companyId,
            user,
            planId: plan.id,
            prompt: plan.prompt,
            planHash,
            status: 'ROLLED_BACK',
            stepProofs: completedStepProofs,
            policySnapshot: preExecutionPolicySnapshot,
          });
          return { policySnapshot: preExecutionPolicySnapshot, ...proofLinks };
        })()
      : {};

    // Create and seal proof receipt for rollback
    const rollbackReceipt = createAndSealReceipt({
      executionId: plan.id,
      idempotencyKey: plan.idempotencyKey,
      status: 'ROLLED_BACK',
      prompt: plan.prompt,
      companyId,
      actorUserId: user.id,
      actorName: user.fullName,
      planHash,
      context: plan.context,
      totalDurationMs: Date.now() - startTime,
      stepProofs: completedStepProofs,
      rollbackSummary: {
        failedAtStepId: failedStepId,
        revertedStepsCount: compensatingActions.length,
        reason: failureReason,
      },
      ...rollbackPolicyExtras,
    });

    // Persist proof receipt
    db.prepare(
      `INSERT INTO ai_proof_receipts
        (id, execution_id, company_id, actor_user_id, idempotency_key, status, prompt, merkle_root, verification_seal, receipt_json, created_at)
       VALUES (?, ?, ?, ?, ?, 'ROLLED_BACK', ?, ?, ?, ?, ?)`
    ).run(
      rollbackReceipt.receiptId,
      plan.id,
      companyId,
      user.id,
      plan.idempotencyKey,
      plan.prompt,
      rollbackReceipt.merkleStateRoot,
      rollbackReceipt.verificationSeal,
      JSON.stringify(rollbackReceipt),
      completedAt
    );

    // Update idempotency record
    db.prepare(
      'UPDATE ai_idempotency_records SET status = ?, receipt_id = ? WHERE company_id = ? AND idempotency_key = ?'
    ).run('ROLLED_BACK', rollbackReceipt.receiptId, companyId, plan.idempotencyKey);

    // Link into central audit log
    linkReceiptToAuditLog(db, rollbackReceipt, user.role, options.ipAddress);

    return {
      receipt: rollbackReceipt,
      success: false,
      error: failureReason,
    };
  }

  // Success path: All steps completed; keep business changes savepoint open until proofs & receipts commit.
  const completedAt = new Date().toISOString();
  try {
    db.prepare('UPDATE ai_execution_plans SET status = ?, completed_at = ? WHERE id = ?').run(
      'COMPLETED',
      completedAt,
      plan.id
    );

    const completedPolicyExtras = preExecutionPolicySnapshot
      ? (() => {
          const proofLinks = recordAiPlanExecutionProofs(db, {
            companyId,
            user,
            planId: plan.id,
            prompt: plan.prompt,
            planHash,
            status: 'COMPLETED',
            stepProofs: completedStepProofs,
            policySnapshot: preExecutionPolicySnapshot,
          });
          return { policySnapshot: preExecutionPolicySnapshot, ...proofLinks };
        })()
      : {};

    const proofReceipt = createAndSealReceipt({
      executionId: plan.id,
      idempotencyKey: plan.idempotencyKey,
      status: 'COMPLETED',
      prompt: plan.prompt,
      companyId,
      actorUserId: user.id,
      actorName: user.fullName,
      planHash,
      context: plan.context,
      totalDurationMs: Date.now() - startTime,
      stepProofs: completedStepProofs,
      ...completedPolicyExtras,
    });

    // Persist proof receipt
    db.prepare(
      `INSERT INTO ai_proof_receipts
        (id, execution_id, company_id, actor_user_id, idempotency_key, status, prompt, merkle_root, verification_seal, receipt_json, created_at)
       VALUES (?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?, ?)`
    ).run(
      proofReceipt.receiptId,
      plan.id,
      companyId,
      user.id,
      plan.idempotencyKey,
      plan.prompt,
      proofReceipt.merkleStateRoot,
      proofReceipt.verificationSeal,
      JSON.stringify(proofReceipt),
      completedAt
    );

    // Update idempotency record to COMPLETED
    db.prepare(
      'UPDATE ai_idempotency_records SET status = ?, receipt_id = ? WHERE company_id = ? AND idempotency_key = ?'
    ).run('COMPLETED', proofReceipt.receiptId, companyId, plan.idempotencyKey);

    // Link into central audit log
    linkReceiptToAuditLog(db, proofReceipt, user.role, options.ipAddress);

    db.exec('RELEASE ai_business_changes');
    return {
      receipt: proofReceipt,
      success: true,
    };
  } catch (commitErr) {
    db.exec('ROLLBACK TO ai_business_changes');
    db.exec('RELEASE ai_business_changes');
    throw commitErr;
  }
}


/** All local domain changes, execution metadata, proof and audit persistence commit together. */
export function executePlanSync(
  db: DatabaseSync,
  companyId: string,
  user: UserProfile,
  plan: ExecutionPlan,
  options: ExecutePlanOptions = {}
): EngineExecutionResult {
  ensureProofImmutability(db);
  db.exec('SAVEPOINT ai_execution_atomic');
  try {
    const result = executePlanInternal(db, companyId, user, plan, options);
    db.exec('RELEASE ai_execution_atomic');
    return result;
  } catch (error) {
    db.exec('ROLLBACK TO ai_execution_atomic');
    db.exec('RELEASE ai_execution_atomic');
    throw error;
  }
}

/** Async API retained for runtime adapters; all SQLite work is synchronous and atomic. */
export async function executePlan(db: DatabaseSync, companyId: string, user: UserProfile, plan: ExecutionPlan,
  options: ExecutePlanOptions = {}): Promise<EngineExecutionResult> {
  return executePlanSync(db,companyId,user,plan,options);
}

/**
 * Maintenance job: deletes expired idempotency records past their TTL.
 */
export function cleanupExpiredIdempotencyRecords(db: DatabaseSync): number {
  const nowIso = new Date().toISOString();
  const info = db.prepare('DELETE FROM ai_idempotency_records WHERE expires_at < ?').run(nowIso);
  return Number(info.changes ?? 0);
}
