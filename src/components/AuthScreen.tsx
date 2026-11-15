import { ArrowLeft, Briefcase, Building2, Layers, ShieldCheck } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { OVERVIEW_VISUALS } from '../config/departmentVisuals';
import { Company, UserProfile } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { CipherLogo } from './CipherLogo';
import { IsometricImage } from './IsometricImage';

interface AuthScreenProps {
  initialMode?: 'login' | 'signup';
  onBackToLanding?: () => void;
  onAuthenticated: (payload: {
    user: UserProfile;
    company: Company;
    unreadNotifications: number;
  }) => void;
}

export function AuthScreen({
  initialMode = 'login',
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
  const [industry, setIndustry] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (!authConfig.passwordLogin) { window.location.assign('/api/auth/sso'); return; }
      if (mode === 'login') {
        const data = await apiRequest<{
          user: UserProfile;
          company: Company;
          unreadNotifications: number;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(data);
      } else {
        const data = await apiRequest<{
          user: UserProfile;
          company: Company;
          unreadNotifications: number;
        }>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({
            companyName,
            industry,
            fullName,
            email,
            password,
          }),
        });
        onAuthenticated(data);
      }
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Architectural Building Entrance */}
      <div className="lg:w-[46%] bg-[#0F2A4A] text-white p-8 sm:p-10 lg:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CipherLogo className="w-8 h-8" showText={true} textClassName="text-xl font-bold tracking-tight text-white" badge="SECURE" />
            </div>

            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4E3FF] hover:text-white transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to overview</span>
              </button>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] leading-tight mt-8 max-w-md [text-wrap:balance]">
            Sign in to your company&apos;s workspace
          </h1>
          <p className="text-[#D4E3FF]/80 text-sm mt-3 max-w-md leading-relaxed">
            Your workspace adapts automatically to your role and permitted departments, protected
            by scrypt credentials, hashed sessions, and an immutable audit trail.
          </p>
        </div>

        {/* Isometric Stacked Building Plate */}
        <div className="my-6 rounded-lg border border-white/15 bg-[#EAEEF4] p-2 max-w-md">
          <IsometricImage
            src={OVERVIEW_VISUALS.stackedBuilding.imagePath}
            alt={OVERVIEW_VISUALS.stackedBuilding.imageAlt}
            className="w-full max-h-[250px] flex items-center justify-center"
            imgClassName="w-full h-full max-h-[240px] object-contain"
            fallbackLabel="CipherSuite Stacked Operating Floors"
          />
        </div>

        <div className="pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#B0C8F0]">
          <span>Each company&apos;s data kept separate</span>
          <span className="font-mono text-[11px]">SHA-256 Sessions · RBAC</span>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md ep-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded transition-colors ${
                mode === 'login'
                  ? 'bg-white text-[#0F2A4A] shadow-xs'
                  : 'text-[#5A6578] hover:text-[#111C2C]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-[#0F2A4A] shadow-xs'
                  : 'text-[#5A6578] hover:text-[#111C2C]'
              }`}
            >
              Create an account
            </button>
          </div>

          <div>
            <h2 className="font-display text-2xl font-semibold text-[#111C2C]">
              {mode === 'login' ? 'Sign in to your workspace' : 'Provision a new company'}
            </h2>
            <p className="text-xs text-[#5A6578] mt-1">
              {mode === 'login'
                ? 'Every query is strictly scoped to your organization.'
                : 'Start with a clean isolated tenant and administrator account.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded border border-[#FECACA] bg-[#FEE2E2] text-xs font-medium text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {authConfig.sso && <a href="/api/auth/sso" className="block mb-5 rounded-lg bg-[#0F2A4A] px-4 py-3 text-center text-white">Sign in with your company account</a>}
          {!authConfig.passwordLogin && <p className="mb-4 text-sm text-slate-600">Use your company account to sign in securely.</p>}
          <form hidden={!authConfig.passwordLogin} onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="auth-company" className="block text-xs font-semibold text-[#111C2C] mb-1">
                    Company name
                  </label>
                  <input
                    id="auth-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g., Helvetia Logistics AG"
                    className="w-full h-10 px-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs sm:text-sm text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-fullname" className="block text-xs font-semibold text-[#111C2C] mb-1">
                      Your full name
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Elena Rostova"
                      className="w-full h-10 px-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs sm:text-sm text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-industry" className="block text-xs font-semibold text-[#111C2C] mb-1">
                      Industry
                    </label>
                    <input
                      id="auth-industry"
                      type="text"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      placeholder="Supply Chain"
                      className="w-full h-10 px-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs sm:text-sm text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-[#111C2C] mb-1">
                Work email
              </label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="demo@example.com"
                className="w-full h-10 px-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs sm:text-sm text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-[#111C2C] mb-1">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Minimum 8 characters' : 'Enter password'}
                className="w-full h-10 px-3.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white focus:bg-white text-xs sm:text-sm text-[#111C2C] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-10 rounded-lg bg-[#0F2A4A] hover:bg-[#1B3E68] disabled:opacity-60 text-white text-sm font-semibold transition-all shadow-xs hover:shadow-md cursor-pointer"
            >
              {submitting
                ? 'Authenticating…'
                : mode === 'login'
                ? 'Sign In to Workspace'
                : 'Provision Organization Instance'}
            </button>
          </form>

          {/* Demo identities are disabled in production. */}
          <div hidden={!authConfig.demo} className="pt-5 border-t border-[#E2E8F0] space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] font-semibold text-[#0F2A4A]">
                1-Click Demo Access
              </p>
              <span className="text-[10px] text-[#64748B] font-mono">Meridian Dynamics Corp</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('demo@example.com')}
                className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A] flex items-center justify-center gap-1.5 transition-all shadow-2xs hover:shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5 text-[#0284C7] shrink-0" aria-hidden="true" />
                <span>Administrator</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('ops@example.com')}
                className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A] flex items-center justify-center gap-1.5 transition-all shadow-2xs hover:shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Briefcase className="w-3.5 h-3.5 text-[#0F2A4A] shrink-0" aria-hidden="true" />
                <span>Ops Manager</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('sales@example.com')}
                className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F2A4A] flex items-center justify-center gap-1.5 transition-all shadow-2xs hover:shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
                <span>Sales Staff</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
