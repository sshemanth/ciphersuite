import {
  ArrowLeft,
  Briefcase,
  Building2,
  HardHat,
  Layers,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Check,
  Lock,
  Server,
  Sparkles,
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

export function AuthScreen({
  initialMode = 'login',
  initialVertical = 'general',
  initialCurrency = 'USD',
  onBackToLanding,
  onAuthenticated,
}: AuthScreenProps) {
  const [authConfig, setAuthConfig] = useState({ sso: false, passwordLogin: true, demo: false });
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
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [provisioningStep, setProvisioningStep] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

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
  }, [initialMode, initialVertical, initialCurrency]);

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

  // Real-time signup validation
  const fieldErrors = useMemo(() => {
    if (mode !== 'signup') return {};
    const errs: Record<string, string> = {};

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

    if (touched.email || email) {
      const trimmed = email.trim();
      const regex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!trimmed) {
        errs.email = 'Work email is required.';
      } else if (!regex.test(trimmed)) {
        errs.email = 'Please enter a valid corporate email address.';
      } else if (['test@test.com', 'admin@admin.com', 'asdf@asdf.com', 'fake@fake.com', 'test@example.com'].includes(trimmed.toLowerCase())) {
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
  }, [mode, companyName, fullName, email, password, touched, passwordRules]);

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      // Mark all touched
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
        // Step-by-step professional tenant provisioning visual sequence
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
                onChange={(e) => setEmail(e.target.value)}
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
              disabled={submitting || (mode === 'signup' && Object.keys(fieldErrors).length > 0)}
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
