import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Database,
  FileCheck2,
  Fingerprint,
  GitBranch,
  KeyRound,
  Lock,
  Monitor,
  ScanLine,
  Server,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AppShell } from '@astryxdesign/core/AppShell';
import { Badge } from '@astryxdesign/core/Badge';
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
import { Section } from '@astryxdesign/core/Section';
import { Heading, Text } from '@astryxdesign/core/Text';
import { TopNav, TopNavItem } from '@astryxdesign/core/TopNav';
import { VStack } from '@astryxdesign/core/VStack';
import {
  SECURITY_CONTACT,
  SECURITY_CONTROLS,
  SECURITY_METRICS,
  SECURITY_PILLARS,
  SECURITY_REVIEW_DATE,
} from '../config/securityAssurance';
import { DealXLogo } from './DealXLogo';

const PILLAR_ICONS = [FileCheck2, Users, KeyRound, Server] as const;

const CRYPTO_STACK = [
  'Argon2id',
  'X25519',
  'AES-256-GCM',
  'SHA-256',
  'Ed25519',
  'Merkle',
  'TLS 1.2+',
  'TOTP',
] as const;

const PIPELINE = [
  {
    step: '01',
    title: 'Source',
    tool: 'TypeScript + regression',
    body: 'Type checks and the tenant, auth, proof, evidence, and portal test suites run before a release is built.',
  },
  {
    step: '02',
    title: 'Build',
    tool: 'Trivy + ZAP',
    body: 'The container is scanned for known high and critical vulnerabilities, and the public surface is checked against the ZAP baseline.',
  },
  {
    step: '03',
    title: 'Release',
    tool: 'Reviewed commit',
    body: 'Production is built from a clean source archive of the reviewed commit, then recreated from the new image.',
  },
  {
    step: '04',
    title: 'Runtime',
    tool: 'Distroless + nonroot',
    body: 'The app runs from a minimal distroless image, drops Linux capabilities, and uses a read-only root filesystem.',
  },
  {
    step: '05',
    title: 'Recovery',
    tool: 'Litestream + snapshots',
    body: 'The database is replicated off-host and restored in drills, with integrity checks before the app starts.',
  },
] as const;

function FlowNode({
  icon,
  label,
  title,
  body,
}: {
  icon: typeof Monitor;
  label: string;
  title: string;
  body: string;
}) {
  return (
    <Card padding={4}>
      <VStack gap={1}>
        <HStack gap={2} align="center">
          <Icon icon={icon} size="md" />
          <Text type="label">{label}</Text>
        </HStack>
        <Heading level={3}>{title}</Heading>
        <Text type="supporting">{body}</Text>
      </VStack>
    </Card>
  );
}

function LayerRow({
  step,
  title,
  detail,
}: {
  step: string;
  title: string;
  detail: string;
}) {
  return (
    <HStack gap={3} align="center" justify="between" wrap="wrap">
      <HStack gap={3} align="center">
        <Badge label={step} variant="neutral" />
        <Text type="label">{title}</Text>
      </HStack>
      <Text type="supporting">{detail}</Text>
    </HStack>
  );
}

function FlowStrip({ steps }: { steps: readonly string[] }) {
  return (
    <HStack gap={2} wrap="wrap" align="center">
      {steps.map((step, index) => (
        <HStack key={step} gap={2} align="center">
          {index > 0 && <Icon icon={ArrowRight} size="sm" />}
          <Badge label={step} variant="neutral" />
        </HStack>
      ))}
    </HStack>
  );
}

