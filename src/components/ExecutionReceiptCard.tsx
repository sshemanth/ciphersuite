import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Hash,
  Layers,
  Lock,
  RotateCcw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { ProofReceipt, StateDiff, StepProof } from '../types/execution';
import { apiRequest } from '../utils/apiClient';

interface ExecutionReceiptCardProps {
  receipt: ProofReceipt;
}

const SENSITIVE_KEY_REGEX = /(?:password|token|secret|api[_-]?key|auth|credential|private[_-]?key)/i;

function isSensitivePath(path: string): boolean {
  return SENSITIVE_KEY_REGEX.test(path);
}

function sanitizeObject(obj: unknown): unknown {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (SENSITIVE_KEY_REGEX.test(k)) {
      out[k] = '[REDACTED_SECRET]';
    } else if (v && typeof v === 'object') {
      out[k] = sanitizeObject(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeValue(path: string, val: unknown): string {
  if (isSensitivePath(path)) {
    return '[REDACTED_SECRET]';
  }
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'object') {
    try {
      const sanitized = sanitizeObject(val as Record<string, unknown>);
      return JSON.stringify(sanitized);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

const MODULE_STYLES: Record<string, { bg: string; text: string; border: string; label: string }> = {
  crm: { bg: 'bg-blue-50', text: 'text-blue-800', border: 'border-blue-200', label: 'CRM & Sales' },
  finance: { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', label: 'Finance' },
  inventory: { bg: 'bg-amber-50', text: 'text-amber-900', border: 'border-amber-200', label: 'Inventory' },
  hr: { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200', label: 'HR' },
  projects: { bg: 'bg-purple-50', text: 'text-purple-800', border: 'border-purple-200', label: 'Projects' },
  support: { bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', label: 'Support' },
  recruitment: { bg: 'bg-pink-50', text: 'text-pink-800', border: 'border-pink-200', label: 'Recruitment' },
  automation: { bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200', label: 'Automation' },
  analytics: { bg: 'bg-slate-50', text: 'text-slate-800', border: 'border-slate-200', label: 'Analytics' },
  assistant: { bg: 'bg-cyan-50', text: 'text-cyan-800', border: 'border-cyan-200', label: 'AI Assistant' },
};

const ACTION_STYLES: Record<string, { label: string; badge: string }> = {
  create: { label: 'CREATE', badge: 'bg-emerald-100/80 text-emerald-900 border-emerald-300' },
  update: { label: 'UPDATE', badge: 'bg-blue-100/80 text-blue-900 border-blue-300' },
  delete: { label: 'DELETE', badge: 'bg-rose-100/80 text-rose-900 border-rose-300' },
  stock_movement: { label: 'STOCK MOVEMENT', badge: 'bg-amber-100/80 text-amber-900 border-amber-300' },
  notify: { label: 'NOTIFY', badge: 'bg-purple-100/80 text-purple-900 border-purple-300' },
};

function formatIsoTimestamp(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    });
  } catch {
    return isoString;
  }
}

// Mirrors the server canonical JSON for JSON receipt values, without importing Node crypto.
function canonicalReceiptValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalReceiptValue).join(',')}]`;
  if (typeof value === 'object') {
    return `{${Object.keys(value as object).sort().filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonicalReceiptValue((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function ExecutionReceiptCard({ receipt }: ExecutionReceiptCardProps) {
  const [activeTab, setActiveTab] = useState<'timeline' | 'proof'>('timeline');
  const [verification, setVerification] = useState<'unchecked' | 'checking' | 'verified' | 'failed'>('unchecked');
  const [verificationMessage, setVerificationMessage] = useState('Verify the receipt digest and server seal.');
  const verifyReceipt = async () => {
    setVerification('checking');
    try {
      if (!receipt.receiptHash || !globalThis.crypto?.subtle) throw new Error('SHA-256 verification is unavailable for this receipt or browser.');
      const { receiptHash, verificationSeal: _seal, ...body } = receipt;
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalReceiptValue(body)));
      const digest = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (digest !== receiptHash) throw new Error('Receipt content digest does not match.');
      const result = await apiRequest<{ receipt: ProofReceipt; verified: boolean }>(`/api/ai/proofs/${encodeURIComponent(receipt.receiptId)}`);
      if (!result.verified || result.receipt.receiptHash !== receiptHash || result.receipt.verificationSeal !== receipt.verificationSeal) {
        throw new Error('The server could not authenticate this receipt.');
      }
      setVerification('verified');
      setVerificationMessage('SHA-256 content matches and the server authenticated the seal.');
    } catch (error) {
      setVerification('failed');
      setVerificationMessage(error instanceof Error ? error.message : 'Verification failed.');
    }
  };

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({
    // By default expand the first step for instant visibility
    '0': true,
  });

  const handleCopy = async (key: string, text: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch (err) {
      console.error('Failed to copy to clipboard', err);
    }
  };

  const toggleStep = (stepIdx: string) => {
    setExpandedSteps((prev) => ({
      ...prev,
      [stepIdx]: !prev[stepIdx],
    }));
  };

  const isCompleted = receipt.status === 'COMPLETED';
  const isRolledBack = receipt.status === 'ROLLED_BACK';

  return (
    <div className="w-full bg-white border border-[#DCE1E7] rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden text-[#101828]">
      {/* 1. Header Bar: Status Badge + Header Telemetry */}
      <div className="p-4 sm:p-5 border-b border-[#DCE1E7] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          {/* Status Badge */}
          {isCompleted && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>{verification === 'verified' ? 'PROOF VERIFIED · COMPLETED' : 'WORKFLOW COMPLETED'}</span>
            </div>
          )}
          {isRolledBack && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs">
              <RotateCcw className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              <span>TRANSACTION ROLLED BACK</span>
            </div>
          )}
          {!isCompleted && !isRolledBack && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-300 shadow-2xs">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
              <span>EXECUTION FAILED</span>
            </div>
          )}

          {/* Quick Execution Telemetry Badges */}
          <div className="flex items-center gap-2 sm:gap-3 text-xs font-mono text-[#475467]">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EEF1F4] border border-[#C3CAD3] text-[#0B1220] font-medium"
              title="Total engine execution latency"
            >
              <Clock className="w-3.5 h-3.5 text-[#445e78]" aria-hidden="true" />
              <span>{receipt.totalDurationMs} ms</span>
            </span>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EEF1F4] border border-[#C3CAD3] text-[#0B1220] font-medium"
              title="Total transactional steps executed"
            >
              <Layers className="w-3.5 h-3.5 text-[#445e78]" aria-hidden="true" />
              <span>{receipt.stepProofs.length} step{receipt.stepProofs.length === 1 ? '' : 's'}</span>
            </span>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap gap-2 text-xs">
          {receipt.businessType && <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium">{receipt.businessType.toUpperCase()}</span>}
          {receipt.department && <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 font-medium text-teal-800">{MODULE_STYLES[receipt.department]?.label ?? receipt.department}</span>}
        </div>
        {/* Prompt Directive */}
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider text-[#445e78] font-semibold flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Autonomous Directive</span>
          </div>
          <p className="text-sm font-medium text-[#0B1220] leading-snug">
            &ldquo;{receipt.prompt}&rdquo;
          </p>
        </div>

        {/* Telemetry Strip: ID, Idempotency, Actor, Timestamp */}
        <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div>
            <span className="block text-xs text-slate-700 font-semibold">Execution ID</span>
            <div className="flex items-center gap-1 mt-0.5">
              <code className="font-mono text-xs text-slate-900 font-bold truncate max-w-[100px]" title={receipt.executionId}>
                {receipt.executionId}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(`exec-${receipt.executionId}`, receipt.executionId)}
                className="text-slate-500 hover:text-slate-900 p-0.5 rounded transition-colors"
                title="Copy Execution ID"
                aria-label="Copy Execution ID"
              >
                {copiedKey === `exec-${receipt.executionId}` ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs text-slate-700 font-semibold">Idempotency Key</span>
            <div className="flex items-center gap-1 mt-0.5">
              <code className="font-mono text-xs text-slate-900 font-bold truncate max-w-[100px]" title={receipt.idempotencyKey}>
                {receipt.idempotencyKey}
              </code>
              <button
                type="button"
                onClick={() => handleCopy(`idemp-${receipt.idempotencyKey}`, receipt.idempotencyKey)}
                className="text-slate-500 hover:text-slate-900 p-0.5 rounded transition-colors"
                title="Copy Idempotency Key"
                aria-label="Copy Idempotency Key"
              >
                {copiedKey === `idemp-${receipt.idempotencyKey}` ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs text-slate-700 font-semibold">Actor</span>
            <span className="font-bold text-slate-900 truncate block mt-0.5" title={`${receipt.actorName} (${receipt.actorUserId})`}>
              {receipt.actorName}
            </span>
          </div>

          <div>
            <span className="block text-xs text-slate-700 font-semibold">Timestamp</span>
            <span className="font-mono text-xs text-slate-700 font-medium truncate block mt-0.5" title={receipt.timestamp}>
              {formatIsoTimestamp(receipt.timestamp)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Rollback Summary Banner (If applicable) */}
      {(isRolledBack || receipt.rollbackSummary) && (
        <div className="p-4 bg-amber-50/80 border-b border-amber-200 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <RotateCcw className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-amber-900 flex items-center gap-2">
                <span>Database Rollback Recorded</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-200/70 border border-amber-300 font-mono text-xs">
                  {receipt.rollbackSummary?.revertedStepsCount ?? 0} Steps Reverted
                </span>
              </div>
              <p className="text-amber-900 leading-relaxed">
                Execution aborted at step <code className="font-mono font-bold">{receipt.rollbackSummary?.failedAtStepId || 'unknown'}</code>.
                The receipt records the database rollback outcome and the number of reverted steps.
              </p>
              {receipt.rollbackSummary?.reason && (
                <div className="mt-1 font-mono text-xs bg-white/80 p-2 rounded border border-amber-200 text-amber-900 break-words">
                  Reason: {receipt.rollbackSummary.reason}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. View Mode Tabs: Timeline vs Proof */}
      <div className="px-4 sm:px-5 pt-3 border-b border-[#DCE1E7] bg-[#F7F8FA] flex items-center gap-2" role="tablist" aria-label="Execution receipt sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'timeline'}
          onClick={() => setActiveTab('timeline')}
          className={`px-3 py-1.5 text-xs font-mono font-semibold border-b-2 transition-colors ${
            activeTab === 'timeline'
              ? 'border-[#B45309] text-[#0B1220] bg-white rounded-t'
              : 'border-transparent text-[#475467] hover:text-[#0B1220]'
          }`}
        >
          Timeline ({receipt.stepProofs.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'proof'}
          onClick={() => setActiveTab('proof')}
          className={`px-3 py-1.5 text-xs font-mono font-semibold border-b-2 transition-colors ${
            activeTab === 'proof'
              ? 'border-[#B45309] text-[#0B1220] bg-white rounded-t'
              : 'border-transparent text-[#475467] hover:text-[#0B1220]'
          }`}
        >
          Proof
        </button>
      </div>

      {activeTab === 'proof' ? (
        <div className="p-4 sm:p-5 space-y-4 bg-white">
          <div className="space-y-1">
            <h4 className="font-mono text-xs uppercase tracking-wider text-[#445e78] font-semibold">
              What Was Proposed &amp; Approved
            </h4>
            <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#DCE1E7] text-xs space-y-1">
              <div><strong className="text-[#0B1220]">Proposed prompt:</strong> {receipt.prompt}</div>
              <div><strong className="text-[#0B1220]">Approved actor:</strong> {receipt.actorName} ({receipt.actorUserId})</div>
              {receipt.planHash && (
                <div className="font-mono break-all text-[#475467]">
                  <strong className="text-[#0B1220]">Plan SHA-256:</strong> {receipt.planHash}
                </div>
              )}
            </div>
          </div>

          {receipt.policySnapshot ? (
            <div className="space-y-1">
              <h4 className="font-mono text-xs uppercase tracking-wider text-[#445e78] font-semibold">
                Signed Policy Snapshot (Ed25519)
              </h4>
              <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#DCE1E7] text-xs space-y-1.5 font-mono">
                <div><strong>Snapshot ID:</strong> {receipt.policySnapshot.snapshotId}</div>
                <div><strong>Principal:</strong> {receipt.policySnapshot.userEmail} ({receipt.policySnapshot.userRole})</div>
                <div><strong>Company:</strong> {receipt.policySnapshot.companyId}</div>
                <div><strong>Allowed modules:</strong> {receipt.policySnapshot.allowedModules.join(', ')}</div>
                <div><strong>Allowed tools:</strong> {receipt.policySnapshot.allowedTools.join(', ') || 'none'}</div>
                <div><strong>Limits:</strong> maxSteps={receipt.policySnapshot.maxSteps}, humanApprovalRequired={String(receipt.policySnapshot.requiresHumanApproval)}</div>
                <div className="break-all"><strong>Snapshot Hash:</strong> {receipt.policySnapshot.snapshotHash}</div>
                <div className="break-all"><strong>Ed25519 Signature:</strong> {receipt.policySnapshot.signature}</div>
                <div className="break-all"><strong>Public Key Fingerprint:</strong> {receipt.policySnapshot.keyFingerprint}</div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              No signed policy snapshot attached to this legacy receipt.
            </div>
          )}

          <div className="space-y-1">
            <h4 className="font-mono text-xs uppercase tracking-wider text-[#445e78] font-semibold">
              What Changed &amp; Ledger Checkpoint
            </h4>
            <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#DCE1E7] text-xs font-mono space-y-1">
              <div><strong>Proof Events:</strong> {receipt.proofEventIds?.length ? receipt.proofEventIds.join(', ') : 'None recorded'}</div>
              <div><strong>Checkpoint ID:</strong> {receipt.checkpointId || 'None'}</div>
              {receipt.checkpointMerkleRoot && (
                <div className="break-all"><strong>Checkpoint Merkle Root:</strong> {receipt.checkpointMerkleRoot}</div>
              )}
              <div><strong>State Diffs Applied:</strong> {receipt.stepProofs.length} step(s)</div>
              <div className="pt-1">
                <a href="/verify" className="text-[#B45309] underline font-sans font-semibold">
                  Open Offline Proof Verifier (/verify)
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="font-mono text-xs uppercase tracking-wider text-[#445e78] font-semibold flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>State Mutation Timeline ({receipt.stepProofs.length} Steps)</span>
          </h4>
          <span className="text-xs text-[#475467] font-mono">
            Recorded field changes
          </span>
        </div>

        <div className="space-y-3 relative before:absolute before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#DCE1E7] before:hidden sm:before:block">
          {receipt.stepProofs.map((step: StepProof, idx: number) => {
            const stepKey = String(idx);
            const isExpanded = !!expandedSteps[stepKey];
            const modStyle = MODULE_STYLES[step.moduleKey] || {
              bg: 'bg-slate-50',
              text: 'text-slate-800',
              border: 'border-slate-200',
              label: step.moduleKey.toUpperCase(),
            };
            const actionStyle = ACTION_STYLES[step.action] || {
              label: step.action.toUpperCase(),
              badge: 'bg-slate-100 text-slate-800 border-slate-300',
            };

            return (
              <div
                key={step.stepId || idx}
                className="relative bg-white rounded-lg border border-[#DCE1E7] hover:border-[#C3CAD3] transition-all overflow-hidden"
              >
                {/* Step Header */}
                <div className="p-3 sm:p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {/* Step Number */}
                    <span className="w-6 h-6 rounded-full bg-[#EEF1F4] text-slate-900 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>

                    {/* Module Badge */}
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${modStyle.bg} ${modStyle.text} ${modStyle.border}`}
                    >
                      {modStyle.label}
                    </span>

                    {/* Action Badge */}
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono font-semibold uppercase border ${actionStyle.badge}`}
                    >
                      {actionStyle.label}
                    </span>

                    {/* Target Record */}
                    <span className="text-xs text-[#0B1220] font-mono bg-[#F7F8FA] px-2 py-0.5 rounded border border-[#DCE1E7] truncate max-w-[220px]" title={`${step.targetTable} [${step.targetId}]`}>
                      {step.targetTable} #{step.targetId}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 justify-between sm:justify-end">
                    <span className="font-mono text-xs text-[#475467]">
                      {step.durationMs} ms
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleStep(stepKey)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-[#0B1220] bg-[#EEF1F4] hover:bg-[#DCE1E7] transition-colors"
                      aria-expanded={isExpanded}
                      aria-label={`Toggle diff for step ${idx + 1}`}
                    >
                      <span>Diff ({step.diff.length})</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-[#475467]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[#475467]" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Pre / Post SHA-256 State Hashes */}
                <div className="px-3 sm:px-3.5 py-2 bg-[#F7F8FA] border-t border-[#EEF1F4] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {/* Before Hash */}
                  <div className="flex items-center justify-between gap-2 p-1.5 rounded bg-white border border-[#DCE1E7]">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-mono text-xs font-semibold text-[#475467] uppercase shrink-0">
                        Pre-Hash:
                      </span>
                      <code
                        className="font-mono text-xs text-[#0B1220] truncate"
                        title={step.beforeHash}
                      >
                        {step.beforeHash.length > 18
                          ? `${step.beforeHash.slice(0, 8)}...${step.beforeHash.slice(-6)}`
                          : step.beforeHash}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`pre-${step.stepId}-${idx}`, step.beforeHash)}
                      className="text-[#98A2B0] hover:text-[#0B1220] p-0.5 rounded transition-colors shrink-0"
                      title="Copy Pre-State SHA-256 Hash"
                      aria-label="Copy Pre-State Hash"
                    >
                      {copiedKey === `pre-${step.stepId}-${idx}` ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>

                  {/* After Hash */}
                  <div className="flex items-center justify-between gap-2 p-1.5 rounded bg-white border border-[#DCE1E7]">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-mono text-xs font-semibold text-[#475467] uppercase shrink-0">
                        Post-Hash:
                      </span>
                      <code
                        className="font-mono text-xs text-[#0B1220] truncate"
                        title={step.afterHash}
                      >
                        {step.afterHash.length > 18
                          ? `${step.afterHash.slice(0, 8)}...${step.afterHash.slice(-6)}`
                          : step.afterHash}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`post-${step.stepId}-${idx}`, step.afterHash)}
                      className="text-[#98A2B0] hover:text-[#0B1220] p-0.5 rounded transition-colors shrink-0"
                      title="Copy Post-State SHA-256 Hash"
                      aria-label="Copy Post-State Hash"
                    >
                      {copiedKey === `post-${step.stepId}-${idx}` ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* External Proof Hook (if any) */}
                {step.externalProof && (
                  <div className="px-3 sm:px-3.5 py-1.5 bg-purple-50/60 border-t border-purple-100 flex items-center justify-between text-xs text-purple-950 font-mono">
                    <div className="flex items-center gap-1.5">
                      <ExternalLink className="w-3.5 h-3.5 text-purple-600" />
                      <span>
                        {step.externalProof.type === 'notification' ? 'Local notification' : 'External webhook'}: {step.externalProof.recipient || step.externalProof.id}
                      </span>
                    </div>
                    {step.externalProof.summary && (
                      <span className="text-xs text-purple-800 truncate max-w-[200px]">
                        {step.externalProof.summary}
                      </span>
                    )}
                  </div>
                )}

                {/* 4. Expandable Before/After Diff Drawer */}
                {isExpanded && (
                  <div className="p-3 sm:p-4 border-t border-[#DCE1E7] bg-[#F7F8FA] space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono text-[#475467]">
                      <span className="font-semibold text-[#0B1220] uppercase tracking-wide">
                        State Patch Diffs ({step.diff.length} operations)
                      </span>
                      <span>Sensitive secrets auto-redacted</span>
                    </div>

                    {step.diff.length === 0 ? (
                      <div className="p-2.5 rounded bg-white border border-[#DCE1E7] text-xs text-[#475467] font-mono text-center">
                        No structural attribute changes recorded.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {step.diff.map((d: StateDiff, diffIdx: number) => {
                          const isAdd = d.op === 'add';
                          const isRemove = d.op === 'remove';
                          const isReplace = d.op === 'replace';

                          const cleanOldVal = sanitizeValue(d.path, d.oldValue);
                          const cleanNewVal = sanitizeValue(d.path, d.newValue);

                          return (
                            <div
                              key={diffIdx}
                              className={`p-2 rounded border text-xs font-mono flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 ${
                                isAdd
                                  ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                                  : isRemove
                                  ? 'bg-rose-50/80 border-rose-200 text-rose-950'
                                  : 'bg-white border-[#DCE1E7] text-[#101828]'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-xs font-bold uppercase shrink-0 ${
                                    isAdd
                                      ? 'bg-emerald-200 text-emerald-900'
                                      : isRemove
                                      ? 'bg-rose-200 text-rose-900'
                                      : 'bg-sky-100 text-sky-900'
                                  }`}
                                >
                                  {d.op}
                                </span>
                                <span className="font-semibold text-[#0B1220]">
                                  {d.path}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 text-xs truncate max-w-full sm:max-w-[360px]">
                                {(isReplace || isRemove) && d.oldValue !== undefined && (
                                  <span className="line-through text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 truncate" title={cleanOldVal}>
                                    {cleanOldVal}
                                  </span>
                                )}
                                {isReplace && (
                                  <ArrowRight className="w-3 h-3 text-[#98A2B0] shrink-0" />
                                )}
                                {(isReplace || isAdd) && d.newValue !== undefined && (
                                  <span className="font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 truncate" title={cleanNewVal}>
                                    {cleanNewVal}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        </div>
      )}

      {/* 5. One-Click Cryptographic Seal & Merkle Root Verification Bar */}
      <div className="p-4 sm:p-5 bg-[#F7F8FA] border-t border-[#DCE1E7] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-[#445e78]">
            <Lock className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>Receipt Integrity & Server Seal</span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>{verification === 'verified' ? 'Verified' : 'Awaiting verification'}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={verification === 'checking'} onClick={() => void verifyReceipt()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-teal-800 disabled:opacity-50">
            <ShieldCheck className="h-4 w-4" />{verification === 'checking' ? 'Verifying…' : 'Verify SHA-256 & seal'}
          </button>
          <span role="status" className={`text-xs ${verification === 'failed' ? 'text-rose-700' : verification === 'verified' ? 'text-emerald-700' : 'text-slate-500'}`}>{verificationMessage}</span>
        </div>
        {receipt.receiptHash && <code className="block break-all rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-600" aria-label="Receipt SHA-256">SHA-256: {receipt.receiptHash}</code>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Merkle Root */}
          <div className="p-2.5 rounded-lg bg-white border border-[#C3CAD3] shadow-2xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase text-[#475467] font-semibold flex items-center gap-1">
                <Hash className="w-3 h-3 text-[#445e78]" />
                <span>Merkle State Root (SHA-256)</span>
              </span>
              <button
                type="button"
                onClick={() => handleCopy('merkle-root', receipt.merkleStateRoot)}
                className="inline-flex items-center gap-1 text-xs font-mono text-[#0B1220] hover:text-[#445e78] transition-colors"
                title="Copy Merkle State Root"
                aria-label="Copy Merkle State Root"
              >
                {copiedKey === 'merkle-root' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700 font-medium">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Root</span>
                  </>
                )}
              </button>
            </div>
            <code
              className="block font-mono text-xs text-[#0B1220] truncate bg-[#F7F8FA] p-1.5 rounded border border-[#DCE1E7]"
              title={receipt.merkleStateRoot}
            >
              {receipt.merkleStateRoot}
            </code>
          </div>

          {/* Verification Seal */}
          <div className="p-2.5 rounded-lg bg-white border border-[#C3CAD3] shadow-2xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase text-[#475467] font-semibold flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                <span>Vault Verification Seal (HMAC-SHA256)</span>
              </span>
              <button
                type="button"
                onClick={() => handleCopy('verification-seal', receipt.verificationSeal)}
                className="inline-flex items-center gap-1 text-xs font-mono text-[#0B1220] hover:text-[#445e78] transition-colors"
                title="Copy HMAC Verification Seal"
                aria-label="Copy HMAC Verification Seal"
              >
                {copiedKey === 'verification-seal' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700 font-medium">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Seal</span>
                  </>
                )}
              </button>
            </div>
            <code
              className="block font-mono text-xs text-[#0B1220] truncate bg-[#F7F8FA] p-1.5 rounded border border-[#DCE1E7]"
              title={receipt.verificationSeal}
            >
              {receipt.verificationSeal}
            </code>
          </div>
        </div>

        {/* Audit Log Chain Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-mono text-[#475467]">
          <span className="flex items-center gap-1">
            <FileText className="w-3 h-3 text-[#98A2B0]" />
            <span>Receipt #{receipt.receiptId.slice(0, 12)}...</span>
          </span>
          <span className="text-emerald-800 font-medium">
            Stored execution evidence
          </span>
        </div>
      </div>
    </div>
  );
}
