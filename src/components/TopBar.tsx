import { Menu, Plus } from 'lucide-react';
import { NavScreen, QuarterPeriod } from '../types/operations';

interface TopBarProps {
  activeScreen: NavScreen;
  selectedQuarter: QuarterPeriod;
  onQuarterChange: (q: QuarterPeriod) => void;
  onOpenNewRequest: () => void;
  onOpenMobileMenu: () => void;
}

const SCREEN_BREADCRUMBS: Record<NavScreen, { section: string; title: string }> = {
  overview: { section: 'Meridian Operations', title: 'Executive Overview' },
  approvals: { section: 'Meridian Operations', title: 'Financial Workflows' },
  resources: { section: 'Meridian Operations', title: 'Resource Allocation' },
  analytics: { section: 'Meridian Operations', title: 'Operational Analytics' },
};

const QUARTERS: QuarterPeriod[] = ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'];

export function TopBar({
  activeScreen,
  selectedQuarter,
  onQuarterChange,
  onOpenNewRequest,
  onOpenMobileMenu,
}: TopBarProps) {
  const crumb = SCREEN_BREADCRUMBS[activeScreen];

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden inline-flex items-center justify-center w-10 h-10 -ml-2 rounded text-[#0F2A4A] hover:bg-[#F1F5F9] focus-visible:outline-2 focus-visible:outline-[#1E6B7B] shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-[#5A6578] whitespace-nowrap">{crumb.section}</span>
          <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
            /
          </span>
          <span className="font-display font-semibold text-[#111C2C] text-[15px] sm:text-[17px] truncate">
            {crumb.title}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <label htmlFor="fiscal-quarter-select" className="sr-only">
          Fiscal Quarter
        </label>
        <select
          id="fiscal-quarter-select"
          value={selectedQuarter}
          onChange={(e) => onQuarterChange(e.target.value as QuarterPeriod)}
          className="h-9 px-2 sm:px-3 rounded border border-[#CBD5E1] bg-white text-xs font-mono font-medium text-[#0F2A4A] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B] cursor-pointer"
        >
          {QUARTERS.map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onOpenNewRequest}
          aria-label="New Request"
          className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 rounded bg-[#0F2A4A] hover:bg-[#1B3E68] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2A4A]"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">New Request</span>
          <span className="sm:hidden">New</span>
        </button>
      </div>
    </header>
  );
}
