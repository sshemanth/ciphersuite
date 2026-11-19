import { type FormEvent, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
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
import { TextArea } from '@astryxdesign/core/TextArea';
import { TopNav, TopNavItem } from '@astryxdesign/core/TopNav';
import { VStack } from '@astryxdesign/core/VStack';
import type { BundleVerificationResult, ProofBundle } from '../types/evidence';
import { verifyProofBundleInBrowser } from '../utils/proofVerifier';
import { DealXLogo } from './DealXLogo';

export function ProofVerifierPage() {
  const [bundleJson, setBundleJson] = useState('');
  const [pinnedKeyInput, setPinnedKeyInput] = useState('');
  const [result, setResult] = useState<BundleVerificationResult | null>(null);
  const [parsedBundle, setParsedBundle] = useState<ProofBundle | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleNotice, setSampleNotice] = useState('');

  const loadSample = async (autoVerify: boolean) => {
    setSampleLoading(true);
    setSampleNotice('');
    try {
      const res = await fetch('/demo-proof-bundle.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Sample bundle request failed (${res.status}).`);
      const raw = await res.text();
      const sample = JSON.parse(raw) as ProofBundle;
      setBundleJson(raw);
      setPinnedKeyInput(sample.signingKey.keyFingerprint);
      setSampleNotice(
        'Published sample loaded (public/demo-proof-bundle.json). This demo key is published with the sample and is not a customer trust anchor; in a real audit, compare the company fingerprint out of band.'
      );
      if (autoVerify) {
        await runVerify(raw, sample.signingKey.keyFingerprint);
      } else {
        setResult(null);
        setParsedBundle(null);
      }
    } catch (err) {
      setSampleNotice(err instanceof Error ? err.message : 'Unable to load the sample proof.');
    } finally {
      setSampleLoading(false);
    }
  };

  const runVerify = async (raw: string, rawPin: string) => {
    setVerifying(true);
    try {
      const parsed = JSON.parse(raw) as ProofBundle;
      setParsedBundle(parsed);
      const pin = rawPin.trim();
      const pinOptions = pin.includes('BEGIN PUBLIC KEY')
        ? { pinnedPublicKeyPem: pin }
        : { pinnedKeyFingerprint: pin };
      const outcome = await verifyProofBundleInBrowser(parsed, pinOptions);
      setResult(outcome);
    } catch (err) {
      setParsedBundle(null);
      setResult({
        verified: false,
        errors: [
          {
            layer: 'bundle',
            code: 'invalid_json',
            message: err instanceof Error ? err.message : 'Unable to parse proof bundle JSON.',
          },
        ],
        summary: {
          scope: 'unknown',
          companyId: '',
          commitmentsChecked: 0,
          evidenceChecked: 0,
          eventsChecked: 0,
          checkpointsChecked: 0,
          merkleProofsChecked: 0,
        },
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!bundleJson.trim()) return;
    void runVerify(bundleJson, pinnedKeyInput);
  };

  return (
    <AppShell
      height="auto"
      variant="surface"
      contentPadding={0}
      topNav={
        <TopNav
          label="DealX"
          heading={
            <HStack paddingInlineEnd={4} align="center">
              <Link href="/" label="DealX — A Cipher Suite Solutions Product">
                <DealXLogo variant="nav-desktop" />
              </Link>
            </HStack>
          }
          startContent={
            <>
              <TopNavItem label="Platform" href="/" />
              <TopNavItem label="Security" href="/security" />
              <TopNavItem label="Proof verifier" href="/verify" isSelected />
              <TopNavItem label="Status" href="/status" />
            </>
          }
          endContent={
            <Button
              label="Home"
              variant="secondary"
              size="sm"
              href="/"
              icon={<Icon icon={ArrowLeft} size="sm" />}
            />
          }
        />
      }
    >
      <Layout contentWidth={1024} height="auto" padding={4}>
        <VStack gap={5} paddingBlockEnd={6}>
          <VStack gap={2}>
            <Text type="label">Offline cryptographic verification</Text>
            <Heading level={1}>Verify a DealX proof bundle</Heading>
            <Text type="body">
              Inspect a commitment or company proof bundle locally in your browser. WebCrypto
              verifies canonical JSON payloads, the SHA-256 hash-chained event record, Merkle
              inclusion proofs, and Ed25519 signatures on every sealing checkpoint against an
              out-of-band pinned key fingerprint or SPKI public key PEM.
            </Text>
          </VStack>

          <Card padding={4} elevation="low">
            <VStack gap={3}>
              <VStack gap={1}>
                <Text type="label">Five-minute proof</Text>
                <Heading level={2}>Try the published sample commitment bundle</Heading>
                <Text type="supporting">
                  Load public/demo-proof-bundle.json and verify it locally in one click, or load it
                  unverified to inspect and edit the JSON before running the check. The sample
                  signing key is published with the bundle and is not a customer trust anchor; in a
                  real audit, compare the company's key fingerprint through an independent
                  out-of-band channel.
                </Text>
              </VStack>
              <HStack gap={2} wrap="wrap">
                <Button
                  label={
                    sampleLoading ? 'Verifying sample proof…' : 'Load and verify sample proof'
                  }
                  variant="primary"
                  isDisabled={sampleLoading || verifying}
                  icon={<Icon icon={ShieldCheck} size="sm" />}
                  onClick={() => void loadSample(true)}
                />
                <Button
                  label="Load sample without verifying"
                  variant="secondary"
                  isDisabled={sampleLoading || verifying}
                  onClick={() => void loadSample(false)}
                />
              </HStack>
            </VStack>
          </Card>

          <Card padding={4}>
            <form onSubmit={handleSubmit}>
              <VStack gap={3}>
                <TextArea
                  label="Pinned tenant key fingerprint or SPKI public key PEM"
                  value={pinnedKeyInput}
                  onChange={setPinnedKeyInput}
                  rows={2}
                  isRequired
                  placeholder="64-character SHA-256 fingerprint or -----BEGIN PUBLIC KEY-----..."
                />
                <TextArea
                  label="Proof bundle JSON"
                  value={bundleJson}
                  onChange={setBundleJson}
                  rows={10}
                  isRequired
                  placeholder='{"bundleVersion":"ciphersuite-proof-bundle-v1",...}'
                />
                {sampleNotice && <Text type="supporting">{sampleNotice}</Text>}
                <HStack gap={2} justify="between" wrap="wrap">
                  <Button
                    label={sampleLoading ? 'Loading sample…' : 'Load sample proof'}
                    variant="secondary"
                    isDisabled={sampleLoading || verifying}
                    onClick={() => void loadSample(false)}
                  />
                  <HStack gap={2}>
                    <Button
                      label="Clear"
                      variant="ghost"
                      onClick={() => {
                        setBundleJson('');
                        setPinnedKeyInput('');
                        setResult(null);
                        setParsedBundle(null);
                        setSampleNotice('');
                      }}
                    />
                    <Button
                      type="submit"
                      label={verifying ? 'Verifying…' : 'Verify proof bundle'}
                      variant="primary"
                      isDisabled={verifying || !bundleJson.trim() || !pinnedKeyInput.trim()}
                      icon={<Icon icon={ShieldCheck} size="sm" />}
                    />
                  </HStack>
                </HStack>
              </VStack>
            </form>
          </Card>

          {result && (
            <VStack gap={4}>
              <Banner
                status={result.verified ? 'success' : 'error'}
                title={
                  result.verified
                    ? 'Cryptographic receipt verified offline'
                    : 'Verification failed — tampering or invalid bundle detected'
                }
                description={`Company: ${result.summary.companyId || 'unknown'} · Scope: ${result.summary.scope}`}
              />

              <Grid columns={{ minWidth: 160, max: 4 }} gap={3}>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Commitments checked</Text>
                    <Heading level={3}>{String(result.summary.commitmentsChecked)}</Heading>
                  </VStack>
                </Card>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Evidence items checked</Text>
                    <Heading level={3}>{String(result.summary.evidenceChecked)}</Heading>
                  </VStack>
                </Card>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Events &amp; Merkle proofs</Text>
                    <Heading level={3}>{String(result.summary.merkleProofsChecked)}</Heading>
                  </VStack>
                </Card>
                <Card padding={3}>
                  <VStack gap={0.5}>
                    <Text type="supporting">Signed checkpoints</Text>
                    <Heading level={3}>{String(result.summary.checkpointsChecked)}</Heading>
                  </VStack>
                </Card>
              </Grid>

              {!result.verified && result.errors.length > 0 && (
                <Card variant="red" padding={4}>
                  <VStack gap={2}>
                    <HStack gap={2} align="center">
                      <Heading level={3}>Verification failures</Heading>
                      <Badge label={String(result.errors.length)} variant="error" />
                    </HStack>
                    <List density="compact" listStyle="none">
                      {result.errors.map((err, idx) => (
                        <ListItem
                          key={`${err.code}-${idx}`}
                          itemKey={`${err.code}-${idx}`}
                          label={`${err.layer} · ${err.code}`}
                          description={err.message}
                          startContent={<Icon icon={ShieldAlert} size="sm" />}
                        />
                      ))}
                    </List>
                  </VStack>
                </Card>
              )}

              {parsedBundle && result.verified && (
                <Card padding={4}>
                  <VStack gap={3}>
                    <HStack justify="between" align="center">
                      <Heading level={3}>Verified commitments</Heading>
                      <Badge label={String(parsedBundle.commitments.length)} variant="neutral" />
                    </HStack>
                    <List density="compact" listStyle="none">
                      {parsedBundle.commitments.map((c) => (
                        <ListItem
                          key={c.id}
                          itemKey={c.id}
                          label={<Text type="label">{c.title}</Text>}
                          description={
                            <Text type="supporting">
                              {c.promised_by_name} → {c.promised_to_name} · Due {c.due_date} ·
                              Status: {c.status} · Receipt {c.latest_event_hash.slice(0, 16)}…
                            </Text>
                          }
                          startContent={<Icon icon={CheckCircle2} size="sm" />}
                        />
                      ))}
                    </List>
                    {pinnedKeyInput.trim() && (
                      <>
                        <Divider />
                        <CodeBlock
                          title="CLI equivalent verification"
                          language="bash"
                          hasCopyButton
                          code={`node scripts/verify-proof.mjs ./commitment-proof.json --pinned-key ${pinnedKeyInput.trim()}`}
                        />
                      </>
                    )}
                  </VStack>
                </Card>
              )}
              </VStack>
          )}

          <Card padding={4}>
            <VStack gap={2}>
              <Heading level={3}>What verification proves and does not prove</Heading>
              <Text type="supporting">
                Verification checks that the exported bundle is internally consistent across
                canonical JSON payloads, hash-chained event records, Merkle inclusion paths, and
                Ed25519 checkpoint signatures matching your pinned tenant key fingerprint, and has
                not changed since the signed checkpoint.
              </Text>
              <Text type="supporting">
                Verification does not prove that a business promise was true or fair, that an
                actor held a role off-system, or that a record is legally admissible. A
                commitment-scoped bundle proves completeness for that commitment's events, not
                every commitment across the company.
              </Text>
            </VStack>
          </Card>
        </VStack>
      </Layout>
    </AppShell>
  );
}
