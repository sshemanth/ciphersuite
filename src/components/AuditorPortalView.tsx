import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '@astryxdesign/core/AppShell';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Divider } from '@astryxdesign/core/Divider';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { Layout } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { List, ListItem } from '@astryxdesign/core/List';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TopNav, TopNavItem } from '@astryxdesign/core/TopNav';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import type { AuditorPortalView as AuditorPortalPayload, BundleVerificationResult } from '../types/evidence';
import { apiRequest } from '../utils/apiClient';
import { verifyProofBundleInBrowser } from '../utils/proofVerifier';
import { DealXLogo } from './DealXLogo';

export function AuditorPortalView() {
  const [data, setData] = useState<AuditorPortalPayload | null>(null);
  const [browserCheck, setBrowserCheck] = useState<BundleVerificationResult | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string>('');
  const [confirmedPin, setConfirmedPin] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const hashParams = new URLSearchParams(
          window.location.hash ? window.location.hash.slice(1) : ''
        );
        const effectiveToken = (hashParams.get('token') || '').trim();
        if (effectiveToken) {
          try {
            window.history.replaceState(null, '', '/auditor');
          } catch {
            // Ignore history replacement error
          }
        }
        if (effectiveToken) {
          await apiRequest('/api/auditor/session', {
            method: 'POST',
            body: JSON.stringify({ token: effectiveToken }),
          });
        }
        const res = await apiRequest<AuditorPortalPayload>('/api/auditor/portal');
        if (!active) return;
        setData(res);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to verify auditor token.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const cleanPin = confirmedPin.trim();
    if (!data?.proofBundle || !cleanPin) {
      setBrowserCheck(null);
      return () => {
        active = false;
      };
    }
    const opts = cleanPin.includes('BEGIN PUBLIC KEY')
      ? { pinnedPublicKeyPem: cleanPin }
      : { pinnedKeyFingerprint: cleanPin };
    void verifyProofBundleInBrowser(data.proofBundle, opts).then((check) => {
      if (active) setBrowserCheck(check);
    });
    return () => {
      active = false;
    };
  }, [data, confirmedPin]);

  const isConfirmedVerified = Boolean(confirmedPin.trim() && browserCheck?.verified);

  const handleDownloadBundle = () => {
    if (!data?.proofBundle) return;
    const blob = new Blob([JSON.stringify(data.proofBundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `auditor-proof-${data.grant.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      height="auto"
      variant="surface"
      contentPadding={0}
      topNav={
        <TopNav
          label="DealX Auditor Portal"
          heading={
            <HStack gap={3} paddingInlineEnd={4} align="center">
              <Link href="/" label="DealX — A Cipher Suite Solutions Product">
                <DealXLogo variant="nav-desktop" />
              </Link>
              <Badge variant="blue" label="Auditor Portal" />
            </HStack>
          }
          startContent={
            <>
              <TopNavItem label="Proof verifier" href="/verify" />
              <TopNavItem label="Security" href="/security" />
            </>
          }
          endContent={
            <Button
              label="Offline verifier"
              variant="secondary"
              href="/verify"
              icon={<Icon icon={ExternalLink} size="sm" />}
            />
          }
        />
      }
    >
      <Layout contentWidth={1024} height="auto" padding={4}>
        <VStack gap={4} paddingBlockEnd={6}>
          <VStack gap={1}>
            <Text type="label">Client and auditor portal · Scoped read-only proof</Text>
            <Heading level={1}>
              {data ? `${data.company.name} — Scoped Proof Record` : 'Auditor Portal'}
            </Heading>
            <Text type="supporting">
              Scoped, read-only, time-bound access to the granted company, account, commitment, or
              date window. The issuing company can revoke this portal grant at any time. Confirm the
              out-of-band key fingerprint below to verify this hash-chained event record, sealed by a
              signed Ed25519 checkpoint, locally in your browser.
            </Text>
          </VStack>

          {loading ? (
            <Card padding={4}>
              <Text type="supporting">Verifying auditor token and loading scoped commitments…</Text>
            </Card>
          ) : error || !data ? (
            <Banner
              status="error"
              title="Auditor access denied"
              description={error || 'Invalid, expired, or revoked auditor token.'}
            />
          ) : (
            <VStack gap={4}>
              <Banner
                status={
                  !confirmedPin.trim()
                    ? 'warning'
                    : isConfirmedVerified
                      ? 'success'
                      : 'error'
                }
                title={
                  !confirmedPin.trim()
                    ? 'Proof bundle unverified — confirm out-of-band key fingerprint'
                    : isConfirmedVerified
                      ? 'Proof chain and Ed25519 checkpoint verified against confirmed pin'
                      : 'Proof ledger verification failure detected'
                }
                description={
                  !confirmedPin.trim()
                    ? `Enter the tenant key fingerprint provided separately from this link and click "Confirm & verify bundle". Grant ID ${data.grant.id} · Auditor: ${data.grant.auditorEmail} · Scope: ${data.grant.scope.type}`
                    : isConfirmedVerified
                      ? `Grant ID ${data.grant.id} · Auditor: ${data.grant.auditorEmail} · Scope: ${data.grant.scope.type} · Expires ${data.grant.expiresAt}`
                      : browserCheck?.errors.map((e) => e.message).join(' ') ||
                        `Grant ID ${data.grant.id} · Verification failed against the confirmed key.`
                }
              />

              <HStack gap={2} align="end" wrap="wrap">
                <TextInput
                  label="Out-of-band pinned tenant key fingerprint (for offline browser verification)"
                  value={pinnedKey}
                  width={480}
                  onChange={(val) => {
                    setPinnedKey(val);
                    if (confirmedPin && val.trim() !== confirmedPin.trim()) {
                      setConfirmedPin('');
                    }
                  }}
                  placeholder="64-character SHA-256 fingerprint sent separately by the company"
                />
                <Button
                  label="Confirm & verify bundle"
                  variant="primary"
                  size="sm"
                  isDisabled={!pinnedKey.trim()}
                  onClick={() => setConfirmedPin(pinnedKey.trim())}
                />
              </HStack>

              <Grid columns={{ minWidth: 160, max: 4 }} gap={3}>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Granted scope</Text>
                    <Heading level={3}>{data.grant.scope.type}</Heading>
                  </VStack>
                </Card>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Commitments in scope</Text>
                    <Heading level={3}>{String(data.commitments.length)}</Heading>
                  </VStack>
                </Card>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Attached evidence</Text>
                    <Heading level={3}>{String(data.evidence.length)}</Heading>
                  </VStack>
                </Card>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Proof events</Text>
                    <Heading level={3}>{String(data.proofEvents.length)}</Heading>
                  </VStack>
                </Card>
              </Grid>

              {data.proofBundle && (
                <HStack justify="end">
                  <Button
                    label="Download verifiable proof bundle"
                    variant="secondary"
                    size="sm"
                    icon={<Icon icon={Download} size="sm" />}
                    onClick={handleDownloadBundle}
                  />
                </HStack>
              )}

              <Card padding={4}>
                <VStack gap={3}>
                  <HStack justify="between" align="center">
                    <Heading level={3}>Commitments in scope</Heading>
                    <Badge label={String(data.commitments.length)} variant="neutral" />
                  </HStack>
                  {data.commitments.length === 0 ? (
                    <Text type="supporting">No commitments match this grant scope.</Text>
                  ) : (
                    <List density="balanced" listStyle="none">
                      {data.commitments.map((c) => (
                        <ListItem
                          key={c.id}
                          itemKey={c.id}
                          label={`${c.title} · ${c.status}`}
                          description={`${c.account_name || c.promised_to_name} · Owner: ${c.owner_name} · Due ${c.due_date} · Statement: ${c.promise_statement || '—'} · Latest hash ${c.latest_event_hash.slice(0, 16)}…`}
                          startContent={<Icon icon={FileCheck2} size="sm" />}
                        />
                      ))}
                    </List>
                  )}
                </VStack>
              </Card>

              <Grid columns={{ minWidth: 280, max: 2 }} gap={4}>
                <Card padding={4}>
                  <VStack gap={2}>
                    <HStack justify="between" align="center">
                      <Heading level={3}>Evidence artifacts</Heading>
                      <Badge label={String(data.evidence.length)} variant="neutral" />
                    </HStack>
                    {data.evidence.length === 0 ? (
                      <Text type="supporting">No evidence items in scope.</Text>
                    ) : (
                      <List density="compact" listStyle="none">
                        {data.evidence.map((ev) => (
                          <ListItem
                            key={ev.id}
                            itemKey={ev.id}
                            label={`${ev.title} (${ev.evidence_type})`}
                            description={`${ev.summary || 'Recorded artifact'} · SHA-256 ${ev.content_hash.slice(0, 16)}…`}
                            startContent={<Icon icon={CheckCircle2} size="sm" />}
                          />
                        ))}
                      </List>
                    )}
                  </VStack>
                </Card>

                <Card padding={4}>
                  <VStack gap={2}>
                    <HStack justify="between" align="center">
                      <Heading level={3}>Proof events</Heading>
                      <Badge label={String(data.proofEvents.length)} variant="neutral" />
                    </HStack>
                    {data.proofEvents.length === 0 ? (
                      <Text type="supporting">No proof events in scope.</Text>
                    ) : (
                      <List density="compact" listStyle="none">
                        {data.proofEvents.map((ev) => (
                          <ListItem
                            key={ev.id}
                            itemKey={ev.id}
                            label={`#${ev.sequence_num} · ${ev.event_type}`}
                            description={`Subject ${ev.subject_id} · Event hash ${ev.event_hash.slice(0, 14)}… · Checkpoint ${ev.checkpoint_id}`}
                            startContent={
                              isConfirmedVerified ? (
                                <Icon icon={ShieldCheck} size="sm" />
                              ) : (
                                <Icon icon={ShieldAlert} size="sm" />
                              )
                            }
                          />
                        ))}
                      </List>
                    )}
                  </VStack>
                </Card>
              </Grid>

              <Divider />

              <CodeBlock
                title="Signed checkpoint & verification summary"
                language="json"
                isWrapped
                hasCopyButton
                code={JSON.stringify(
                  {
                    companyId: data.company.id,
                    scope: data.grant.scope,
                    confirmedPin: confirmedPin.trim() || null,
                    bundleKeyFingerprint: data.proofBundle?.signingKey.keyFingerprint ?? null,
                    latestMerkleRoot: data.verification.latestMerkleRoot,
                    browserVerified: isConfirmedVerified,
                    checkpoints: data.checkpoints.map((cp) => ({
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
          )}
        </VStack>
      </Layout>
    </AppShell>
  );
}
