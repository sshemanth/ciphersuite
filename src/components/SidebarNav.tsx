import {
  BarChart3,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  X,
} from 'lucide-react';
import { NavScreen } from '../types/operations';

interface SidebarNavProps {
  activeScreen: NavScreen;
  onSelectScreen: (screen: NavScreen) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingCount: number;
}

const NAV_ITEMS: Array<{
  id: NavScreen;
  label: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Executive Overview', Icon: LayoutDashboard },
  { id: 'approvals', label: 'Financial Workflows', Icon: CheckSquare },
  { id: 'resources', label: 'Resource Allocation', Icon: Layers },
  { id: 'analytics', label: 'Operational Analytics', Icon: BarChart3 },
];

export function SidebarNav({
  activeScreen,
  onSelectScreen,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  pendingCount,
}: SidebarNavProps) {
  const handleNavigate = (screen: NavScreen) => {
    onSelectScreen(screen);
    onCloseMobile();
  };

  const railContent = (isMobileDrawer: boolean) => {
    const isCollapsed = !isMobileDrawer && collapsed;
    return (
      <div className="flex flex-col h-full bg-[#0F2A4A] text-white select-none">
        {/* Brand lockup */}
        <div
          className={`flex items-center h-16 border-b border-white/10 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded bg-[#186777] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            {!isCollapsed && (
              <span className="font-display font-bold text-[17px] tracking-tight text-white whitespace-nowrap truncate">
                Meridian Ops
              </span>
            )}
          </div>
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded text-white/70 hover:text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
              className="hidden md:flex items-center justify-center w-7 h-7 rounded text-[#B0C8F0] hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-white"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav aria-label="Primary Workspace Navigation" className="flex-1 px-3 py-5 space-y-1.5">
          {!isCollapsed && (
            <p className="px-3 pb-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A92B7]">
              Governance Suite
            </p>
          )}
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeScreen === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                aria-current={isActive ? 'page' : undefined}
                title={isCollapsed ? label : undefined}
                className={`w-full flex items-center gap-3 rounded px-3 h-10 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white ${
                  isCollapsed ? 'justify-center px-0' : 'justify-between'
                } ${
                  isActive
                    ? 'bg-[#00152F] text-white'
                    : 'text-[#D4E3FF]/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#A5EAFD]' : 'text-[#7A92B7]'
                    }`}
                    aria-hidden="true"
                  />
                  {!isCollapsed && <span className="whitespace-nowrap truncate">{label}</span>}
                </span>
                {!isCollapsed && id === 'approvals' && pendingCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded bg-[#D97736] text-white shrink-0">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Operator profile */}
        <div className="border-t border-white/10 p-4">
          <div className={`flex items-center gap-3 ${isCollapsed ? 'justify-center' : ''}`}>
            <div
              className="w-9 h-9 rounded-full bg-[#186777] text-white font-display font-semibold text-xs flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              ER
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">Elena Rostova</p>
                <p className="text-xs text-[#B0C8F0] truncate">Chief Operating Officer</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Persistent Desktop / Collapsible Rail */}
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-200 border-r border-[#00152F] ${
          collapsed ? 'w-16' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{railContent(false)}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation Drawer">
          <div
            className="fixed inset-0 bg-[#0F2A4A]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[260px] max-w-[82vw] h-full shadow-2xl">
            {railContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
