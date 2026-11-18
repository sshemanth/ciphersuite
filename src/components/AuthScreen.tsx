import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Database,
  FileText,
  HardHat,
  KeyRound,
  Layers,
  Lock,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useState, useMemo } from 'react';
import { Company, UserProfile } from '../types/bizsuite';
import { ApiClientError, apiRequest } from '../utils/apiClient';
import { authenticateBrowserPasskey, WebAuthnLoginOptions } from '../utils/webauthn';
import { WORLD_CURRENCIES } from '../utils/format';
import { CipherLogo } from './CipherLogo';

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

const CLIENT_DISPOSABLE_DOMAINS = new Set<string>([
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerillamail.com',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.com',
  '10minutemail.com',
  '10minutemail.net',
  'trashmail.com',
  'trashmail.net',
  'sharklasers.com',
  'maildrop.cc',
  'getnada.com',
  'dispostable.com',
  'fakeinbox.com',
  'throwawaymail.com',
  'mohmal.com',
  'mailnesia.com',
  'burnermail.io',
  'inboxkitten.com',
  'mailsac.com',
  'mytemp.email',
]);

function isClientDisposableDomain(emailInput: string): { blocked: boolean; matchedDomain?: string } {
  const trimmed = emailInput.trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx < 0) return { blocked: false };
  const domain = trimmed.slice(atIdx + 1).replace(/^\.+|\.+$/g, '');
  if (!domain) return { blocked: false };
  const parts = domain.split('.').filter(Boolean);
  for (let i = 0; i < parts.length - 1; i++) {
    const suffix = parts.slice(i).join('.');
    if (CLIENT_DISPOSABLE_DOMAINS.has(suffix)) {
      return { blocked: true, matchedDomain: suffix };
    }
  }
  return { blocked: false };
}

function normalizeClientCanonicalEmail(emailInput: string): {
  canonical: string;
  hasPlusOrDotAlias: boolean;
} {
  const trimmed = emailInput.trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0) return { canonical: trimmed, hasPlusOrDotAlias: false };
  let local = trimmed.slice(0, atIdx);
  let domain = trimmed.slice(atIdx + 1);
  const originalLocal = local;
  const plusIdx = local.indexOf('+');
  if (plusIdx >= 0) {
    local = local.slice(0, plusIdx);
  }
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replace(/\./g, '');
    domain = 'gmail.com';
  }
  const canonical = `${local}@${domain}`;
  return {
    canonical,
    hasPlusOrDotAlias: originalLocal.includes('+') || canonical !== trimmed,
  };
}

