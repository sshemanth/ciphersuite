/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { SecurityCentre } from './components/SecurityCentre';
import { ProofVerifierPage } from './components/ProofVerifierPage';
import { AuditorPortalView } from './components/AuditorPortalView';
import { ClientInvoicePortal } from './components/ClientInvoicePortal';
import { ZeroKnowledgeModularCrmPlatform } from './components/ZeroKnowledgeModularCrmPlatform';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { IndustrialAuthScreen as AuthScreen } from './components/IndustrialAuthScreen';
import { BizAnalyticsView } from './components/BizAnalyticsView';
import { BizAssistantView } from './components/BizAssistantView';
import { BizAutomationView } from './components/BizAutomationView';
import { BizIntegrationsView } from './components/BizIntegrationsView';
import { BizModuleView } from './components/BizModuleView';
import { SalesCrmView } from './components/SalesCrmView';
import { BizSidebar, WorkspaceView } from './components/BizSidebar';
import { BizTeamView } from './components/BizTeamView';
import { BizTopBar } from './components/BizTopBar';
import { BizVerticalsView } from './components/BizVerticalsView';
import { SlackWorkspace } from './components/SlackWorkspace';
import { CipherLogo } from './components/CipherLogo';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { ContactPaymentModal } from './components/ContactPaymentModal';
import { EnterpriseLoader } from './components/EnterpriseLoader';
import { IndustrialLandingPage as LandingPage } from './components/IndustrialLandingPage';
import { Company, ModuleKey, UserProfile } from './types/bizsuite';
import { apiRequest } from './utils/apiClient';
import { setActiveCurrency } from './utils/format';

interface AuthSession {
  user: UserProfile;
  company: Company;
  unreadNotifications: number;
}

type SurfaceMode = 'landing' | 'auth' | 'workspace';

const CRUD_MODULES: ModuleKey[] = [
  'crm',
  'finance',
  'hr',
  'inventory',
  'projects',
  'support',
  'recruitment',
];

