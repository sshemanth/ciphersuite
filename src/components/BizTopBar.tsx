import {
  Bell,
  Check,
  CheckCircle2,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getModuleDefinition } from '../config/moduleRegistry';
import { Company, ModuleKey, NotificationItem, SearchResultItem } from '../types/bizsuite';
import { formatNotificationTime } from '../utils/format';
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

  const seenNotifications = useRef<Set<string> | null>(null);
  const [messageToast, setMessageToast] = useState<NotificationItem | null>(null);
  const [desktopPermission, setDesktopPermission] = useState(() => typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const viewTitle =
    activeView === 'chat'
      ? 'Team Chat'
      : activeView === 'team'
      ? 'Team & Access'
      : activeView === 'integrations'
      ? 'Integrations & Vault'
      : activeView === 'verticals'
      ? (company.industryVertical === 'real_estate'
          ? 'Real Estate Hub'
          : company.industryVertical === 'construction'
          ? 'Construction Hub'
          : 'Industry Solutions Hub')
      : activeView === 'analytics'
      ? 'Executive Overview'
      : activeView === 'assistant'
      ? 'AI Workspace'
      : getModuleDefinition(activeView as ModuleKey)?.shortLabel ?? 'Workspace';

  // Global keyboard shortcut for search (⌘K / Ctrl+K) and Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'chat' && (e.metaKey || e.ctrlKey) && e.key === 'k') {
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
  }, [searchResults.length, activeView]);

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
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      const incoming = res.notifications.filter(n => !n.isRead && n.moduleKey === 'chat' && seenNotifications.current && !seenNotifications.current.has(n.id));
      seenNotifications.current = new Set(res.notifications.map(n => n.id));
      if (incoming.length) {
        const latest = incoming[0]; setMessageToast(latest);
        if (document.visibilityState === 'hidden' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
          const notification = new Notification(latest.title, {body:latest.message,tag:latest.chatRoomId});
          notification.onclick = () => { window.focus(); void handleMarkOneRead(latest); notification.close(); };
          } catch { /* Browser may disallow desktop notifications; keep the in-app alert. */ }
        }
      }
      setNotifications(res.notifications);
      onUnreadCountChange(res.unreadCount ?? res.notifications.filter((n) => !n.isRead).length);
    } catch {
      // Ignore transient fetch errors
    }
  };

  useEffect(() => {
    let stopped = false;
    seenNotifications.current = null; setNotifications([]); setMessageToast(null);
    const refresh = () => { if (!stopped) void loadNotifications(); };
    refresh(); const timer = setInterval(refresh, 3000);
    window.addEventListener('focus', refresh);
    window.addEventListener('chat-read', refresh);
    return () => { stopped = true; clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('chat-read', refresh); };
  }, [company.id]);
  useEffect(() => { if (!messageToast) return; const timer = setTimeout(() => setMessageToast(null), 7000); return () => clearTimeout(timer); }, [messageToast]);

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
      onUnreadCountChange(Math.max(0, unreadCount - 1));
    }
    setNotifOpen(false);
    if (item.chatRoomId) {
      sessionStorage.setItem(`chat-open-${company.id}`, item.chatRoomId);
      window.dispatchEvent(new CustomEvent('chat-open', {detail:{roomId:item.chatRoomId}}));
    }
    setMessageToast(null);
    onSelectView(item.moduleKey);
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/80 backdrop-blur-xl border-b border-white/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 transition-all shadow-xs">
      {messageToast && <div role="status" aria-live="polite" className="fixed right-4 top-20 z-50 flex w-80 rounded-xl border border-indigo-200 bg-white p-4 shadow-lg"><button className="min-w-0 flex-1 text-left" onClick={() => void handleMarkOneRead(messageToast)}><span className="block text-sm font-semibold text-slate-900">{messageToast.title}</span><span className="block truncate text-xs text-slate-600">{messageToast.message}</span></button><button aria-label="Dismiss message alert" className="ml-2" onClick={() => setMessageToast(null)}><X size={16}/></button></div>}
      {/* Left: Mobile Toggle & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open mobile navigation menu"
          className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2.5 text-xs sm:text-sm min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-white/80 border border-purple-200/50 text-xs font-semibold text-slate-800 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 shrink-0" title="Live Tenant Partition" />
            <span className="truncate font-bold text-slate-900">{company.name}</span>
            <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded-full bg-gradient-to-r from-pink-100 via-purple-100 to-sky-100 text-purple-700 border border-purple-200/50 shrink-0">
              {company.currency || 'USD'}
            </span>
          </div>

          <span className="text-slate-400 font-semibold select-none" aria-hidden="true">
            /
          </span>

          <span className="text-slate-900 font-extrabold text-xs sm:text-sm tracking-tight truncate font-display">
            {viewTitle}
          </span>
        </nav>
      </div>

      {/* Center: Global Tenant Search with ⌘K Badge */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="relative hidden sm:block w-64 md:w-80 lg:w-96">
          <Search
            className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
            placeholder="Search records, invoices, deals…"
            className="w-full h-9 pl-9.5 pr-14 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-500 transition-all focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 shadow-2xs"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 p-0.5 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden md:inline-flex items-center gap-0.5 px-2 py-0.5 rounded border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-600 shadow-2xs pointer-events-none">
              <span className="text-xs">⌘</span>K
            </kbd>
          )}

          {/* Search Dropdown Popover */}
          {searchOpen && searchTerm.trim() && (
            <div className="absolute right-0 mt-2 w-96 rounded-2xl bg-white border border-slate-200 shadow-2xl z-40 overflow-hidden animate-fade-in">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-slate-900">
                  Matches ({searchResults.length})
                </span>
                <span className="text-xs text-slate-600">
                  Press <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-xs">esc</kbd> to dismiss
                </span>
              </div>
              {searchResults.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-xs font-bold text-slate-800">No records found matching "{searchTerm}"</p>
                  <p className="text-xs text-slate-500 mt-1">Try searching by client name, invoice number, or project title</p>
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {searchResults.map((item) => (
                    <button
                      key={`${item.moduleKey}-${item.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchTerm('');
                        onSelectView(item.moduleKey);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-blue-50/60 transition-colors group cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-blue-700 truncate">
                          {item.title}
                        </span>
                        <span className="font-mono text-xs uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-100/70 text-blue-800 font-bold shrink-0">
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

        {/* Zero-Knowledge Vault Status Pill */}
        <div className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 border border-purple-200/50 text-xs font-semibold text-purple-900 shadow-2xs">
          <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
          <span className="text-xs">Zero-Knowledge Vault</span>
        </div>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={handleToggleNotif}
            aria-label="View notifications"
            className="relative w-9 h-9 rounded-xl border border-white/90 bg-white/85 hover:bg-white flex items-center justify-center text-slate-700 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
          >
            <Bell className="w-4 h-4 text-slate-600" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 text-white font-mono text-xs font-bold flex items-center justify-center ring-2 ring-white shadow-xs">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-2xl z-40 overflow-hidden animate-fade-in">
              <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">Notifications</h4>
                  <p className="text-xs text-slate-600">
                    {unreadCount > 0 ? `${unreadCount} unread alerts` : 'All caught up'}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {desktopPermission !== 'unsupported' && desktopPermission !== 'granted' && <button className="w-full border-b border-slate-200 p-3 text-left text-xs text-indigo-700" onClick={async () => { const permission = await Notification.requestPermission(); setDesktopPermission(permission); }}>Enable desktop notifications{desktopPermission === 'denied' ? ' (allow notifications in browser settings)' : ''}</button>}
                {notifications.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                    <p className="text-xs font-bold text-slate-800">No active notifications</p>
                    <p className="text-xs text-slate-600">
                      You are completely up to date across all company modules.
                    </p>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleMarkOneRead(item)}
                      className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors flex items-start gap-3 cursor-pointer ${
                        !item.isRead ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                          !item.isRead ? 'bg-blue-600' : 'bg-transparent'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {item.title}
                          </span>
                          <span className="text-xs font-mono text-slate-500 shrink-0">
                            {formatNotificationTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5 line-clamp-2">
                          {item.message}
                        </p>
                      </div>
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