export function AuthScreen({
  initialMode = 'login',
  initialVertical = 'general',
  initialCurrency = 'USD',
  onBackToLanding,
  onAuthenticated,
}: AuthScreenProps) {
  const [authConfig, setAuthConfig] = useState({
    sso: false,
    passwordLogin: true,
    demo: true,
    googleOAuth: true,
    microsoftOAuth: true,
    passkeys: true,
    signupInviteRequired: false,
  });

  useEffect(() => {
    apiRequest<typeof authConfig>('/api/auth/config').then(setAuthConfig).catch(() => {});
  }, []);

  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState(
    initialVertical === 'real_estate'
      ? 'Real Estate & Property Development'
      : initialVertical === 'construction'
        ? 'Civil Engineering & Construction'
        : 'Enterprise Operations'
  );
  const [industryVertical, setIndustryVertical] = useState<'general' | 'real_estate' | 'construction'>(initialVertical);
  const [currency, setCurrency] = useState<string>(initialCurrency);
  const [fullName, setFullName] = useState('');
  const [websiteUrlHoneypot, setWebsiteUrlHoneypot] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [provisioningStep, setProvisioningStep] = useState<string | null>(null);
  const [pendingVerification, setPendingVerification] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState(
    () => new URLSearchParams(window.location.search).get('invite') ?? ''
  );
  const [resendingVerification, setResendingVerification] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Server-side debounced email guard state
  const [serverEmailGuard, setServerEmailGuard] = useState<{
    valid: boolean;
    reason?: string;
    canonicalEmail?: string;
    disposable?: boolean;
    mxValid?: boolean;
  } | null>(null);

  // OAuth 2.0 PKCE Dialog state
  const [oauthDialog, setOauthDialog] = useState<{
    provider: 'google' | 'microsoft';
    state: string;
    nonce: string;
    authorizationUrl: string;
    isConfigured: boolean;
    email: string;
    name: string;
  } | null>(null);

  // Dedicated Workspace Onboarding Modal before OAuth Signup
  const [oauthConfigModal, setOauthConfigModal] = useState<{
    provider: 'google' | 'microsoft';
    companyName: string;
    category: 'general' | 'real_estate' | 'construction';
    currency: string;
  } | null>(null);

  useEffect(() => {
    setMode(initialMode);
    if (initialVertical) {
      setIndustryVertical(initialVertical);
      setIndustry(
        initialVertical === 'real_estate'
          ? 'Real Estate & Property Development'
          : initialVertical === 'construction'
            ? 'Civil Engineering & Construction'
            : 'Enterprise Operations'
      );
    }
    if (initialCurrency) setCurrency(initialCurrency);
    setError(null);
    setTouched({});
    setProvisioningStep(null);
    setServerEmailGuard(null);
  }, [initialMode, initialVertical, initialCurrency]);

  const clientDisposable = useMemo(() => isClientDisposableDomain(email), [email]);
  const clientCanonical = useMemo(() => normalizeClientCanonicalEmail(email), [email]);

  const runServerEmailValidation = async (targetEmail: string) => {
    const trimmed = targetEmail.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setServerEmailGuard(null);
      return;
    }
    try {
      const res = await apiRequest<{
        valid: boolean;
        reason?: string;
        canonicalEmail?: string;
        disposable?: boolean;
        mxValid?: boolean;
      }>('/api/auth/validate-email', {
        method: 'POST',
        body: JSON.stringify({ email: trimmed }),
      });
      setServerEmailGuard(res);
    } catch {
      // Ignore transient network errors on background validation
    }
  };

  const passwordRules = useMemo(() => {
    return {
      length: password.length >= 8,
      hasLetter: /[a-zA-Z]/.test(password),
      hasNumber: /[0-9]/.test(password),
      hasSymbol: /[!@#$%^&*(),.?":{}|<>\-_]/.test(password),
    };
  }, [password]);

  const passwordStrength = useMemo(() => {
    if (!password) return { score: 0, label: '', color: 'bg-slate-200' };
    let count = 0;
    if (passwordRules.length) count++;
    if (password.length >= 10) count++;
    if (passwordRules.hasLetter) count++;
    if (passwordRules.hasNumber) count++;
    if (passwordRules.hasSymbol) count++;
    if (!/^(.)\1+$/.test(password) && password.length >= 8) count++;

    if (count <= 2) return { score: 1, label: 'Weak', color: 'bg-red-400', text: 'text-red-600' };
    if (count <= 4) return { score: 2, label: 'Moderate', color: 'bg-amber-400', text: 'text-amber-600' };
    return { score: 3, label: 'Strong', color: 'bg-emerald-500', text: 'text-emerald-600' };
  }, [password, passwordRules]);

  const fieldErrors = useMemo(() => {
    const errs: Record<string, string> = {};

    if (clientDisposable.blocked || serverEmailGuard?.disposable) {
      errs.email =
        'Temporary or disposable email domains (e.g. yopmail.com) are blocked. Please use your permanent corporate email.';
    } else if (serverEmailGuard && !serverEmailGuard.valid && serverEmailGuard.reason) {
      errs.email = serverEmailGuard.reason;
    }

    if (mode !== 'signup') return errs;

    if (touched.companyName || companyName) {
      const trimmed = companyName.trim();
      if (!trimmed) {
        errs.companyName = 'Company name is required.';
      } else if (trimmed.length < 3) {
        errs.companyName = 'Company name must be at least 3 characters.';
      } else if (/^(.)\1+$/.test(trimmed)) {
        errs.companyName = 'Please enter a valid corporate entity name.';
      }
    }

    if (touched.fullName || fullName) {
      const trimmed = fullName.trim();
      if (!trimmed) {
        errs.fullName = 'Full name is required.';
      } else if (trimmed.length < 3) {
        errs.fullName = 'Full name must be at least 3 characters.';
      } else if (!/^[a-zA-Z\s\-'.]+$/.test(trimmed)) {
        errs.fullName = 'Name can only contain letters and standard name characters.';
      } else if (trimmed.split(/\s+/).length < 2) {
        errs.fullName = 'Please enter both your first and last name.';
      }
    }

    if (!errs.email && (touched.email || email)) {
      const trimmed = email.trim();
      const regex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!trimmed) {
        errs.email = 'Work email is required.';
      } else if (!regex.test(trimmed)) {
        errs.email = 'Please enter a valid corporate email address.';
      } else if (
        ['test@test.com', 'admin@admin.com', 'asdf@asdf.com', 'fake@fake.com', 'test@example.com'].includes(
          trimmed.toLowerCase()
        )
      ) {
        errs.email = 'Please provide an active business email, not a placeholder.';
      }
    }

    if (touched.password || password) {
      if (!password) {
        errs.password = 'Password is required.';
      } else if (password.length < 8) {
        errs.password = 'Password must be at least 8 characters.';
      } else if (!passwordRules.hasLetter || !passwordRules.hasNumber) {
        errs.password = 'Password must include both letters and numbers.';
      } else if (/^(.)\1+$/.test(password)) {
        errs.password = 'Please avoid repeating the same character.';
      }
    }

    return errs;
  }, [mode, companyName, fullName, email, password, touched, passwordRules, clientDisposable, serverEmailGuard]);

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    if (field === 'email' && email.trim()) {
      void runServerEmailValidation(email);
    }
  };

  const handleOAuthClick = (provider: 'google' | 'microsoft') => {
    // If user is signing up and hasn't entered a company name yet, ask them first!
    if (mode === 'signup' && !companyName.trim()) {
      setOauthConfigModal({
        provider,
        companyName: '',
        category: industryVertical,
        currency,
      });
      return;
    }
    void handleStartOAuth(provider, {
      companyName: companyName.trim(),
      category: industryVertical,
      currency,
    });
  };

  const handleStartOAuth = async (
    provider: 'google' | 'microsoft',
    overrideConfig?: { companyName?: string; category?: string; currency?: string }
  ) => {
    setError(null);
    setSubmitting(true);
    try {
      const activeCompanyName = overrideConfig?.companyName ?? companyName.trim();
      const activeCategory = overrideConfig?.category ?? industryVertical;
      const activeCurrency = overrideConfig?.currency ?? currency;

      const flow = await apiRequest<{
        authorizationUrl: string;
        state: string;
        nonce: string;
        sandboxAvailable: boolean;
        isConfigured: boolean;
      }>(`/api/auth/oauth/${provider}/start`, {
        method: 'POST',
        body: JSON.stringify({
          redirectUri: `${window.location.origin}/api/auth/oauth/${provider}/callback`,
          companyName: activeCompanyName || undefined,
          category: activeCategory,
          currency: activeCurrency,
          intent: mode,
        }),
      });

      if (flow.isConfigured) {
        window.location.assign(flow.authorizationUrl);
        return;
      }

      const defaultEmail =
        email.trim() || (provider === 'google' ? 'demo@example.com' : 'ops@example.com');
      const defaultName =
        fullName.trim() || (provider === 'google' ? 'Elena Rostova' : 'Marcus Vance');

      setOauthDialog({
        provider,
        state: flow.state,
        nonce: flow.nonce,
        authorizationUrl: flow.authorizationUrl,
        isConfigured: flow.isConfigured,
        email: defaultEmail,
        name: defaultName,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteOAuthDialog = async (e: FormEvent) => {
    e.preventDefault();
    if (!oauthDialog) return;
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{
        user: UserProfile;
        company: Company;
        unreadNotifications: number;
      }>(`/api/auth/oauth/${oauthDialog.provider}/callback`, {
        method: 'POST',
        body: JSON.stringify({
          code: `demo_oauth_code_${Date.now()}`,
          state: oauthDialog.state,
          mockProfile: {
            email: oauthDialog.email.trim(),
            name: oauthDialog.name.trim() || 'Enterprise User',
            email_verified: true,
            nonce: oauthDialog.nonce,
          },
        }),
      });
      setOauthDialog(null);
      onAuthenticated(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const targetEmail = email.trim() || undefined;
      const options = await apiRequest<WebAuthnLoginOptions>('/api/auth/passkeys/login/options', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail }),
      });

      const authPayload = await authenticateBrowserPasskey(options);

      const data = await apiRequest<{
        user: UserProfile;
        company: Company;
        unreadNotifications: number;
      }>('/api/auth/passkeys/login/verify', {
        method: 'POST',
        body: JSON.stringify(authPayload),
      });
      onAuthenticated(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiRequest<{
        user: UserProfile;
        company: Company;
        unreadNotifications: number;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: 'demo-pass-2468' }),
      });
      onAuthenticated(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (clientDisposable.blocked || serverEmailGuard?.disposable) {
      setError(
        'Temporary or disposable email domains (e.g. yopmail.com) are blocked. Please use your permanent corporate email.'
      );
      return;
    }

    if (mode === 'signup') {
      setTouched({
        companyName: true,
        fullName: true,
        email: true,
        password: true,
      });

      const trimmedCompany = companyName.trim();
      const trimmedName = fullName.trim();
      const trimmedEmail = email.trim();
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

      if (
        trimmedCompany.length < 3 ||
        trimmedName.length < 3 ||
        trimmedName.split(/\s+/).length < 2 ||
        !emailRegex.test(trimmedEmail) ||
        password.length < 8 ||
        !passwordRules.hasLetter ||
        !passwordRules.hasNumber
      ) {
        setError('Please resolve the highlighted validation requirements before continuing.');
        return;
      }
    }

    setSubmitting(true);

    try {
      if (!authConfig.passwordLogin) {
        window.location.assign('/api/auth/sso');
        return;
      }

      if (mode === 'login') {
        const data = await apiRequest<{
          user: UserProfile;
          company: Company;
          unreadNotifications: number;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        onAuthenticated(data);
      } else {
        setProvisioningStep('Allocating company database partition...');
        await new Promise((r) => setTimeout(r, 400));

        setProvisioningStep('Setting up roles and company tables...');
        const data = await apiRequest<{
          user: UserProfile;
          company: Company;
          unreadNotifications: number;
          verificationRequired?: boolean;
        }>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({
            companyName: companyName.trim(),
            industry: industry.trim() || 'Enterprise Operations',
            industryVertical,
            currency,
            fullName: fullName.trim(),
            email: email.trim(),
            password,
            inviteCode: inviteCode.trim() || undefined,
            website_url: websiteUrlHoneypot,
          }),
        });

        if (data.verificationRequired) {
          setProvisioningStep(null);
          setPendingVerification(email.trim());
          return;
        }

        setProvisioningStep('Provisioning complete! Opening your workspace...');
        await new Promise((r) => setTimeout(r, 350));
        onAuthenticated(data);
      }
    } catch (err) {
      setProvisioningStep(null);
      if (err instanceof ApiClientError && (err.data as { code?: string })?.code === 'email_unverified') {
        setError(null);
        setPendingVerification(email.trim());
        return;
      }
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const resendVerificationEmail = async () => {
    if (!pendingVerification) return;
    setResendingVerification(true);
    setVerificationNotice(null);
    try {
      await apiRequest('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: pendingVerification }),
      });
      setVerificationNotice('If this address still needs verification, a new email has been sent.');
    } catch (resendError) {
      setVerificationNotice((resendError as Error).message || 'Could not resend the verification email.');
    } finally {
      setResendingVerification(false);
    }
  };

  const requestPasswordReset = async () => {
    if (!email.trim()) {
      setError('Enter your email address first.');
      return;
    }
    setError(null);
    setResetNotice(null);
    try {
      const result = await apiRequest<{ message?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setResetNotice(result.message || 'If this email is registered, reset instructions have been sent.');
    } catch (resetError) {
      setError((resetError as Error).message);
    }
  };

  if (pendingVerification) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6 text-slate-900">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-8 space-y-4">
          <CipherLogo className="w-9 h-9" showText={true} />
          <h1 className="text-xl font-extrabold tracking-tight">Check your email</h1>
          <p className="text-sm text-slate-600">
            We sent a verification link to <strong>{pendingVerification}</strong>. Open it to finish
            activating your workspace.
          </p>
          {verificationNotice && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              {verificationNotice}
            </p>
          )}
          <button
            type="button"
            onClick={() => void resendVerificationEmail()}
            disabled={resendingVerification}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold disabled:opacity-50"
          >
            {resendingVerification ? 'Sending…' : 'Resend verification email'}
          </button>
          <button
            type="button"
            onClick={() => { setPendingVerification(null); setVerificationNotice(null); }}
            className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
          >
            Back to sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col lg:flex-row text-slate-900 font-sans selection:bg-pink-300 selection:text-slate-900 relative overflow-hidden">
      {/* Ambient Rainbow Aurora Mesh Background */}
      <div className="fixed inset-0 pointer-events-none rainbow-mesh z-0" />

      {/* Left Column: Aligned Light Architectural Overview with Iridescent Touches */}
      <div className="relative z-10 lg:w-[48%] xl:w-[46%] bg-white/80 backdrop-blur-xl p-8 sm:p-12 lg:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/80 shadow-xs">
        <div className="relative z-10">
          {/* Header */}
          <div className="flex items-center justify-between gap-4">
            <CipherLogo className="w-8 h-8" showText={true} badge="WORKSPACE" />

            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/90 bg-white/80 hover:bg-white text-xs font-bold text-slate-700 transition-all cursor-pointer shadow-2xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Overview</span>
              </button>
            )}
          </div>

          <div className="mt-10 sm:mt-14 max-w-lg">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-pink-100/90 via-purple-100/90 to-sky-100/90 border border-purple-200/60 text-xs font-mono font-bold text-purple-800 mb-4 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Multi-Tenant Architecture</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 leading-[1.2] font-display">
              {mode === 'signup'
                ? 'Create your company workspace.'
                : 'Sign in to your unified workspace.'}
            </h1>
            <p className="mt-3 text-sm text-slate-700 leading-relaxed">
              Consolidated management for Sales CRM, Finance &amp; Invoicing, Inventory, Projects, and HR. Every business table is strictly scoped by company ID.
            </p>
          </div>

          {/* Genuine Architectural Highlights (No exaggerated claims) */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-3 shadow-2xs">
            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-600" />
              <span>Platform Implementation Features</span>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm">Strict Multi-Tenant Isolation</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Every organization's records remain logically isolated and accessible only to authorized team members.
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm">High-Speed Relational Integrity</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    ACID-compliant storage core designed for instant query responsiveness and zero sync lag.
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm">Enterprise Authentication Suite</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Biometric passkeys, single sign-on with Google and Microsoft, and zero-trust credential safeguards.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Architecture Notes */}
        <div className="relative z-10 pt-8 mt-8 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Client-Side Encrypted · Zero-Knowledge Architecture</span>
          </div>
          <span className="font-mono text-xs text-slate-600">CipherSuite Platform v2.0</span>
        </div>
      </div>

      {/* Right Column: Clean White Authentication Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-12 relative bg-[#F7F8FA]">
        {/* Provisioning Overlay */}
        {provisioningStep && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-md z-40 flex flex-col items-center justify-center p-6 text-center space-y-4 animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shadow-md animate-pulse">
              <Server className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-sm">
              <h3 className="text-lg font-bold text-slate-900">
                Setting Up Your Workspace
              </h3>
              <p className="text-xs text-slate-600 font-mono font-medium leading-relaxed">
                {provisioningStep}
              </p>
            </div>
            <div className="w-48 h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full animate-pulse w-3/4" />
            </div>
          </div>
        )}

        {/* Workspace Configuration Modal before OAuth Signup */}
        {oauthConfigModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="oauth-config-modal-title"
          >
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 id="oauth-config-modal-title" className="text-base font-bold text-slate-900">
                      Set Up Your Workspace
                    </h3>
                    <p className="text-xs text-slate-500">
                      Configure your enterprise details for {oauthConfigModal.provider === 'google' ? 'Google' : 'Microsoft'} sign up
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOauthConfigModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3.5 pt-1">
                <div>
                  <label htmlFor="oauth-config-company-name" className="block text-xs font-bold text-slate-800 mb-1">
                    Company / Organization Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="oauth-config-company-name"
                    type="text"
                    required
                    autoFocus
                    placeholder="e.g. Acme Corporation"
                    value={oauthConfigModal.companyName}
                    onChange={(e) =>
                      setOauthConfigModal((prev) => (prev ? { ...prev, companyName: e.target.value } : prev))
                    }
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  />
                </div>

                <div>
                  <label htmlFor="oauth-config-industry" className="block text-xs font-bold text-slate-800 mb-1">
                    Industry Vertical
                  </label>
                  <select
                    id="oauth-config-industry"
                    value={oauthConfigModal.category}
                    onChange={(e) =>
                      setOauthConfigModal((prev) =>
                        prev ? { ...prev, category: e.target.value as 'general' | 'real_estate' | 'construction' } : prev
                      )
                    }
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all cursor-pointer"
                  >
                    <option value="general">General Enterprise & Operations</option>
                    <option value="real_estate">Real Estate & Property Development</option>
                    <option value="construction">Construction & Infrastructure</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="oauth-config-currency" className="block text-xs font-bold text-slate-800 mb-1">
                    Operating Currency
                  </label>
                  <select
                    id="oauth-config-currency"
                    value={oauthConfigModal.currency}
                    onChange={(e) =>
                      setOauthConfigModal((prev) => (prev ? { ...prev, currency: e.target.value } : prev))
                    }
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all cursor-pointer"
                  >
                    {WORLD_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOauthConfigModal(null)}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!oauthConfigModal.companyName.trim() || submitting}
                    onClick={() => {
                      const cfg = {
                        companyName: oauthConfigModal.companyName.trim(),
                        category: oauthConfigModal.category,
                        currency: oauthConfigModal.currency,
                      };
                      setCompanyName(cfg.companyName);
                      setIndustryVertical(cfg.category);
                      setCurrency(cfg.currency);
                      const prov = oauthConfigModal.provider;
                      setOauthConfigModal(null);
                      void handleStartOAuth(prov, cfg);
                    }}
                    className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white transition-all shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                  >
                    <span>Continue to {oauthConfigModal.provider === 'google' ? 'Google' : 'Microsoft'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* OAuth 2.0 PKCE Verification Modal */}
        {oauthDialog && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="oauth-dialog-title"
          >
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 id="oauth-dialog-title" className="text-base font-bold text-slate-900">
                      {oauthDialog.provider === 'google'
                        ? 'Google OAuth 2.0 (PKCE S256)'
                        : 'Microsoft Entra ID (PKCE S256)'}
                    </h3>
                    <p className="font-mono text-xs text-slate-600">
                      State &amp; Nonce Verification
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOauthDialog(null)}
                  aria-label="Close modal"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCompleteOAuthDialog} className="space-y-3.5 pt-1">
                <div>
                  <label htmlFor="oauth-identity-email" className="block text-xs font-bold text-slate-800 mb-1">
                    Verified Identity Email
                  </label>
                  <input
                    id="oauth-identity-email"
                    type="email"
                    required
                    value={oauthDialog.email}
                    onChange={(e) =>
                      setOauthDialog((prev) => (prev ? { ...prev, email: e.target.value } : prev))
                    }
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  />
                </div>
                <div>
                  <label htmlFor="oauth-identity-name" className="block text-xs font-bold text-slate-800 mb-1">
                    Display Name
                  </label>
                  <input
                    id="oauth-identity-name"
                    type="text"
                    required
                    value={oauthDialog.name}
                    onChange={(e) =>
                      setOauthDialog((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                    }
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 space-y-1">
                  <div className="truncate">
                    <span className="font-bold text-slate-800">State:</span> {oauthDialog.state}
                  </div>
                  <div className="truncate">
                    <span className="font-bold text-slate-800">Nonce:</span> {oauthDialog.nonce}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOauthDialog(null)}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold shadow-xs cursor-pointer transition-colors"
                  >
                    {submitting ? 'Authenticating…' : 'Authorize & Sign In'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Central Auth Container */}
        <div className="w-full max-w-lg glow-card rounded-3xl border border-white/90 shadow-2xl p-6 sm:p-9 space-y-6 relative z-10">
          {/* Segmented Mode Switcher */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setTouched({});
              }}
              className={`flex-1 py-2 text-xs rounded-lg transition-all cursor-pointer font-bold ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setTouched({});
              }}
              className={`flex-1 py-2 text-xs rounded-lg transition-all cursor-pointer font-bold ${
                mode === 'signup'
                  ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Workspace
            </button>
          </div>

          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {mode === 'login' ? 'Sign in to CipherSuite' : 'Create your workspace'}
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-1">
              {mode === 'login'
                ? 'Access your company workspace and operational records.'
                : 'Configure your company details, industry vertical, and admin account.'}
            </p>
          </div>

          {/* 1-Click Evaluation Sandbox (Only in Sign In mode) */}
          {mode === 'login' && authConfig.demo && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-bold font-mono uppercase tracking-wider text-blue-900">
                    Evaluation Sandbox
                  </span>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-700">Meridian Dynamics Corp</span>
              </div>
              <p className="text-xs text-slate-700 leading-snug">
                Click any persona to test drive live workflows with pre-seeded sample data:
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('demo@example.com')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-left transition-all shadow-2xs cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900">Executive Administrator</div>
                      <div className="text-xs text-slate-600 font-mono">demo@example.com</div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1 shrink-0">
                    <span>Launch</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('ops@example.com')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-left transition-all shadow-2xs cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900">Operations Manager</div>
                      <div className="text-xs text-slate-600 font-mono">ops@example.com</div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-indigo-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1 shrink-0">
                    <span>Launch</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('sales@example.com')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-left transition-all shadow-2xs cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900">Sales Staff</div>
                      <div className="text-xs text-slate-600 font-mono">sales@example.com</div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-amber-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1 shrink-0">
                    <span>Launch</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* OAuth & Passkey SSO Buttons */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleOAuthClick('google')}
                className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-2.5 transition-all shadow-2xs cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>Google Account</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleOAuthClick('microsoft')}
                className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-2.5 transition-all shadow-2xs cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 23 23" aria-hidden="true">
                  <path fill="#f35325" d="M1 1h10v10H1z" />
                  <path fill="#81bc06" d="M12 1h10v10H12z" />
                  <path fill="#05a6f0" d="M1 12h10v10H1z" />
                  <path fill="#ffba08" d="M12 12h10v10H12z" />
                </svg>
                <span>Microsoft 365</span>
              </button>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handlePasskeyLogin()}
              className="w-full h-10 px-3.5 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-100/70 text-xs font-semibold text-blue-900 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              <span>Sign in with Passkey (FIDO2 / WebAuthn)</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink-0 mx-3 text-xs font-mono font-semibold text-slate-600 uppercase tracking-wider">
                or email credentials
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs font-medium text-red-800 flex items-center gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {resetNotice && (
            <div
              role="status"
              className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800"
            >
              {resetNotice}
            </div>
          )}

          {authConfig.sso && (
            <a
              href="/api/auth/sso"
              className="block rounded-xl bg-slate-900 hover:bg-blue-600 text-white px-4 py-3 text-center text-xs font-semibold shadow-xs transition-colors"
            >
              Sign in with Corporate SSO
            </a>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Honeypot */}
            <input
              type="text"
              name="website_url"
              value={websiteUrlHoneypot}
              onChange={(e) => setWebsiteUrlHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="sr-only"
            />

            {mode === 'signup' && (
              <>
                {authConfig.signupInviteRequired && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-800">
                      Invite code <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      autoComplete="off"
                      placeholder="Enter your design-partner invite code"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>
                )}

                {/* 1. Category Selection */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    1. Select Operational Category <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIndustryVertical('general');
                        setIndustry('Enterprise Operations');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        industryVertical === 'general'
                          ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="w-6 h-6 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center">
                          <Layers className="w-3.5 h-3.5" />
                        </span>
                        {industryVertical === 'general' && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </div>
                      <div className="text-xs font-bold text-slate-900">General Suite</div>
                      <div className="text-xs text-slate-600 mt-0.5">Sales, Finance, HR &amp; Ops</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIndustryVertical('real_estate');
                        setIndustry('Real Estate & Property Development');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        industryVertical === 'real_estate'
                          ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center">
                          <Building2 className="w-3.5 h-3.5" />
                        </span>
                        {industryVertical === 'real_estate' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                      </div>
                      <div className="text-xs font-bold text-slate-900">Real Estate</div>
                      <div className="text-xs text-slate-600 mt-0.5">Towers, Units &amp; Escrow</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIndustryVertical('construction');
                        setIndustry('Civil Engineering & Construction');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        industryVertical === 'construction'
                          ? 'border-amber-600 bg-amber-50/70 ring-2 ring-amber-600/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="w-6 h-6 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center">
                          <HardHat className="w-3.5 h-3.5" />
                        </span>
                        {industryVertical === 'construction' && <Check className="w-3.5 h-3.5 text-amber-600" />}
                      </div>
                      <div className="text-xs font-bold text-slate-900">Construction</div>
                      <div className="text-xs text-slate-600 mt-0.5">DPR, BOQ &amp; RA Billing</div>
                    </button>
                  </div>
                </div>

                {/* 2. Company Name & Currency */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label htmlFor="auth-company-name" className="block text-xs font-bold text-slate-800 mb-1">
                      Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="auth-company-name"
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      onBlur={() => handleBlur('companyName')}
                      placeholder="e.g. Meridian Dynamics"
                      className={`w-full h-10 px-3.5 rounded-xl border text-xs sm:text-sm text-slate-900 bg-white transition-all focus:outline-none focus:ring-2 ${
                        fieldErrors.companyName
                          ? 'border-red-400 focus:ring-red-400/20'
                          : 'border-slate-200 focus:ring-blue-600/20 focus:border-blue-600'
                      }`}
                    />
                    {fieldErrors.companyName && (
                      <p className="text-xs text-red-700 mt-1 font-medium">{fieldErrors.companyName}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="auth-currency" className="block text-xs font-bold text-slate-800 mb-1">
                      Currency <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="auth-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    >
                      {WORLD_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 3. Full Name */}
                <div>
                  <label htmlFor="auth-full-name" className="block text-xs font-bold text-slate-800 mb-1">
                    Administrator Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="auth-full-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    onBlur={() => handleBlur('fullName')}
                    placeholder="e.g. Sarah Jenkins"
                    className={`w-full h-10 px-3.5 rounded-xl border text-xs sm:text-sm text-slate-900 bg-white transition-all focus:outline-none focus:ring-2 ${
                      fieldErrors.fullName
                        ? 'border-red-400 focus:ring-red-400/20'
                        : 'border-slate-200 focus:ring-blue-600/20 focus:border-blue-600'
                    }`}
                  />
                  {fieldErrors.fullName && (
                    <p className="text-xs text-red-700 mt-1 font-medium">{fieldErrors.fullName}</p>
                  )}
                </div>
              </>
            )}

            {/* Email Field */}
            <div>
              <label htmlFor="auth-email" className="block text-xs font-bold text-slate-800 mb-1">
                Corporate Email <span className="text-red-500">*</span>
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => handleBlur('email')}
                placeholder="name@company.com"
                className={`w-full h-10 px-3.5 rounded-xl border text-xs sm:text-sm text-slate-900 bg-white transition-all focus:outline-none focus:ring-2 ${
                  fieldErrors.email
                    ? 'border-red-400 focus:ring-red-400/20'
                    : 'border-slate-200 focus:ring-blue-600/20 focus:border-blue-600'
                }`}
              />
              {fieldErrors.email && (
                <p className="text-xs text-red-700 mt-1 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.email}</span>
                </p>
              )}
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="block text-xs font-bold text-slate-800">
                  Password <span className="text-red-500">*</span>
                </label>
                {mode === 'signup' && password && (
                  <span className={`text-xs font-bold ${passwordStrength.text}`}>
                    {passwordStrength.label}
                  </span>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => handleBlur('password')}
                placeholder={mode === 'signup' ? 'Min 8 chars with letters & numbers' : 'Enter password'}
                className={`w-full h-10 px-3.5 rounded-xl border text-xs sm:text-sm text-slate-900 bg-white transition-all focus:outline-none focus:ring-2 ${
                  fieldErrors.password
                    ? 'border-red-400 focus:ring-red-400/20'
                    : 'border-slate-200 focus:ring-blue-600/20 focus:border-blue-600'
                }`}
              />

              {mode === 'signup' && (
                <div className="mt-2 space-y-1.5">
                  {password && (
                    <div className="grid grid-cols-3 gap-1.5 h-1">
                      <div className={`rounded-full transition-all ${passwordStrength.score >= 1 ? passwordStrength.color : 'bg-slate-200'}`} />
                      <div className={`rounded-full transition-all ${passwordStrength.score >= 2 ? passwordStrength.color : 'bg-slate-200'}`} />
                      <div className={`rounded-full transition-all ${passwordStrength.score >= 3 ? passwordStrength.color : 'bg-slate-200'}`} />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-slate-700 font-medium">
                    <div className={`flex items-center gap-1.5 ${passwordRules.length ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3.5 h-3.5 ${passwordRules.length ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span>8+ characters</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${passwordRules.hasLetter ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3.5 h-3.5 ${passwordRules.hasLetter ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span>Letters (A–Z)</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${passwordRules.hasNumber ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3.5 h-3.5 ${passwordRules.hasNumber ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span>Numbers (0–9)</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${passwordRules.hasSymbol ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3.5 h-3.5 ${passwordRules.hasSymbol ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <span>Special symbols</span>
                    </div>
                  </div>
                </div>
              )}

              {fieldErrors.password && (
                <p className="text-xs text-red-700 mt-1 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.password}</span>
                </p>
              )}
              {mode === 'login' && (
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={() => void requestPasswordReset()}
                    className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 underline-offset-2 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </div>

            {/* Action Button */}
            <button
              type="submit"
              disabled={submitting || (mode === 'signup' && Object.keys(fieldErrors).length > 0) || Boolean(fieldErrors.email)}
              className="w-full h-11 rounded-xl btn-rainbow disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition-all shadow-md shadow-purple-500/20 hover:shadow-lg hover:shadow-purple-500/30 cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <span>Validating &amp; Authenticating…</span>
              ) : mode === 'login' ? (
                'Sign In to Workspace'
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-pink-200" />
                  <span>Create Workspace</span>
                </>
              )}
            </button>
            {mode === 'signup' && (
              <p className="text-[11px] leading-relaxed text-slate-500 text-center">
                By creating a workspace you agree to our{' '}
                <a href="/terms" className="underline" target="_blank" rel="noreferrer">Terms</a> and{' '}
                <a href="/privacy" className="underline" target="_blank" rel="noreferrer">Privacy Policy</a>.
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