export default function App() {
  // A public assurance page must not bootstrap a session or redirect signed-in visitors.
  const path = window.location.pathname.replace(/\/$/, '');
  if (path === '/security') return <SecurityCentre />;
  if (path === '/verify') return <ProofVerifierPage />;
  if (path === '/auditor') return <AuditorPortalView />;

  // Public client invoice portal (tokenized access link)
  if (path.startsWith('/portal/invoice/')) {
    const token = path.replace(/^\/portal\/invoice\//, '');
    if (token) return <ClientInvoicePortal token={token} />;
  }
  const searchParams = new URLSearchParams(window.location.search);
  const portalToken = searchParams.get('portal_token');
  if (portalToken) {
    return <ClientInvoicePortal token={portalToken} />;
  }

  // 7-Department Zero-Knowledge Modular CRM route
  if (path === '/zk-crm' || searchParams.get('view') === 'zk-crm') {
    return (
      <WorkspaceProvider>
        <ZeroKnowledgeModularCrmPlatform />
      </WorkspaceProvider>
    );
  }

  return <BusinessApp />;
}

function BusinessApp() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [surface, setSurface] = useState<SurfaceMode>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');
  const [authCategory, setAuthCategory] = useState<'general' | 'real_estate' | 'construction'>('general');
  const [authCurrency, setAuthCurrency] = useState<string>('USD');
  const [demoLoading, setDemoLoading] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [activeView, setActiveView] = useState<WorkspaceView>('analytics');
  const [assistantDestination,setAssistantDestination] = useState<{module:ModuleKey;entity:string}|null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pickDefaultView = useCallback((user: UserProfile): WorkspaceView => {
    if (['broker', 'buyer', 'site_engineer', 'vendor_subcontractor', 'architect_consultant'].includes(user.role)) {
      return 'verticals';
    }
    if (user.allowedModules.includes('analytics')) return 'analytics';
    return user.allowedModules[0] ?? 'analytics';
  }, []);

  const refreshMe = useCallback(async () => {
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get('view');

    if (requestedView === 'contact' || params.get('contact') === '1') {
      setContactModalOpen(true);
    }

    try {
      const data = await apiRequest<
        { authenticated: false } | ({ authenticated: true } & AuthSession)
      >('/api/auth/me');
      if (data.authenticated) {
        setSession({
          user: data.user,
          company: data.company,
          unreadNotifications: data.unreadNotifications,
        });
        setActiveView((curr) => {
          if (['broker', 'buyer', 'site_engineer', 'vendor_subcontractor', 'architect_consultant'].includes(data.user.role)) {
            return 'verticals';
          }
          if (curr === 'verticals') return 'verticals';
          if (curr === 'integrations') return 'integrations';
          if (curr === 'chat') return 'chat';
          if (curr === 'team' && data.user.role === 'admin' && data.user.allowedModules.includes('automation')) return 'team';
          if (data.user.allowedModules.includes(curr as ModuleKey)) return curr;
          return pickDefaultView(data.user);
        });
        setSurface('workspace');
        return;
      }

      if (params.get('autostart') === '1') {
        try {
          const demo = await apiRequest<AuthSession>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              email: 'demo@example.com',
              password: 'demo-pass-2468',
            }),
          });
          setSession(demo);
          setActiveView(pickDefaultView(demo.user));
          setSurface('workspace');
          return;
        } catch {
          // Fall back to AuthScreen
        }
      }

      setSession(null);
      if (requestedView === 'login' || requestedView === 'signup') {
        setAuthInitialMode(requestedView);
        setSurface('auth');
      } else {
        setSurface('landing');
      }
    } catch {
      setSession(null);
      setSurface('landing');
    } finally {
      setBootstrapping(false);
    }
  }, [pickDefaultView]);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    setActiveCurrency(session?.company.currency || 'USD');
  }, [session?.company.currency]);

  const handleAuthenticated = (payload: AuthSession) => {
    setSession(payload);
    setActiveView(pickDefaultView(payload.user));
    setSurface('workspace');
  };

  const handleLaunchDemoFromLanding = async () => {
    setDemoLoading(true);
    try {
      const demo = await apiRequest<AuthSession>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'demo@example.com',
          password: 'demo-pass-2468',
        }),
      });
      handleAuthenticated(demo);
    } catch {
      setAuthInitialMode('login');
      setSurface('auth');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setSession(null);
      setMobileMenuOpen(false);
      setAuthInitialMode('login');
      setSurface('auth');
    }
  };

  const refreshNotificationBadge = async () => {
    try {
      const data = await apiRequest<
        { authenticated: false } | ({ authenticated: true } & AuthSession)
      >('/api/auth/me');
      if (data.authenticated) {
        setSession((prev) =>
          prev ? { ...prev, unreadNotifications: data.unreadNotifications } : prev
        );
      }
    } catch {
      // Ignore
    }
  };

  if (bootstrapping) {
    return <EnterpriseLoader />;
  }

  if (surface === 'landing') {
    return (
      <>
        <LandingPage
          isAuthenticated={Boolean(session)}
          companyName={session?.company.name}
          demoLoading={demoLoading}
          onEnterLogin={() => {
            setAuthInitialMode('login');
            setSurface('auth');
          }}
          onEnterSignup={() => {
            setAuthCategory('general');
            setAuthInitialMode('signup');
            setSurface('auth');
          }}
          onEnterSignupWithCategory={(category, currency) => {
            setAuthCategory(category);
            if (currency) setAuthCurrency(currency);
            setAuthInitialMode('signup');
            setSurface('auth');
          }}
          onOpenWorkspace={() => setSurface('workspace')}
          onLaunchDemo={handleLaunchDemoFromLanding}
          onOpenContact={() => setContactModalOpen(true)}
        />
        <ContactPaymentModal
          isOpen={contactModalOpen}
          onClose={() => setContactModalOpen(false)}
        />
      </>
    );
  }

  if (!session || surface === 'auth') {
    return (
      <AuthScreen
        initialMode={authInitialMode}
        initialVertical={authCategory}
        initialCurrency={authCurrency}
        onBackToLanding={() => setSurface('landing')}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const { user, company, unreadNotifications } = session;

  return (
    <div className="app-interface min-h-screen flex bg-[#F2F4F7] text-slate-900 font-sans selection:bg-amber-200 selection:text-slate-900 relative">
      <div className="relative z-10 flex w-full min-h-screen">
        <BizSidebar
          company={company}
          user={user}
          activeView={activeView}
          onSelectView={setActiveView}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onViewLanding={() => {
            setMobileMenuOpen(false);
            setSurface('landing');
          }}
          onLogout={handleLogout}
          onUpdateCompany={(patch) =>
            setSession((prev) => (prev ? { ...prev, company: { ...prev.company, ...patch } } : prev))
          }
        />

        {/* Desktop Fixed Sidebar Spacer */}
        <div
          className={`hidden md:block shrink-0 transition-all duration-200 ease-in-out ${
            sidebarCollapsed ? 'w-[74px]' : 'w-[var(--app-sidebar-width)]'
          }`}
          aria-hidden="true"
        />

        <div className="flex-1 min-w-0 flex flex-col relative">
          <BizTopBar key={`${company.id}:${user.id}`}
            company={company}
            activeView={activeView}
            unreadCount={unreadNotifications}
            onSelectView={setActiveView}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onUnreadCountChange={(count) =>
              setSession((prev) => (prev ? { ...prev, unreadNotifications: count } : prev))
            }
          />

          <main className={`flex-1 ${activeView === 'chat' ? 'p-2 sm:p-4 max-w-[1600px]' : 'p-4 sm:p-6 lg:p-8 max-w-7xl'} w-full mx-auto relative z-10`}>
          {!user.allowedModules.length && !['broker', 'buyer', 'site_engineer', 'vendor_subcontractor', 'architect_consultant'].includes(user.role) && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900">
              <h1 className="text-lg font-semibold">No departments enabled</h1>
              <p className="mt-2 text-sm text-slate-700">Ask your company administrator to select departments in the autonomous workspace settings.</p>
            </section>
          )}

          {activeView === 'chat' && (
            <SlackWorkspace key={`${company.id}:${user.id}`} user={user} company={company} />
          )}

          {activeView === 'verticals' && (
            <BizVerticalsView
              user={user}
              company={company}
              onCompanyUpdated={(updated) =>
                setSession((prev) => (prev ? { ...prev, company: { ...prev.company, ...updated } } : prev))
              }
            />
          )}
          {activeView === 'analytics' && user.allowedModules.includes('analytics') && (
            <BizAnalyticsView
              user={user}
              company={company}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'assistant' && user.allowedModules.includes('assistant') && (
            <BizAssistantView
              companyName={company.name}
              allowedModules={user.allowedModules}
              userRole={user.role}
              onOpenRecords={(module,entity)=>{setAssistantDestination({module,entity});setActiveView(module);}}
            />
          )}

          {activeView === 'automation' && user.allowedModules.includes('automation') && (
            <BizAutomationView userRole={user.role} />
          )}

          {activeView === 'integrations' && (
            <BizIntegrationsView companyId={company.id} />
          )}

          {activeView === 'team' && user.role === 'admin' && user.allowedModules.includes('automation') && (
            <BizTeamView
              currentUserId={user.id}
              companyId={company.id}
              onSessionsRevoked={() => {
                setSession(null);
                setAuthInitialMode('login');
                setSurface('auth');
              }}
            />
          )}

          {activeView === 'crm' && user.allowedModules.includes('crm') && <SalesCrmView user={user} initialEntityKey={assistantDestination?.module === 'crm' ? assistantDestination.entity : undefined} onDataMutated={() => void refreshNotificationBadge()} />}

          {activeView !== 'crm' && CRUD_MODULES.includes(activeView as ModuleKey) && user.allowedModules.includes(activeView as ModuleKey) && (
            <BizModuleView
              moduleKey={activeView as ModuleKey}
              companyName={company.name}
              initialEntityKey={assistantDestination?.module===activeView ? assistantDestination.entity : undefined}
              userRole={user.role}
              onDataMutated={() => void refreshNotificationBadge()}
            />
          )}
        </main>
        </div>
      </div>

      <ContactPaymentModal
        isOpen={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
      />

      <CommandPaletteModal
        isOpen={cmdPaletteOpen}
        onClose={() => setCmdPaletteOpen(false)}
        onNavigate={(mod) => {
          setActiveView(mod as WorkspaceView);
          setCmdPaletteOpen(false);
        }}
      />
    </div>
  );
}
