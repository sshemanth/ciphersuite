import {type ReactNode, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  FileCheck2,
  GitCommitHorizontal,
  KeyRound,
  Layers,
  Link2Off,
  Lock,
  SearchX,
  ShieldCheck,
  ShieldOff,
  UserCheck,
} from 'lucide-react';
import {AppShell} from '@astryxdesign/core/AppShell';
import {Badge} from '@astryxdesign/core/Badge';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {Code} from '@astryxdesign/core/Code';
import {CodeBlock} from '@astryxdesign/core/CodeBlock';
import {Collapsible, CollapsibleGroup} from '@astryxdesign/core/Collapsible';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {Icon} from '@astryxdesign/core/Icon';
import {Link} from '@astryxdesign/core/Link';
import {List, ListItem} from '@astryxdesign/core/List';
import {Section} from '@astryxdesign/core/Section';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {Table, type TableColumn, proportional} from '@astryxdesign/core/Table';
import {Heading, Text} from '@astryxdesign/core/Text';
import {TopNav, TopNavItem} from '@astryxdesign/core/TopNav';
import {VStack} from '@astryxdesign/core/VStack';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import type {BundleVerificationResult, ProofBundle} from '../types/evidence';
import {verifyProofBundleInBrowser} from '../utils/proofVerifier';
import {DealXLogo} from './DealXLogo';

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

interface ComparisonRow extends Record<string, unknown> {
  id: string;
  capability: string;
  activityCrm: string;
  dealX: string;
}

type BandVariant =
  | 'band-hero'
  | 'band-page'
  | 'band-surface'
  | 'band-pale'
  | 'band-footer';

function PageBand({
  id,
  variant,
  dividers,
  children,
}: {
  id?: string;
  variant: BandVariant;
  dividers?: Array<'top' | 'bottom' | 'start' | 'end'>;
  children: ReactNode;
}) {
  return (
    <Section id={id} variant={variant} dividers={dividers}>
      <Center axis="horizontal" width="100%">
        <VStack width="100%" maxWidth={1240} paddingInline={5}>
          {children}
        </VStack>
      </Center>
    </Section>
  );
}

const PROBLEM_CARDS = [
  {
    icon: SearchX,
    step: '01',
    title: 'The promise is scattered',
    body: 'Email, chat, shared drive, and invoice notes each hold fragments of what was promised.',
  },
  {
    icon: Link2Off,
    step: '02',
    title: 'The evidence is disconnected',
    body: 'Documents and approvals live in different tools, away from the account agreement.',
  },
  {
    icon: ShieldOff,
    step: '03',
    title: 'The record is not portable',
    body: 'The client or auditor must trust an internal export instead of checking an independent proof.',
  },
] as const;

const CAPABILITY_CARDS = [
  {
    icon: FileCheck2,
    title: 'Promise ledger',
    tag: 'Hash-chained',
    tagVariant: 'blue' as const,
    body: 'Record who promised what, to whom, and when — linked directly to accounts, deals, projects, invoices, and tickets.',
  },
  {
    icon: GitCommitHorizontal,
    title: 'Evidence chain',
    tag: 'SHA-256',
    tagVariant: 'cyan' as const,
    body: 'Attach the signed document, approval, message, delivery note, or payment with its SHA-256 hash.',
  },
  {
    icon: ShieldCheck,
    title: 'Signed proof checkpoints',
    tag: 'Ed25519',
    tagVariant: 'orange' as const,
    body: 'Seal the commitment chain with Ed25519-signed checkpoints so silent record edits fail verification.',
  },
  {
    icon: CheckCircle2,
    title: 'Offline verifier',
    tag: 'No login',
    tagVariant: 'teal' as const,
    body: 'Clients and auditors inspect an exported proof bundle locally in browser WebCrypto or Node.js CLI.',
  },
  {
    icon: UserCheck,
    title: 'Client and auditor portal',
    tag: 'No seat',
    tagVariant: 'blue' as const,
    body: 'Grant scoped, read-only, time-bound access to a specific commitment or account without buying recipient seats.',
  },
  {
    icon: KeyRound,
    title: 'Customer-held keys',
    tag: 'BYOK',
    tagVariant: 'neutral' as const,
    body: 'Encrypt selected promise and evidence fields with a customer-held key; the server stores wrapped data keys, never private keys.',
  },
] as const;

