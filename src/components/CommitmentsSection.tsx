import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  GitCommitHorizontal,
  KeyRound,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Divider } from '@astryxdesign/core/Divider';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { List, ListItem } from '@astryxdesign/core/List';
import { Section } from '@astryxdesign/core/Section';
import { Selector } from '@astryxdesign/core/Selector';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import type { UserRole } from '../types/bizsuite';
import type {
  AuditorGrantRecord,
  AuditorScopeType,
  BundleVerificationResult,
  ChainVerificationResult,
  CommitmentDetailResponse,
  CommitmentEvidenceType,
  CommitmentLinkOptions,
  CommitmentRecord,
  CommitmentStatus,
  ProofBundle,
  TenantByokStatus,
} from '../types/evidence';
import { apiRequest } from '../utils/apiClient';
import {
  decryptByokPayload,
  encryptByokPayload,
  extractByokEnvelopeKeyFingerprint,
  generateByokKeyBundle,
} from '../utils/byokCrypto';
import {
  clearProofPin,
  getStoredProofPin,
  resolveCompanyBannerState,
  storeProofPin,
  verifyBundleWithStoredPin,
} from '../utils/proofPin';
import { verifyProofBundleInBrowser } from '../utils/proofVerifier';

interface CommitmentsSectionProps {
  companyId?: string;
  accountName?: string;
  dealId?: string;
  userRole: UserRole;
  onMutated?: () => void;
}

const STATUS_LABELS: Record<CommitmentStatus, string> = {
  promised: 'Promised',
  in_progress: 'In progress',
  kept: 'Kept',
  late: 'Late',
  broken: 'Broken',
  waived: 'Waived',
  disputed: 'Disputed',
};

const EVIDENCE_TYPE_OPTIONS: Array<{ value: CommitmentEvidenceType; label: string }> = [
  { value: 'document', label: 'Document' },
  { value: 'message', label: 'Message' },
  { value: 'approval', label: 'Approval' },
  { value: 'delivery_note', label: 'Delivery note' },
  { value: 'payment', label: 'Payment' },
];

