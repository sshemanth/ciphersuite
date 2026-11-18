import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  FileCheck2,
  HardHat,
  LockKeyhole,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
} from 'lucide-react';
import {AppShell} from '@astryxdesign/core/AppShell';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {Layout} from '@astryxdesign/core/Layout';
import {Section} from '@astryxdesign/core/Section';
import {Heading, Text} from '@astryxdesign/core/Text';
import {TopNav, TopNavHeading, TopNavItem} from '@astryxdesign/core/TopNav';
import {VStack} from '@astryxdesign/core/VStack';
import {CipherLogo} from './CipherLogo';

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

const platformPoints = [
  {
    icon: ReceiptText,
    title: 'Automated quote-to-cash',
    body: 'When a CRM deal reaches Closed-Won, CipherSuite generates a sequential, tax-compliant invoice locked to current regional exchange rates.',
  },
  {
    icon: ShieldCheck,
    title: 'Encrypted sensitive records',
    body: 'Client identifiers, bank details, and contract terms are encrypted with AES-256-GCM at rest; raw secrets are never stored in plaintext.',
  },
  {
    icon: Workflow,
    title: 'Modular department gating',
    body: 'Choose any subset of departments for your workspace. Hide unneeded screens, or expose locked modules with one-click admin enablement.',
  },
];

