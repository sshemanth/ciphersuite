import type { ModuleKey } from './bizsuite';
import type { ExecutionPlan, ProofReceipt } from './execution';

export type BusinessType = 'saas' | 'retail' | 'general';
export type SlotValue = string | number | boolean;
export interface SessionContext {
  tenantId: string;
  userId: string;
  businessType: BusinessType;
  currency: string;
  unlockedDepartments: ModuleKey[];
  activeDepartment: ModuleKey;
  schemaVersion: string;
}
export interface HintChip { slot: string; label: string; value: SlotValue }
export interface DialogueState {
  dialogueId: string;
  revision: number;
  context: SessionContext;
  intent: string;
  status: 'INCOMPLETE' | 'AMBIGUOUS' | 'READY';
  slots: Record<string, SlotValue>;
  missingSlots: string[];
  ambiguousSlots: string[];
  question: string;
  hints: HintChip[];
}
export interface DialogueRequest {
  prompt: string;
  activeDepartment: string;
  dialogueId?: string;
  revision?: number;
  answers?: Record<string, SlotValue>;
  idempotencyKey: string;
}
export interface DialogueResponse { dialogue: DialogueState; plan?: ExecutionPlan; receipt?: ProofReceipt; cached?: boolean }

export interface AssistantRoute {
  kind: 'query' | 'execute' | 'choose' | 'guidance' | 'setup';
  prompt: string;
  department?: ModuleKey;
  question?: string;
  choices?: Array<{ label: string; department: ModuleKey }>;
}
