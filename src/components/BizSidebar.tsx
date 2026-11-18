import {
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Globe,
  HardHat,
  Headphones,
  LogOut,
  MessageSquare,
  Package,
  Pencil,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { MODULE_REGISTRY } from '../config/moduleRegistry';
import type { Company, ModuleKey, UserProfile, UserRole } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { CipherLogo } from './CipherLogo';

export type WorkspaceView = ModuleKey | 'team' | 'verticals' | 'integrations' | 'chat';

export const isExternalRole = (role: UserRole) =>
  ['broker', 'buyer', 'site_engineer', 'vendor_subcontractor', 'architect_consultant'].includes(role);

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
  onUpdateCompany?: (patch: Partial<Company>) => void;
}

const icons: Record<ModuleKey, typeof BarChart3> = {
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

const labels: Record<ModuleKey, string> = {
  analytics: 'Overview',
  assistant: 'AI Workspace',
  crm: 'Sales & CRM',
  finance: 'Finance & Invoicing',
  hr: 'People & HR',
  inventory: 'Inventory & Stock',
  projects: 'Projects & Tasks',
  support: 'Support Desk',
  recruitment: 'Recruitment',
  automation: 'Automations',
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
  onUpdateCompany,
}: BizSidebarProps) {
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState(company.name);
  const [renaming, setRenaming] = useState(false);

  const external = isExternalRole(user.role);
  const industryLabel =
    company.industryVertical === 'real_estate'
      ? 'Real Estate Hub'
      : company.industryVertical === 'construction'
        ? 'Construction Hub'
        : 'Industry Solutions';

  const IndustryIcon =
    company.industryVertical === 'construction' ? HardHat : Building2;

  const initials = user.fullName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navigate = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const renderContent = (isMobile: boolean) => {
    const isCompact = collapsed && !isMobile;

    const renderNavLink = (
      view: WorkspaceView,
      label: string,
      Icon: typeof BarChart3,
      badgeText?: string
    ) => {
      const isActive = activeView === view;
      return (
        <button
          key={view}
          type="button"
          onClick={() => navigate(view)}
          aria-current={isActive ? 'page' : undefined}
          title={isCompact ? label : undefined}
          className={`w-full group relative flex items-center gap-3 px-3 py-2.5 min-h-11 rounded-xl text-base font-semibold transition-all cursor-pointer ${
            isActive
              ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
              : 'text-slate-600 hover:text-purple-900 hover:bg-purple-50/60'
          }`}
        >
          <Icon
            className={`w-5 h-5 shrink-0 transition-colors ${
              isActive
                ? 'text-white'
                : 'text-slate-400 group-hover:text-purple-600'
            }`}
          />
          {!isCompact && (
            <span className="truncate flex-1 text-left">{label}</span>
          )}
          {!isCompact && badgeText && (
            <span className={`text-xs font-mono font-semibold px-2 py-0.5 rounded ${
              isActive
                ? 'bg-white/20 text-white'
                : 'bg-purple-50 text-purple-700 border border-purple-200/50'
            }`}>
              {badgeText}
            </span>
          )}
        </button>
      );
    };

    return (
      <div className="h-full flex flex-col justify-between bg-white/90 backdrop-blur-xl text-slate-900 select-none overflow-hidden">
        {/* Brand & Workspace Switcher */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className={`px-4 flex items-center justify-between border-b border-slate-200/60 shrink-0 ${
            isCompact ? 'h-20 flex-col justify-center items-center gap-1.5 px-2 py-2' : 'h-16'
          }`}>
            <div className={`flex items-center gap-2.5 min-w-0 ${isCompact ? 'justify-center' : ''}`}>
              <CipherLogo className="w-8 h-8 shrink-0" />
              {!isCompact && (
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm tracking-tight text-slate-900 font-display">
                      Cipher<span className="rainbow-text">Suite</span>
                    </span>
                    <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded-full bg-gradient-to-r from-pink-100 via-purple-100 to-sky-100 text-purple-700 border border-purple-200/50 shadow-2xs">
                      AURA
                    </span>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={isMobile ? onCloseMobile : onToggleCollapse}
              aria-label={
                isMobile
                  ? 'Close navigation'
                  : isCompact
                    ? 'Expand navigation rail'
                    : 'Collapse navigation rail'
              }
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              {isMobile ? (
                <X className="w-4 h-4" />
              ) : isCompact ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Tenant Context Pill */}
          <div className="p-3 border-b border-slate-100 shrink-0">
            <div
              className={`rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 flex items-center gap-2.5 ${
                isCompact ? 'justify-center p-2' : ''
              }`}
            >
              <div className="relative shrink-0">
                <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-extrabold text-xs flex items-center justify-center shadow-2xs">
                  {company.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>
              {!isCompact && (
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs sm:text-sm text-slate-900 truncate flex items-center justify-between gap-1">
                    <span className="truncate">{company.name}</span>
                    {user.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewCompanyName(company.name);
                          setRenameModalOpen(true);
                        }}
                        title="Rename Workspace"
                        className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="text-xs font-mono text-slate-600 truncate flex items-center gap-1.5 mt-0.5">
                    <span className="font-bold text-blue-700 bg-blue-50 px-1 py-0.2 rounded border border-blue-200/60">
                      {company.currency || 'USD'}
                    </span>
                    <span>·</span>
                    <span className="truncate">{industryLabel}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Links */}
          <nav
            aria-label={external ? 'Stakeholder Portal Navigation' : 'Enterprise Modules'}
            className="p-3 space-y-4 flex-1 overflow-y-auto min-h-0 scrollbar-thin"
          >
            {!external && (
              <div className="space-y-1">
                {!isCompact && (
                  <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-600 mt-2 mb-2">
                    Intelligence
                  </p>
                )}
                {(['analytics', 'assistant'] as ModuleKey[])
                  .filter((key) => user.allowedModules.includes(key))
                  .map((key) =>
                    renderNavLink(
                      key,
                      labels[key],
                      icons[key],
                      key === 'assistant' ? 'AI' : undefined
                    )
                  )}
              </div>
            )}

            {!external && (
              <div className="space-y-1">
                {!isCompact && (
                  <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-600 mt-2 mb-2">
                    Operations
                  </p>
                )}
                {MODULE_REGISTRY.filter(
                  (mod) =>
                    mod.group === 'operations' &&
                    user.allowedModules.includes(mod.key)
                ).map((mod) =>
                  renderNavLink(
                    mod.key,
                    company.terminologyMap?.[mod.key] || labels[mod.key],
                    icons[mod.key]
                  )
                )}
              </div>
            )}

            <div className="space-y-1">
              {!isCompact && (
                <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-600 mt-2 mb-2">
                  Industry Solutions
                </p>
              )}
              {renderNavLink('verticals', industryLabel, IndustryIcon)}
            </div>

            {!external && (
              <div className="space-y-1">
                {!isCompact && (
                  <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-600 mt-2 mb-2">
                    Collaboration
                  </p>
                )}
                {renderNavLink('chat', 'Team Chat', MessageSquare)}
              </div>
            )}

            {!external && (
              <div className="space-y-1">
                {!isCompact && (
                  <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-600 mt-2 mb-2">
                    Governance
                  </p>
                )}
                {user.allowedModules.includes('automation') &&
                  renderNavLink('automation', 'Automations', Workflow)}
                {renderNavLink('integrations', 'Integrations & Vault', ShieldCheck)}
                {user.role === 'admin' &&
                  user.allowedModules.includes('automation') &&
                  renderNavLink('team', 'Team & Access', Users)}
              </div>
            )}
          </nav>
        </div>

        {/* Footer User & Product Links */}
        <div className="p-3 border-t border-slate-200/80 space-y-2 shrink-0 bg-white/95">
          {onViewLanding && (
            <button
              type="button"
              onClick={onViewLanding}
              title={isCompact ? 'Product Landing' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer ${
                isCompact ? 'justify-center' : ''
              }`}
            >
              <Globe className="w-4 h-4 text-slate-500 shrink-0" />
              {!isCompact && <span>Product Overview</span>}
            </button>
          )}

          <div
            className={`p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center justify-between gap-2.5 ${
              isCompact ? 'flex-col p-1.5' : ''
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0 border border-blue-200/60">
                {initials}
              </span>
              {!isCompact && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {user.fullName}
                  </div>
                  <div className="text-xs text-slate-600 capitalize truncate">
                    {user.role.replaceAll('_', ' ')}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Persistent Sidebar - Fixed to Left Viewport */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ease-in-out border-r border-white/80 bg-white/80 backdrop-blur-xl shadow-xs z-30 fixed left-0 top-0 bottom-0 h-screen ${
          collapsed ? 'w-[74px]' : 'w-[var(--app-sidebar-width)]'
        }`}
      >
        <div className="h-full w-full">{renderContent(false)}</div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10 animate-slide-right">
            {renderContent(true)}
          </div>
        </div>
      )}

      {/* Rename Workspace Modal */}
      {renameModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-workspace-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="rename-workspace-modal-title" className="font-bold text-sm text-slate-900">
                Rename Enterprise Workspace
              </h3>
              <button
                type="button"
                onClick={() => setRenameModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label htmlFor="rename-workspace-input" className="block text-xs font-bold text-slate-700 mb-1">
                Company / Workspace Name
              </label>
              <input
                id="rename-workspace-input"
                type="text"
                value={newCompanyName}
                autoFocus
                onChange={(e) => setNewCompanyName(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRenameModalOpen(false)}
                className="px-3 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newCompanyName.trim() || renaming}
                onClick={async () => {
                  setRenaming(true);
                  try {
                    const res = await apiRequest<{ ok: boolean; name: string }>('/api/verticals/config', {
                      method: 'PUT',
                      body: JSON.stringify({ companyName: newCompanyName.trim() }),
                    });
                    const updatedName = res.name || newCompanyName.trim();
                    if (onUpdateCompany) onUpdateCompany({ name: updatedName });
                    setRenameModalOpen(false);
                  } catch (err) {
                    alert((err as Error).message);
                  } finally {
                    setRenaming(false);
                  }
                }}
                className="px-3.5 h-8 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 transition-colors shadow-2xs cursor-pointer"
              >
                {renaming ? 'Saving…' : 'Save Name'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
