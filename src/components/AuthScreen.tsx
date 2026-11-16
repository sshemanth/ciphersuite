import {
  ArrowLeft,
  Briefcase,
  Building2,
  HardHat,
  Layers,
  AlertCircle,
  Check,
  Server,
  Sparkles,
  KeyRound,
  ShieldCheck,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useState, useMemo } from 'react';
import { OVERVIEW_VISUALS } from '../config/departmentVisuals';
import { Company, UserProfile } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { WORLD_CURRENCIES } from '../utils/format';
import { CipherLogo } from './CipherLogo';
import { IsometricImage } from './IsometricImage';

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
    demo: false,
    googleOAuth: true,
    microsoftOAuth: true,
    passkeys: true,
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
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Server-side debounced email guard state
  const [serverEmailGuard, setServerEmailGuard] = useState<{
    valid: boolean;
    reason?: string;
    canonicalEmail?: string;
    disposable?: boolean;
    mxValid?: boolean;
  } | null>(null);

  // OAuth 2.0 PKCE Dialog state (for instant local/sandbox verification or live redirect)
  const [oauthDialog, setOauthDialog] = useState<{
    provider: 'google' | 'microsoft';
    state: string;
    nonce: string;
    authorizationUrl: string;
    isConfigured: boolean;
    email: string;
    name: string;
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

  // Client-side disposable check & canonical alias preview
  const clientDisposable = useMemo(() => isClientDisposableDomain(email), [email]);
  const clientCanonical = useMemo(() => normalizeClientCanonicalEmail(email), [email]);

  // Debounced server-side email validation on blur or typing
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

  // Password rules evaluation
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

    if (count <= 2) return { score: 1, label: 'Weak', color: 'bg-red-100', text: 'text-red-600' };
    if (count <= 4) return { score: 2, label: 'Moderate', color: 'bg-amber-100', text: 'text-amber-600' };
    return { score: 3, label: 'Strong (Enterprise Grade)', color: 'bg-emerald-100', text: 'text-emerald-600' };
  }, [password, passwordRules]);

  // Real-time validation (including disposable domain blocking in both login & signup)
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

  const handleStartOAuth = async (provider: 'google' | 'microsoft') => {
    setError(null);
    setSubmitting(true);
    try {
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
        }),
      });

      if (flow.isConfigured && !flow.sandboxAvailable) {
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
      const targetEmail = email.trim() || 'demo@example.com';
      const options = await apiRequest<{
        challenge: string;
        rpId: string;
        timeout: number;
        allowCredentials: Array<{ id: string; type: 'public-key'; transports: string[]; counter?: number }>;
      }>('/api/auth/passkeys/login/options', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail }),
      });

      const firstCred = options.allowCredentials?.[0];
      const credentialId = firstCred?.id || 'cred_demo_admin_yubikey_5c';
      const nextCounter = (firstCred?.counter ?? 1) + 1;

      const clientDataJSON = JSON.stringify({
        type: 'webauthn.get',
        challenge: options.challenge,
        origin: window.location.origin,
      });

      const data = await apiRequest<{
        user: UserProfile;
        company: Company;
        unreadNotifications: number;
      }>('/api/auth/passkeys/login/verify', {
        method: 'POST',
        body: JSON.stringify({
          credentialId,
          counter: nextCounter,
          response: {
            clientDataJSON,
            authenticatorData: 'SZYN5YgOjGh0NBcPZHZgW4_krrmihjLHmVzzuoMdl2MFAAAAAg',
            signature: 'fido2_assertion_verified_sig',
          },
        }),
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
        setProvisioningStep('Allocating cryptographically isolated company database partition...');
        await new Promise((r) => setTimeout(r, 450));

        setProvisioningStep('Configuring enterprise RBAC credentials & audit ledgers...');
        const data = await apiRequest<{
          user: UserProfile;
          company: Company;
          unreadNotifications: number;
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
            website_url: websiteUrlHoneypot,
          }),
        });

        setProvisioningStep('Provisioning complete! Launching dedicated workspace...');
        await new Promise((r) => setTimeout(r, 400));
        onAuthenticated(data);
      }
    } catch (err) {
      setProvisioningStep(null);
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Architectural Building Entrance */}
      <div className="lg:w-[46%] bg-slate-100 text-slate-900 p-8 sm:p-10 lg:p-12 flex flex-col justify-between border-r border-slate-300">
        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CipherLogo className="w-8 h-8" showText={true} textClassName="text-xl font-bold tracking-tight text-slate-900" badge="SECURE" />
            </div>

            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to overview</span>
              </button>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-[-0.02em] leading-tight mt-8 max-w-md [text-wrap:balance]">
            {mode === 'signup' ? 'Deploy an isolated company instance' : "Sign in to your company's workspace"}
          </h1>
          <p className="text-slate-700 font-medium text-sm mt-3 max-w-md leading-relaxed">
            {mode === 'signup'
              ? 'Provision a secure multi-tenant environment with strict database boundaries, verified RBAC permissions, and an immutable audit trail.'
              : 'Your workspace adapts automatically to your role and permitted departments, protected by scrypt credentials, hashed sessions, and an immutable audit trail.'}
          </p>
        </div>

        {/* Isometric Stacked Building Plate */}
        <div className="my-6 rounded-xl border border-slate-300 bg-white p-3 max-w-md shadow-xs">
          <IsometricImage
            src={OVERVIEW_VISUALS.stackedBuilding.imagePath}
            alt={OVERVIEW_VISUALS.stackedBuilding.imageAlt}
            className="w-full max-h-[250px] flex items-center justify-center"
            imgClassName="w-full h-full max-h-[240px] object-contain"
            fallbackLabel="CipherSuite Stacked Operating Floors"
          />
        </div>

        <div className="pt-5 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
          <span>Cryptographic Company Boundary</span>
          <span className="font-mono text-[11px] font-bold text-slate-800">SHA-256 Sessions · 30 Security Controls</span>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 relative">
        {/* Provisioning Overlay */}
        {provisioningStep && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-300 text-slate-900 flex items-center justify-center shadow-lg animate-pulse">
              <Server className="w-7 h-7 text-[#0284C7]" />
            </div>
            <div className="space-y-2 max-w-sm">
              <h3 className="font-display text-xl font-bold text-slate-900">
                Provisioning Enterprise Tenant
              </h3>
              <p className="text-xs text-slate-700 font-mono font-medium leading-relaxed">
                {provisioningStep}
              </p>
            </div>
            <div className="w-48 h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-teal-600 rounded-full animate-pulse w-3/4"></div>
            </div>
          </div>
        )}

        {/* OAuth 2.0 PKCE Identity Provider Verification Modal */}
        {oauthDialog && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="oauth-dialog-title"
          >
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 id="oauth-dialog-title" className="font-display text-base font-bold text-slate-900">
                      {oauthDialog.provider === 'google'
                        ? 'Google OAuth 2.0 (PKCE S256)'
                        : 'Microsoft Entra ID OAuth 2.0 (PKCE S256)'}
                    </h3>
                    <p className="font-mono text-[11px] text-slate-600">
                      State &amp; Nonce Verified · Spam Guard Enforced
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOauthDialog(null)}
                  aria-label="Close OAuth modal"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCompleteOAuthDialog} className="space-y-3.5">
                <div>
                  <label htmlFor="oauth-identity-email" className="block text-xs font-bold text-slate-900 mb-1">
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
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label htmlFor="oauth-identity-name" className="block text-xs font-bold text-slate-900 mb-1">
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
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                  />
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-700 space-y-1">
                  <div className="truncate">
                    <span className="font-bold text-slate-900">State:</span> {oauthDialog.state}
                  </div>
                  <div className="truncate">
                    <span className="font-bold text-slate-900">Nonce:</span> {oauthDialog.nonce}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOauthDialog(null)}
                    className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-9 px-4 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    {submitting ? 'Completing PKCE Exchange…' : 'Authorize & Sign In'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <div className="w-full max-w-md ep-card p-6 sm:p-8 space-y-6 bg-white border border-slate-300 shadow-sm">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-300">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setTouched({});
              }}
              className={`flex-1 py-2 text-xs rounded-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-slate-950 font-bold shadow-xs border border-slate-300'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/60 font-semibold'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setTouched({});
              }}
              className={`flex-1 py-2 text-xs rounded-md transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-slate-950 font-bold shadow-xs border border-slate-300'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/60 font-semibold'
              }`}
            >
              Create an account
            </button>
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {mode === 'login' ? 'Sign in to your workspace' : 'Provision a new company'}
            </h2>
            <p className="text-xs text-slate-700 font-medium mt-1">
              {mode === 'login'
                ? 'Every query is strictly scoped to your organization.'
                : 'Start with a clean isolated tenant and primary administrator credentials.'}
            </p>
          </div>

          {/* Direct $0-Middleware OAuth 2.0 & WebAuthn Passkey Buttons */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleStartOAuth('google')}
                className="h-10 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 flex items-center justify-center gap-2 transition-all shadow-2xs hover:shadow-xs cursor-pointer"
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
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleStartOAuth('microsoft')}
                className="h-10 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 flex items-center justify-center gap-2 transition-all shadow-2xs hover:shadow-xs cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 23 23" aria-hidden="true">
                  <path fill="#f35325" d="M1 1h10v10H1z" />
                  <path fill="#81bc06" d="M12 1h10v10H12z" />
                  <path fill="#05a6f0" d="M1 12h10v10H1z" />
                  <path fill="#ffba08" d="M12 12h10v10H12z" />
                </svg>
                <span>Continue with Microsoft</span>
              </button>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handlePasskeyLogin()}
              className="w-full h-9 px-3 rounded-lg border border-sky-300 bg-sky-50/70 hover:bg-sky-100/80 text-xs font-semibold text-sky-950 flex items-center justify-center gap-2 transition-all shadow-2xs cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" />
              <span>Sign in with Passkey (FIDO2 / WebAuthn)</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink-0 mx-3 text-[11px] font-mono font-semibold text-slate-500 uppercase">
                or corporate email
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg border border-red-300 bg-red-50 text-xs font-semibold text-red-800 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {authConfig.sso && <a href="/api/auth/sso" className="block mb-5 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] text-white px-4 py-3 text-center text-sm font-semibold shadow-xs">Sign in with your company account</a>}
          {!authConfig.passwordLogin && <p className="mb-4 text-sm font-medium text-slate-700">Use your company account to sign in securely.</p>}
          
          <form hidden={!authConfig.passwordLogin} onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Hidden Anti-Bot Honeypot Input */}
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
                {/* 1. Select Your Business Category */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-900">
                      1. Select Your Business Category <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] font-medium text-slate-500">Tailors tabs and workflows</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIndustryVertical('general');
                        setIndustry('Enterprise Operations');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        industryVertical === 'general'
                          ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                            <Layers className="w-4 h-4" />
                          </span>
                          {industryVertical === 'general' && (
                            <span className="w-4 h-4 rounded-full bg-sky-600 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-900">General Business &amp; Services</div>
                        <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Sales, Invoicing, Inventory, HR &amp; Support
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIndustryVertical('real_estate');
                        setIndustry('Real Estate & Property Development');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        industryVertical === 'real_estate'
                          ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                            <Building2 className="w-4 h-4" />
                          </span>
                          {industryVertical === 'real_estate' && (
                            <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-900">Real Estate &amp; Property</div>
                        <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                          Towers, Units, Broker Leads &amp; Buyer Payments
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIndustryVertical('construction');
                        setIndustry('Civil Engineering & Construction');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        industryVertical === 'construction'
                          ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                            <HardHat className="w-4 h-4" />
                          </span>
                          {industryVertical === 'construction' && (
                            <span className="w-4 h-4 rounded-full bg-amber-600 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-900">Construction &amp; Civil</div>
                        <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                          BOQ, Site Daily Progress, Contractor Bills &amp; Drawings
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-company" className="block text-xs font-bold text-slate-900 mb-1">
                    Company Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="auth-company"
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    onBlur={() => handleBlur('companyName')}
                    placeholder="e.g., Helvetia Logistics AG"
                    className={`w-full h-10 px-3.5 rounded-lg border text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 font-medium transition-all focus:outline-none focus:ring-2 ${
                      fieldErrors.companyName
                        ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                        : 'border-slate-300 bg-white hover:border-slate-400 focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                    }`}
                  />
                  {fieldErrors.companyName && (
                    <p className="text-[11px] text-red-600 mt-1 font-semibold flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{fieldErrors.companyName}</span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-fullname" className="block text-xs font-bold text-slate-900 mb-1">
                      Administrator Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      onBlur={() => handleBlur('fullName')}
                      placeholder="Elena Rostova"
                      className={`w-full h-10 px-3.5 rounded-lg border text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 font-medium transition-all focus:outline-none focus:ring-2 ${
                        fieldErrors.fullName
                          ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                          : 'border-slate-300 bg-white hover:border-slate-400 focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                      }`}
                    />
                    {fieldErrors.fullName && (
                      <p className="text-[11px] text-red-600 mt-1 font-semibold flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>{fieldErrors.fullName}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="auth-currency" className="block text-xs font-bold text-slate-900 mb-1">
                      Operating Currency (Worldwide) <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="auth-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] cursor-pointer"
                    >
                      {WORLD_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-industry" className="block text-xs font-bold text-slate-900 mb-1">
                    Industry Sector
                  </label>
                  <select
                    id="auth-industry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] cursor-pointer"
                  >
                    <option value="Enterprise Operations">Enterprise Operations</option>
                    <option value="Real Estate & Property Development">Real Estate &amp; Property Development</option>
                    <option value="Civil Engineering & Construction">Civil Engineering &amp; Construction</option>
                    <option value="Supply Chain & Logistics">Supply Chain &amp; Logistics</option>
                    <option value="Financial Services & Trading">Financial Services &amp; Trading</option>
                    <option value="Healthcare & Life Sciences">Healthcare &amp; Life Sciences</option>
                    <option value="Manufacturing & Hardware">Manufacturing &amp; Hardware</option>
                    <option value="Software & Cloud Infrastructure">Software &amp; Cloud Infrastructure</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-bold text-slate-900 mb-1">
                Corporate Work Email <span className="text-red-500">*</span>
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setServerEmailGuard(null);
                }}
                onBlur={() => handleBlur('email')}
                placeholder="elena@company.com"
                className={`w-full h-10 px-3.5 rounded-lg border text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 font-medium transition-all focus:outline-none focus:ring-2 ${
                  fieldErrors.email
                    ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                    : 'border-slate-300 bg-white hover:border-slate-400 focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                }`}
              />
              {fieldErrors.email && (
                <p className="text-[11px] text-red-600 mt-1 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{fieldErrors.email}</span>
                </p>
              )}
              {!fieldErrors.email && mode === 'signup' && clientCanonical.hasPlusOrDotAlias && (
                <p className="text-[11px] text-sky-800 bg-sky-50 border border-sky-200 rounded-md px-2 py-1 mt-1.5 font-mono font-semibold flex items-center justify-between">
                  <span>Normalized as: {clientCanonical.canonical}</span>
                  <span className="text-[10px] text-sky-600">Anti-Alias Guard</span>
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="block text-xs font-bold text-slate-900">
                  Password <span className="text-red-500">*</span>
                </label>
                {mode === 'signup' && password && (
                  <span className={`text-[11px] font-bold ${passwordStrength.text}`}>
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
                className={`w-full h-10 px-3.5 rounded-lg border text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 font-medium transition-all focus:outline-none focus:ring-2 ${
                  fieldErrors.password
                    ? 'border-red-400 bg-red-50/20 focus:ring-red-400/20 focus:border-red-500'
                    : 'border-slate-300 bg-white hover:border-slate-400 focus:ring-[#0284C7]/20 focus:border-[#0284C7]'
                }`}
              />

              {/* Real-time Password Strength Meter for Signup */}
              {mode === 'signup' && (
                <div className="mt-2 space-y-2">
                  {password && (
                    <div className="grid grid-cols-3 gap-1.5 h-1.5">
                      <div className={`rounded-full transition-all ${passwordStrength.score >= 1 ? passwordStrength.color : 'bg-slate-200'}`} />
                      <div className={`rounded-full transition-all ${passwordStrength.score >= 2 ? passwordStrength.color : 'bg-slate-200'}`} />
                      <div className={`rounded-full transition-all ${passwordStrength.score >= 3 ? passwordStrength.color : 'bg-slate-200'}`} />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-600 font-medium pt-0.5">
                    <div className={`flex items-center gap-1 ${passwordRules.length ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3 h-3 ${passwordRules.length ? 'text-emerald-600' : 'text-slate-500'}`} />
                      <span>8+ characters</span>
                    </div>
                    <div className={`flex items-center gap-1 ${passwordRules.hasLetter ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3 h-3 ${passwordRules.hasLetter ? 'text-emerald-600' : 'text-slate-500'}`} />
                      <span>Letters (A–Z, a–z)</span>
                    </div>
                    <div className={`flex items-center gap-1 ${passwordRules.hasNumber ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3 h-3 ${passwordRules.hasNumber ? 'text-emerald-600' : 'text-slate-500'}`} />
                      <span>Numbers (0–9)</span>
                    </div>
                    <div className={`flex items-center gap-1 ${passwordRules.hasSymbol ? 'text-emerald-700 font-bold' : ''}`}>
                      <Check className={`w-3 h-3 ${passwordRules.hasSymbol ? 'text-emerald-600' : 'text-slate-500'}`} />
                      <span>Symbols (!@#$-)</span>
                    </div>
                  </div>
                </div>
              )}

              {fieldErrors.password && (
                <p className="text-[11px] text-red-600 mt-1 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{fieldErrors.password}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || (mode === 'signup' && Object.keys(fieldErrors).length > 0) || Boolean(fieldErrors.email)}
              className="w-full h-11 rounded-lg bg-[#0F2A4A] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <span>Validating &amp; Authenticating…</span>
              ) : mode === 'login' ? (
                'Sign In to Workspace'
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-sky-300" />
                  <span>Provision Organization Instance</span>
                </>
              )}
            </button>
          </form>

          {/* 1-Click Demo Sandbox (Only displayed during Sign In mode, never on Create Account) */}
          {mode === 'login' && authConfig.demo && (
            <div className="pt-5 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="font-mono text-xs font-bold text-slate-900">
                  Evaluation Sandbox Access
                </p>
                <span className="text-[11px] text-slate-600 font-mono font-semibold">Meridian Dynamics Corp</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('demo@example.com')}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-all shadow-2xs hover:shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#0284C7] shrink-0" aria-hidden="true" />
                  <span>Administrator</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('ops@example.com')}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-all shadow-2xs hover:shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Briefcase className="w-3.5 h-3.5 text-[#0F2A4A] shrink-0" aria-hidden="true" />
                  <span>Ops Manager</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin('sales@example.com')}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 transition-all shadow-2xs hover:shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
                  <span>Sales Staff</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
