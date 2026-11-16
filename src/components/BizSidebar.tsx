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

export type WorkspaceView = ModuleKey | 'team' | 'verticals';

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
    { id: 'intelligence', label: 'Intelligence' },
    { id: 'operations', label: 'Departments' },
    { id: 'governance', label: 'Governance' },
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
        {/* Brand Header */}
        <div
          className={`flex items-center h-16 border-b border-slate-200 shrink-0 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CipherLogo className="w-8 h-8" />
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="font-display font-bold text-[16px] tracking-tight text-slate-900 block truncate">
                  Cipher<span className="text-sky-600">Suite</span>
                </span>
                <span className="font-mono text-xs font-semibold text-slate-600 block truncate">
                  {company.name}
                </span>
                <span
                  className={`inline-block mt-0.5 px-1.5 py-0.5 text-[10px] font-mono font-bold rounded ${
                    company.industryVertical === 'real_estate'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : company.industryVertical === 'construction'
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-slate-200 text-slate-700 border border-slate-300'
                  }`}
                >
                  {company.industryVertical === 'real_estate'
                    ? 'Real Estate Suite'
                    : company.industryVertical === 'construction'
                    ? 'Construction Suite'
                    : 'General ERP'}
                  {` · ${company.currency || 'USD'} (${getCurrencySymbol(company.currency)})`}
                </span>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded text-slate-700 hover:text-slate-950 hover:bg-slate-200"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
              className="hidden md:flex items-center justify-center w-7 h-7 rounded text-slate-600 hover:text-slate-950 hover:bg-slate-200"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Dynamic Module or External Portal Navigation */}
        {isExternalRole(user.role) ? (
          <nav
            aria-label="Stakeholder Portal Navigation"
            className="flex-1 overflow-y-auto px-3 py-4 space-y-4"
          >
            <div className="space-y-1">
              {!isCollapsed && (
                <p className="px-3 pb-1 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Stakeholder Portal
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
                    ? 'bg-white text-blue-900 font-bold border border-slate-300 shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950 font-medium'
                }`}
              >
                {activeView === 'verticals' && !isCollapsed && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-blue-600" />
                )}
                <Building2
                  className={`w-4 h-4 shrink-0 transition-transform ${
                    activeView === 'verticals' ? 'text-blue-600 scale-105' : 'text-slate-600'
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
            className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
          >
            {/* Industry Verticals & Portals entry for Internal ERP Staff */}
            <div className="space-y-1">
              {!isCollapsed && (
                <p className="px-3 pb-1 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Industry Solutions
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
                    ? 'bg-white text-blue-900 font-bold border border-slate-300 shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950 font-medium'
                }`}
              >
                {activeView === 'verticals' && !isCollapsed && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-blue-600" />
                )}
                <Building2
                  className={`w-4 h-4 shrink-0 transition-transform ${
                    activeView === 'verticals' ? 'text-blue-600 scale-105' : 'text-slate-600'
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
              if (items.length === 0 && !showTeamLink) return null;

              return (
                <div key={group.id} className="space-y-1">
                  {!isCollapsed && (
                    <p className="px-3 pb-1 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600">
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
                            ? 'bg-white text-blue-900 font-bold border border-slate-300 shadow-xs'
                            : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950 font-medium'
                        }`}
                      >
                        {active && !isCollapsed && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-blue-600" />
                        )}
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            active ? 'text-blue-600 scale-105' : 'text-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                        {!isCollapsed && (
                          <span className="whitespace-nowrap truncate">{displayLabel}</span>
                        )}
                      </button>
                    );
                  })}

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
                          ? 'bg-white text-blue-900 font-bold border border-slate-300 shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-950 font-medium'
                      }`}
                    >
                      {activeView === 'team' && !isCollapsed && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-blue-600" />
                      )}
                      <Users
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          activeView === 'team' ? 'text-blue-600 scale-105' : 'text-slate-600'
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
