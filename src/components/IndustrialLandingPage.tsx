import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  FileCheck2,
  GitCommitHorizontal,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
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
import { List, ListItem } from '@astryxdesign/core/List';
import { Section } from '@astryxdesign/core/Section';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TopNav, TopNavHeading, TopNavItem } from '@astryxdesign/core/TopNav';
import { VStack } from '@astryxdesign/core/VStack';
import type { BundleVerificationResult, ProofBundle } from '../types/evidence';
import { verifyProofBundleInBrowser } from '../utils/proofVerifier';
import { CipherLogo } from './CipherLogo';

export interface LandingPageProps {
  isAuthenticated: boolean;
  companyName?: string;
  demoLoading: boolean;
  onEnterLogin: () => void;
  onEnterSignup: () => void;
  onEnterSignupWithCategory?: (
    category: 'general' | 'real_estate' | 'construction',
    currency?: string
  ) => void;
  onOpenWorkspace: () => void;
  onLaunchDemo: () => void;
  onOpenContact?: () => void;
}

interface IndustryPackRow {
  id: string;
  name: string;
  workflow: string;
  status: string;
}

const SAMPLE_RECORD_PARTS = [
  {
    part: 'Who',
    detail: 'Demo Contractor → Helios Owner · Due 2026-11-15 · Status: kept',
  },
  {
    part: 'What',
    detail: 'The owner approved CO-014 before the November pay application closed.',
  },
  {
    part: 'What changed',
    detail: 'Change order CO-014 linked to project prj-demo-1.',
  },
  {
    part: 'The evidence',
    detail: 'Signed change order CO-014 (approval) · SHA-256 06c7f5fab7845ee5…',
  },
  {
    part: 'The proof',
    detail: 'Hash-chained record (event #1 · 232ba99708b8677f…), sealed by a signed checkpoint (chk-demo-1).',
  },
];

const PROMISE_STEPS = [
  {
    step: '1. Promise',
    title: 'Record what was committed',
    body: 'Capture who promised it, to whom, what was agreed in plain language, and link it to the account, deal, project, ticket, or invoice.',
  },
  {
    step: '2. Evidence',
    title: 'Attach hashed source artifacts',
    body: 'Link the document, message, approval, delivery note, or payment directly to the promise. Each artifact is SHA-256 hashed with its source record.',
  },
  {
    step: '3. Proof',
    title: 'Verify outside CipherSuite',
    body: 'Daily checkpoints cover event sequences with a Merkle tree and an Ed25519 signature, exported as a portable bundle a client or auditor can verify offline.',
  },
];

const FIVE_PARTS = [
  {
    label: 'Who',
    detail: 'Who promised it, to whom, and when.',
  },
  {
    label: 'What',
    detail: 'What was promised, in plain language.',
  },
  {
    label: 'What changed',
    detail: 'What changed, linked to the deal, project, ticket, or invoice.',
  },
  {
    label: 'The evidence',
    detail: 'The evidence, attached as a hash and source record.',
  },
  {
    label: 'The proof',
    detail: 'A hash-chained record, sealed by a signed checkpoint, and an offline bundle an outside party can verify.',
  },
];

const CORE_FEATURES = [
  {
    icon: FileCheck2,
    title: 'Promise ledger',
    body: 'Every commitment in one place, tied to the account, deal, project, or invoice. Not a task list. A record of what you promised.',
  },
  {
    icon: GitCommitHorizontal,
    title: 'Evidence chain',
    body: 'Attach the document, message, approval, delivery note, or payment to the promise. Each item is hashed and linked to the record it supports.',
  },
  {
    icon: ShieldCheck,
    title: 'Signed proof checkpoints',
    body: 'Silent edits break the chain. Daily checkpoints are signed with Ed25519, so the record can be checked later without trusting an admin console.',
  },
  {
    icon: CheckCircle2,
    title: 'Offline verifier',
    body: 'Your client or auditor downloads a proof bundle and verifies it in the browser against a key you hold. No account, no seat, no vendor trust.',
  },
  {
    icon: UserCheck,
    title: 'Client and auditor portal',
    body: 'Give a client, procurement team, or auditor scoped, read-only, time-bound access to exactly one account or promise. Revoke it when the review ends.',
  },
  {
    icon: KeyRound,
    title: 'Customer-held keys',
    body: 'Encrypt selected promise and evidence fields with a key your team holds. The server stores the public key and wrapped data key, not your private key.',
  },
];