export function CommitmentsSection({
  companyId,
  accountName,
  dealId,
  userRole,
  onMutated,
}: CommitmentsSectionProps) {
  const [commitments, setCommitments] = useState<CommitmentRecord[]>([]);
  const [verification, setVerification] = useState<ChainVerificationResult | null>(null);
  const [linkOptions, setLinkOptions] = useState<CommitmentLinkOptions>({
    deals: [],
    contacts: [],
    projects: [],
    tasks: [],
    invoices: [],
    tickets: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<CommitmentDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [browserCheck, setBrowserCheck] = useState<BundleVerificationResult | null>(null);

  // Create form state
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [promiseStatement, setPromiseStatement] = useState('');
  const [promisedToName, setPromisedToName] = useState('');
  const [promisedToEmail, setPromisedToEmail] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-15');
  const [newAccountName, setNewAccountName] = useState(accountName || '');
  const [newDealId, setNewDealId] = useState(dealId || '');
  const [newProjectId, setNewProjectId] = useState('');
  const [newTaskId, setNewTaskId] = useState('');
  const [newInvoiceId, setNewInvoiceId] = useState('');
  const [newTicketId, setNewTicketId] = useState('');
  const [saving, setSaving] = useState(false);

  // Lifecycle & evidence forms
  const [nextStatus, setNextStatus] = useState<string>('in_progress');
  const [statusNote, setStatusNote] = useState('');
  const [evidenceType, setEvidenceType] = useState<CommitmentEvidenceType>('document');
  const [evidenceTitle, setEvidenceTitle] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [waiveReason, setWaiveReason] = useState('');
  const [disputeReason, setDisputeReason] = useState('');

  // Phase 2: Auditor grants state
  const [auditorOpen, setAuditorOpen] = useState(false);
  const [auditorGrants, setAuditorGrants] = useState<AuditorGrantRecord[]>([]);
  const [auditorEmail, setAuditorEmail] = useState('');
  const [auditorScopeType, setAuditorScopeType] = useState<AuditorScopeType>('company');
  const [auditorScopeAccount, setAuditorScopeAccount] = useState(accountName || '');
  const [auditorScopeCommitment, setAuditorScopeCommitment] = useState('');
  const [auditorStartDate, setAuditorStartDate] = useState('2026-10-01');
  const [auditorEndDate, setAuditorEndDate] = useState('2026-12-31');
  const [auditorHours, setAuditorHours] = useState('72');
  const [issuedPortalUrl, setIssuedPortalUrl] = useState('');
  const [issuedSigningKeyFp, setIssuedSigningKeyFp] = useState('');

  // Phase 4: BYOK state (private key remains strictly in browser state)
  const [byokOpen, setByokOpen] = useState(false);
  const [byokStatus, setByokStatus] = useState<TenantByokStatus | null>(null);
  const [byokPrivateKeyPem, setByokPrivateKeyPem] = useState('');
  const [byokPrivateKeysByFp, setByokPrivateKeysByFp] = useState<Record<string, string>>({});
  const [histKeyFp, setHistKeyFp] = useState('');
  const [histKeyPem, setHistKeyPem] = useState('');
  const [decryptedStatement, setDecryptedStatement] = useState<string>('');

  // Independent customer-held proof key pin state
  const [proofKeyOpen, setProofKeyOpen] = useState(false);
  const [discoveredKey, setDiscoveredKey] = useState<{
    keyId: string;
    algorithm: string;
    publicKeyPem: string;
    keyFingerprint: string;
  } | null>(null);
  const [proofSavedConfirm, setProofSavedConfirm] = useState(false);

  const activeCompanyId =
    companyId ||
    detail?.commitment.company_id ||
    commitments[0]?.company_id ||
    verification?.companyId ||
    '';
  const [storedPin, setStoredPin] = useState(() =>
    companyId ? getStoredProofPin(companyId) : ''
  );
  const [companyCheck, setCompanyCheck] = useState<BundleVerificationResult | null>(null);

  const isManagerOrAdmin = userRole === 'admin' || userRole === 'manager';

  useEffect(() => {
    setStoredPin(activeCompanyId ? getStoredProofPin(activeCompanyId) : '');
    if (activeCompanyId) {
      void apiRequest<{
        keyId: string;
        algorithm: string;
        publicKeyPem: string;
        keyFingerprint: string;
      }>(`/api/proof/${encodeURIComponent(activeCompanyId)}/public-key`)
        .then(setDiscoveredKey)
        .catch(() => {
          // Key discovery unavailable
        });
    }
  }, [activeCompanyId]);

  useEffect(() => {
    let active = true;
    setCompanyCheck(null);
    const cleanPin = storedPin.trim();
    if (!activeCompanyId || !cleanPin) {
      setCompanyCheck(null);
      return () => {
        active = false;
      };
    }
    const pinOpts = cleanPin.includes('BEGIN PUBLIC KEY')
      ? { pinnedPublicKeyPem: cleanPin }
      : { pinnedKeyFingerprint: cleanPin };
    apiRequest<ProofBundle>(`/api/proof/${encodeURIComponent(activeCompanyId)}/bundle`)
      .then((bundle) => verifyProofBundleInBrowser(bundle, pinOpts))
      .then((res) => {
        if (active) setCompanyCheck(res);
      })
      .catch((err) => {
        if (active) {
          setCompanyCheck({
            verified: false,
            errors: [
              {
                layer: 'bundle',
                code: 'bundle_verification_failed',
                message:
                  err instanceof Error
                    ? err.message
                    : 'Unable to fetch and verify company proof bundle.',
              },
            ],
            summary: {
              scope: 'company',
              companyId: activeCompanyId,
              commitmentsChecked: 0,
              evidenceChecked: 0,
              eventsChecked: 0,
              checkpointsChecked: 0,
              merkleProofsChecked: 0,
            },
          });
        }
      });
    return () => {
      active = false;
    };
  }, [activeCompanyId, storedPin, commitments]);

  useEffect(() => {
    setNewAccountName(accountName || '');
    setNewDealId(dealId || '');
    setAuditorScopeAccount(accountName || '');
  }, [accountName, dealId]);

  const loadGovernance = useCallback(async () => {
    try {
      const byok = await apiRequest<TenantByokStatus>('/api/byok/status');
      setByokStatus(byok);
      const firstHistFp = byok.keyHistory?.[0]?.keyFingerprint ?? '';
      if (firstHistFp) {
        setHistKeyFp((prev) => prev || firstHistFp);
      }
    } catch {
      // BYOK may be disabled by feature flag
    }
    if (isManagerOrAdmin) {
      try {
        const res = await apiRequest<{ grants: AuditorGrantRecord[] }>('/api/auditor/grants');
        setAuditorGrants(res.grants);
      } catch {
        // Auditor portal may be disabled by feature flag
      }
    }
  }, [isManagerOrAdmin]);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (accountName) params.set('accountName', accountName);
      if (dealId) params.set('dealId', dealId);
      if (statusFilter) params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const currentPin = storedPin || (activeCompanyId ? getStoredProofPin(activeCompanyId) : '');
      if (currentPin) {
        if (currentPin.includes('BEGIN PUBLIC KEY')) {
          params.set('pinnedPublicKeyPem', currentPin);
        } else {
          params.set('pinnedKeyFingerprint', currentPin);
        }
      }
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest<{
        commitments: CommitmentRecord[];
        verification: ChainVerificationResult;
        linkOptions: CommitmentLinkOptions;
      }>(`/api/commitments${qs}`);
      setCommitments(data.commitments);
      setVerification(data.verification);
      setLinkOptions(data.linkOptions);
      setSelectedId((prev) => {
        if (prev && data.commitments.some((c) => c.id === prev)) return prev;
        return data.commitments[0]?.id ?? '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load commitments.');
    } finally {
      setLoading(false);
    }
  }, [accountName, activeCompanyId, dealId, statusFilter, searchQuery, storedPin]);

  useEffect(() => {
    void loadList();
    void loadGovernance();
  }, [loadList, loadGovernance]);

  const loadDetail = useCallback(async (commitmentId: string) => {
    if (!commitmentId) {
      setDetail(null);
      setBrowserCheck(null);
      setDecryptedStatement('');
      return;
    }
    setDetailLoading(true);
    setDecryptedStatement('');
    try {
      const data = await apiRequest<CommitmentDetailResponse>(
        `/api/commitments/${encodeURIComponent(commitmentId)}`
      );
      setDetail(data);
      setNextStatus(data.commitment.status);
      const verified = await verifyBundleWithStoredPin(
        data.commitment.company_id,
        data.proofBundle
      );
      setBrowserCheck(verified);
      const envFp = extractByokEnvelopeKeyFingerprint(data.commitment.encrypted_payload);
      const privateKeyForEnvelope =
        (envFp && byokPrivateKeysByFp[envFp]) || byokPrivateKeyPem.trim();
      if (data.commitment.encrypted_payload && byokStatus && envFp && privateKeyForEnvelope) {
        try {
          const decoded = await decryptByokPayload(data.commitment.encrypted_payload, {
            wrappedDek: byokStatus.activeKey?.wrappedDek,
            privateKeyPem: privateKeyForEnvelope,
            keyHistory: byokStatus.keyHistory,
            privateKeysByFingerprint: byokPrivateKeysByFp,
          });
          setByokPrivateKeysByFp((prev) => ({
            ...prev,
            [envFp]: privateKeyForEnvelope,
          }));
          setDecryptedStatement(decoded.promiseStatement);
        } catch {
          setDecryptedStatement('');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load commitment detail.');
    } finally {
      setDetailLoading(false);
    }
  }, [byokPrivateKeyPem, byokPrivateKeysByFp, byokStatus]);

  useEffect(() => {
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const counts = useMemo(() => {
    const kept = commitments.filter((c) => c.status === 'kept').length;
    const active = commitments.filter((c) => c.status === 'promised' || c.status === 'in_progress').length;
    const attention = commitments.filter((c) =>
      c.status === 'late' || c.status === 'broken' || c.status === 'disputed'
    ).length;
    return { total: commitments.length, kept, active, attention };
  }, [commitments]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      let outboundStatement = promiseStatement;
      let outboundEncryptedPayload = '';
      if (byokStatus?.enabled && byokStatus.activeKey) {
        if (!byokPrivateKeyPem.trim()) {
          throw new Error(
            'BYOK is active: load your tenant private key in the BYOK panel to encrypt the promise statement before saving.'
          );
        }
        outboundEncryptedPayload = await encryptByokPayload(
          { promiseStatement },
          {
            keyFingerprint: byokStatus.activeKey.keyFingerprint,
            wrappedDek: byokStatus.activeKey.wrappedDek,
            privateKeyPem: byokPrivateKeyPem.trim(),
          }
        );
        outboundStatement = '[BYOK_ENCRYPTED]';
      }

      const created = await apiRequest<CommitmentDetailResponse>('/api/commitments', {
        method: 'POST',
        body: JSON.stringify({
          title,
          promiseStatement: outboundStatement,
          encryptedPayload: outboundEncryptedPayload,
          promisedToName,
          promisedToEmail,
          ownerName,
          dueDate,
          accountName: newAccountName,
          dealId: newDealId || null,
          projectId: newProjectId || null,
          taskId: newTaskId || null,
          invoiceId: newInvoiceId || null,
          ticketId: newTicketId || null,
        }),
      });
      setTitle('');
      setPromiseStatement('');
      setPromisedToName('');
      setPromisedToEmail('');
      setOwnerName('');
      setCreateOpen(false);
      setNotice('Commitment recorded and sealed to the proof ledger.');
      await loadList();
      setSelectedId(created.commitment.id);
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create commitment.');
    } finally {
      setSaving(false);
    }
  };

  const handleIssueAuditorGrant = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !auditorEmail.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    setIssuedPortalUrl('');
    setIssuedSigningKeyFp('');
    try {
      const scope =
        auditorScopeType === 'account'
          ? { type: 'account' as const, accountName: auditorScopeAccount.trim() }
          : auditorScopeType === 'commitment'
            ? {
                type: 'commitment' as const,
                commitmentId: auditorScopeCommitment.trim() || selectedId,
              }
            : auditorScopeType === 'date_range'
              ? {
                  type: 'date_range' as const,
                  startDate: auditorStartDate.trim(),
                  endDate: auditorEndDate.trim(),
                }
              : { type: 'company' as const };
      const res = await apiRequest<{
        grant: AuditorGrantRecord;
        portalUrl: string;
        signingKeyFingerprint: string;
      }>('/api/auditor/grants', {
        method: 'POST',
        body: JSON.stringify({
          auditorEmail: auditorEmail.trim(),
          scope,
          expiresInHours: Number(auditorHours) || 72,
        }),
      });
      setIssuedPortalUrl(res.portalUrl);
      setIssuedSigningKeyFp(res.signingKeyFingerprint);
      setAuditorEmail('');
      setNotice(
        `Issued scoped auditor grant ${res.grant.id}. Share the link and the signing key fingerprint via separate channels.`
      );
      await loadGovernance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue auditor grant.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeAuditorGrant = async (grantId: string) => {
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/auditor/grants/${encodeURIComponent(grantId)}/revoke`, {
        method: 'POST',
      });
      setNotice(`Revoked auditor grant ${grantId} immediately.`);
      await loadGovernance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke auditor grant.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateByokKey = async (rotate: boolean) => {
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const priorFp = byokStatus?.activeKey?.keyFingerprint;
      const priorPem = byokPrivateKeyPem.trim();
      const bundle = await generateByokKeyBundle();
      setByokPrivateKeysByFp((prev) => ({
        ...prev,
        ...(priorFp && priorPem ? { [priorFp]: priorPem } : {}),
        [bundle.keyFingerprint]: bundle.privateKeyPem,
      }));
      setByokPrivateKeyPem(bundle.privateKeyPem);
      const endpoint = rotate ? '/api/byok/rotate' : '/api/byok/keys';
      const res = await apiRequest<{ status: TenantByokStatus }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          algorithm: bundle.algorithm,
          publicKeyPem: bundle.publicKeyPem,
          wrappedDek: bundle.wrappedDek,
        }),
      });
      setByokStatus(res.status);
      setHistKeyFp(res.status.keyHistory?.[0]?.keyFingerprint ?? bundle.keyFingerprint);

      // Encrypt existing plaintext commitments in browser when BYOK becomes active
      const plaintextRows = commitments.filter(
        (c) =>
          c.promise_statement &&
          c.promise_statement !== '[BYOK_ENCRYPTED]' &&
          !c.encrypted_payload
      );
      let backfilledCount = 0;
      if (plaintextRows.length > 0) {
        const encryptedBatch = await Promise.all(
          plaintextRows.map(async (c) => ({
            id: c.id,
            encryptedPayload: await encryptByokPayload(
              { promiseStatement: c.promise_statement },
              {
                keyFingerprint: bundle.keyFingerprint,
                wrappedDek: bundle.wrappedDek,
                privateKeyPem: bundle.privateKeyPem,
              }
            ),
          }))
        );
        // Test-decrypt one record locally before committing backfill envelopes to the server
        const sanityDecoded = await decryptByokPayload(encryptedBatch[0].encryptedPayload, {
          wrappedDek: bundle.wrappedDek,
          privateKeyPem: bundle.privateKeyPem,
          keyHistory: res.status.keyHistory,
          privateKeysByFingerprint: {
            [bundle.keyFingerprint]: bundle.privateKeyPem,
          },
        });
        if (sanityDecoded.promiseStatement !== plaintextRows[0].promise_statement) {
          throw new Error('BYOK pre-backfill test decryption failed; aborted without modifying server records.');
        }

        const backfillRes = await apiRequest<{ commitmentsUpdated: number; status: TenantByokStatus }>(
          '/api/byok/backfill',
          {
            method: 'POST',
            body: JSON.stringify({ commitments: encryptedBatch }),
          }
        );
        backfilledCount = backfillRes.commitmentsUpdated;
        setByokStatus(backfillRes.status);
      }

      setNotice(
        `${rotate ? 'Rotated' : 'Registered'} tenant BYOK key (${bundle.keyFingerprint})${backfilledCount > 0 ? ` and encrypted ${backfilledCount} existing commitment(s)` : ''}. Download and store your private key PEM offline.`
      );
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to configure BYOK key.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPrivateKey = () => {
    if (!byokPrivateKeyPem.trim()) return;
    const blob = new Blob([byokPrivateKeyPem], { type: 'application/x-pem-file' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ciphersuite-byok-private-key-${byokStatus?.activeKey?.keyFingerprint.slice(0, 8) || 'key'}.pem`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleStatusUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (!detail || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await apiRequest<CommitmentDetailResponse>(
        `/api/commitments/${encodeURIComponent(detail.commitment.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus, note: statusNote }),
        }
      );
      setDetail(updated);
      setStatusNote('');
      setNotice(`Status updated to ${STATUS_LABELS[updated.commitment.status]}.`);
      setBrowserCheck(
        await verifyBundleWithStoredPin(updated.commitment.company_id, updated.proofBundle)
      );
      await loadList();
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update commitment status.');
    } finally {
      setSaving(false);
    }
  };

  const handleAttachEvidence = async (event: FormEvent) => {
    event.preventDefault();
    if (!detail || saving || !evidenceTitle.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      let outboundSummary = evidenceSummary.trim();
      if (outboundSummary && byokStatus?.enabled && byokStatus.activeKey) {
        if (!byokPrivateKeyPem.trim()) {
          throw new Error(
            'BYOK is active: load your tenant private key in the BYOK panel to encrypt evidence summary before attaching.'
          );
        }
        outboundSummary = await encryptByokPayload(
          { promiseStatement: outboundSummary },
          {
            keyFingerprint: byokStatus.activeKey.keyFingerprint,
            wrappedDek: byokStatus.activeKey.wrappedDek,
            privateKeyPem: byokPrivateKeyPem.trim(),
          }
        );
      }

      const updated = await apiRequest<CommitmentDetailResponse>(
        `/api/commitments/${encodeURIComponent(detail.commitment.id)}/evidence`,
        {
          method: 'POST',
          body: JSON.stringify({
            evidenceType,
            title: evidenceTitle.trim(),
            summary: outboundSummary,
          }),
        }
      );
      setDetail(updated);
      setEvidenceTitle('');
      setEvidenceSummary('');
      setBrowserCheck(
        await verifyBundleWithStoredPin(updated.commitment.company_id, updated.proofBundle)
      );
      setNotice('Evidence hashed and appended to commitment receipt.');
      await loadList();
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach evidence.');
    } finally {
      setSaving(false);
    }
  };

  const handleWaive = async (event: FormEvent) => {
    event.preventDefault();
    if (!detail || saving || !waiveReason.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await apiRequest<CommitmentDetailResponse>(
        `/api/commitments/${encodeURIComponent(detail.commitment.id)}/waive`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: waiveReason.trim() }),
        }
      );
      setDetail(updated);
      setWaiveReason('');
      setBrowserCheck(
        await verifyBundleWithStoredPin(updated.commitment.company_id, updated.proofBundle)
      );
      setNotice('Commitment waived with signed receipt.');
      await loadList();
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to waive commitment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDispute = async (event: FormEvent) => {
    event.preventDefault();
    if (!detail || saving || !disputeReason.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await apiRequest<CommitmentDetailResponse>(
        `/api/commitments/${encodeURIComponent(detail.commitment.id)}/dispute`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: disputeReason.trim() }),
        }
      );
      setDetail(updated);
      setDisputeReason('');
      setBrowserCheck(
        await verifyBundleWithStoredPin(updated.commitment.company_id, updated.proofBundle)
      );
      setNotice('Dispute recorded in proof ledger.');
      await loadList();
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to dispute commitment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBundle = () => {
    if (!detail) return;
    const blob = new Blob([JSON.stringify(detail.proofBundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `commitment-proof-${detail.commitment.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const statusUpdateOptions = useMemo(() => {
    const base: Array<{ value: CommitmentStatus; label: string }> = [
      { value: 'promised', label: 'Promised' },
      { value: 'in_progress', label: 'In progress' },
      { value: 'kept', label: 'Kept' },
      { value: 'late', label: 'Late' },
    ];
    if (isManagerOrAdmin) {
      base.push({ value: 'broken', label: 'Broken' });
    }
    return base;
  }, [isManagerOrAdmin]);

  const companyBanner = resolveCompanyBannerState({
    storedPin,
    companyCheck,
  });

  return (
    <VStack gap={4}>
      <HStack justify="between" align="center" wrap="wrap" gap={3}>
        <VStack gap={0.5}>
          <HStack gap={2} align="center">
            <Heading level={2}>Promise ledger</Heading>
            <Badge label={String(counts.total)} variant="neutral" />
          </HStack>
          <Text type="supporting">
            {accountName
              ? `Every commitment for ${accountName}, tied to attached evidence as a hash-chained event record, sealed by a signed Ed25519 checkpoint.`
              : 'Every commitment in one place, tied to the account, deal, project, or invoice — stored as a hash-chained event record, sealed by a signed Ed25519 checkpoint.'}
          </Text>
        </VStack>
        <HStack gap={2} wrap="wrap">
          <Button
            label="Refresh"
            variant="secondary"
            size="sm"
            icon={<Icon icon={RefreshCw} size="sm" />}
            onClick={() => void loadList()}
          />
          <Button
            label={proofKeyOpen ? 'Close proof key' : 'Proof key'}
            variant="secondary"
            size="sm"
            icon={<Icon icon={ShieldCheck} size="sm" />}
            onClick={() => setProofKeyOpen((prev) => !prev)}
          />
          {isManagerOrAdmin && (
            <Button
              label={auditorOpen ? 'Close auditor panel' : 'Auditor grants'}
              variant="secondary"
              size="sm"
              icon={<Icon icon={UserCheck} size="sm" />}
              onClick={() => setAuditorOpen((prev) => !prev)}
            />
          )}
          <Button
            label={byokOpen ? 'Close BYOK panel' : 'BYOK keys'}
            variant="secondary"
            size="sm"
            icon={<Icon icon={KeyRound} size="sm" />}
            onClick={() => setByokOpen((prev) => !prev)}
          />
          <Button
            label="Offline verifier"
            variant="ghost"
            size="sm"
            href="/verify"
            icon={<Icon icon={ExternalLink} size="sm" />}
          />
          <Button
            label={createOpen ? 'Cancel' : 'New commitment'}
            variant="primary"
            size="sm"
            icon={<Icon icon={Plus} size="sm" />}
            onClick={() => setCreateOpen((prev) => !prev)}
          />
        </HStack>
      </HStack>

      <Banner
        status={companyBanner.status}
        title={companyBanner.title}
        description={companyBanner.description}
      />

      {proofKeyOpen && (
        <Card padding={4} elevation="low">
          <VStack gap={3}>
            <HStack justify="between" align="center" wrap="wrap">
              <HStack gap={2} align="center">
                <Icon icon={ShieldCheck} size="sm" />
                <Heading level={3}>Proof key &amp; local browser pin</Heading>
              </HStack>
              <Text type="label">
                {storedPin ? 'Pinned' : 'Not pinned — authenticity cannot be verified.'}
              </Text>
            </HStack>
            <Text type="supporting">
              The discovery endpoint only fetches the company public key. Authenticity depends on
              saving the fingerprint outside CipherSuite and pinning it in this browser.
            </Text>
            {discoveredKey ? (
              <VStack gap={2}>
                <CodeBlock
                  title="Current Ed25519 fingerprint (SHA-256)"
                  language="text"
                  hasCopyButton
                  code={discoveredKey.keyFingerprint}
                />
                <CodeBlock
                  title="Current Ed25519 public key (PEM)"
                  language="text"
                  isWrapped
                  hasCopyButton
                  code={discoveredKey.publicKeyPem}
                />
                <CheckboxInput
                  label="I have saved this fingerprint outside CipherSuite"
                  value={proofSavedConfirm}
                  onChange={setProofSavedConfirm}
                />
                <HStack gap={2} wrap="wrap">
                  <Button
                    label="Copy fingerprint"
                    variant="secondary"
                    size="sm"
                    icon={<Icon icon={Copy} size="sm" />}
                    onClick={() => {
                      void navigator.clipboard?.writeText(discoveredKey.keyFingerprint);
                      setNotice('Proof key fingerprint copied.');
                    }}
                  />
                  <Button
                    label="Download public key"
                    variant="secondary"
                    size="sm"
                    icon={<Icon icon={Download} size="sm" />}
                    onClick={() => {
                      const blob = new Blob([discoveredKey.publicKeyPem], {
                        type: 'application/x-pem-file',
                      });
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = `ciphersuite-proof-public-key-${activeCompanyId || 'tenant'}.pem`;
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                  />
                  <Button
                    label="Pin this key"
                    variant="primary"
                    size="sm"
                    isDisabled={!proofSavedConfirm || !activeCompanyId}
                    onClick={() => {
                      if (!activeCompanyId) return;
                      storeProofPin(activeCompanyId, discoveredKey.keyFingerprint);
                      const persisted = getStoredProofPin(activeCompanyId);
                      setStoredPin(persisted);
                      if (persisted) {
                        setNotice('Proof key pinned locally in browser.');
                        void loadList();
                        if (selectedId) void loadDetail(selectedId);
                      }
                    }}
                  />
                  {storedPin && activeCompanyId && (
                    <Button
                      label="Clear pin"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        clearProofPin(activeCompanyId);
                        setStoredPin('');
                        setProofSavedConfirm(false);
                        void loadList();
                        if (selectedId) void loadDetail(selectedId);
                      }}
                    />
                  )}
                </HStack>
              </VStack>
            ) : (
              <Text type="supporting">Unable to discover tenant proof key.</Text>
            )}
          </VStack>
        </Card>
      )}

      {error && (
        <Banner status="error" title="Action failed" description={error} />
      )}
      {notice && (
        <Banner status="success" title="Ledger updated" description={notice} />
      )}

      {auditorOpen && isManagerOrAdmin && (
        <Card padding={4} elevation="low">
          <VStack gap={3}>
            <HStack justify="between" align="center" wrap="wrap">
              <HStack gap={2} align="center">
                <Icon icon={UserCheck} size="sm" />
                <Heading level={3}>Scoped read-only auditor grants</Heading>
                <Badge label={String(auditorGrants.length)} variant="neutral" />
              </HStack>
            </HStack>
            <Text type="supporting">
              Issue time-bounded, read-only links limited to one company, account, commitment, or date
              range. Share the signing key fingerprint over a separate channel so the auditor can
              verify independently.
            </Text>
            <form onSubmit={(e) => void handleIssueAuditorGrant(e)}>
              <VStack gap={2}>
                <Grid columns={{ minWidth: 180, max: 3 }} gap={2}>
                  <TextInput
                    label="Auditor email"
                    type="email"
                    value={auditorEmail}
                    onChange={setAuditorEmail}
                    isRequired
                    placeholder="auditor@customer.example"
                  />
                  <Selector
                    label="Scope type"
                    value={auditorScopeType}
                    onChange={(v) => setAuditorScopeType(v as AuditorScopeType)}
                    options={[
                      { value: 'company', label: 'Whole company' },
                      { value: 'account', label: 'Single account' },
                      { value: 'commitment', label: 'Single commitment' },
                      { value: 'date_range', label: 'Date range' },
                    ]}
                  />
                  <TextInput
                    label="Expires in (hours)"
                    value={auditorHours}
                    onChange={setAuditorHours}
                    placeholder="72"
                  />
                </Grid>
                {auditorScopeType === 'account' && (
                  <TextInput
                    label="Account name"
                    value={auditorScopeAccount}
                    onChange={setAuditorScopeAccount}
                    isRequired
                    placeholder="e.g., Helios Clearing House"
                  />
                )}
                {auditorScopeType === 'commitment' && (
                  <Selector
                    label="Commitment record"
                    value={auditorScopeCommitment || selectedId}
                    onChange={setAuditorScopeCommitment}
                    options={commitments.map((c) => ({ value: c.id, label: `${c.title} (${c.id})` }))}
                  />
                )}
                {auditorScopeType === 'date_range' && (
                  <Grid columns={{ minWidth: 160, max: 2 }} gap={2}>
                    <TextInput
                      label="Start date (YYYY-MM-DD)"
                      value={auditorStartDate}
                      onChange={setAuditorStartDate}
                      isRequired
                    />
                    <TextInput
                      label="End date (YYYY-MM-DD)"
                      value={auditorEndDate}
                      onChange={setAuditorEndDate}
                      isRequired
                    />
                  </Grid>
                )}
                <HStack justify="end">
                  <Button
                    type="submit"
                    label={saving ? 'Issuing…' : 'Issue read-only auditor token'}
                    variant="primary"
                    size="sm"
                    isDisabled={saving}
                  />
                </HStack>
              </VStack>
            </form>
            {issuedPortalUrl && (
              <VStack gap={2}>
                <CodeBlock
                  title="One-time auditor link (copy now; not recoverable later)"
                  language="text"
                  hasCopyButton
                  code={`${window.location.origin}${issuedPortalUrl}`}
                />
                {issuedSigningKeyFp && (
                  <CodeBlock
                    title="Out-of-band signing key fingerprint (share via separate channel)"
                    language="text"
                    hasCopyButton
                    code={issuedSigningKeyFp}
                  />
                )}
              </VStack>
            )}
            {auditorGrants.length > 0 && (
              <List density="compact" listStyle="none">
                {auditorGrants.map((grant) => (
                  <ListItem
                    key={grant.id}
                    itemKey={grant.id}
                    label={`${grant.auditorEmail} · ${grant.scope.type} · ${grant.status}`}
                    description={`Expires ${grant.expiresAt}${grant.revokedAt ? ` · Revoked ${grant.revokedAt}` : ''}`}
                    endContent={
                      grant.status === 'active' ? (
                        <Button
                          label="Revoke"
                          variant="destructive"
                          size="sm"
                          onClick={() => void handleRevokeAuditorGrant(grant.id)}
                        />
                      ) : undefined
                    }
                  />
                ))}
              </List>
            )}
          </VStack>
        </Card>
      )}

      {byokOpen && (
        <Card padding={4} elevation="low">
          <VStack gap={3}>
            <HStack justify="between" align="center" wrap="wrap">
              <HStack gap={2} align="center">
                <Icon icon={Lock} size="sm" />
                <Heading level={3}>Operator-Blind / BYOK Field Encryption</Heading>
                <Badge label={byokStatus?.enabled ? 'Active' : 'Off'} variant="neutral" />
              </HStack>
              {isManagerOrAdmin && (
                <HStack gap={2}>
                  <Button
                    label={byokStatus?.enabled ? 'Rotate BYOK key' : 'Generate & register BYOK key'}
                    variant="primary"
                    size="sm"
                    isDisabled={saving}
                    onClick={() => void handleGenerateByokKey(Boolean(byokStatus?.enabled))}
                  />
                  {byokPrivateKeyPem.trim() && (
                    <Button
                      label="Download private key PEM"
                      variant="secondary"
                      size="sm"
                      icon={<Icon icon={Download} size="sm" />}
                      onClick={handleDownloadPrivateKey}
                    />
                  )}
                </HStack>
              )}
            </HStack>
            <Text type="supporting">
              Optional customer-held WebCrypto encryption (RSA-OAEP-256 wrapped AES-GCM-256 DEK).
              The server stores only the public key and wrapped DEK — never your private key.
            </Text>
            {byokStatus && (
              <Grid columns={{ minWidth: 220, max: 2 }} gap={2}>
                <Card variant="muted" padding={2}>
                  <VStack gap={0.5}>
                    <Text type="label">Encrypted end-to-end in browser</Text>
                    <Text type="supporting">{byokStatus.encryptedFields.join(' · ')}</Text>
                  </VStack>
                </Card>
                <Card variant="muted" padding={2}>
                  <VStack gap={0.5}>
                    <Text type="label">Unencrypted operational metadata</Text>
                    <Text type="supporting">
                      Titles, statuses, due dates, account names, and verification hashes remain
                      server-readable; this is selective field encryption, not full zero-knowledge.
                      {(byokStatus.unencryptedCommitmentCount ?? 0) > 0
                        ? ` Existing unencrypted commitments awaiting backfill: ${byokStatus.unencryptedCommitmentCount}.`
                        : ''}
                    </Text>
                  </VStack>
                </Card>
              </Grid>
            )}
            <TextArea
              label="Active tenant private key PEM (browser memory only — never transmitted)"
              value={byokPrivateKeyPem}
              onChange={setByokPrivateKeyPem}
              rows={4}
              placeholder="-----BEGIN PRIVATE KEY-----..."
            />
            {byokStatus && byokStatus.keyHistory.length > 0 && (
              <>
                <Divider />
                <VStack gap={2}>
                  <Text type="label">Historical key (for pre-rotation ciphertext decryption)</Text>
                  <Selector
                    label="Select key fingerprint from history"
                    value={histKeyFp || byokStatus.keyHistory[0].keyFingerprint}
                    onChange={setHistKeyFp}
                    options={byokStatus.keyHistory.map((k) => ({
                      value: k.keyFingerprint,
                      label: `${k.keyFingerprint.slice(0, 16)}… (${k.status})`,
                    }))}
                  />
                  <TextArea
                    label="Paste historical private key PEM (does not overwrite current active key)"
                    value={histKeyPem}
                    onChange={setHistKeyPem}
                    rows={3}
                    placeholder="-----BEGIN PRIVATE KEY-----..."
                  />
                  <HStack gap={2} align="center" justify="between" wrap="wrap">
                    <Text type="supporting">
                      Loaded historical keys: {String(Object.keys(byokPrivateKeysByFp).length)}
                    </Text>
                    <Button
                      label="Load historical key for fingerprint"
                      variant="secondary"
                      size="sm"
                      isDisabled={!(histKeyFp || byokStatus.keyHistory[0]?.keyFingerprint) || !histKeyPem.trim()}
                      onClick={() => {
                        const targetFp = histKeyFp || byokStatus.keyHistory[0]?.keyFingerprint;
                        if (!targetFp || !histKeyPem.trim()) return;
                        setByokPrivateKeysByFp((prev) => ({
                          ...prev,
                          [targetFp]: histKeyPem.trim(),
                        }));
                        setHistKeyPem('');
                        setNotice(`Loaded historical BYOK private key for ${targetFp.slice(0, 12)}… into browser memory.`);
                      }}
                    />
                  </HStack>
                </VStack>
              </>
            )}
          </VStack>
        </Card>
      )}

      <Grid columns={{ minWidth: 160, max: 4 }} gap={3}>
        <Card padding={3}>
          <VStack gap={0.5}>
            <Text type="supporting">Total commitments</Text>
            <Heading level={3}>{String(counts.total)}</Heading>
          </VStack>
        </Card>
        <Card padding={3}>
          <VStack gap={0.5}>
            <Text type="supporting">Kept</Text>
            <Heading level={3}>{String(counts.kept)}</Heading>
          </VStack>
        </Card>
        <Card padding={3}>
          <VStack gap={0.5}>
            <Text type="supporting">Promised &amp; active</Text>
            <Heading level={3}>{String(counts.active)}</Heading>
          </VStack>
        </Card>
        <Card padding={3}>
          <VStack gap={0.5}>
            <Text type="supporting">Late / disputed / broken</Text>
            <Heading level={3}>{String(counts.attention)}</Heading>
          </VStack>
        </Card>
      </Grid>

      {createOpen && (
        <Card padding={4} elevation="low">
          <form onSubmit={(e) => void handleCreate(e)}>
            <VStack gap={3}>
              <Heading level={3}>Record customer commitment</Heading>
              <Grid columns={{ minWidth: 220, max: 2 }} gap={3}>
                <TextInput
                  label="Commitment title"
                  value={title}
                  onChange={setTitle}
                  isRequired
                  placeholder="e.g., Q4 Telemetry Cutover SLA"
                />
                <TextInput
                  label="Promised to (customer)"
                  value={promisedToName}
                  onChange={setPromisedToName}
                  isRequired
                  placeholder="e.g., Dr. Nadia Patel"
                />
                <TextInput
                  label="Recipient email"
                  type="email"
                  value={promisedToEmail}
                  onChange={setPromisedToEmail}
                  placeholder="client@company.com"
                />
                <TextInput
                  label="Account name"
                  value={newAccountName}
                  onChange={setNewAccountName}
                  placeholder="e.g., Helios Clearing House"
                />
                <TextInput
                  label="Owner name"
                  value={ownerName}
                  onChange={setOwnerName}
                  placeholder="Defaults to your name"
                />
                <TextInput
                  label="Due date (YYYY-MM-DD)"
                  value={dueDate}
                  onChange={setDueDate}
                  isRequired
                  placeholder="2026-12-15"
                />
              </Grid>
              <TextArea
                label="Promise statement"
                value={promiseStatement}
                onChange={setPromiseStatement}
                rows={2}
                placeholder="Exact scope, SLA, or deliverable committed to the customer."
              />
              <Grid columns={{ minWidth: 180, max: 3 }} gap={3}>
                <Selector
                  label="Linked deal"
                  value={newDealId}
                  onChange={setNewDealId}
                  options={[
                    { value: '', label: 'None linked' },
                    ...linkOptions.deals.map((d) => ({
                      value: d.id,
                      label: `${d.title} (${d.account_name})`,
                    })),
                  ]}
                />
                <Selector
                  label="Linked invoice"
                  value={newInvoiceId}
                  onChange={setNewInvoiceId}
                  options={[
                    { value: '', label: 'None linked' },
                    ...linkOptions.invoices.map((inv) => ({
                      value: inv.id,
                      label: `${inv.invoice_number} · ${inv.client_name}`,
                    })),
                  ]}
                />
                <Selector
                  label="Linked project task"
                  value={newTaskId}
                  onChange={setNewTaskId}
                  options={[
                    { value: '', label: 'None linked' },
                    ...linkOptions.tasks.map((t) => ({
                      value: t.id,
                      label: `${t.title} (${t.project_name})`,
                    })),
                  ]}
                />
                <Selector
                  label="Linked project"
                  value={newProjectId}
                  onChange={setNewProjectId}
                  options={[
                    { value: '', label: 'None linked' },
                    ...linkOptions.projects.map((p) => ({
                      value: p.id,
                      label: `${p.code} · ${p.name}`,
                    })),
                  ]}
                />
                <Selector
                  label="Linked support ticket"
                  value={newTicketId}
                  onChange={setNewTicketId}
                  options={[
                    { value: '', label: 'None linked' },
                    ...linkOptions.tickets.map((t) => ({
                      value: t.id,
                      label: `${t.ticket_code} · ${t.subject}`,
                    })),
                  ]}
                />
              </Grid>
              <HStack gap={2} justify="end">
                <Button
                  label="Cancel"
                  variant="ghost"
                  onClick={() => setCreateOpen(false)}
                />
                <Button
                  type="submit"
                  label={saving ? 'Signing receipt…' : 'Create & sign commitment'}
                  variant="primary"
                  isDisabled={saving}
                />
              </HStack>
            </VStack>
          </form>
        </Card>
      )}

      <Grid columns={{ minWidth: 220, max: 2 }} gap={3}>
        <TextInput
          label="Filter commitments"
          type="search"
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search title, account, owner, or ID…"
        />
        <Selector
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'promised', label: 'Promised' },
            { value: 'in_progress', label: 'In progress' },
            { value: 'kept', label: 'Kept' },
            { value: 'late', label: 'Late' },
            { value: 'broken', label: 'Broken' },
            { value: 'waived', label: 'Waived' },
            { value: 'disputed', label: 'Disputed' },
          ]}
        />
      </Grid>

      <Grid columns={{ minWidth: 320, max: 2 }} gap={4} align="start">
        <Section variant="muted" padding={3}>
          <VStack gap={2}>
            <HStack justify="between" align="center">
              <Text type="label">Ledger records</Text>
              <Badge label={String(commitments.length)} variant="neutral" />
            </HStack>
            {loading ? (
              <Text type="supporting">Loading commitments…</Text>
            ) : commitments.length === 0 ? (
              <Text type="supporting">No commitments recorded for this filter.</Text>
            ) : (
              <List density="balanced" listStyle="none">
                {commitments.map((item) => (
                  <ListItem
                    key={item.id}
                    itemKey={item.id}
                    isSelected={item.id === selectedId}
                    align="first-line"
                    label={item.title}
                    description={`${item.account_name || item.promised_to_name} · Owner: ${item.owner_name} · Due ${item.due_date} · ${STATUS_LABELS[item.status]}`}
                    startContent={<Icon icon={FileCheck2} size="sm" />}
                    endContent={<Badge label={String(item.evidence_count ?? 0)} variant="neutral" />}
                    onClick={() => setSelectedId(item.id)}
                  />
                ))}
              </List>
            )}
          </VStack>
        </Section>

        <Card padding={4}>
          {detailLoading || !detail ? (
            <Text type="supporting">
              {detailLoading ? 'Verifying commitment receipt…' : 'Select a commitment to inspect its trace and cryptographic receipt.'}
            </Text>
          ) : (
            <VStack gap={4}>
              <HStack justify="between" align="start" gap={2} wrap="wrap">
                <VStack gap={0.5}>
                  <Text type="supporting">{detail.commitment.id}</Text>
                  <Heading level={3}>{detail.commitment.title}</Heading>
                  <Text type="body">
                    {detail.commitment.encrypted_payload
                      ? decryptedStatement || '[Encrypted in browser with tenant BYOK key — load private key in BYOK panel to read plaintext]'
                      : detail.commitment.promise_statement || 'No additional promise statement recorded.'}
                  </Text>
                </VStack>
                <HStack gap={2}>
                  <Button
                    label="Download proof bundle"
                    variant="secondary"
                    size="sm"
                    icon={<Icon icon={Download} size="sm" />}
                    onClick={handleDownloadBundle}
                  />
                </HStack>
              </HStack>

              <Grid columns={{ minWidth: 160, max: 2 }} gap={2}>
                <Card variant="muted" padding={2}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Promised by → to</Text>
                    <Text type="label">
                      {detail.commitment.promised_by_name} → {detail.commitment.promised_to_name}
                    </Text>
                  </VStack>
                </Card>
                <Card variant="muted" padding={2}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Status · Owner · Due date</Text>
                    <Text type="label">
                      {STATUS_LABELS[detail.commitment.status]} · {detail.commitment.owner_name} · {detail.commitment.due_date}
                    </Text>
                  </VStack>
                </Card>
              </Grid>

              {browserCheck && (
                <Banner
                  status={browserCheck.verified ? 'success' : 'error'}
                  title={
                    browserCheck.verified
                      ? 'Browser WebCrypto receipt verified'
                      : 'Browser WebCrypto verification failed'
                  }
                  description={
                    browserCheck.verified
                      ? `Ed25519 signature, ${browserCheck.summary.merkleProofsChecked} Merkle inclusion proof(s), and ${browserCheck.summary.eventsChecked} hash-chained event(s) verified locally.`
                      : browserCheck.errors.map((e) => e.message).join(' ')
                  }
                />
              )}

              <Divider />

              <VStack gap={2}>
                <HStack justify="between" align="center">
                  <HStack gap={1.5} align="center">
                    <Icon icon={Link2} size="sm" />
                    <Text type="label">Deal-to-cash trace</Text>
                  </HStack>
                  <Badge label={String(detail.trace.filter((t) => t.present).length)} variant="neutral" />
                </HStack>
                <List density="compact" listStyle="none">
                  {detail.trace.map((stage) => (
                    <ListItem
                      key={stage.stage}
                      itemKey={stage.stage}
                      label={`${stage.label} · ${stage.status}`}
                      description={`${stage.summary}${stage.hash ? ` · hash ${stage.hash.slice(0, 12)}…` : ''}`}
                      startContent={
                        stage.present ? (
                          <Icon icon={CheckCircle2} size="sm" />
                        ) : (
                          <Icon icon={AlertTriangle} size="sm" />
                        )
                      }
                    />
                  ))}
                </List>
              </VStack>

              <Divider />

              <VStack gap={2}>
                <HStack justify="between" align="center">
                  <Text type="label">Attached evidence</Text>
                  <Badge label={String(detail.evidence.length)} variant="neutral" />
                </HStack>
                {detail.evidence.length === 0 ? (
                  <Text type="supporting">No evidence artifacts attached yet.</Text>
                ) : (
                  <List density="compact" listStyle="none">
                    {detail.evidence.map((ev) => (
                      <ListItem
                        key={ev.id}
                        itemKey={ev.id}
                        label={`${ev.title} (${ev.evidence_type})`}
                        description={`${ev.summary.startsWith('v1:byok:') ? '[BYOK encrypted in browser]' : ev.summary || 'Recorded artifact'} · SHA-256 ${ev.content_hash.slice(0, 16)}… · ${ev.recorded_by_name}`}
                      />
                    ))}
                  </List>
                )}

                <form onSubmit={(e) => void handleAttachEvidence(e)}>
                  <VStack gap={2}>
                    <Text type="label">Attach evidence</Text>
                    <Grid columns={{ minWidth: 160, max: 2 }} gap={2}>
                      <Selector
                        label="Evidence type"
                        value={evidenceType}
                        onChange={(v) => setEvidenceType(v as CommitmentEvidenceType)}
                        options={EVIDENCE_TYPE_OPTIONS}
                      />
                      <TextInput
                        label="Evidence title"
                        value={evidenceTitle}
                        onChange={setEvidenceTitle}
                        isRequired
                        placeholder="e.g., Signed delivery receipt"
                      />
                    </Grid>
                    <TextInput
                      label="Summary"
                      value={evidenceSummary}
                      onChange={setEvidenceSummary}
                      placeholder="Short factual description of this artifact"
                    />
                    <Button
                      type="submit"
                      label={saving ? 'Attaching…' : 'Attach & hash evidence'}
                      variant="secondary"
                      size="sm"
                      isDisabled={saving}
                    />
                  </VStack>
                </form>
              </VStack>

              <Divider />

              <VStack gap={2}>
                <Text type="label">Lifecycle controls</Text>
                <form onSubmit={(e) => void handleStatusUpdate(e)}>
                  <Grid columns={{ minWidth: 160, max: 2 }} gap={2} align="end">
                    <Selector
                      label="Transition status"
                      value={nextStatus}
                      onChange={setNextStatus}
                      options={statusUpdateOptions}
                    />
                    <TextInput
                      label="Status note"
                      value={statusNote}
                      onChange={setStatusNote}
                      placeholder="Reason or verification reference"
                    />
                  </Grid>
                  <HStack gap={2} paddingBlockStart={2}>
                    <Button
                      type="submit"
                      label="Update status"
                      variant="primary"
                      size="sm"
                      isDisabled={saving}
                    />
                  </HStack>
                </form>

                <Grid columns={{ minWidth: 200, max: 2 }} gap={3}>
                  <form onSubmit={(e) => void handleDispute(e)}>
                    <VStack gap={2}>
                      <TextInput
                        label="Dispute reason"
                        value={disputeReason}
                        onChange={setDisputeReason}
                        placeholder="Record dispute details"
                      />
                      <Button
                        type="submit"
                        label="Dispute commitment"
                        variant="secondary"
                        size="sm"
                        isDisabled={saving || !disputeReason.trim()}
                      />
                    </VStack>
                  </form>

                  {isManagerOrAdmin && (
                    <form onSubmit={(e) => void handleWaive(e)}>
                      <VStack gap={2}>
                        <TextInput
                          label="Waive reason (manager/admin)"
                          value={waiveReason}
                          onChange={setWaiveReason}
                          placeholder="Authorization note for waiving"
                        />
                        <Button
                          type="submit"
                          label="Waive commitment"
                          variant="destructive"
                          size="sm"
                          isDisabled={saving || !waiveReason.trim()}
                        />
                      </VStack>
                    </form>
                  )}
                </Grid>
              </VStack>

              <Divider />

              <VStack gap={2}>
                <HStack justify="between" align="center">
                  <HStack gap={1.5} align="center">
                    <Icon icon={GitCommitHorizontal} size="sm" />
                    <Text type="label">Proof event timeline</Text>
                  </HStack>
                  <Badge label={String(detail.events.length)} variant="neutral" />
                </HStack>
                <List density="compact" listStyle="none">
                  {detail.events.map((item) => (
                    <ListItem
                      key={item.event.id}
                      itemKey={item.event.id}
                      label={`#${item.event.sequence_num} · ${item.event.event_type}`}
                      description={`Actor: ${item.event.actor_name} (${item.event.actor_role}) · Event hash ${item.event.event_hash.slice(0, 14)}… · Checkpoint ${item.checkpointId}`}
                      startContent={<Icon icon={ShieldCheck} size="sm" />}
                    />
                  ))}
                </List>
                <CodeBlock
                  title="Latest signed checkpoint & Ed25519 public key"
                  language="json"
                  isWrapped
                  hasCopyButton
                  code={JSON.stringify(
                    {
                      commitmentId: detail.commitment.id,
                      latestEventHash: detail.commitment.latest_event_hash,
                      keyFingerprint: detail.proofBundle.signingKey.keyFingerprint,
                      checkpoints: detail.proofBundle.checkpoints.map((cp) => ({
                        id: cp.id,
                        date: cp.checkpoint_date,
                        merkleRoot: cp.merkle_root,
                        signature: cp.signature,
                      })),
                    },
                    null,
                    2
                  )}
                />
              </VStack>
            </VStack>
          )}
        </Card>
      </Grid>
    </VStack>
  );
}
