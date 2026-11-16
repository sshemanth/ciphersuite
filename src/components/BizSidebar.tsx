import {
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Headphones,
  LogOut,
  Package,
  Receipt,
  ShieldCheck,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { MODULE_REGISTRY } from '../config/moduleRegistry';
import { Company, ModuleKey, UserProfile, UserRole } from '../types/bizsuite';
import { getCurrencySymbol } from '../utils/format';
import { CipherLogo } from './CipherLogo';

export type WorkspaceView = ModuleKey | 'team' | 'verticals' | 'integrations';

export const isExternalRole = (role: UserRole) =>
  ['broker', 'buyer', 'site_engineer', 'vendor_subcontractor', 'architect_consultant'].includes(role);

const EXTERNAL_ROLE_LABELS: Record<string, string> = {
  broker: 'Channel Partner (Broker)',
  buyer: 'Allottee / Buyer',
  site_engineer: 'Site Engineer',
  vendor_subcontractor: 'Vendor / Subcontractor',
  architect_consultant: 'Architect / Consultant',
};

interface BizSidebarProps {
  company: Company;
  user: UserProfile;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onViewLanding?: () => void;
  onLogout: () => void;
}

const MODULE_ICONS: Record<ModuleKey, typeof BarChart3> = {
  analytics: BarChart3,
  assistant: Bot,
  crm: Briefcase,
  finance: Receipt,
  hr: Users,
  inventory: Package,
  projects: FolderKanban,
  support: Headphones,
  recruitment: UserCheck,
  automation: Workflow,
};

export function BizSidebar({
  company,
  user,
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onViewLanding,
  onLogout,
}: BizSidebarProps) {
  const permittedModules = MODULE_REGISTRY.filter((m) =>
    user.allowedModules.includes(m.key)
  );

  const groups: Array<{ id: 'intelligence' | 'operations' | 'governance'; label: string }> = [
    { id: 'intelligence', label: 'INTELLIGENCE' },
    { id: 'operations', label: 'DEPARTMENTS' },
    { id: 'governance', label: 'GOVERNANCE' },
  ];

  const initials = user.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const verticalNavLabel =
    company.industryVertical === 'real_estate'
      ? 'Real Estate Hub'
      : company.industryVertical === 'construction'
      ? 'Construction Hub'
      : 'Smart Scanner & AI Team';

  const handleNav = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const renderRail = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;
    return (
      <div className="flex flex-col h-full bg-[#F1F5F9] text-slate-900 select-none">
        {/* 1. Top Brand Bar */}
        <div
          className={`flex items-center h-16 border-b border-slate-200 bg-white shrink-0 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CipherLogo className="w-8 h-8 shrink-0" />
            {!isCollapsed && (
              <span className="font-display font-bold text-[18px] tracking-tight text-slate-900 block truncate">
                Cipher<span className="text-sky-600">Suite</span>
              </span>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
              className="hidden md:flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer transition-colors"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* 2. Dedicated Company & Category Card */}
        {!isCollapsed ? (
          <div className="mx-3 mt-3 mb-1 p-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-md bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
                <Building2 className="w-3.5 h-3.5" />
              </div>
              <span className="font-display font-bold text-xs text-slate-900 truncate" title={company.name}>
                {company.name}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
              <span
                className={`inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-bold rounded-md border ${
                  company.industryVertical === 'real_estate'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : company.industryVertical === 'construction'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {company.industryVertical === 'real_estate'
                  ? 'Real Estate'
                  : company.industryVertical === 'construction'
                  ? 'Construction'
                  : 'General Business'}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-bold rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                {company.currency || 'USD'} {getCurrencySymbol(company.currency)}
              </span>
            </div>
          </div>
        ) : (
          <div
            className="mx-2 mt-2 mb-1 p-2 rounded-lg bg-white border border-slate-200 shadow-2xs flex justify-center cursor-default"
            title={`${company.name} (${company.currency || 'USD'})`}
          >
            <Building2 className="w-4 h-4 text-slate-600" />
          </div>
        )}

        {/* Dynamic Module or External Portal Navigation */}
        {isExternalRole(user.role) ? (
          <nav
            aria-label="Stakeholder Portal Navigation"
            className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
          >
            <div className="space-y-1">
              {!isCollapsed && (
                <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  STAKEHOLDER PORTAL
                </p>
              )}
              <button
                type="button"
                onClick={() => handleNav('verticals')}
                aria-current={activeView === 'verticals' ? 'page' : undefined}
                title={isCollapsed ? verticalNavLabel : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3 h-9 text-[13px] font-medium transition-all relative ${
                  isCollapsed ? 'justify-center px-0' : ''
                } ${
                  activeView === 'verticals'
                    ? 'bg-[#0F2A4A] text-white font-semibold shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 font-medium'
                }`}
              >
                {activeView === 'verticals' && !isCollapsed && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-sky-400" />
                )}
                <Building2
                  className={`w-4 h-4 shrink-0 transition-transform ${
                    activeView === 'verticals' ? 'text-sky-300 scale-105' : 'text-slate-600'
                  }`}
                  aria-hidden="true"
                />
                {!isCollapsed && (
                  <span className="whitespace-nowrap truncate">{verticalNavLabel}</span>
                )}
              </button>
            </div>
          </nav>
        ) : (
          <nav
            aria-label="Department Modules"
            className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
          >
            {/* Industry Solutions entry for Internal ERP Staff */}
            <div className="space-y-1">
              {!isCollapsed && (
                <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  INDUSTRY SOLUTIONS
                </p>
              )}
              <button
                type="button"
                onClick={() => handleNav('verticals')}
                aria-current={activeView === 'verticals' ? 'page' : undefined}
                title={isCollapsed ? verticalNavLabel : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3 h-9 text-[13px] font-medium transition-all relative ${
                  isCollapsed ? 'justify-center px-0' : ''
                } ${
                  activeView === 'verticals'
                    ? 'bg-[#0F2A4A] text-white font-semibold shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 font-medium'
                }`}
              >
                {activeView === 'verticals' && !isCollapsed && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-sky-400" />
                )}
                <Building2
                  className={`w-4 h-4 shrink-0 transition-transform ${
                    activeView === 'verticals' ? 'text-sky-300 scale-105' : 'text-slate-600'
                  }`}
                  aria-hidden="true"
                />
                {!isCollapsed && (
                  <span className="whitespace-nowrap truncate">{verticalNavLabel}</span>
                )}
              </button>
            </div>

            {groups.map((group) => {
              const items = permittedModules.filter((m) => m.group === group.id);
              const showTeamLink = group.id === 'governance' && user.role === 'admin' && user.allowedModules.includes('automation');
              const showIntegrationsLink = group.id === 'governance' && !isExternalRole(user.role);
              if (items.length === 0 && !showTeamLink && !showIntegrationsLink) return null;

              return (
                <div key={group.id} className="space-y-1">
                  {!isCollapsed && (
                    <p className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {group.label}
                    </p>
                  )}
                  {items.map((mod) => {
                    const Icon = MODULE_ICONS[mod.key];
                    const active = activeView === mod.key;
                    const displayLabel = company.terminologyMap?.[mod.key] || mod.label;
                    return (
                      <button
                        key={mod.key}
                        type="button"
                        onClick={() => handleNav(mod.key)}
                        aria-current={active ? 'page' : undefined}
                        title={isCollapsed ? displayLabel : undefined}
                        className={`w-full flex items-center gap-3 rounded-lg px-3 h-9 text-[13px] font-medium transition-all relative ${
                          isCollapsed ? 'justify-center px-0' : ''
                        } ${
                          active
                            ? 'bg-[#0F2A4A] text-white font-semibold shadow-xs'
                            : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 font-medium'
                        }`}
                      >
                        {active && !isCollapsed && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-sky-400" />
                        )}
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            active ? 'text-sky-300 scale-105' : 'text-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                        {!isCollapsed && (
                          <span className="whitespace-nowrap truncate">{displayLabel}</span>
                        )}
                      </button>
                    );
                  })}

                  {showIntegrationsLink && (
                    <button
                      type="button"
                      onClick={() => handleNav('integrations')}
                      aria-current={activeView === 'integrations' ? 'page' : undefined}
                      title={isCollapsed ? 'Integrations & Security' : undefined}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 h-9 text-[13px] font-medium transition-all relative ${
                        isCollapsed ? 'justify-center px-0' : ''
                      } ${
                        activeView === 'integrations'
                          ? 'bg-[#0F2A4A] text-white font-semibold shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 font-medium'
                      }`}
                    >
                      {activeView === 'integrations' && !isCollapsed && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-sky-400" />
                      )}
                      <ShieldCheck
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          activeView === 'integrations' ? 'text-sky-300 scale-105' : 'text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                      {!isCollapsed && (
                        <span className="whitespace-nowrap truncate">Integrations &amp; Security</span>
                      )}
                    </button>
                  )}

                  {showTeamLink && (
                    <button
                      type="button"
                      onClick={() => handleNav('team')}
                      aria-current={activeView === 'team' ? 'page' : undefined}
                      title={isCollapsed ? 'Team & Access' : undefined}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 h-9 text-[13px] font-medium transition-all relative ${
                        isCollapsed ? 'justify-center px-0' : ''
                      } ${
                        activeView === 'team'
                          ? 'bg-[#0F2A4A] text-white font-semibold shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 font-medium'
                      }`}
                    >
                      {activeView === 'team' && !isCollapsed && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-sky-400" />
                      )}
                      <Users
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          activeView === 'team' ? 'text-sky-300 scale-105' : 'text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                      {!isCollapsed && (
                        <span className="whitespace-nowrap truncate">Team &amp; Access</span>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </nav>
        )}

        {/* Operator Profile & Sign Out */}
        <div className="border-t border-slate-200 p-3.5 shrink-0 space-y-2.5">
          {onViewLanding && !isCollapsed && (
            <button
              type="button"
              onClick={onViewLanding}
              className="w-full h-8 px-3 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:text-slate-950 hover:bg-slate-100 transition-colors text-left"
            >
              Product overview
            </button>
          )}
          <div className={`flex items-center gap-2.5 ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-full bg-slate-200 text-slate-900 font-display font-bold text-xs flex items-center justify-center shrink-0 border border-slate-300"
                aria-hidden="true"
              >
                {initials}
              </div>
              {!isCollapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{user.fullName}</p>
                  {isExternalRole(user.role) ? (
                    <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-300 truncate max-w-[170px]">
                      {EXTERNAL_ROLE_LABELS[user.role] || user.role}
                    </span>
                  ) : (
                    <p className="font-mono text-[11px] text-slate-600 font-semibold truncate">
                      {user.role} · {user.allowedModules.length} modules
                    </p>
                  )}
                </div>
              )}
            </div>
            {!isCollapsed && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                title="Sign out"
                className="p-2 rounded text-slate-600 hover:text-slate-950 hover:bg-slate-200 shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-200 border-r border-[#00152F] ${
          collapsed ? 'w-16' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderRail(false)}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="fixed inset-0 bg-[#F1F5F9]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[260px] max-w-[82vw] h-full shadow-2xl">
            {renderRail(true)}
          </div>
        </div>
      )}
    </>
  );
}