const DEEP_DIVE_PARTS = [
  {
    part: 'Who',
    detail: 'Demo Contractor → Helios Owner · Due 2026-11-15 · Status: kept',
    code: 'comp-demo',
  },
  {
    part: 'What',
    detail: '“CO-014 approved before billing” — signed before the November pay application closed.',
    code: 'cmt-demo-1',
  },
  {
    part: 'What changed',
    detail: 'Change order CO-014 linked directly to the active project commitment.',
    code: 'prj-demo-1',
  },
  {
    part: 'The evidence',
    detail: 'Signed change order CO-014 (approval) hashed and attached to the commitment.',
    code: 'sha256:06c7f5fab7845ee5…',
  },
  {
    part: 'The proof',
    detail: 'Hash-chained event record sealed by a signed Ed25519 checkpoint.',
    code: 'evt-demo-1 · chk-demo-1',
  },
] as const;

const HOW_IT_WORKS_STAGES = [
  {
    number: '01',
    badgeVariant: 'blue' as const,
    icon: FileCheck2,
    title: 'Promise',
    body: 'Who promised what, to whom, and when.',
  },
  {
    number: '02',
    badgeVariant: 'cyan' as const,
    icon: Layers,
    title: 'Evidence',
    body: 'The document, message, approval, delivery note, or payment, hashed and linked.',
  },
  {
    number: '03',
    badgeVariant: 'orange' as const,
    icon: ShieldCheck,
    title: 'Proof',
    body: 'A hash-chained record, a signed checkpoint, and an offline bundle.',
  },
] as const;

const TRUST_CONTROLS = [
  {
    icon: UserCheck,
    title: 'Scoped auditor access',
    body: 'Read-only portal tokens bound to a single grant, scope, and expiration window — revocable on demand.',
  },
  {
    icon: KeyRound,
    title: 'Customer-held keys for selected fields',
    body: 'Optional browser-side encryption for selected promise and evidence fields using customer-managed keys.',
  },
  {
    icon: ShieldCheck,
    title: 'Ed25519 checkpoints',
    body: 'Checkpoints sign the canonical Merkle root and sequence range so downstream offline checks fail on tampering.',
  },
  {
    icon: Database,
    title: 'Tenant-isolated records',
    body: 'Every business table carries a company_id boundary and every API query filters by the signed-in company.',
  },
] as const;

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    id: 'activity',
    capability: 'Records activity',
    activityCrm: 'Calls, emails, notes, and pipeline updates inside workspace logs',
    dealX: 'Links deals, projects, invoices, and tickets to commitments',
  },
  {
    id: 'promise',
    capability: 'Records the promise',
    activityCrm: 'Stored as unstructured notes, email text, or attachments',
    dealX: 'First-class commitment record with Who, What, and due date',
  },
  {
    id: 'evidence',
    capability: 'Evidence attached to the promise',
    activityCrm: 'Files live separately across drive folders and threads',
    dealX: 'SHA-256 hashed evidence linked directly to the commitment',
  },
  {
    id: 'access',
    capability: 'Client/auditor access without a seat',
    activityCrm: 'Requires a workspace license or manual file export',
    dealX: 'Scoped, read-only portal grant with no recipient seat',
  },
  {
    id: 'offline',
    capability: 'Offline verification against a pinned key',
    activityCrm: 'Relies on trusting the exported spreadsheet or PDF',
    dealX: 'Browser WebCrypto and CLI check against a pinned Ed25519 key',
  },
  {
    id: 'scoped',
    capability: 'Company-scoped records',
    activityCrm: 'Workspace account segmentation',
    dealX: 'Every business record and query isolated by company_id',
  },
];

const COMPARISON_COLUMNS: TableColumn<ComparisonRow>[] = [
  {
    key: 'capability',
    header: 'Capability',
    width: proportional(1.1, {minWidth: 180}),
    renderCell: (row) => (
      <Text type="label" weight="semibold" color="primary">
        {row.capability}
      </Text>
    ),
  },
  {
    key: 'activityCrm',
    header: 'Standard activity CRM',
    width: proportional(1.2, {minWidth: 200}),
    renderCell: (row) => (
      <Text type="body" color="secondary">
        {row.activityCrm}
      </Text>
    ),
  },
  {
    key: 'dealX',
    header: 'DealX',
    width: proportional(1.3, {minWidth: 210}),
    renderCell: (row) => (
      <HStack gap={2} align="start">
        <Icon icon={CheckCircle2} size="sm" color="success" />
        <Text type="body" color="primary" weight="medium">
          {row.dealX}
        </Text>
      </HStack>
    ),
  },
];

