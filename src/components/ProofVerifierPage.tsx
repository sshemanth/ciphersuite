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
import { List, ListItem } from '@astryxdesign/core/List';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TopNav, TopNavHeading, TopNavItem } from '@astryxdesign/core/TopNav';
import { VStack } from '@astryxdesign/core/VStack';
import type { BundleVerificationResult, ProofBundle } from '../types/evidence';
import { verifyProofBundleInBrowser } from '../utils/proofVerifier';
import { CipherLogo } from './CipherLogo';

export function ProofVerifierPage() {
  const [bundleJson, setBundleJson] = useState('');
  const [pinnedKeyInput, setPinnedKeyInput] = useState('');
  const [result, setResult] = useState<BundleVerificationResult | null>(null);
  const [parsedBundle, setParsedBundle] = useState<ProofBundle | null>(null);
  const [verifying, setVerifying] = useState(false);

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
          label="CipherSuite"
          heading={<TopNavHeading heading="CipherSuite" logo={<CipherLogo />} />}
          startContent={
            <>
              <TopNavItem label="Platform" href="/" />
              <TopNavItem label="Security" href="/security" />
              <TopNavItem label="Proof verifier" href="/verify" />
            </>
          }
          endContent={
            <Button
              label="Back to CipherSuite"
              variant="secondary"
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
            <Heading level={1}>Verify a CipherSuite proof bundle</Heading>
            <Text type="body">
              Paste a downloaded commitment or company proof bundle JSON below along with your
              out-of-band pinned tenant signing key fingerprint (or SPKI public key PEM). Browser
              WebCrypto verifies canonical JSON hashes, SHA-256 event hash chains, Merkle inclusion
              paths, and Ed25519 checkpoint signatures against that pinned key.
            </Text>
          </VStack>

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
                <HStack gap={2} justify="end">
                  <Button
                    label="Clear"
                    variant="ghost"
                    onClick={() => {
                      setBundleJson('');
                      setPinnedKeyInput('');
                      setResult(null);
                      setParsedBundle(null);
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
                          label={c.title}
                          description={`${c.promised_by_name} → ${c.promised_to_name} · Due ${c.due_date} · Status: ${c.status} · Receipt ${c.latest_event_hash.slice(0, 16)}…`}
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
        </VStack>
      </Layout>
    </AppShell>
  );
}