export function SecurityCentre() {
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
              <TopNavItem label="Home" href="/" />
              <TopNavItem label="Proof verifier" href="/verify" />
              <TopNavItem label="Security" href="/security" isSelected />
              <TopNavItem label="Status" href="/status" />
              <TopNavItem label="Subprocessors" href="/subprocessors" />
            </>
          }
          endContent={
            <Button
              label="Back to home"
              variant="secondary"
              size="sm"
              href="/"
              icon={<Icon icon={ArrowLeft} size="sm" />}
            />
          }
        />
      }
    >
      <Layout contentWidth={1120} height="auto" padding={4}>
        <VStack gap={6} paddingBlockEnd={8}>
          <VStack gap={4}>
            <Text type="label">Security and trust · Updated {SECURITY_REVIEW_DATE}</Text>
            <Heading level={1}>Security designed as a proof system.</Heading>
            <Text type="body">
              Every layer has a job: encrypt selected promise and evidence fields in the browser
              when customer-held keys are enabled, isolate every record to its company, and make
              commitments independently verifiable. This page shows the architecture, cryptography,
              and controls that enforce it.
            </Text>
            <HStack gap={2} wrap="wrap">
              {CRYPTO_STACK.map((item) => (
                <Badge key={item} label={item} variant="neutral" />
              ))}
            </HStack>
          </VStack>

          <Grid columns={{ minWidth: 180, max: 3 }} gap={3}>
            {SECURITY_METRICS.map((metric) => (
              <Card key={metric.label} padding={4}>
                <VStack gap={1}>
                  <Text type="label">{metric.label}</Text>
                  <Heading level={3}>{metric.value}</Heading>
                  <Text type="supporting">{metric.description}</Text>
                </VStack>
              </Card>
            ))}
          </Grid>

          <Divider />

          <VStack gap={4}>
            <VStack gap={1}>
              <Text type="label">Trust boundary</Text>
              <Heading level={2}>Where plaintext lives, and where it stops.</Heading>
              <Text type="body">
                When customer-held keys (BYOK) are enabled, selected promise and evidence fields are
                encrypted and decrypted only in the customer browser. Operational CRM tables remain
                company-scoped on the server alongside ciphertext envelopes and wrapped data keys.
              </Text>
            </VStack>
            <FlowStrip
              steps={['Customer browser', 'TLS 1.2+', 'DealX server', 'Client / auditor']}
            />
            <Grid columns={{ minWidth: 220, max: 4 }} gap={3}>
              <FlowNode
                icon={Monitor}
                label="01 · Customer"
                title="Browser"
                body="When BYOK is active, selected promise and evidence fields are encrypted and decrypted here. Private keys stay in the customer browser."
              />
              <FlowNode
                icon={Lock}
                label="02 · Transport"
                title="TLS 1.2+"
                body="The browser sends TLS-protected payloads and ciphertext envelopes. Cloudflare terminates the edge and enforces HSTS."
              />
              <FlowNode
                icon={Server}
                label="03 · Service"
                title="DealX"
                body="The server stores BYOK ciphertext envelopes, wrapped data keys, nonces, tenant IDs, timestamps, and operational CRM records."
              />
              <FlowNode
                icon={ScanLine}
                label="04 · Verifier"
                title="Client or auditor"
                body="The recipient receives a scoped bundle or portal view and verifies hashes and signatures locally."
              />
            </Grid>
          </VStack>

          <Divider />

          <VStack gap={4}>
            <VStack gap={1}>
              <Text type="label">Key hierarchy</Text>
              <Heading level={2}>One key unlocks one layer at a time.</Heading>
              <Text type="body">
                DealX uses envelope encryption. A customer passphrase derives a master key,
                the master key unwraps a tenant key, and the tenant key unwraps per-record data
                keys. Keys are versioned so rotation does not require re-encrypting the entire
                database.
              </Text>
            </VStack>
            <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
              <Card padding={5}>
                <VStack gap={2}>
                  <HStack gap={2} align="center">
                    <Icon icon={Fingerprint} size="md" />
                    <Text type="label">Key ceremony</Text>
                  </HStack>
                  <LayerRow step="01" title="Customer passphrase" detail="Argon2id + random salt" />
                  <Icon icon={ArrowDown} size="sm" />
                  <LayerRow step="02" title="Master key" detail="Stays in the browser key store" />
                  <Icon icon={ArrowDown} size="sm" />
                  <LayerRow step="03" title="Tenant key" detail="Wrapped for each authorized member" />
                  <Icon icon={ArrowDown} size="sm" />
                  <LayerRow step="04" title="Record data key" detail="AES-256-GCM, unique per record" />
                </VStack>
              </Card>
              <Card padding={5}>
                <VStack gap={3}>
                  <HStack gap={2} align="center">
                    <Icon icon={KeyRound} size="md" />
                    <Text type="label">Envelope format</Text>
                  </HStack>
                  <Text type="supporting">
                    A ciphertext binds the company, record, field, and version as authenticated
                    data. Moving an envelope to another tenant or record makes it fail to decrypt.
                  </Text>
                  <CodeBlock
                    title="Ciphertext envelope"
                    language="bash"
                    isWrapped
                    width="100%"
                    hasCopyButton
                    code={`v1:byok:<keyFingerprint>:<ivBase64>:<ciphertextBase64>
aad = company_id + ":" + record_id + ":" + field + ":" + version`}
                  />
                  <HStack gap={2} wrap="wrap">
                    <Badge label="AES-256-GCM" variant="success" />
                    <Badge label="Unique IV" variant="neutral" />
                    <Badge label="AAD bound" variant="neutral" />
                  </HStack>
                </VStack>
              </Card>
            </Grid>
          </VStack>

          <Divider />

          <VStack gap={4}>
            <VStack gap={1}>
              <Text type="label">Proof path</Text>
              <Heading level={2}>A commitment leaves a verifiable chain.</Heading>
              <Text type="body">
                Each event hashes a canonical payload and the previous event hash. A checkpoint
                covers the day’s events in a Merkle tree and signs the root with Ed25519. The
                verifier recomputes the path locally against a pinned key.
              </Text>
            </VStack>
            <FlowStrip
              steps={['Promise event', 'SHA-256 chain', 'Merkle checkpoint', 'Ed25519 verify']}
            />
            <Grid columns={{ minWidth: 220, max: 4 }} gap={3}>
              <FlowNode
                icon={GitBranch}
                label="01 · Event"
                title="Promise"
                body="Who promised, what changed, and which evidence supports it. Canonical JSON is hashed with SHA-256."
              />
              <FlowNode
                icon={Lock}
                label="02 · Chain"
                title="Previous hash"
                body="The event stores the prior event hash. A silent edit or removed event breaks the chain."
              />
              <FlowNode
                icon={Database}
                label="03 · Checkpoint"
                title="Merkle root"
                body="Events are grouped into a Merkle tree. The root binds every covered event to one signed checkpoint."
              />
              <FlowNode
                icon={ShieldCheck}
                label="04 · Verify"
                title="Ed25519"
                body="The bundle carries the key, proofs, and checkpoint. The verifier checks the signature and every hash locally."
              />
            </Grid>
          </VStack>

          <Divider />

          <VStack gap={4}>
            <VStack gap={1}>
              <Text type="label">External access</Text>
              <Heading level={2}>The auditor verifies in the browser.</Heading>
              <Text type="body">
                A grant scopes the record, the time window, and the recipient. The recipient
                decrypts in the browser and verifies the same bundle an internal reviewer would
                see.
              </Text>
            </VStack>
            <FlowStrip
              steps={['Scoped grant', 'Wrapped key', 'Browser decrypt', 'Verified receipt']}
            />
            <Grid columns={{ minWidth: 220, max: 4 }} gap={3}>
              <FlowNode
                icon={Users}
                label="01 · Grant"
                title="Scoped access"
                body="The customer chooses a company, account, commitment, or date window. The grant is read-only and time-bound."
              />
              <FlowNode
                icon={KeyRound}
                label="02 · Key"
                title="Wrapped key"
                body="The record key is wrapped to the auditor or delivered as a one-time key outside the server path."
              />
              <FlowNode
                icon={ScanLine}
                label="03 · Decrypt"
                title="Browser"
                body="When fields are BYOK-encrypted, the portal serves ciphertext envelopes and decryption happens inside the recipient browser."
              />
              <FlowNode
                icon={CheckCircle2}
                label="04 · Receipt"
                title="Verified"
                body="The auditor checks the event chain, Merkle proof, and checkpoint signature against the pinned fingerprint."
              />
            </Grid>
          </VStack>

          <Divider />

          <VStack gap={4}>
            <VStack gap={1}>
              <Text type="label">Design boundaries</Text>
              <Heading level={2}>Each layer has a precise guarantee.</Heading>
              <Text type="body">
                The architecture separates confidentiality, integrity, identity, and recovery so a
                reviewer can test each boundary on its own.
              </Text>
            </VStack>
            <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
              {SECURITY_PILLARS.map((pillar, index) => {
                const PillarIcon = PILLAR_ICONS[index % PILLAR_ICONS.length];
                return (
                  <Card key={pillar.title} padding={5}>
                    <VStack gap={2}>
                      <HStack justify="between" align="center" gap={2}>
                        <Icon icon={PillarIcon} size="md" />
                        <Badge label={pillar.badge} variant="neutral" />
                      </HStack>
                      <Heading level={3}>{pillar.title}</Heading>
                      <Text type="label">{pillar.subtitle}</Text>
                      <Text type="body">{pillar.description}</Text>
                    </VStack>
                  </Card>
                );
              })}
            </Grid>
          </VStack>

          <Divider />

          <VStack gap={4}>
            <VStack gap={1}>
              <Text type="label">Control register</Text>
              <Heading level={2}>The controls behind the design.</Heading>
              <Text type="body">
                Each control maps to a test, a deployed configuration, or a cryptographic
                verification path.
              </Text>
            </VStack>
            <List density="balanced" listStyle="none">
              {SECURITY_CONTROLS.map((control) => (
                <ListItem
                  key={control.id}
                  itemKey={control.id}
                  label={
                    <HStack gap={2} align="center" wrap="wrap">
                      <Text type="label">{control.title}</Text>
                      <Badge label={control.id} variant="neutral" />
                      <Badge label={control.status} variant="success" />
                    </HStack>
                  }
                  description={
                    <VStack gap={1}>
                      <Text type="supporting">{control.evidence}</Text>
                      <Text type="label">{control.architecture}</Text>
                    </VStack>
                  }
                  startContent={<Icon icon={ShieldCheck} size="sm" />}
                />
              ))}
            </List>
          </VStack>

          <Section variant="muted" padding={6}>
            <VStack gap={4}>
              <VStack gap={1}>
                <Text type="label">Assurance pipeline</Text>
                <Heading level={2}>From source to restore.</Heading>
                <Text type="body">
                  The release path makes the tested build the normal build.
                </Text>
              </VStack>
              <Grid columns={{ minWidth: 220, max: 5 }} gap={3}>
                {PIPELINE.map((stage) => (
                  <Card key={stage.step} padding={4}>
                    <VStack gap={1}>
                      <Text type="label">Stage {stage.step}</Text>
                      <Heading level={3}>{stage.title}</Heading>
                      <Text type="label">{stage.tool}</Text>
                      <Text type="supporting">{stage.body}</Text>
                    </VStack>
                  </Card>
                ))}
              </Grid>
            </VStack>
          </Section>

          <Divider />

          <VStack gap={4}>
            <VStack gap={1}>
              <Text type="label">Data governance</Text>
              <Heading level={2}>Where the record lives, and who can read it.</Heading>
            </VStack>
            <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
              <Card padding={5}>
                <VStack gap={2}>
                  <Icon icon={Database} size="md" />
                  <Heading level={3}>Storage and recovery</Heading>
                  <Text type="body">
                    Business data lives in a tenant-scoped SQLite database on GCP. Litestream
                    replicates it to encrypted object storage, daily snapshots are retained, and
                    restore drills verify integrity.
                  </Text>
                </VStack>
              </Card>
              <Card padding={5}>
                <VStack gap={2}>
                  <Icon icon={Users} size="md" />
                  <Heading level={3}>Subprocessors and location</Heading>
                  <Text type="body">
                    GCP hosts the application and backups; Cloudflare provides the edge; Brevo
                    handles transactional email; Hyperswitch handles payment tokenization. The
                    subprocessor page lists each role.
                  </Text>
                  <Button label="View subprocessors" variant="secondary" href="/subprocessors" />
                </VStack>
              </Card>
              <Card padding={5}>
                <VStack gap={2}>
                  <Icon icon={KeyRound} size="md" />
                  <Heading level={3}>Customer-held keys</Heading>
                  <Text type="body">
                    BYOK protects selected promise and evidence fields. The browser holds the
                    private key; the server stores public key metadata and wrapped data keys. Key
                    custody and recovery remain a customer responsibility.
                  </Text>
                </VStack>
              </Card>
              <Card padding={5}>
                <VStack gap={2}>
                  <Icon icon={FileCheck2} size="md" />
                  <Heading level={3}>Verification scope</Heading>
                  <Text type="body">
                    A proof bundle establishes record integrity, origin, and key binding. Legal
                    admissibility is decided by the relevant forum, and counsel should review the
                    format for a specific matter.
                  </Text>
                </VStack>
              </Card>
            </Grid>
          </VStack>

          <Divider />

          <Card padding={6}>
            <VStack gap={4}>
              <VStack gap={1}>
                <Text type="label">Artifacts and disclosure</Text>
                <Heading level={2}>Ask for the evidence behind the badge.</Heading>
                <Text type="body">
                  Security reviews should be able to check the control, the test, and the deployed
                  configuration. Start with the proof verifier, the control map, and the
                  subprocessor list.
                </Text>
              </VStack>
              <HStack gap={3} wrap="wrap">
                <Button label="Open proof verifier" variant="primary" href="/verify" />
                <Button label="Subprocessors" variant="secondary" href="/subprocessors" />
                <Button label="Data processing addendum" variant="secondary" href="/dpa" />
                <Button label="Privacy" variant="ghost" href="/privacy" />
                <Button label="Terms" variant="ghost" href="/terms" />
              </HStack>
              <Divider />
              <VStack gap={2}>
                <Heading level={3}>Coordinated vulnerability disclosure</Heading>
                <Text type="body">
                  Send reports to{' '}
                  <Button
                    label={SECURITY_CONTACT}
                    variant="ghost"
                    href={`mailto:${SECURITY_CONTACT}?subject=DealX%20Security%20Disclosure`}
                    icon={<Icon icon={ArrowUpRight} size="sm" />}
                  />
                  . Include reproduction steps, affected routes, and impact. Keep unpatched reports
                  out of the public issue tracker.
                </Text>
              </VStack>
            </VStack>
          </Card>

          <Divider />
          <HStack justify="between" align="center" wrap="wrap" gap={4}>
            <VStack gap={0.5}>
              <Text type="label">DealX — A Cipher Suite Solutions Product</Text>
              <Text type="supporting">
                Commitment CRM · Security and trust · Updated {SECURITY_REVIEW_DATE}
              </Text>
            </VStack>
            <HStack gap={4} wrap="wrap">
              <Button label="Home" variant="ghost" href="/" />
              <Button label="Proof verifier" variant="ghost" href="/verify" />
              <Button label="System status" variant="ghost" href="/status" />
              <Button label="Security disclosure" variant="ghost" href="/security-disclosure" />
              <Button label="Subprocessors" variant="ghost" href="/subprocessors" />
              <Button label="Privacy" variant="ghost" href="/privacy" />
              <Button label="Terms" variant="ghost" href="/terms" />
            </HStack>
          </HStack>
        </VStack>
      </Layout>
    </AppShell>
  );
}