const FAQ_ITEMS = [
  {
    id: 'faq-1',
    question: 'Is DealX a replacement for Salesforce or HubSpot?',
    answer: 'DealX can sit beside the existing CRM.',
  },
  {
    id: 'faq-2',
    question: 'What can a client or auditor see?',
    answer: 'Access is scoped and read-only.',
  },
  {
    id: 'faq-3',
    question: 'Do auditors need a paid seat?',
    answer: 'Auditor access is included in the grant.',
  },
  {
    id: 'faq-4',
    question: 'What happens if someone edits a record?',
    answer: 'Edits break the hash chain and fail verification.',
  },
  {
    id: 'faq-5',
    question: 'Is DealX full zero-knowledge encryption?',
    answer:
      'No. Customer-held keys protect selected fields; metadata and other fields remain readable.',
  },
] as const;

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
  const isDesktopNav = useMediaQuery('(min-width: 1024px)');
  const isTabletOrDesktop = useMediaQuery('(min-width: 768px)');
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
      const res = await fetch('/demo-proof-bundle.json', {cache: 'no-store'});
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
      mobileNav={{breakpoint: 'lg'}}
      topNav={
        <TopNav
          label="DealX primary navigation"
          heading={
            <HStack paddingInlineEnd={4} align="center">
              <Link href="#top" label="DealX — A Cipher Suite Solutions Product">
                <DealXLogo variant={isDesktopNav ? 'nav-desktop' : 'nav-mobile'} />
              </Link>
            </HStack>
          }
          centerContent={
            <>
              <TopNavItem label="DealX" href="#top" isSelected />
              <TopNavItem label="Platform" href="#capabilities" />
              <TopNavItem label="Proof verifier" href="/verify" />
              <TopNavItem label="Security" href="#security" />
              <TopNavItem label="Product family" href="#product-family" />
              <TopNavItem label="Company" href="#footer" />
              {!isDesktopNav && !isAuthenticated && (
                <TopNavItem label="Sign in" href="/?view=login" />
              )}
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
            ) : isDesktopNav ? (
              <HStack gap={2} align="center">
                <Button label="Sign in" variant="ghost" size="sm" onClick={onEnterLogin} />
                <Button
                  label="Request a DealX pilot"
                  variant="primary"
                  size="sm"
                  onClick={requestAccess}
                />
              </HStack>
            ) : (
              <Button
                label="Request pilot"
                variant="primary"
                size="sm"
                onClick={requestAccess}
              />
            )
          }
        />
      }
    >
      <VStack gap={0}>
        {/* Hero */}
        <PageBand id="top" variant="band-hero">
          <Grid columns={{minWidth: 300, max: 2}} gap={8} align="center">
            <VStack gap={5} align="start">
              {isTabletOrDesktop ? (
                <Badge
                  variant="blue"
                  label="DealX · Commitment CRM by Cipher Suite Solutions"
                />
              ) : (
                <Text type="label" color="accent" weight="semibold">
                  DealX · Commitment CRM by Cipher Suite Solutions
                </Text>
              )}
              <Heading level={1}>
                Your CRM remembers the promise.{' '}
                <Text type="inherit" color="accent" display="inline">
                  DealX proves it.
                </Text>
              </Heading>
              <Text type="large" color="secondary" weight="normal">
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
                  label="Request a DealX pilot"
                  variant="secondary"
                  size="lg"
                  onClick={requestAccess}
                />
              </HStack>
              <Text type="supporting" color="secondary">
                Built for 20–200 person B2B service firms: agencies, consultancies, IT and
                managed-service providers, and professional-services teams facing a scope dispute,
                unpaid invoice, missed SLA, client audit, or procurement review.
              </Text>
            </VStack>

            <Card variant="featured" padding={5} elevation="med">
              <VStack gap={4}>
                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <HStack gap={2} align="center">
                    <Icon icon={ShieldCheck} size="sm" color="accent" />
                    <Text type="label" weight="semibold" color="primary">
                      Commitment ledger
                    </Text>
                  </HStack>
                  <Badge variant="blue" label="Sample record" />
                </HStack>

                <Section variant="muted" padding={4}>
                  <VStack gap={1.5}>
                    <HStack justify="between" align="center" wrap="wrap" gap={2}>
                      <Text type="supporting" color="secondary">
                        Promise
                      </Text>
                      <Code color="primary">cmt-demo-1</Code>
                    </HStack>
                    <Heading level={3}>“CO-014 approved before billing”</Heading>
                    <HStack gap={2} wrap="wrap" align="center">
                      <Text type="supporting" color="secondary">
                        Helios Owner
                      </Text>
                      <Text type="supporting" color="secondary">
                        ·
                      </Text>
                      <Code color="secondary">prj-demo-1</Code>
                      <Text type="supporting" color="secondary">
                        ·
                      </Text>
                      <Text type="supporting" color="secondary" hasTabularNumbers>
                        Due 2026-11-15
                      </Text>
                    </HStack>
                  </VStack>
                </Section>

                <Grid columns={{minWidth: 135, max: 3}} gap={3}>
                  <Card padding={3}>
                    <VStack gap={1}>
                      <Text type="supporting" color="secondary">
                        Evidence attached
                      </Text>
                      <HStack gap={1.5} align="center">
                        <Icon icon={FileCheck2} size="sm" color="success" />
                        <Text type="label" weight="semibold" color="primary">
                          1 SHA-256
                        </Text>
                      </HStack>
                      <Code color="secondary">06c7f5fa…</Code>
                    </VStack>
                  </Card>

                  <Card padding={3}>
                    <VStack gap={1}>
                      <Text type="supporting" color="secondary">
                        Proof checkpoint
                      </Text>
                      <HStack gap={1.5} align="center">
                        <Icon icon={ShieldCheck} size="sm" color="warning" />
                        <Text type="label" weight="semibold" color="primary">
                          Verified
                        </Text>
                      </HStack>
                      <Code color="secondary">chk-demo-1</Code>
                    </VStack>
                  </Card>

                  <Card padding={3}>
                    <VStack gap={1}>
                      <Text type="supporting" color="secondary">
                        Auditor access
                      </Text>
                      <HStack gap={1.5} align="center">
                        <Icon icon={UserCheck} size="sm" color="accent" />
                        <Text type="label" weight="semibold" color="primary">
                          Scoped
                        </Text>
                      </HStack>
                      <Text type="supporting" color="secondary">
                        Read-only · No seat
                      </Text>
                    </VStack>
                  </Card>
                </Grid>

                <Divider />

                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <HStack gap={2} align="center">
                    <StatusDot variant="success" label="Pinned key confirmed" />
                    <Text type="label" weight="semibold" color="primary">
                      Pinned key: Confirmed
                    </Text>
                  </HStack>
                  <Code color="secondary">ed25519 · 285f0076…9ed508</Code>
                </HStack>

                <HStack gap={2} wrap="wrap">
                  <Badge variant="teal" label="Evidence attached" />
                  <Badge variant="orange" label="Checkpoint sealed" />
                  <Badge variant="blue" label="Offline verifiable" />
                  <Badge variant="neutral" label="Sample key · Not a live customer" />
                </HStack>
              </VStack>
            </Card>
          </Grid>
        </PageBand>

        {/* 1. The problem */}
        <PageBand id="problem" variant="band-surface">
          <VStack gap={6}>
            <Center axis="horizontal" width="100%">
              <VStack gap={2} align="center" maxWidth={760}>
                <Text type="label" color="accent" weight="semibold" justify="center">
                  The gap
                </Text>
                <Heading level={2} justify="center">
                  Activity is not evidence. A call log cannot survive a dispute.
                </Heading>
                <Text type="body" color="secondary" justify="center">
                  When a client questions a scope change, challenges an invoice, or starts a
                  procurement review, activity timelines leave teams reconstructing context from
                  disconnected tools.
                </Text>
              </VStack>
            </Center>

            <Grid columns={{minWidth: 260, max: 3}} gap={5}>
              {PROBLEM_CARDS.map((card) => (
                <Card key={card.step} padding={5}>
                  <VStack gap={3}>
                    <HStack justify="between" align="center">
                      <Icon icon={card.icon} size="md" color="accent" />
                      <Code color="secondary">{card.step}</Code>
                    </HStack>
                    <Heading level={3}>{card.title}</Heading>
                    <Text type="body" color="secondary">
                      {card.body}
                    </Text>
                  </VStack>
                </Card>
              ))}
            </Grid>
          </VStack>
        </PageBand>

        {/* 2. DealX capabilities */}
        <PageBand id="capabilities" variant="band-page">
          <VStack gap={6}>
            <Center axis="horizontal" width="100%">
              <VStack gap={2} align="center" maxWidth={820}>
                <Text type="label" color="accent" weight="semibold" justify="center">
                  Built for the moment a client asks, “Show me where we agreed to that.”
                </Text>
                <Heading level={2} justify="center">
                  Six primitives built around verifiable promises.
                </Heading>
              </VStack>
            </Center>

            <Grid columns={{minWidth: 280, max: 3}} gap={5}>
              {CAPABILITY_CARDS.map((item) => (
                <Card key={item.title} padding={5}>
                  <VStack gap={3}>
                    <HStack justify="between" align="center" gap={2}>
                      <Icon
                        icon={item.icon}
                        size="md"
                        color={item.tagVariant === 'orange' ? 'warning' : 'accent'}
                      />
                      <Badge variant={item.tagVariant} label={item.tag} />
                    </HStack>
                    <Heading level={3}>{item.title}</Heading>
                    <Text type="body" color="secondary">
                      {item.body}
                    </Text>
                  </VStack>
                </Card>
              ))}
            </Grid>
          </VStack>
        </PageBand>

        {/* 3. Product deep dive */}
        <PageBand id="deep-dive" variant="band-surface">
          <Grid columns={{minWidth: 320, max: 2}} gap={8} align="start">
            <Card padding={5} elevation="low">
              <VStack gap={3}>
                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <VStack gap={0.5}>
                    <Text type="label" weight="semibold" color="primary">
                      DealX commitment record
                    </Text>
                    <Text type="supporting" color="secondary">
                      Published sample bundle · public/demo-proof-bundle.json
                    </Text>
                  </VStack>
                  <Badge variant="blue" label="Sample record" />
                </HStack>

                <Divider />

                <List density="balanced" edge="flush" listStyle="none">
                  {DEEP_DIVE_PARTS.map((item) => (
                    <ListItem
                      key={item.part}
                      itemKey={item.part}
                      startContent={<Icon icon={FileCheck2} size="sm" color="accent" />}
                      label={
                        <HStack justify="between" align="center" wrap="wrap" gap={2}>
                          <Text type="label" weight="semibold" color="primary">
                            {item.part}
                          </Text>
                          <Code color="secondary">{item.code}</Code>
                        </HStack>
                      }
                      description={
                        <Text type="supporting" color="secondary">
                          {item.detail}
                        </Text>
                      }
                    />
                  ))}
                </List>
              </VStack>
            </Card>

            <VStack gap={5}>
              <VStack gap={2} align="start">
                <Text type="label" color="accent" weight="semibold">
                  Product deep dive
                </Text>
                <Heading level={2}>One record, five parts, no file hunt.</Heading>
                <Text type="body" color="secondary">
                  The promise is the primary object. Deals, projects, invoices, and tickets link to
                  it. Evidence is hashed. A checkpoint seals the chain.
                </Text>
              </VStack>

              <Card variant="proof" padding={5}>
                <VStack gap={3}>
                  <HStack justify="between" align="center" wrap="wrap" gap={2}>
                    <HStack gap={2} align="center">
                      <StatusDot variant="success" label="Receipt verified offline" />
                      <Text type="label" weight="semibold" color="primary">
                        Cryptographic receipt verified offline
                      </Text>
                    </HStack>
                    <Badge variant="teal" label="Verified" />
                  </HStack>

                  <Text type="body" color="secondary" hasTabularNumbers>
                    1 commitment · 1 evidence item · 1 signed checkpoint
                  </Text>

                  <Code color="secondary">
                    Key fingerprint: 285f00763c7c2f76…6e9ed508 (sample key)
                  </Code>

                  <HStack gap={2} wrap="wrap">
                    <Button
                      label={
                        sampleLoading ? 'Verifying sample proof…' : 'Verify sample proof here'
                      }
                      variant="secondary"
                      size="sm"
                      isDisabled={sampleLoading}
                      icon={<Icon icon={ShieldCheck} size="sm" />}
                      onClick={() => void handleVerifySampleHere()}
                    />
                    <Button
                      label="Open proof verifier"
                      variant="primary"
                      size="sm"
                      href="/verify"
                      icon={<Icon icon={Eye} size="sm" />}
                    />
                  </HStack>
                </VStack>
              </Card>

              {sampleError && (
                <Banner
                  status="error"
                  title="Sample proof load failed"
                  description={sampleError}
                />
              )}

              {sampleResult && sampleBundle && (
                <Card padding={4}>
                  <VStack gap={3}>
                    <Banner
                      status={sampleResult.verified ? 'success' : 'error'}
                      title={
                        sampleResult.verified
                          ? 'Cryptographic receipt verified offline in WebCrypto'
                          : 'Sample verification failed'
                      }
                      description={`Pinned demo fingerprint ${sampleBundle.signingKey.keyFingerprint} (not a customer trust anchor). Checked ${sampleResult.summary.commitmentsChecked} commitment, ${sampleResult.summary.evidenceChecked} evidence item, ${sampleResult.summary.eventsChecked} hash-chained event, and ${sampleResult.summary.checkpointsChecked} signed checkpoint.`}
                    />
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
          </Grid>
        </PageBand>

        {/* 4. How it works */}
        <PageBand id="how-it-works" variant="band-page">
          <VStack gap={6}>
            <Center axis="horizontal" width="100%">
              <VStack gap={2} align="center" maxWidth={760}>
                <Text type="label" color="accent" weight="semibold" justify="center">
                  Promise → Evidence → Proof
                </Text>
                <Heading level={2} justify="center">
                  Three stages from agreement to verifiable bundle.
                </Heading>
              </VStack>
            </Center>

            <Grid columns={{minWidth: 260, max: 3}} gap={5}>
              {HOW_IT_WORKS_STAGES.map((stage) => (
                <Card key={stage.number} padding={5}>
                  <VStack gap={3}>
                    <HStack justify="between" align="center">
                      <Badge variant={stage.badgeVariant} label={stage.number} />
                      <Icon
                        icon={stage.icon}
                        size="md"
                        color={stage.badgeVariant === 'orange' ? 'warning' : 'accent'}
                      />
                    </HStack>
                    <Heading level={3}>{stage.title}</Heading>
                    <Text type="body" color="secondary">
                      {stage.body}
                    </Text>
                  </VStack>
                </Card>
              ))}
            </Grid>
          </VStack>
        </PageBand>

        {/* 5. Security and trust */}
        <PageBand id="security" variant="band-pale">
          <VStack gap={6}>
            <VStack gap={2} align="start" maxWidth={780}>
              <Text type="label" color="accent" weight="semibold">
                Security and trust
              </Text>
              <Heading level={2}>
                Verify the record without trusting our database.
              </Heading>
              <Text type="body" color="secondary">
                Verification checks canonical JSON payloads, SHA-256 hash-chained events, Merkle
                inclusion paths, and Ed25519 checkpoint signatures against an out-of-band pinned key.
              </Text>
            </VStack>

            <Grid columns={{minWidth: 230, max: 4}} gap={4}>
              {TRUST_CONTROLS.map((item) => (
                <Card key={item.title} padding={5}>
                  <VStack gap={3}>
                    <Icon
                      icon={item.icon}
                      size="md"
                      color={item.title === 'Ed25519 checkpoints' ? 'warning' : 'accent'}
                    />
                    <Heading level={3}>{item.title}</Heading>
                    <Text type="body" color="secondary">
                      {item.body}
                    </Text>
                  </VStack>
                </Card>
              ))}
            </Grid>

            <HStack gap={3} wrap="wrap">
              <Button
                label="Open the proof verifier"
                variant="primary"
                href="/verify"
                icon={<Icon icon={ShieldCheck} size="sm" />}
              />
              <Button
                label="Read the security page"
                variant="secondary"
                href="/security"
                icon={<Icon icon={Lock} size="sm" />}
              />
            </HStack>
          </VStack>
        </PageBand>

        {/* 6. Comparison table */}
        <PageBand id="comparison" variant="band-surface">
          <VStack gap={6}>
            <Center axis="horizontal" width="100%">
              <VStack gap={2} align="center" maxWidth={760}>
                <Text type="label" color="accent" weight="semibold" justify="center">
                  Comparison
                </Text>
                <Heading level={2} justify="center">
                  Standard activity CRM vs. DealX
                </Heading>
                <Text type="body" color="secondary" justify="center">
                  Activity CRMs track sales touchpoints. DealX keeps deals linked while making the
                  commitment, its evidence, and its offline proof portable.
                </Text>
              </VStack>
            </Center>

            {isTabletOrDesktop ? (
              <Card padding={0} elevation="low">
                <Table
                  data={COMPARISON_ROWS}
                  columns={COMPARISON_COLUMNS}
                  idKey="id"
                  density="spacious"
                  dividers="rows"
                  isStriped
                />
              </Card>
            ) : (
              <VStack gap={3}>
                {COMPARISON_ROWS.map((row) => (
                  <Card key={row.id} padding={4}>
                    <VStack gap={3}>
                      <Heading level={3}>{row.capability}</Heading>
                      <VStack gap={1}>
                        <Text type="supporting" color="secondary" weight="semibold">
                          Standard activity CRM
                        </Text>
                        <Text type="body" color="secondary">
                          {row.activityCrm}
                        </Text>
                      </VStack>
                      <Divider />
                      <VStack gap={1}>
                        <Text type="supporting" color="accent" weight="semibold">
                          DealX
                        </Text>
                        <HStack gap={2} align="start">
                          <Icon icon={CheckCircle2} size="sm" color="success" />
                          <Text type="body" color="primary" weight="medium">
                            {row.dealX}
                          </Text>
                        </HStack>
                      </VStack>
                    </VStack>
                  </Card>
                ))}
              </VStack>
            )}
          </VStack>
        </PageBand>

        {/* 7. Product family */}
        <PageBand id="product-family" variant="band-page">
          <VStack gap={6}>
            <Center axis="horizontal" width="100%">
              <VStack gap={2} align="center" maxWidth={760}>
                <Text type="label" color="accent" weight="semibold" justify="center">
                  The Cipher Suite Solutions family
                </Text>
                <Heading level={2} justify="center">
                  More than one product for serious businesses.
                </Heading>
              </VStack>
            </Center>

            <Grid columns={{minWidth: 300, max: 2}} gap={6}>
              <Card variant="featured" padding={6} elevation="med">
                <VStack gap={4} height="100%" justify="between">
                  <VStack gap={3}>
                    <HStack justify="between" align="center" gap={2}>
                      <Text type="label" color="accent" weight="semibold">
                        Current product
                      </Text>
                      <Badge variant="teal" label="Active" />
                    </HStack>
                    <Heading level={3}>DealX</Heading>
                    <Text type="body" color="secondary">
                      Commitment CRM with verifiable promises and an external proof portal.
                    </Text>
                  </VStack>

                  <HStack justify="between" align="center" wrap="wrap" gap={3}>
                    <Code color="secondary">dealx.ciphersuite.software</Code>
                    <Button
                      label="Explore DealX"
                      variant="primary"
                      href="#deep-dive"
                      icon={<Icon icon={ArrowRight} size="sm" />}
                    />
                  </HStack>
                </VStack>
              </Card>

              <Card padding={6} elevation="low">
                <VStack gap={4} height="100%" justify="between">
                  <VStack gap={3}>
                    <HStack justify="between" align="center" gap={2}>
                      <Text type="label" color="secondary" weight="semibold">
                        Sister product
                      </Text>
                      <Badge variant="blue" label="Available" />
                    </HStack>
                    <Heading level={3}>Tallyx</Heading>
                    <Text type="body" color="secondary">
                      Cloud accounting, GST, inventory, payroll, and modular business operations for
                      Indian SMBs and Chartered Accountants.
                    </Text>
                  </VStack>

                  <HStack justify="between" align="center" wrap="wrap" gap={3}>
                    <Code color="secondary">tallyx.ciphersuite.software</Code>
                    <Button
                      label="Visit Tallyx"
                      variant="secondary"
                      href="https://tallyx.ciphersuite.software"
                      target="_blank"
                      rel="noopener noreferrer"
                      endContent={<Icon icon={ExternalLink} size="sm" />}
                    />
                  </HStack>
                </VStack>
              </Card>
            </Grid>

            <Center axis="horizontal" width="100%">
              <Text type="supporting" color="secondary" justify="center">
                Both products are built by Cipher Suite Solutions.
              </Text>
            </Center>
          </VStack>
        </PageBand>

        {/* 8. FAQ */}
        <PageBand id="faq" variant="band-surface">
          <VStack gap={6}>
            <Center axis="horizontal" width="100%">
              <VStack gap={2} align="center" maxWidth={720}>
                <Text type="label" color="accent" weight="semibold" justify="center">
                  FAQ
                </Text>
                <Heading level={2} justify="center">
                  Frequently asked questions
                </Heading>
              </VStack>
            </Center>

            <Center axis="horizontal" width="100%">
              <VStack width="100%" maxWidth={860}>
                <Card padding={4} elevation="low">
                  <CollapsibleGroup
                    type="single"
                    hasDividers
                    defaultValue="faq-1"
                    density="spacious"
                  >
                    {FAQ_ITEMS.map((item) => (
                      <Collapsible
                        key={item.id}
                        value={item.id}
                        trigger={
                          <Text type="large" weight="semibold" color="primary">
                            {item.question}
                          </Text>
                        }
                      >
                        <Text type="body" color="secondary">
                          {item.answer}
                        </Text>
                      </Collapsible>
                    ))}
                  </CollapsibleGroup>
                </Card>
              </VStack>
            </Center>
          </VStack>
        </PageBand>

        {/* 9. Final CTA */}
        <PageBand id="pilot" variant="band-page">
          <Card variant="featured" padding={8} elevation="med">
            <VStack gap={4} align="center">
              <Badge variant="blue" label="Private design-partner beta" />
              <Heading level={2} justify="center">
                Start with one team, one client account, and one promise.
              </Heading>
              <Text type="large" color="secondary" weight="normal" justify="center">
                We set up the commitment record, attach the evidence, and walk your client or
                auditor through a real proof.
              </Text>
              <HStack gap={3} wrap="wrap" justify="center">
                <Button
                  label="Request a DealX pilot"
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
              </HStack>
            </VStack>
          </Card>
        </PageBand>

        {/* Footer */}
        <PageBand id="footer" variant="band-footer" dividers={['top']}>
          <VStack as="footer" gap={6}>
            <VStack as="nav" aria-label="Footer Navigation" gap={0}>
              <Grid columns={{minWidth: 160, max: 5}} gap={6}>
                <VStack gap={3} align="start">
                  <DealXLogo variant="footer" />
                  <Text type="label" weight="semibold" color="primary">
                    A Cipher Suite Solutions Product
                  </Text>
                  <Text type="supporting" color="secondary">
                    Private design-partner beta
                  </Text>
                </VStack>

                <VStack gap={2} align="start">
                  <Text type="label" weight="semibold" color="primary">
                    DealX
                  </Text>
                  <Link href="#capabilities" color="secondary">
                    Platform
                  </Link>
                  <Link href="/verify" color="secondary">
                    Proof verifier
                  </Link>
                  <Link href="/security" color="secondary">
                    Security
                  </Link>
                  <Link onClick={requestAccess} color="secondary">
                    Request a pilot
                  </Link>
                </VStack>

                <VStack gap={2} align="start">
                  <Text type="label" weight="semibold" color="primary">
                    Product family
                  </Text>
                  <Link href="https://tallyx.ciphersuite.software" isExternalLink color="secondary">
                    Tallyx
                  </Link>
                  <Link href="#product-family" color="secondary">
                    Cipher Suite Solutions
                  </Link>
                </VStack>

                <VStack gap={2} align="start">
                  <Text type="label" weight="semibold" color="primary">
                    Company
                  </Text>
                  <Link onClick={requestAccess} color="secondary">
                    Contact
                  </Link>
                  <Link href="/privacy" color="secondary">
                    Privacy
                  </Link>
                  <Link href="/terms" color="secondary">
                    Terms
                  </Link>
                  <Link href="/dpa" color="secondary">
                    DPA
                  </Link>
                  <Link href="/subprocessors" color="secondary">
                    Subprocessors
                  </Link>
                </VStack>

                <VStack gap={2} align="start">
                  <Text type="label" weight="semibold" color="primary">
                    Status
                  </Text>
                  <Link href="/healthz" color="secondary">
                    System status
                  </Link>
                  <Link href="/.well-known/security.txt" color="secondary">
                    Security disclosure
                  </Link>
                </VStack>
              </Grid>
            </VStack>

            <Divider />

            <HStack justify="between" align="center" wrap="wrap" gap={3}>
              <Text type="supporting" color="secondary">
                DealX — A Cipher Suite Solutions Product
              </Text>
              <Code color="secondary">dealx.ciphersuite.software</Code>
            </HStack>
          </VStack>
        </PageBand>
      </VStack>
    </AppShell>
  );
}
