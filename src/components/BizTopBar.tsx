import { Bell, Check, Menu, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getModuleDefinition } from '../config/moduleRegistry';
import { Company, ModuleKey, NotificationItem, SearchResultItem } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { WorkspaceView } from './BizSidebar';

interface BizTopBarProps {
  company: Company;
  activeView: WorkspaceView;
  unreadCount: number;
  onSelectView: (view: WorkspaceView) => void;
  onOpenMobileMenu: () => void;
  onUnreadCountChange: (count: number) => void;
}

export function BizTopBar({
  company,
  activeView,
  unreadCount,
  onSelectView,
  onOpenMobileMenu,
  onUnreadCountChange,
}: BizTopBarProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const viewTitle =
    activeView === 'team'
      ? 'Team & Access'
      : activeView === 'integrations'
      ? 'Integrations & Security'
      : activeView === 'verticals'
      ? (company.industryVertical === 'real_estate'
          ? 'Real Estate Hub'
          : company.industryVertical === 'construction'
          ? 'Construction Hub'
          : 'Smart Scanner & AI Team')
      : getModuleDefinition(activeView as ModuleKey)?.label ?? 'Workspace';

  // Global keyboard shortcut for search (⌘K / Ctrl+K) and Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        if (searchResults.length > 0) setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchResults.length]);

  useEffect(() => {
    const q = searchTerm.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{ results: SearchResultItem[] }>(
          `/api/search?q=${encodeURIComponent(q)}`
        );
        setSearchResults(res.results);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadNotifications = async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(res.notifications);
      onUnreadCountChange(res.notifications.filter((n) => !n.isRead).length);
    } catch {
      // Ignore transient fetch errors
    }
  };

  const handleToggleNotif = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setSearchOpen(false);
    if (next) {
      void loadNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    onUnreadCountChange(0);
  };

  const handleMarkOneRead = async (item: NotificationItem) => {
    if (!item.isRead) {
      await apiRequest(`/api/notifications/${item.id}/read`, { method: 'POST' });
      const next = notifications.map((n) => (n.id === item.id ? { ...n, isRead: true } : n));
      setNotifications(next);
      onUnreadCountChange(next.filter((n) => !n.isRead).length);
    }
    setNotifOpen(false);
    onSelectView(item.moduleKey);
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-lg text-[#0F2A4A] hover:bg-[#F1F5F9] shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2.5 text-sm min-w-0">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/90 text-xs font-semibold text-slate-800 max-w-[240px] shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-100 shrink-0" title="Active Tenant" />
            <span className="truncate font-display font-medium text-slate-900">{company.name}</span>
            <span className="text-[10px] font-mono text-slate-500 font-bold px-1 py-0.2 rounded bg-white border border-slate-200 shrink-0">
              {company.currency || 'USD'}
            </span>
          </div>
          <span className="hidden sm:inline text-slate-400 font-medium select-none" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-bold text-slate-900 text-[16px] sm:text-[18px] tracking-tight truncate">
            {viewTitle}
          </h1>
        </nav>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* Global Tenant Search with Cmd+K hint */}
        <div className="relative hidden sm:block w-64 md:w-80">
          <Search
            className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="global-tenant-search" className="sr-only">
            Search permitted company records
          </label>
          <input
            ref={searchInputRef}
            id="global-tenant-search"
            type="text"
            value={searchTerm}
            onFocus={() => {
              if (searchResults.length > 0) setSearchOpen(true);
            }}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search records, accounts, invoices..."
            className="w-full h-9 pl-9 pr-14 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-500 transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 p-0.5"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden md:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 text-[10px] font-mono font-semibold text-slate-700 shadow-2xs pointer-events-none">
              <span className="text-xs">⌘</span>K
            </kbd>
          )}

          {searchOpen && searchTerm.trim() && (
            <div className="absolute right-0 mt-2 w-88 ep-popover z-40 overflow-hidden">
              <div className="px-3.5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#0F2A4A]">
                  Results ({searchResults.length})
                </span>
                <span className="text-[11px] text-[#64748B]">
                  Press <kbd className="px-1 py-0.5 rounded bg-white border border-[#CBD5E1]">esc</kbd> to close
                </span>
              </div>
              {searchResults.length === 0 ? (
                <div className="p-5 text-center">
                  <p className="text-xs font-semibold text-slate-700">No records found matching "{searchTerm}"</p>
                  <p className="text-xs text-slate-600 mt-1">Try searching by client name, invoice ID, or SKU</p>
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                  {searchResults.map((item) => (
                    <button
                      key={`${item.moduleKey}-${item.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchTerm('');
                        onSelectView(item.moduleKey);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-[#F0F3FF] transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111C2C] group-hover:text-[#0284C7] truncate">
                          {item.title}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] font-semibold shrink-0">
                          {item.moduleKey}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-slate-600 mt-0.5 truncate">
                        {item.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={handleToggleNotif}
            aria-label={`Notifications (${unreadCount} unread)`}
            className={`relative inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-all ${
              unreadCount > 0
                ? 'border-[#0284C7]/40 bg-[#F0F9FF] text-[#0284C7]'
                : 'border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F2A4A]'
            }`}
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs animate-pulse">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 ep-popover z-40 overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-display text-xs font-bold text-[#0F2A4A]">
                    Activity & Alerts
                  </span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-orange-100 text-[#EA580C] text-[10px] font-bold">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:text-[#0369A1] transition-colors"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-xs font-semibold text-slate-800">All caught up!</p>
                    <p className="text-xs text-slate-600 mt-1">No pending operational alerts</p>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleMarkOneRead(item)}
                      className={`w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors ${
                        item.isRead ? 'opacity-65' : 'bg-[#F0F9FF]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111C2C]">
                          {item.title}
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-[#0284C7] bg-[#E0F2FE] px-1.5 py-0.5 rounded shrink-0 uppercase">
                          {item.moduleKey}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 mt-1 leading-snug">{item.message}</p>
                      <span className="block font-mono text-[10px] text-slate-600 mt-1.5">
                        {item.createdAt}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
