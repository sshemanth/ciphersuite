import {
  BarChart3,
  Bot,
  Briefcase,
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
import { Company, ModuleKey, UserProfile } from '../types/bizsuite';
import { CipherLogo } from './CipherLogo';

export type WorkspaceView = ModuleKey | 'team';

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

  const handleNav = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const renderRail = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;
    return (
      <div className="flex flex-col h-full bg-[#0F2A4A] text-white select-none">
        {/* Brand Header */}
        <div
          className={`flex items-center h-16 border-b border-white/10 shrink-0 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CipherLogo className="w-8 h-8" />
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="font-display font-semibold text-[16px] tracking-tight text-white block truncate">
                  Cipher<span className="text-[#38BDF8]">Suite</span>
                </span>
                <span className="font-mono text-[11px] text-[#7A92B7] block truncate">
                  {company.name}
                </span>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded text-white/70 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
              className="hidden md:flex items-center justify-center w-7 h-7 rounded text-[#B0C8F0] hover:text-white hover:bg-white/10"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Dynamic Module Navigation */}
        <nav
          aria-label="Department Modules"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          {groups.map((group) => {
            const items = permittedModules.filter((m) => m.group === group.id);
            const showTeamLink = group.id === 'governance' && user.role === 'admin';
            if (items.length === 0 && !showTeamLink) return null;

            return (
              <div key={group.id} className="space-y-1">
                {!isCollapsed && (
                  <p className="px-3 pb-1 font-mono text-[11px] font-medium text-[#7A92B7]">
                    {group.label}
                  </p>
                )}
                {items.map((mod) => {
                  const Icon = MODULE_ICONS[mod.key];
                  const active = activeView === mod.key;
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      onClick={() => handleNav(mod.key)}
                      aria-current={active ? 'page' : undefined}
                      title={isCollapsed ? mod.label : undefined}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 h-9 text-[13px] font-medium transition-all relative ${
                        isCollapsed ? 'justify-center px-0' : ''
                      } ${
                        active
                          ? 'bg-gradient-to-r from-[#0284C7]/20 to-[#0284C7]/5 text-white font-semibold shadow-inner'
                          : 'text-[#D4E3FF]/75 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {active && !isCollapsed && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]" />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          active ? 'text-[#38BDF8] scale-105' : 'text-[#7A92B7]'
                        }`}
                        aria-hidden="true"
                      />
                      {!isCollapsed && (
                        <span className="whitespace-nowrap truncate">{mod.label}</span>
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
                        ? 'bg-gradient-to-r from-[#0284C7]/20 to-[#0284C7]/5 text-white font-semibold shadow-inner'
                        : 'text-[#D4E3FF]/75 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {activeView === 'team' && !isCollapsed && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]" />
                    )}
                    <Users
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        activeView === 'team' ? 'text-[#38BDF8] scale-105' : 'text-[#7A92B7]'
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

        {/* Operator Profile & Sign Out */}
        <div className="border-t border-white/10 p-3.5 shrink-0 space-y-2.5">
          {onViewLanding && !isCollapsed && (
            <button
              type="button"
              onClick={onViewLanding}
              className="w-full h-8 px-3 rounded border border-white/15 text-xs font-medium text-[#D4E3FF] hover:text-white hover:bg-white/10 transition-colors text-left"
            >
              Product overview
            </button>
          )}
          <div className={`flex items-center gap-2.5 ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-full bg-[#186777] text-white font-display font-semibold text-xs flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                {initials}
              </div>
              {!isCollapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
                  <p className="font-mono text-[11px] text-[#B0C8F0] truncate">
                    {user.role} · {user.allowedModules.length} modules
                  </p>
                </div>
              )}
            </div>
            {!isCollapsed && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                title="Sign out"
                className="p-2 rounded text-[#B0C8F0] hover:text-white hover:bg-white/10 shrink-0"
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
            className="fixed inset-0 bg-[#0F2A4A]/40"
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
