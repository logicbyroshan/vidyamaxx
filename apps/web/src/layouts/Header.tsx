import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Search,
  Calendar,
  ChevronDown,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  Languages,
  Building2,
  Bell,
  CheckCircle2,
  AlertCircle,
  Info,
  CheckCheck,
} from 'lucide-react';
import { getEffectiveUserRoles, useGlobalStore, type Notification } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { cn, VFBadge } from '@vidyafloww/ui';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import {
  API_ENDPOINTS,
  ROLES,
} from '@vidyafloww/constants';
import { isWorkspaceTargetAllowed } from '../lib/workspaceAccess';
import { useSchoolModuleSettings } from '../lib/schoolModules';

interface HeaderProps {
  onSearchClick: () => void;
}

export function Header({ onSearchClick }: HeaderProps) {
  const {
    activeSession,
    setActiveSession,
    academicSessions,
    academicSessionRecords,
    branches,
    activeBranchId,
    setActiveBranch,
    sidebarExpanded,
    toggleSidebar,
    setLanguage,
    addNotification,
    currentUser,
    activeMembership,
    memberships,
    notifications,
    responsibilities,
    teacherModules,
    executiveAccess,
    setNotificationsFromServer,
    markNotificationRead,
    markAllNotificationsRead,
  } = useGlobalStore();
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const [isSessionMenuOpen, setIsSessionMenuOpen] = React.useState(false);
  const [isBranchMenuOpen, setIsBranchMenuOpen] = React.useState(false);
  const [isNotifMenuOpen, setIsNotifMenuOpen] = React.useState(false);
  const sessionMenuRef = React.useRef<HTMLDivElement>(null);
  const branchMenuRef = React.useRef<HTMLDivElement>(null);
  const notifMenuRef = React.useRef<HTMLDivElement>(null);
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;
  const effectiveRoles = getEffectiveUserRoles(
    activeMembership,
    memberships,
    currentUser?.user_type,
  );
  const moduleScopeId = activeMembership?.school_id || currentUser?.active_school_id || 'platform';
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const needsModuleSettings = !isDemo && moduleScopeId !== 'platform';
  const moduleSettingsQuery = useSchoolModuleSettings(moduleScopeId);
  const moduleAccessKnown = !needsModuleSettings || moduleSettingsQuery.isSuccess;
  const disabledModules = isDemo ? [] : (moduleSettingsQuery.data?.disabled ?? []);
  const canOpenMessages = isWorkspaceTargetAllowed('/communication', {
    effectiveRoles,
    responsibilities,
    disabledModules,
    teacherModules,
    executiveAccess,
    moduleAccessKnown,
  });
  const isTeacherOnly = effectiveRoles.length === 1 && effectiveRoles[0] === ROLES.TEACHER;
  const isEndUser =
    effectiveRoles.length > 0 &&
    effectiveRoles.every((r) => r === ROLES.STUDENT || r === ROLES.PARENT);
  const isStaticSessionOrBranch = isTeacherOnly || isEndUser;

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sessionMenuRef.current && !sessionMenuRef.current.contains(event.target as Node)) {
        setIsSessionMenuOpen(false);
      }
      if (branchMenuRef.current && !branchMenuRef.current.contains(event.target as Node)) {
        setIsBranchMenuOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(event.target as Node)) {
        setIsNotifMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSessionMenuOpen(false);
        setIsBranchMenuOpen(false);
        setIsNotifMenuOpen(false);
      }
    };
    if (isSessionMenuOpen || isBranchMenuOpen || isNotifMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isSessionMenuOpen, isBranchMenuOpen, isNotifMenuOpen]);

  const sortedNotifications = React.useMemo(
    () => [...notifications].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [notifications],
  );
  const unreadNotifCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const handleToggleNotifMenu = () => {
    const nextOpen = !isNotifMenuOpen;
    setIsNotifMenuOpen(nextOpen);
    if (nextOpen && getAuthToken() && activeMembership?.school_id) {
      void apiClient
        .get(API_ENDPOINTS.NOTIFICATIONS.LIST)
        .then((res) => {
          const raw = res.data?.results ?? res.data?.data ?? [];
          if (Array.isArray(raw)) {
            const mapped: Notification[] = raw.map((n: Record<string, unknown>) => ({
              id: String(n.id),
              title: String(n.title ?? ''),
              description: n.description ? String(n.description) : undefined,
              type: (['success', 'error', 'warning', 'info'].includes(String(n.notification_type))
                ? String(n.notification_type)
                : 'info') as Notification['type'],
              read: Boolean(n.is_read),
              createdAt: n.created_at ? new Date(String(n.created_at)).getTime() : Date.now(),
              actionUrl: n.action_url ? String(n.action_url) : undefined,
              fromServer: true,
            }));
            setNotificationsFromServer(mapped);
          }
        })
        .catch(() => {});
    }
  };

  return (
    <header className="h-[56px] border-b border-slate-300 bg-white flex items-center justify-between gap-2 p-[8px] sticky top-0 z-20 shrink-0 select-none shadow-xs">
      {/* Left: Sidebar Toggle + Academic Session + Campus Branch */}
      <div className="flex items-center gap-1.5 min-w-0">
        {/* Sidebar Toggle */}
        <button
          onClick={toggleSidebar}
          aria-expanded={sidebarExpanded}
          aria-label={sidebarExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
          className="text-slate-800 rounded-[4px] bg-white hover:bg-orange-50 hover:text-primary border border-slate-300 hover:border-orange-400 transition-colors active:scale-95 outline-none cursor-pointer h-[32px] w-[32px] aspect-square flex items-center justify-center shadow-2xs shrink-0"
          title={sidebarExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
        >
          {sidebarExpanded
            ? <PanelLeftClose className="h-4 w-4 transition-transform duration-200" />
            : <PanelLeftOpen className="h-4 w-4 transition-transform duration-200" />}
        </button>

        <div className="h-5 w-px bg-slate-300 mx-0.5 shrink-0" />

        {isStaticSessionOrBranch ? (
          <div
            className="flex items-center gap-1.5 px-2.5 h-8 rounded-[4px] bg-slate-50 border border-slate-300 text-slate-900 shrink-0"
            title={isHindi ? 'वर्तमान एकेडमिक वर्ष' : 'Current Academic Year'}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="text-xs font-bold text-slate-900 font-mono">
              {activeSession}
            </span>
          </div>
        ) : (
        <div className="relative shrink-0" ref={sessionMenuRef}>
          <button
            onClick={() => setIsSessionMenuOpen(!isSessionMenuOpen)}
            className="flex items-center justify-between gap-1.5 px-2.5 h-[32px] rounded-[4px] bg-white hover:bg-orange-50 border border-slate-300 hover:border-orange-400 text-slate-900 shadow-2xs transition-colors cursor-pointer outline-none group"
            title={isHindi ? 'एकेडमिक वर्ष बदलें' : 'Switch Academic Year'}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="text-xs font-bold text-slate-900 font-mono">
              {activeSession}
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 text-slate-500 transition-transform duration-200", isSessionMenuOpen && "rotate-180")} />
          </button>

          {/* Custom Animated Dropdown Menu */}
          {isSessionMenuOpen && (
            <div className="absolute left-0 mt-2 w-56 rounded-[4px] border border-border bg-popover text-popover-foreground shadow-xl p-1.5 z-50 animate-scale-in space-y-1">
              <div className="px-2.5 py-1.5 border-b border-border/60 mb-1">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  {isHindi ? 'एकेडमिक वर्ष चुनें' : 'Academic Year'}
                </span>
              </div>
              {academicSessions.map((session) => {
                const isCurrent = session === activeSession;
                const rec = academicSessionRecords.find((r) => r.code === session);
                const isCurrentAY = rec ? rec.is_current : session === '2026-2027';
                return (
                  <button
                    key={session}
                    onClick={() => {
                      setActiveSession(session);
                      setIsSessionMenuOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between w-full px-2.5 py-1.5 rounded-[4px] text-sm transition-all cursor-pointer text-left font-semibold outline-none",
                      isCurrent
                        ? "bg-slate-100 text-foreground border border-border font-bold"
                        : "text-muted-foreground hover:text-foreground hover:bg-slate-50"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-4 flex items-center justify-center shrink-0">
                        {isCurrent ? (
                          <Check className="h-4 w-4 text-primary" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                        )}
                      </div>
                      <span className="font-mono text-xs">{session}</span>
                    </div>
                    {!isCurrentAY && (
                      <VFBadge variant="default" className="min-h-[22px] px-1.5 text-[11px] rounded-[4px]">
                        {isHindi ? 'आर्काइव्ड' : 'Archived'}
                      </VFBadge>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        )}

        {/* Campus Branch: hidden completely for Students & Parents; read-only for Teacher-only; switcher for Admin/Executive */}
        {!isEndUser && branches.length > 0 && activeBranch && (
          isTeacherOnly ? (
            <div
              className="flex items-center gap-1.5 px-2.5 h-8 rounded-[4px] bg-slate-50 border border-slate-300 text-slate-900 max-w-[200px]"
              title={activeBranch.name}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="text-xs font-bold truncate">{activeBranch.code} · {activeBranch.city}</span>
            </div>
          ) : (
          <div className="relative" ref={branchMenuRef}>
            <button
              onClick={() => setIsBranchMenuOpen(!isBranchMenuOpen)}
              className="flex items-center gap-1.5 px-2.5 h-[32px] rounded-[4px] bg-white hover:bg-orange-50 border border-slate-300 hover:border-orange-400 text-slate-900 shadow-2xs transition-all cursor-pointer outline-none max-w-[200px]"
              title="Switch Campus / Branch"
            >
              <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="text-xs font-bold truncate">{activeBranch.code} · {activeBranch.city}</span>
              <ChevronDown className={cn("h-3.5 w-3.5 text-slate-500 transition-transform duration-200 shrink-0", isBranchMenuOpen && "rotate-180")} />
            </button>
            {isBranchMenuOpen && (
              <div className="absolute left-0 mt-2 w-72 rounded-[4px] border border-border bg-popover text-popover-foreground shadow-xl p-1.5 z-50 space-y-1">
                <div className="px-2.5 py-1.5 border-b border-border/60 mb-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Campus Branch
                  </span>
                </div>
                {branches.map((br) => {
                  const selected = br.id === activeBranch.id;
                  return (
                    <button
                      key={br.id}
                      onClick={() => {
                        setActiveBranch(br.id);
                        setIsBranchMenuOpen(false);
                        addNotification({
                          title: 'Campus Switched',
                          description: `Now scoped to ${br.name} (${br.code}).`,
                          type: 'info',
                        });
                      }}
                      className={cn(
                        "flex items-center justify-between w-full px-2.5 py-1.5 rounded-[4px] text-xs transition-all cursor-pointer text-left",
                        selected ? "bg-slate-100 text-foreground border border-border font-bold" : "text-muted-foreground hover:text-foreground hover:bg-slate-50"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{br.name}</p>
                        <p className="text-[11px] text-slate-600">{br.code} · {br.city}</p>
                      </div>
                      {selected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          )
        )}
      </div>

      {/* Right: Search, Notifications & Language */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Global Search Button (Staff & Admin) */}
        {!isEndUser && (
        <button
          type="button"
          onClick={onSearchClick}
          className="relative text-slate-800 rounded-[4px] bg-white hover:bg-orange-50 hover:text-primary border border-slate-300 hover:border-orange-400 transition-colors outline-none cursor-pointer h-[32px] w-[32px] md:w-auto md:px-2.5 flex items-center justify-center gap-1.5 shadow-2xs group"
          title={isHindi ? "सर्च करें... (Ctrl+K)" : "Search students, faculty, records... (⌘K / Ctrl+K)"}
        >
          <Search className="h-3.5 w-3.5 transition-colors shrink-0" />
          <span className="hidden md:inline text-xs font-semibold text-slate-600 group-hover:text-primary">
            {isHindi ? 'खोजें...' : 'Search...'}
          </span>
          <kbd className="hidden lg:inline px-1 py-0.5 text-[9px] font-mono font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded">
            ⌘K
          </kbd>
        </button>
        )}

        {/* In-App Notifications Bell Popover */}
        <div className="relative shrink-0" ref={notifMenuRef}>
          <button
            type="button"
            onClick={handleToggleNotifMenu}
            aria-expanded={isNotifMenuOpen}
            aria-label={isHindi ? 'सूचनाएँ' : 'Notifications'}
            title={isHindi ? 'इन-ऐप सूचनाएँ' : 'In-App Notifications'}
            className={cn(
              'relative rounded-[4px] border transition-colors outline-none cursor-pointer h-[32px] w-[32px] aspect-square flex items-center justify-center shadow-sm group',
              isNotifMenuOpen
                ? 'bg-primary text-white border-orange-800'
                : 'bg-white hover:bg-orange-50 hover:text-primary text-slate-800 border-slate-300 hover:border-orange-400',
            )}
          >
            <Bell className="h-4 w-4 transition-colors" />
            {unreadNotifCount > 0 && (
              <span
                aria-label={`${unreadNotifCount} unread`}
                className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-[3px] bg-primary text-white text-[10px] font-bold font-mono leading-[1.2] flex items-center justify-center border border-white"
              >
                {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
              </span>
            )}
          </button>

          {isNotifMenuOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-[4px] border border-border bg-popover text-popover-foreground shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border bg-slate-50/70">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-foreground truncate">
                    {isHindi ? 'सूचनाएँ' : 'Notifications'}
                  </span>
                  {unreadNotifCount > 0 && (
                    <VFBadge variant="primary" className="min-h-[22px] px-1.5 text-[10px] rounded-[3px] font-mono">
                      {unreadNotifCount} {isHindi ? 'अपठित' : 'unread'}
                    </VFBadge>
                  )}
                </div>
                {unreadNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllNotificationsRead()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-border bg-white hover:bg-slate-100 text-[11px] font-semibold text-foreground cursor-pointer transition-colors"
                  >
                    <CheckCheck className="h-3 w-3 text-emerald-600" />
                    {isHindi ? 'सभी पढ़ें' : 'Mark all read'}
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-border/70">
                {sortedNotifications.length === 0 ? (
                  <div className="py-8 px-4 text-center space-y-1">
                    <Bell className="h-5 w-5 text-muted-foreground mx-auto" />
                    <p className="text-xs font-semibold text-foreground">
                      {isHindi ? 'कोई नया नोटिफिकेशन नहीं' : 'All Caught Up'}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {isHindi ? 'नई स्कूल सूचनाएँ यहाँ दिखाई देंगी।' : 'New school alerts and circulars will appear here.'}
                    </p>
                  </div>
                ) : (
                  sortedNotifications.slice(0, 10).map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => {
                        if (!item.read) markNotificationRead(item.id);
                        setIsNotifMenuOpen(false);
                        if (item.actionUrl) navigate({ to: item.actionUrl as '/' });
                      }}
                      className={cn(
                        'w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer',
                        !item.read ? 'bg-orange-50/70 hover:bg-orange-100/60' : 'bg-white hover:bg-slate-50',
                      )}
                    >
                      <span className="mt-0.5 shrink-0">
                        {item.type === 'success' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        ) : item.type === 'error' ? (
                          <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                        ) : item.type === 'warning' ? (
                          <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                        ) : (
                          <Info className="h-3.5 w-3.5 text-primary" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={cn(
                              'text-xs truncate',
                              !item.read ? 'font-bold text-foreground' : 'font-medium text-muted-foreground',
                            )}
                          >
                            {item.title}
                          </p>
                          {!item.read && (
                            <span className="h-1.5 w-1.5 rounded-[2px] bg-primary shrink-0" />
                          )}
                        </div>
                        {item.description && (
                          <p className="text-[11px] text-muted-foreground line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border bg-slate-50/70">
                {canOpenMessages ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsNotifMenuOpen(false);
                      navigate({ to: '/communication', search: { view: 'consent' } as never });
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    {isHindi ? 'सहमति प्राथमिकताएँ' : 'Consent Preferences'}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsNotifMenuOpen(false);
                    navigate({ to: '/' });
                  }}
                  className="text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {isHindi ? 'डैशबोर्ड पर देखें' : 'View on Dashboard'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Language Switch Button — Compact icon-only button */}
        <button
          onClick={() => {
            const nextLang = isHindi ? 'en' : 'hi';
            setLanguage(nextLang);
            if (getAuthToken()) {
              apiClient.patch(API_ENDPOINTS.AUTH.ME, { preferences: { language: nextLang } }).catch(() => {});
            }
            addNotification({
              title: nextLang === 'hi' ? 'लैंग्वेज चेंज की गई' : 'Language Changed',
              description: nextLang === 'hi' ? 'प्लेटफॉर्म लैंग्वेज हिन्दी (Anek Devanagari) सेट की गई।' : 'Platform language set to English (Anek Devanagari).',
              type: 'info',
            });
          }}
          className="relative text-slate-800 rounded-[4px] bg-white hover:bg-orange-50 hover:text-primary border border-slate-300 hover:border-orange-400 transition-colors outline-none cursor-pointer h-[32px] w-[32px] aspect-square flex items-center justify-center shadow-2xs group"
          title={isHindi ? "Switch to English" : "Switch to हिन्दी"}
          aria-label={isHindi ? "Switch to English" : "Switch to Hindi"}
        >
          <Languages className="h-4 w-4 transition-colors" />
        </button>
      </div>
    </header>
  );
}
