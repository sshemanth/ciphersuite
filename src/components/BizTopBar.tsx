import { Bell, Check, Menu, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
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

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const viewTitle =
    activeView === 'team'
      ? 'Team & Access'
      : getModuleDefinition(activeView as ModuleKey)?.label ?? 'Workspace';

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
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden inline-flex items-center justify-center w-10 h-10 -ml-2 rounded text-[#0F2A4A] hover:bg-[#F1F5F9] shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden lg:inline text-[#5A6578] whitespace-nowrap truncate max-w-[180px]">
            {company.name}
          </span>
          <span className="hidden lg:inline text-[#CBD5E1]" aria-hidden="true">
            /
          </span>
          <span className="font-display font-semibold text-[#111C2C] text-[15px] sm:text-[17px] truncate">
            {viewTitle}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {/* Global Tenant Search */}
        <div className="relative hidden sm:block w-56 md:w-72">
          <Search
            className="w-4 h-4 text-[#5A6578] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="global-tenant-search" className="sr-only">
            Search permitted company records
          </label>
          <input
            id="global-tenant-search"
            type="text"
            value={searchTerm}
            onFocus={() => {
              if (searchResults.length > 0) setSearchOpen(true);
            }}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search company records..."
            className="w-full h-9 pl-8 pr-3 rounded border border-[#CBD5E1] bg-white text-xs text-[#111C2C] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1E6B7B]/30 focus:border-[#1E6B7B]"
          />

          {searchOpen && searchTerm.trim() && (
            <div className="absolute right-0 mt-1.5 w-80 ep-popover z-40 overflow-hidden">
              <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.04em] text-[#5A6578]">
                  Search Results ({searchResults.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="text-xs text-[#5A6578] hover:text-[#111C2C]"
                >
                  Close
                </button>
              </div>
              {searchResults.length === 0 ? (
                <p className="p-4 text-xs text-[#5A6578]">No matching records found.</p>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0]">
                  {searchResults.map((item) => (
                    <button
                      key={`${item.moduleKey}-${item.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchTerm('');
                        onSelectView(item.moduleKey);
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-[#F8FAFC] transition-colors"
                    >
                      <div className="text-xs font-semibold text-[#111C2C] truncate">
                        {item.title}
                      </div>
                      <div className="font-mono text-[10px] text-[#5A6578] mt-0.5">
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
            className="relative inline-flex items-center justify-center w-9 h-9 rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F2A4A] transition-colors"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97736] text-white font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-80 sm:w-96 ep-popover z-40 overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#5A6578]">
                  Notifications
                </span>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#186777] hover:text-[#0F2A4A]"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                {notifications.length === 0 ? (
                  <p className="p-5 text-xs text-[#5A6578] text-center">
                    No notifications recorded yet.
                  </p>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleMarkOneRead(item)}
                      className={`w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors ${
                        item.isRead ? 'opacity-70' : 'bg-[#F0F3FF]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111C2C]">
                          {item.title}
                        </span>
                        <span className="font-mono text-[10px] text-[#5A6578] shrink-0">
                          {item.moduleKey}
                        </span>
                      </div>
                      <p className="text-xs text-[#43474E] mt-1 leading-snug">{item.message}</p>
                      <span className="block font-mono text-[10px] text-[#74777F] mt-1">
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