const INDUSTRY_PACKS: IndustryPackRow[] = [
  {
    id: 'core',
    name: 'Commitment CRM core',
    workflow: 'Promise ledger → hashed evidence → checkpoint-sealed proof',
    status: 'Available',
  },
  {
    id: 'agencies',
    name: 'Agencies and consultancies',
    workflow: 'Scope change → deliverable evidence → client proof',
    status: 'Core CRM available; workflow configurable',
  },
  {
    id: 'it-msp',
    name: 'IT and managed services',
    workflow: 'SLA commitment → incident evidence → client audit',
    status: 'Core CRM available; workflow configurable',
  },
  {
    id: 'professional-services',
    name: 'Professional services',
    workflow: 'Engagement promise → milestone evidence → procurement review',
    status: 'Core CRM available; workflow configurable',
  },
  {
    id: 'construction',
    name: 'Construction',
    workflow: 'Change order → pay application → auditor proof (BOQ, RA bills, DPRs, and RFIs included)',
    status: 'Available as a secondary pack',
  },
  {
    id: 'real-estate',
    name: 'Real estate',
    workflow: 'Booking → milestone payment → demand letter → proof',
    status: 'Available as a secondary pack',
  },
];

export function IndustrialLandingPage({
  isAuthenticated,
  companyName,
  demoLoading,
  onEnterLogin,
  onEnterSignup,
  onOpenWorkspace,
  onLaunchDemo,
  onOpenContact,
}: LandingPageProps) {
  const [sampleBundle, setSampleBundle] = useState<ProofBundle | null>(null);
  const [sampleResult, setSampleResult] = useState<BundleVerificationResult | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleError, setSampleError] = useState('');

  const requestAccess = () => {
    if (onOpenContact) onOpenContact();
    else onEnterSignup();
  };

  const handleVerifySampleHere = async () => {
    setSampleLoading(true);
    setSampleError('');
    try {
      const res = await fetch('/demo-proof-bundle.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Sample bundle request failed (${res.status}).`);
      const parsed = (await res.json()) as ProofBundle;
      const verified = await verifyProofBundleInBrowser(parsed, {
        pinnedKeyFingerprint: parsed.signingKey.keyFingerprint,
      });
      setSampleBundle(parsed);
      setSampleResult(verified);
    } catch (err) {
      setSampleBundle(null);
      setSampleResult(null);
      setSampleError(err instanceof Error ? err.message : 'Unable to verify sample proof bundle.');
    } finally {
      setSampleLoading(false);
    }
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
              <TopNavItem label="How it works" href="#how-it-works" />
              <TopNavItem label="Features" href="#features" />
              <TopNavItem label="Verify proof" href="/verify" />
              <TopNavItem label="Security" href="#security" />
              {!isAuthenticated && <TopNavItem label="Sign in" href="/?view=login" />}
            </>
          }
          endContent={
            isAuthenticated ? (
              <Button
                label={companyName ? `Open ${companyName}` : 'Workspace'}
                variant="primary"
                size="sm"
                onClick={onOpenWorkspace}
              />
            ) : (
              <Button
                label="Request access"
                variant="primary"
                size="sm"
                onClick={requestAccess}
              />
            )
          }
        />
      }
    >
      <Layout contentWidth={1280} height="auto" padding={4}>
        <VStack gap={8} paddingBlockEnd={8}>
          {/* 1. Hero */}
          <Grid columns={{ minWidth: 280, max: 2 }} gap={6} align="center">
            <VStack gap={4}>
              <Text type="label">Commitment CRM · Private design-partner beta</Text>
              <Heading level={1}>Your CRM remembers the promise. CipherSuite proves it.</Heading>
              <Text type="body">
                Every account promise, scope change, and piece of evidence becomes one
                tamper-evident record your client or auditor can verify — without trusting your
                database or buying a seat.
              </Text>
              <HStack gap={3} wrap="wrap">
                <Button
                  label="See a verified promise"
                  variant="primary"
                  size="lg"
                  href="/verify"
                  icon={<Icon icon={ArrowRight} size="sm" />}
                />
                <Button
                  label="Request a design-partner place"
                  variant="secondary"
                  size="lg"
                  onClick={requestAccess}
                />
              </HStack>
              <Text type="supporting">
                Built for 20–200 person B2B service firms: agencies, consultancies, IT and
                managed-service providers, and professional-services teams facing a scope dispute,
                unpaid invoice, missed SLA, client audit, or procurement review.
              </Text>
            </VStack>

            <Card padding={5} elevation="low">
              <VStack gap={3}>
                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <VStack gap={0.5}>
                    <Text type="label">Sample commitment record</Text>
                    <Text type="supporting">
                      Illustration from public/demo-proof-bundle.json (not a live customer)
                    </Text>
                  </VStack>
                  <Badge label="Sample" variant="neutral" />
                </HStack>
                <Divider />
                <List density="compact" listStyle="none">
                  {SAMPLE_RECORD_PARTS.map((item) => (
                    <ListItem
                      key={item.part}
                      itemKey={item.part}
                      label={<Text type="label">{item.part}</Text>}
                      description={<Text type="supporting">{item.detail}</Text>}
                      startContent={<Icon icon={FileCheck2} size="sm" />}
                    />
                  ))}
                </List>
                <Divider />
                <Text type="supporting">
                  The sample bundle uses a published demo key so anyone can inspect the verification
                  loop. That sample key is not a customer trust anchor.
                </Text>
              </VStack>
            </Card>
          </Grid>

          <Divider />

          {/* 2. The gap */}
          <VStack gap={4} id="gap">
            <VStack gap={2}>
              <Text type="label">The gap</Text>
              <Heading level={2}>
                Activity is not evidence. A call log cannot survive a dispute.
              </Heading>
              <Text type="body">
                Salesforce, HubSpot, and Pipedrive store activity: calls logged, emails sent, and
                deal stages moved. When a client questions a scope change, challenges an invoice, or
                begins a procurement review, an activity feed cannot show when a promise changed or
                which artifact backed it. CipherSuite produces a portable hash-chained record,
                sealed by a signed checkpoint.
              </Text>
            </VStack>
            <Grid columns={{ minWidth: 280, max: 2 }} gap={4}>
              <Card padding={5}>
                <VStack gap={2}>
                  <Text type="label">Activity CRM</Text>
                  <Heading level={3}>Stores what happened inside your feed</Heading>
                  <Text type="body">
                    CRM platforms record notes, calls, and pipeline updates inside the vendor
                    workspace. When a disagreement arises months later, teams still hunt through
                    email threads, shared drives, and chat exports to assemble context.
                  </Text>
                </VStack>
              </Card>
              <Card padding={5}>
                <VStack gap={2}>
                  <Text type="label">Commitment CRM</Text>
                  <Heading level={3}>Produces a portable verifiable record</Heading>
                  <Text type="body">
                    CipherSuite keeps accounts and deals connected while making the promise the
                    primary record: linked to its evidence hashes in a hash-chained event record,
                    sealed by a signed checkpoint that outside parties can inspect offline.
                  </Text>
                </VStack>
              </Card>
            </Grid>
          </VStack>

          <Divider />

          {/* 3. How it works: Promise -> Evidence -> Proof */}
          <VStack gap={4} id="how-it-works">
            <VStack gap={2}>
              <Text type="label">How it works</Text>
              <Heading level={2}>Promise → Evidence → Proof.</Heading>
              <Text type="body">
                Every promise becomes one hash-chained record, sealed by a signed checkpoint, with
                five parts from agreement to external verification.
              </Text>
            </VStack>
            <Grid columns={{ minWidth: 240, max: 3 }} gap={4}>
              {PROMISE_STEPS.map((stage) => (
                <Card key={stage.step} padding={5}>
                  <VStack gap={2}>
                    <Text type="label">{stage.step}</Text>
                    <Heading level={3}>{stage.title}</Heading>
                    <Text type="body">{stage.body}</Text>
                  </VStack>
                </Card>
              ))}
            </Grid>
            <Section variant="muted" padding={5}>
              <VStack gap={3}>
                <Text type="label">Five parts in every promise record</Text>
                <List density="compact" edge="flush" listStyle="decimal">
                  {FIVE_PARTS.map((part) => (
                    <ListItem
                      key={part.label}
                      itemKey={part.label}
                      label={<Text type="label">{part.label}</Text>}
                      description={<Text type="supporting">{part.detail}</Text>}
                    />
                  ))}
                </List>
              </VStack>
            </Section>
          </VStack>

          <Divider />

          {/* 4. The six strong features */}
          <VStack gap={4} id="features">
            <VStack gap={2}>
              <Text type="label">Capabilities</Text>
              <Heading level={2}>
                Built for the moment a client asks, "Show me where we agreed to that."
              </Heading>
            </VStack>
            <Grid columns={{ minWidth: 260, max: 3 }} gap={4}>
              {CORE_FEATURES.map((feature) => (
                <Card key={feature.title} padding={5}>
                  <VStack gap={2}>
                    <Icon icon={feature.icon} size="md" />
                    <Heading level={3}>{feature.title}</Heading>
                    <Text type="body">{feature.body}</Text>
                  </VStack>
                </Card>
              ))}
            </Grid>
            <Section variant="muted" padding={4}>
              <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
                <VStack gap={1}>
                  <Text type="label">AI receipts</Text>
                  <Text type="supporting">
                    Signed policy snapshots and proof receipts for AI-assisted actions.
                  </Text>
                </VStack>
                <VStack gap={1}>
                  <Text type="label">Tenant isolation</Text>
                  <Text type="supporting">
                    Every record is scoped to the company.
                  </Text>
                </VStack>
              </Grid>
            </Section>
          </VStack>

          <Divider />

          {/* 5. Dispute scenario */}
          <VStack gap={4} id="dispute-scenario">
            <VStack gap={2}>
              <Text type="label">A dispute scenario</Text>
              <Heading level={2}>When a client says the scope changed.</Heading>
            </VStack>
            <Grid columns={{ minWidth: 280, max: 2 }} gap={4}>
              <Card padding={5}>
                <VStack gap={2}>
                  <Text type="label">Today</Text>
                  <Text type="body">
                    The client says the scope changed. The account manager searches email, Slack,
                    the shared drive, and the invoice. Three days later, the team sends a folder of
                    PDFs and a screenshot.
                  </Text>
                </VStack>
              </Card>
              <Card padding={5}>
                <VStack gap={2}>
                  <Text type="label">With CipherSuite</Text>
                  <Text type="body">
                    The promise, the approved change, the delivery evidence, and the invoice are one
                    record. The client opens the proof link, verifies it offline, and the
                    conversation moves to the work, not the file hunt.
                  </Text>
                </VStack>
              </Card>
            </Grid>
          </VStack>

          <Divider />

          {/* 6. The five-minute proof */}
          <Section id="five-minute-proof" variant="muted" padding={6}>
            <VStack gap={4}>
              <VStack gap={2}>
                <Text type="label">The five-minute proof</Text>
                <Heading level={2}>Load the sample bundle and verify it in the browser.</Heading>
                <Text type="body">
                  Two clicks to see the sample verification: click "See a verified promise" (or open
                  /verify below) and run "Load and verify sample proof." You can also run that
                  explicit sample check right here using browser WebCrypto.
                </Text>
                <Text type="supporting">
                  The sample bundle includes its published demo signing key so first-time visitors
                  can exercise the verifier immediately. For a real engagement, always confirm the
                  tenant signing key fingerprint through an independent out-of-band channel.
                </Text>
              </VStack>
              <HStack gap={3} wrap="wrap">
                <Button
                  label="See a verified promise"
                  variant="primary"
                  href="/verify"
                  icon={<Icon icon={Eye} size="sm" />}
                />
                <Button
                  label={
                    sampleLoading
                      ? 'Verifying sample proof…'
                      : 'Load and verify sample proof here'
                  }
                  variant="secondary"
                  isDisabled={sampleLoading}
                  icon={<Icon icon={ShieldCheck} size="sm" />}
                  onClick={() => void handleVerifySampleHere()}
                />
              </HStack>

              {sampleError && (
                <Banner status="error" title="Sample proof load failed" description={sampleError} />
              )}

              {sampleResult && sampleBundle && (
                <Card padding={4}>
                  <VStack gap={3}>
                    <Banner
                      status={sampleResult.verified ? 'success' : 'error'}
                      title={
                        sampleResult.verified
                          ? 'Sample proof verified in browser WebCrypto'
                          : 'Sample verification failed'
                      }
                      description={`Sample key fingerprint ${sampleBundle.signingKey.keyFingerprint} (published demo key — not a customer trust anchor). Checked ${sampleResult.summary.commitmentsChecked} commitment, ${sampleResult.summary.evidenceChecked} evidence item, ${sampleResult.summary.eventsChecked} hash-chained event, and ${sampleResult.summary.checkpointsChecked} signed checkpoint.`}
                    />
                    <List density="compact" edge="flush" listStyle="none">
                      {sampleBundle.commitments.map((c) => (
                        <ListItem
                          key={c.id}
                          itemKey={c.id}
                          label={<Text type="label">{c.title}</Text>}
                          description={
                            <Text type="supporting">
                              {c.promised_by_name} → {c.promised_to_name} · Due {c.due_date} ·
                              Status: {c.status} · Latest hash {c.latest_event_hash.slice(0, 16)}…
                            </Text>
                          }
                          startContent={<Icon icon={CheckCircle2} size="sm" />}
                        />
                      ))}
                    </List>
                    <CodeBlock
                      title="Verify the same sample bundle from Node.js"
                      language="bash"
                      hasCopyButton
                      isWrapped
                      width="100%"
                      code={`node scripts/verify-proof.mjs ./public/demo-proof-bundle.json --pinned-key ${sampleBundle.signingKey.keyFingerprint}`}
                    />
                  </VStack>
                </Card>
              )}
            </VStack>
          </Section>

          {/* 7. Security & trust model + Extensibility */}
          <VStack gap={6} id="security">
            <Section variant="section" padding={6} dividers={['top', 'bottom']}>
              <VStack gap={4}>
                <VStack gap={2}>
                  <Text type="label">Security and trust model</Text>
                  <Heading level={2}>
                    Verify the record without trusting CipherSuite's database.
                  </Heading>
                  <Text type="body">
                    Verification confirms that an exported bundle is internally consistent, matches
                    every hash-chained event record and Merkle inclusion path, and carries a valid
                    Ed25519 checkpoint signature from the pinned tenant key.
                  </Text>
                </VStack>
                <Grid columns={{ minWidth: 220, max: 4 }} gap={4}>
                  <VStack gap={1}>
                    <Icon icon={GitCommitHorizontal} size="sm" />
                    <Text type="label">Hash-chained event record</Text>
                    <Text type="supporting">
                      Each commitment and evidence transition appends a SHA-256 hash-chained event
                      record linking canonical payloads and state hashes.
                    </Text>
                  </VStack>
                  <VStack gap={1}>
                    <Icon icon={ShieldCheck} size="sm" />
                    <Text type="label">Pinned key verification</Text>
                    <Text type="supporting">
                      Both browser and CLI verifiers require a customer-supplied key fingerprint or
                      PEM out of band. Unpinned or mismatched bundles fail closed.
                    </Text>
                  </VStack>
                  <VStack gap={1}>
                    <Icon icon={Lock} size="sm" />
                    <Text type="label">Customer-held encryption</Text>
                    <Text type="supporting">
                      Optional BYOK encrypts selected promise and evidence fields in the browser.
                      The server stores public metadata and wrapped data keys, never private keys.
                    </Text>
                  </VStack>
                  <VStack gap={1}>
                    <Icon icon={ShieldAlert} size="sm" />
                    <Text type="label">Explicit boundaries</Text>
                    <Text type="supporting">
                      A verified bundle proves integrity since the signed checkpoint. It does not by
                      itself prove a claim was fair, and it is not legal advice.
                    </Text>
                  </VStack>
                </Grid>
                <HStack gap={3} wrap="wrap">
                  <Button label="Open offline verifier" variant="secondary" href="/verify" />
                  <Button label="Read the security page" variant="secondary" href="/security" />
                  <Button label="See subprocessors" variant="ghost" href="/subprocessors" />
                </HStack>
              </VStack>
            </Section>

            <VStack gap={3} id="industries">
              <VStack gap={1}>
                <Text type="label">Extensibility</Text>
                <Heading level={3}>Industry packs</Heading>
                <Text type="supporting">
                  CipherSuite starts as a Commitment CRM for B2B service firms. Additional industry
                  packs use the same commitment and proof ledger.
                </Text>
              </VStack>
              <List density="balanced" listStyle="none">
                {INDUSTRY_PACKS.map((pack) => (
                  <ListItem
                    key={pack.id}
                    itemKey={pack.id}
                    label={<Text type="label">{pack.name}</Text>}
                    description={
                      <VStack gap={0.5}>
                        <Text type="supporting">{pack.workflow}</Text>
                        <Text type="label">{pack.status}</Text>
                      </VStack>
                    }
                    startContent={<Icon icon={FileCheck2} size="sm" />}
                  />
                ))}
              </List>
            </VStack>
          </VStack>

          {/* 8. Design-partner CTA */}
          <Card padding={6}>
            <VStack gap={3}>
              <Text type="label">Design-partner pilot</Text>
              <Heading level={2}>Start with one team and one client account for 30 days.</Heading>
              <Text type="body">
                We set up the commitment record, attach the evidence, and walk your client or
                auditor through a real proof. No migration of finance, HR, or inventory required to
                start.
              </Text>
              <HStack gap={3} wrap="wrap">
                <Button
                  label="Request a design-partner place"
                  variant="primary"
                  size="lg"
                  onClick={requestAccess}
                />
                <Button
                  label="See a verified promise"
                  variant="secondary"
                  size="lg"
                  href="/verify"
                />
                <Button
                  label={demoLoading ? 'Preparing workspace…' : 'Open interactive demo'}
                  variant="ghost"
                  size="lg"
                  isDisabled={demoLoading}
                  onClick={onLaunchDemo}
                />
                {!isAuthenticated && (
                  <Button label="Sign in" variant="ghost" size="lg" onClick={onEnterLogin} />
                )}
              </HStack>
            </VStack>
          </Card>

          <Divider />
          <HStack justify="between" align="center" wrap="wrap" gap={4}>
            <VStack gap={0.5}>
              <Text type="label">CipherSuite</Text>
              <Text type="supporting">
                Commitment CRM · Every promise is a hash-chained record, sealed by a signed
                checkpoint.
              </Text>
            </VStack>
            <HStack gap={4} wrap="wrap">
              <Button label="Verify proof" variant="ghost" href="/verify" />
              <Button label="Security" variant="ghost" href="/security" />
              <Button label="Subprocessors" variant="ghost" href="/subprocessors" />
              <Button label="Terms" variant="ghost" href="/terms" />
              <Button label="Privacy" variant="ghost" href="/privacy" />
              <Button label="DPA" variant="ghost" href="/dpa" />
            </HStack>
          </HStack>
        </VStack>
      </Layout>
    </AppShell>
  );
}
