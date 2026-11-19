import {type FormEvent, useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Copy, Download, KeyRound, LockKeyhole, MailCheck} from 'lucide-react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {CodeBlock} from '@astryxdesign/core/CodeBlock';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack} from '@astryxdesign/core/HStack';
import {Icon} from '@astryxdesign/core/Icon';
import {Layout} from '@astryxdesign/core/Layout';
import {Section} from '@astryxdesign/core/Section';
import {Selector} from '@astryxdesign/core/Selector';
import {Heading, Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {Link} from '@astryxdesign/core/Link';
import {DealXLogo} from './DealXLogo';
import type {Company, UserProfile} from '../types/bizsuite';
import {ApiClientError, apiRequest} from '../utils/apiClient';
import {storeProofPin} from '../utils/proofPin';
import {authenticateBrowserPasskey, type WebAuthnLoginOptions} from '../utils/webauthn';

interface ProofSigningKeySummary {
  keyId: string;
  algorithm: string;
  publicKeyPem: string;
  keyFingerprint: string;
}

interface SignupResponsePayload {
  user: UserProfile;
  company: Company;
  unreadNotifications: number;
  verificationRequired?: boolean;
  proofSigningKey?: ProofSigningKeySummary;
}

interface AuthScreenProps {
  initialMode?: 'login' | 'signup';
  initialVertical?: 'general' | 'real_estate' | 'construction';
  initialCurrency?: string;
  onBackToLanding?: () => void;
  onAuthenticated: (payload: {
    user: UserProfile;
    company: Company;
    unreadNotifications: number;
  }) => void;
}

interface AuthConfig {
  demo: boolean;
  googleOAuth: boolean;
  microsoftOAuth: boolean;
  passkeys: boolean;
  signupInviteRequired: boolean;
}

const verticalOptions = [
  {value: 'construction', label: 'Construction'},
  {value: 'real_estate', label: 'Real estate'},
  {value: 'general', label: 'General business'},
];

const currencyOptions = [
  {value: 'AUD', label: 'AUD — Australian dollar'},
  {value: 'USD', label: 'USD — US dollar'},
  {value: 'INR', label: 'INR — Indian rupee'},
  {value: 'GBP', label: 'GBP — British pound'},
  {value: 'EUR', label: 'EUR — Euro'},
  {value: 'AED', label: 'AED — UAE dirham'},
  {value: 'SGD', label: 'SGD — Singapore dollar'},
  {value: 'CAD', label: 'CAD — Canadian dollar'},
];

export function IndustrialAuthScreen({
  initialMode = 'login',
  initialVertical = 'general',
  initialCurrency = 'USD',
  onBackToLanding,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [authConfig, setAuthConfig] = useState<AuthConfig>({
    demo: false,
    googleOAuth: false,
    microsoftOAuth: false,
    passkeys: true,
    signupInviteRequired: false,
  });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState('');
  const [vertical, setVertical] = useState(initialVertical);
  const [currency, setCurrency] = useState(initialCurrency);
  const [inviteCode, setInviteCode] = useState(
    () => new URLSearchParams(window.location.search).get('invite') ?? ''
  );
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [pendingProofKeyStep, setPendingProofKeyStep] = useState<SignupResponsePayload | null>(null);
  const [confirmedKeySaved, setConfirmedKeySaved] = useState(false);
  const [keyCopyNotice, setKeyCopyNotice] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<AuthConfig>('/api/auth/config')
      .then((config) => {
        if (config && typeof config === 'object') {
          setAuthConfig((current) => ({...current, ...config}));
        }
      })
      .catch(() => {
        /* defaults are enough for the form to render */
      });
  }, []);

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const completeAuth = (data: {user: UserProfile; company: Company; unreadNotifications: number}) => {
    onAuthenticated(data);
  };

  const requestPasswordReset = async () => {
    if (!email.trim()) {
      setError('Enter your email address first.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const result = await apiRequest<{message?: string}>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({email: email.trim()}),
      });
      setNotice(result.message || 'If this email is registered, reset instructions have been sent.');
    } catch (resetError) {
      setError((resetError as Error).message);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (mode === 'signup' && (!companyName.trim() || !fullName.trim())) {
      setError('Company name and your full name are required.');
      return;
    }
    if (mode === 'signup' && authConfig.signupInviteRequired && !inviteCode.trim()) {
      setError('A design-partner invite code is required.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const data = await apiRequest<{
          user: UserProfile;
          company: Company;
          unreadNotifications: number;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({email: email.trim(), password}),
        });
        completeAuth(data);
        return;
      }

      const data = await apiRequest<SignupResponsePayload>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          companyName: companyName.trim(),
          industry: vertical === 'construction'
            ? 'Construction'
            : vertical === 'real_estate'
              ? 'Real Estate'
              : 'General Business',
          industryVertical: vertical,
          currency,
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          inviteCode: inviteCode.trim() || undefined,
        }),
      });

      if (data.proofSigningKey) {
        setConfirmedKeySaved(false);
        setKeyCopyNotice(null);
        setPendingProofKeyStep(data);
        return;
      }

      if (data.verificationRequired) {
        setPendingEmail(email.trim());
        return;
      }
      completeAuth(data);
    } catch (submitError) {
      if (
        submitError instanceof ApiClientError &&
        (submitError.data as {code?: string})?.code === 'email_unverified'
      ) {
        setPendingEmail(email.trim());
        return;
      }
      setError((submitError as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const options = await apiRequest<WebAuthnLoginOptions>('/api/auth/passkeys/login/options', {
        method: 'POST',
        body: JSON.stringify({email: email.trim() || undefined}),
      });
      const payload = await authenticateBrowserPasskey(options);
      const data = await apiRequest<{
        user: UserProfile;
        company: Company;
        unreadNotifications: number;
      }>('/api/auth/passkeys/login/verify', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      completeAuth(data);
    } catch (passkeyError) {
      setError((passkeyError as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const resendVerification = async () => {
    if (!pendingEmail) return;
    setSubmitting(true);
    setNotice(null);
    try {
      await apiRequest('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({email: pendingEmail}),
      });
      setNotice('If this address still needs verification, a new email has been sent.');
    } catch (resendError) {
      setError((resendError as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const finishProofKeyStep = (pinKey: boolean) => {
    if (!pendingProofKeyStep) return;
    const payload = pendingProofKeyStep;
    if (pinKey && payload.proofSigningKey?.keyFingerprint) {
      storeProofPin(payload.company.id, payload.proofSigningKey.keyFingerprint);
    }
    setPendingProofKeyStep(null);
    if (payload.verificationRequired) {
      setPendingEmail(payload.user.email || email.trim());
      return;
    }
    completeAuth({
      user: payload.user,
      company: payload.company,
      unreadNotifications: payload.unreadNotifications,
    });
  };

  if (pendingProofKeyStep?.proofSigningKey) {
    const signingKey = pendingProofKeyStep.proofSigningKey;
    return (
      <Layout contentWidth={640} height="auto" padding={6}>
        <Section variant="section" padding={6}>
          <VStack gap={4}>
            <HStack gap={2} align="center">
              <Icon icon={KeyRound} size="sm" />
              <Heading level={2}>Save your proof key</Heading>
              <Badge label={signingKey.algorithm} variant="neutral" />
            </HStack>
            <Text type="body">
              Every customer commitment, approval, and AI receipt for{' '}
              <strong>{pendingProofKeyStep.company.name}</strong> is sealed with this Ed25519
              signing key. Save the fingerprint outside DealX before pinning it in this browser so
              offline verification can detect key substitution.
            </Text>
            <CodeBlock
              title="Tenant Ed25519 key fingerprint (SHA-256)"
              language="text"
              hasCopyButton
              code={signingKey.keyFingerprint}
            />
            <CodeBlock
              title="Public key (PEM)"
              language="text"
              isWrapped
              hasCopyButton
              code={signingKey.publicKeyPem}
            />
            <HStack gap={2} wrap="wrap">
              <Button
                label="Copy fingerprint"
                variant="secondary"
                size="sm"
                icon={<Icon icon={Copy} size="sm" />}
                onClick={() => {
                  void navigator.clipboard?.writeText(signingKey.keyFingerprint);
                  setKeyCopyNotice('Fingerprint copied to clipboard.');
                }}
              />
              <Button
                label="Download public key"
                variant="secondary"
                size="sm"
                icon={<Icon icon={Download} size="sm" />}
                onClick={() => {
                  const blob = new Blob([signingKey.publicKeyPem], {
                    type: 'application/x-pem-file',
                  });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `ciphersuite-proof-public-key-${pendingProofKeyStep.company.id}.pem`;
                  link.click();
                  URL.revokeObjectURL(url);
                }}
              />
            </HStack>
            {keyCopyNotice && <Text type="supporting">{keyCopyNotice}</Text>}
            <CheckboxInput
              label="I have stored this fingerprint outside DealX"
              value={confirmedKeySaved}
              onChange={setConfirmedKeySaved}
            />
            <HStack gap={2} justify="end" wrap="wrap">
              <Button
                label="Skip without pinning"
                variant="ghost"
                onClick={() => finishProofKeyStep(false)}
              />
              <Button
                label="Pin key & continue"
                variant="primary"
                isDisabled={!confirmedKeySaved}
                onClick={() => finishProofKeyStep(true)}
              />
            </HStack>
          </VStack>
        </Section>
      </Layout>
    );
  }

  if (pendingEmail) {
    return (
      <Layout contentWidth={520} height="auto" padding={6}>
        <Section variant="section" padding={6}>
          <VStack gap={4}>
            <MailCheck size={24} aria-hidden="true" />
            <Heading level={2}>Check your email</Heading>
            <Text type="body">
              We sent a verification link to <strong>{pendingEmail}</strong>. Open it to finish
              activating your workspace.
            </Text>
            {notice && <Text type="supporting">{notice}</Text>}
            {error && <Text type="supporting">{error}</Text>}
            <Button
              label={submitting ? 'Sending…' : 'Resend verification email'}
              variant="primary"
              isDisabled={submitting}
              onClick={() => void resendVerification()}
            />
            <Button
              label="Back to sign in"
              variant="ghost"
              onClick={() => {
                setPendingEmail(null);
                setNotice(null);
                setError(null);
              }}
            />
          </VStack>
        </Section>
      </Layout>
    );
  }

  return (
    <Grid columns={{minWidth: 320, max: 2}} gap={0} minHeight="100vh">
      <Section variant="muted" padding={6} height="100%">
        <VStack gap={4} height="100%" justify="center">
          <VStack gap={4}>
            <Link href="/" label="DealX — A Cipher Suite Solutions Product">
              <DealXLogo variant="nav-desktop" />
            </Link>
            <HStack gap={2} wrap="wrap">
              <Badge label="Private design-partner beta" variant="blue" />
            </HStack>
            <Heading level={1}>Your CRM remembers the promise. DealX proves it.</Heading>
            <Text type="body" color="secondary">
              Every account promise, scope change, and piece of evidence becomes one tamper-evident
              record your client or auditor can verify without trusting your database or buying a
              seat.
            </Text>
            <Divider />
            <VStack gap={2}>
              {[
                'Company-scoped tenant isolation',
                'Hash-chained commitment ledger with Ed25519 checkpoints',
                'Customer-held keys (BYOK) for selected fields',
              ].map((point) => (
                <HStack key={point} gap={1.5} align="center">
                  <LockKeyhole size={15} aria-hidden="true" />
                  <Text type="supporting">{point}</Text>
                </HStack>
              ))}
            </VStack>
            {onBackToLanding && (
              <HStack>
                <Button
                  label="Back to overview"
                  variant="ghost"
                  icon={<ArrowLeft size={15} aria-hidden="true" />}
                  onClick={onBackToLanding}
                />
              </HStack>
            )}
          </VStack>
          <Text type="supporting">
            DealX — A Cipher Suite Solutions Product
          </Text>
        </VStack>
      </Section>

      <VStack justify="center" padding={6} height="100%">
        <Card padding={5} elevation="low" width="100%" maxWidth={480}>
          <VStack gap={4}>
            <HStack gap={2} align="center">
              <Button
                label="Sign in"
                variant={mode === 'login' ? 'primary' : 'ghost'}
                onClick={() => switchMode('login')}
              />
              <Button
                label="Create workspace"
                variant={mode === 'signup' ? 'primary' : 'ghost'}
                onClick={() => switchMode('signup')}
              />
            </HStack>

            <VStack gap={1}>
              <Heading level={2}>
                {mode === 'login' ? 'Welcome back' : 'Start a workspace'}
              </Heading>
              <Text type="supporting">
                {mode === 'login'
                  ? 'Sign in with your work email or passkey.'
                  : 'Enterprise design-partner onboarding. Use the invite code from your onboarding email.'}
              </Text>
            </VStack>

            <form onSubmit={(event) => void handleSubmit(event)}>
              <VStack gap={3}>
                {mode === 'signup' && (
                  <>
                    <TextInput
                      label="Company name"
                      value={companyName}
                      onChange={setCompanyName}
                      isRequired
                      autoComplete="organization"
                      placeholder="Meridian Builders"
                    />
                    <Grid columns={{minWidth: 180, max: 2}} gap={3}>
                      <Selector
                        label="Industry"
                        options={verticalOptions}
                        value={vertical}
                        onChange={(value) => setVertical(value as typeof vertical)}
                      />
                      <Selector
                        label="Currency"
                        options={currencyOptions}
                        value={currency}
                        onChange={setCurrency}
                      />
                    </Grid>
                    <TextInput
                      label="Your full name"
                      value={fullName}
                      onChange={setFullName}
                      isRequired
                      autoComplete="name"
                      placeholder="Ada Builder"
                    />
                  </>
                )}

                <TextInput
                  label="Work email"
                  type="email"
                  value={email}
                  onChange={setEmail}
                  isRequired
                  autoComplete="email"
                  placeholder="you@company.com"
                />
                <TextInput
                  label="Password"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  isRequired
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="At least 8 characters"
                />

                {mode === 'signup' && authConfig.signupInviteRequired && (
                  <TextInput
                    label="Invite code"
                    value={inviteCode}
                    onChange={setInviteCode}
                    isRequired
                    autoComplete="off"
                    placeholder="From your onboarding email"
                  />
                )}

                {error && (
                  <Card variant="red" padding={3}>
                    <Text type="body">{error}</Text>
                  </Card>
                )}
                {notice && (
                  <Card variant="green" padding={3}>
                    <Text type="body">{notice}</Text>
                  </Card>
                )}

                <Button
                  type="submit"
                  label={
                    submitting
                      ? 'Working…'
                      : mode === 'login'
                        ? 'Sign in'
                        : 'Create workspace'
                  }
                  variant="primary"
                  size="lg"
                  width="100%"
                  isDisabled={submitting}
                  icon={<ArrowRight size={16} aria-hidden="true" />}
                />

                {mode === 'login' && (
                  <HStack gap={2} justify="between" align="center" wrap="wrap">
                    {authConfig.passkeys && (
                      <Button
                        label="Use a passkey"
                        variant="secondary"
                        icon={<KeyRound size={15} aria-hidden="true" />}
                        onClick={() => void handlePasskeyLogin()}
                        isDisabled={submitting}
                      />
                    )}
                    <Button
                      label="Forgot password?"
                      variant="ghost"
                      onClick={() => void requestPasswordReset()}
                    />
                  </HStack>
                )}

                {mode === 'signup' && (
                  <Text type="supporting">
                    By creating a workspace you agree to the <a href="/terms">Terms</a> and{' '}
                    <a href="/privacy">Privacy Policy</a>.
                  </Text>
                )}
              </VStack>
            </form>

            <Divider />
            <Text type="supporting">
              Need access? Email <a href="mailto:contact@ciphersuite.software">contact@ciphersuite.software</a>.
            </Text>
          </VStack>
        </Card>
      </VStack>
    </Grid>
  );
}
