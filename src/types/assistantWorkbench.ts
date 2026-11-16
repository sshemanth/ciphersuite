import type { ProofReceipt } from './execution';

export interface WorkbenchResponse {
  handled: boolean;
  threadId?: string;
  revision?: number;
  answer?: string;
  receipt?: ProofReceipt;
  pending?: boolean;
  citations?: Array<{ id: string; label: string }>;
  fields?: Array<{key:string;label:string;type:'text'|'email'|'number'|'date';value?:string;options?:string[]}>;
  choices?: Array<{ label: string; prompt: string }>;
}