const approvalRows = [
  { item: 'Acme Industries · Renewal', owner: 'Enterprise sales', state: 'Legal review' },
  { item: 'Northwind · Proposal', owner: 'Account team', state: 'Submitted' },
  { item: 'Globex · Onboarding', owner: 'Customer success', state: 'Ready' },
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
  const requestAccess = () => {
    if (onOpenContact) onOpenContact();
    else onEnterSignup();
  };

  return (
    <AppShell
      height="auto"
      variant="surface"
      contentPadding={0}
      topNav={
        <TopNav
          label="CipherSuite"
          heading={
            <TopNavHeading
              heading="CipherSuite"
              logo={<CipherLogo className="h-7 w-7" />}
            />
          }
          startContent={
            <>
              <TopNavItem label="Platform" href="#platform" />
              <TopNavItem label="CRM" href="#platform" />
              <TopNavItem label="Verticals" href="#verticals" />
              <TopNavItem label="Security" href="#security" />
            </>
          }
          endContent={
            <HStack gap={2} align="center">
              {isAuthenticated ? (
                <Button
                  label={companyName ? `Open ${companyName}` : 'Open workspace'}
                  variant="primary"
                  onClick={onOpenWorkspace}
                />
              ) : (
                <>
                  <Button label="Sign in" variant="ghost" onClick={onEnterLogin} />
                  <Button label="Request access" variant="primary" onClick={requestAccess} />
                </>
              )}
            </HStack>
          }
        />
      }
    >
      <Layout contentWidth={1280} height="auto" padding={4}>
        <VStack gap={6} paddingBlockEnd={4}>
          <Grid columns={{ minWidth: 380, max: 2 }} gap={6} align="center">
            <VStack gap={3}>
              <HStack gap={2} align="center" wrap="wrap">
                <Badge label="CipherSuite 4.0 · The Unified CRM Operating Core" variant="blue" />
                <Badge label="Private design-partner beta" variant="warning" />
              </HStack>
              <Heading level={1}>
                One unified platform to run your entire business.
              </Heading>
              <Text type="body">
                Replace disconnected SaaS subscriptions with one secure, high-integrity CRM
                and operations platform. Connect sales pipeline, financial ledgers, automated
                quote-to-cash, and client portals on a single verified architecture.
              </Text>
              <HStack gap={3} wrap="wrap">
                <Button
                  label="Request design-partner access"
                  variant="primary"
                  size="lg"
                  icon={<ArrowRight size={16} aria-hidden="true" />}
                  onClick={requestAccess}
                />
                <Button
                  label={demoLoading ? 'Preparing demo…' : 'Explore the demo'}
                  variant="secondary"
                  size="lg"
                  isDisabled={demoLoading}
                  onClick={onLaunchDemo}
                />
              </HStack>
              <HStack gap={5} wrap="wrap">
                {[
                  'Row-level company isolation',
                  'Cryptographic audit ledger',
                  'AES-256-GCM protected credentials',
                ].map((point) => (
                  <HStack key={point} gap={1.5} align="center">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <Text type="supporting">{point}</Text>
                  </HStack>
                ))}
              </HStack>
            </VStack>

            <Card padding={5} elevation="low">
              <VStack gap={4}>
                <HStack justify="between" align="center">
                  <VStack gap={0.5}>
                    <Text type="label">Revenue cockpit</Text>
                    <Text type="supporting">Global Accounts · Q4</Text>
                  </VStack>
                  <Badge label="Live" variant="success" />
                </HStack>
                <Grid columns={{ minWidth: 120, max: 3 }} gap={3}>
                  {[
                    { label: 'Pipeline', value: '$4.82M' },
                    { label: 'Active accounts', value: '128' },
                    { label: 'Open approvals', value: '3' },
                  ].map((metric) => (
                    <VStack key={metric.label} gap={0.5}>
                      <Text type="supporting">{metric.label}</Text>
                      <Heading level={3}>{metric.value}</Heading>
                    </VStack>
                  ))}
                </Grid>
                <Divider />
                <VStack gap={2}>
                  {approvalRows.map((row) => (
                    <HStack key={row.item} justify="between" align="center" gap={3}>
                      <VStack gap={0.5}>
                        <Text type="label">{row.item}</Text>
                        <Text type="supporting">{row.owner}</Text>
                      </VStack>
                      <Badge
                        label={row.state}
                        variant={row.state === 'Legal review' ? 'warning' : 'neutral'}
                      />
                    </HStack>
                  ))}
                </VStack>
                <HStack gap={2} align="center">
                  <LockKeyhole size={14} aria-hidden="true" />
                  <Text type="supporting">
                    Every action is attributed, timestamped, and scoped to this company.
                  </Text>
                </HStack>
              </VStack>
            </Card>
          </Grid>

          <Divider />

          <VStack gap={5} id="platform">
            <VStack gap={2}>
              <Text type="label">Core architectural pillars</Text>
              <Heading level={2}>Engineered for operational certainty.</Heading>
              <Text type="body">
                Every department operates in real time on one verified relational foundation,
                with no sync plugins and no duplicate customer records.
              </Text>
            </VStack>
            <Grid columns={{ minWidth: 260, max: 3 }} gap={4}>
              {platformPoints.map((point) => {
                const Icon = point.icon;
                return (
                  <Card key={point.title} padding={5}>
                    <VStack gap={2}>
                      <Icon size={20} aria-hidden="true" />
                      <Heading level={3}>{point.title}</Heading>
                      <Text type="body">{point.body}</Text>
                    </VStack>
                  </Card>
                );
              })}
            </Grid>
          </VStack>

          <VStack gap={5} id="verticals">
            <VStack gap={1}>
              <Text type="label">Optional vertical packs</Text>
              <Heading level={2}>Configured for your industry from day one.</Heading>
              <Text type="body">
                The CRM core works for every business. Add construction or real-estate
                records, approvals, and terminology without leaving the same platform.
              </Text>
            </VStack>
            <Grid columns={{ minWidth: 380, max: 2 }} gap={4}>
              <Section id="construction" variant="muted" padding={6}>
                <VStack gap={3}>
                  <HStack gap={2} align="center">
                    <HardHat size={20} aria-hidden="true" />
                    <Heading level={3}>Construction pack</Heading>
                  </HStack>
                  <Text type="body">
                    Ingest contract BOQs, log mobile daily progress reports, and compute
                    contractor running-account bills with automatic retention holdback.
                  </Text>
                  <VStack gap={1.5}>
                    {[
                      'RA bill cycles with role-based sign-off',
                      'Vendor and subcontractor billing history',
                      'Site diary, RFI, and snag trails',
                    ].map((item) => (
                      <HStack key={item} gap={1.5} align="center">
                        <BadgeCheck size={15} aria-hidden="true" />
                        <Text type="supporting">{item}</Text>
                      </HStack>
                    ))}
                  </VStack>
                  <Button
                    label="Request construction access"
                    variant="secondary"
                    onClick={requestAccess}
                  />
                </VStack>
              </Section>

              <Section id="real-estate" variant="muted" padding={6}>
                <VStack gap={3}>
                  <HStack gap={2} align="center">
                    <Building2 size={20} aria-hidden="true" />
                    <Heading level={3}>Real-estate pack</Heading>
                  </HStack>
                  <Text type="body">
                    Manage towers, floor-by-floor unit inventory, buyer payment milestones,
                    broker commissions, and demand sheets without duplicate leads.
                  </Text>
                  <VStack gap={1.5}>
                    {[
                      'Unit inventory and booking records',
                      'Milestone payment schedules and demand letters',
                      'Broker and buyer portals with expiring links',
                    ].map((item) => (
                      <HStack key={item} gap={1.5} align="center">
                        <BadgeCheck size={15} aria-hidden="true" />
                        <Text type="supporting">{item}</Text>
                      </HStack>
                    ))}
                  </VStack>
                  <Button
                    label="Request real-estate access"
                    variant="secondary"
                    onClick={requestAccess}
                  />
                </VStack>
              </Section>
            </Grid>
          </VStack>

          <Section id="security" variant="section" padding={6} dividers={['top', 'bottom']}>
            <VStack gap={5}>
              <VStack gap={2}>
                <Text type="label">Security by design</Text>
                <Heading level={2}>Zero-trust architecture.</Heading>
              </VStack>
              <Grid columns={{ minWidth: 240, max: 4 }} gap={4}>
                {[
                  {
                    icon: Users,
                    title: 'Row-level company isolation',
                    body: 'Every query is scoped with WHERE company_id = ?. Multi-tenant records cannot cross organizational boundaries.',
                  },
                  {
                    icon: FileCheck2,
                    title: 'Cryptographic audit ledger',
                    body: 'Financial mutations generate a hash-chained receipt with rollback protection and a named actor.',
                  },
                  {
                    icon: Sparkles,
                    title: 'Encrypted records',
                    body: 'Sensitive identifiers and credentials use AES-256-GCM; plaintext secrets are never stored.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Operated controls',
                    body: 'SSO and passkeys, least-privilege hosts, encrypted backups, and tested restores.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <VStack key={item.title} gap={1.5}>
                      <Icon size={18} aria-hidden="true" />
                      <Text type="label">{item.title}</Text>
                      <Text type="supporting">{item.body}</Text>
                    </VStack>
                  );
                })}
              </Grid>
              <HStack gap={3} wrap="wrap">
                <Button label="Read the security page" variant="secondary" href="/security" />
                <Button label="See subprocessors" variant="ghost" href="/subprocessors" />
              </HStack>
            </VStack>
          </Section>

          <Card padding={6}>
            <VStack gap={3} align="center">
              <Badge label="Limited design-partner seats" variant="warning" />
              <Heading level={2}>Ready to upgrade your business operating system?</Heading>
              <Text type="body">
                Choose your industry to create a pre-configured workspace, or explore sample
                data in the live demo. Design-partner onboarding is limited.
              </Text>
              <HStack gap={3} wrap="wrap" justify="center">
                <Button
                  label="Request access"
                  variant="primary"
                  size="lg"
                  onClick={requestAccess}
                />
                <Button label="Sign in" variant="secondary" size="lg" onClick={onEnterLogin} />
              </HStack>
            </VStack>
          </Card>

          <Divider />
          <HStack justify="between" align="center" wrap="wrap" gap={4}>
            <VStack gap={1}>
              <Text type="label">CipherSuite by Cipher Suite Solutions</Text>
              <Text type="supporting">
                Run every customer relationship on one verified core.
              </Text>
            </VStack>
            <HStack gap={4} wrap="wrap">
              <Button label="Terms" variant="ghost" href="/terms" />
              <Button label="Privacy" variant="ghost" href="/privacy" />
              <Button label="DPA" variant="ghost" href="/dpa" />
              <Button label="Subprocessors" variant="ghost" href="/subprocessors" />
              <Button label="Security" variant="ghost" href="/security" />
            </HStack>
          </HStack>
        </VStack>
      </Layout>
    </AppShell>
  );
}
