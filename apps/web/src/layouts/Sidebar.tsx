import * as React from 'react';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { cn, VFAvatar, VFDialog, VFButton } from '@vidyafloww/ui';
import {
  BarChart3,
  BookMarked,
  BookOpenCheck,
  Calendar,
  CalendarCheck,
  FileSpreadsheet,
  GraduationCap,
  Key,
  LayoutDashboard,
  LogOut,
  LucideIcon,
  MessageSquareWarning,
  School,
  Settings,
  Users,
  Vote,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TranslationKey } from '../lib/i18n';
import { apiClient } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';

interface NavItem {
  id: string;
  labelKey: TranslationKey;
  route: string;
  icon: LucideIcon;
}

interface NavGroup {
  id: string;
  labelKey?: TranslationKey;
  items: NavItem[];
}

const NAVIGATION_GROUPS: NavGroup[] = [
  {
    id: 'primary',
    items: [
      { id: 'dashboard', labelKey: 'nav.dashboard', route: '/', icon: LayoutDashboard },
    ],
  },
  {
    id: 'core',
    items: [
      { id: 'students', labelKey: 'nav.students', route: '/students', icon: GraduationCap },
      { id: 'attendance', labelKey: 'nav.attendance', route: '/attendance', icon: CalendarCheck },
      { id: 'timetable', labelKey: 'nav.timetable', route: '/timetable', icon: Calendar },
      { id: 'teachers', labelKey: 'nav.teachers', route: '/teachers', icon: Users },
    ],
  },
  {
    id: 'academics-group',
    items: [
      { id: 'academics', labelKey: 'nav.academics', route: '/academics', icon: School },
      { id: 'teaching', labelKey: 'nav.teaching', route: '/teaching', icon: BookOpenCheck },
      { id: 'homework', labelKey: 'nav.homework', route: '/homework', icon: BookMarked },
    ],
  },
  {
    id: 'admin-group',
    items: [
      { id: 'statistics', labelKey: 'nav.statistics', route: '/statistics', icon: BarChart3 },
      { id: 'operations', labelKey: 'nav.operations', route: '/operations', icon: BookOpenCheck },
      { id: 'complaints', labelKey: 'nav.complaints', route: '/complaints', icon: MessageSquareWarning },
      { id: 'surveys', labelKey: 'nav.surveys', route: '/surveys', icon: Vote },
      { id: 'reports', labelKey: 'nav.reports', route: '/reports', icon: FileSpreadsheet },
      { id: 'license', labelKey: 'nav.license', route: '/license', icon: Key },
      { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const { sidebarExpanded, activeSession, addNotification, currentUser, activeMembership, clearAuthSession } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const location = useLocation();
  const navigate = useNavigate();
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  const displayName = currentUser?.full_name || 'Authenticated User';
  const roleLabel = (activeMembership?.user_type || currentUser?.user_type || 'STAFF')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await apiClient.post(API_ENDPOINTS.AUTH.LOGOUT);
    } catch {
      // Proceed to clear local session even if token already expired
    } finally {
      clearAuthSession();
      setIsLoggingOut(false);
      setIsLogoutModalOpen(false);
      addNotification({
        title: isHindi ? 'साइन आउट किया गया' : 'Signed Out',
        description: isHindi ? 'VidyaFlow से सफलतापूर्वक साइन आउट हो गए।' : 'Safely signed out of VidyaFlow.',
        type: 'info',
      });
      navigate({ to: '/login' });
    }
  };

  // Unified fixed expanded width ensuring both English and Devanagari Hindi labels fit comfortably
  const expandedWidth = 240;
  const collapsedWidth = 68;

  return (
    <aside
      className="flex flex-col h-full bg-white border-r border-border transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] relative z-40 shrink-0 select-none overflow-hidden"
      style={{
        width: sidebarExpanded ? `${expandedWidth}px` : `${collapsedWidth}px`,
      }}
    >
      {/* ── HEADER ── 64px height; 18px left padding keeps 32px logo dead-center at 68px collapsed width */}
      <div className="flex h-[64px] items-center justify-start px-[18px] border-b border-border bg-white relative shrink-0 overflow-hidden">
        {/* Logo: strictly centered at x = 34px in both states (zero horizontal jump) */}
        <div className="h-8 w-8 min-w-[32px] shrink-0 flex items-center justify-center overflow-hidden">
          <img src="/logo.png" alt="VidyaFlow Logo" className="h-8 w-8 object-contain" />
        </div>

        {/* Brand text: fades and collapses smoothly without unmounting mid-transition */}
        <div
          aria-hidden={!sidebarExpanded}
          className={cn(
            'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            sidebarExpanded
              ? 'ml-3 opacity-100 max-w-[150px] translate-x-0'
              : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
          )}
        >
          <span className="text-[17px] font-black tracking-tight leading-none text-foreground">
            Vidya<span className="text-primary">Flow</span>
          </span>
        </div>
      </div>

      {/* ── NAV LIST ── consistent px-3.5 (14px) + px-[10px] + 1px border keeps 18px icons centered at x = 34px */}
      <div className="flex-1 overflow-y-auto no-scrollbar py-3 px-3.5">
        {NAVIGATION_GROUPS.map((group, groupIdx) => (
          <div key={groupIdx}>
            {/* Divider between navigation groups */}
            {groupIdx > 0 && (
              <div className="h-[1px] bg-border my-2.5 -mx-3.5" />
            )}

            <div className="flex flex-col gap-1.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const label = t(item.labelKey);
                const isActive =
                  item.route === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.route);

                return (
                  <Link
                    key={item.id}
                    to={item.route}
                    title={!sidebarExpanded ? label : undefined}
                    className={cn(
                      'flex items-center w-full h-10 px-[10px] justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
                      isActive
                        ? 'bg-orange-50 border-orange-200 text-orange-700 font-bold shadow-xs'
                        : 'border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                    )}
                  >
                    {/* Icon: always visible, fixed 18px, never shifts horizontally */}
                    <Icon
                      className={cn(
                        'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
                        isActive ? 'text-orange-600' : 'text-slate-500'
                      )}
                    />

                    {/* Label: smoothly fades and collapses width in sync with sidebar */}
                    <span
                      aria-hidden={!sidebarExpanded}
                      className={cn(
                        'text-sm leading-snug overflow-hidden font-[inherit] whitespace-nowrap truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                        sidebarExpanded
                          ? 'ml-2.5 opacity-100 max-w-[165px] translate-x-0'
                          : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
                      )}
                    >
                      {label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* ── BOTTOM USER PROFILE CARD ── px-3.5 (14px) + px-1 (4px) keeps 32px avatar centered at x = 34px */}
      <div className="border-t border-border bg-white shrink-0 py-3 px-3.5">
        <div
          className="flex items-center h-10 w-full px-1 justify-start overflow-hidden rounded-[4px] cursor-pointer hover:bg-slate-100/80 transition-colors duration-200"
          onClick={() => {
            if (!sidebarExpanded) setIsLogoutModalOpen(true);
          }}
          title={!sidebarExpanded ? `${displayName} (${roleLabel}) - Click to Sign Out` : undefined}
        >
          {/* Avatar: strictly 32px, centered when collapsed without jumping */}
          <div className="h-8 w-8 min-w-[32px] max-w-[32px] shrink-0 flex items-center justify-center">
            <VFAvatar fallback={displayName} size="sm" className="h-8 w-8 text-xs font-bold rounded-[4px] bg-orange-50 text-orange-700 border border-orange-200" />
          </div>

          {/* User info: fades and collapses smoothly */}
          <div
            aria-hidden={!sidebarExpanded}
            className={cn(
              'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              sidebarExpanded
                ? 'ml-2.5 opacity-100 flex-1 max-w-[140px] translate-x-0'
                : 'ml-0 opacity-0 flex-none max-w-0 -translate-x-1 pointer-events-none'
            )}
          >
            <p className="text-xs font-bold text-foreground truncate leading-none">{displayName}</p>
            <p className="text-[10px] text-muted-foreground font-semibold truncate mt-[3px]">{roleLabel}</p>
          </div>

          {/* Sign-out button: smoothly fades and collapses */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsLogoutModalOpen(true);
            }}
            tabIndex={sidebarExpanded ? 0 : -1}
            aria-hidden={!sidebarExpanded}
            title="Sign Out of VidyaFlow"
            aria-label="Sign Out of VidyaFlow"
            className={cn(
              'text-slate-500 hover:text-rose-600 rounded-[4px] hover:bg-rose-50 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 cursor-pointer overflow-hidden flex items-center justify-center',
              sidebarExpanded ? 'ml-auto w-7 h-7 opacity-100 scale-100' : 'ml-0 w-0 h-7 opacity-0 scale-90 pointer-events-none'
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* Logout Confirmation Dialog */}
      <VFDialog
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        title={t('action.signOut') + '?'}
        description={isHindi ? 'करेंट सेशन एंड करें? आप अपने क्रेडेंशियल्स के साथ कभी भी वापस साइन इन कर सकते हैं।' : 'End your current session? You can sign back in anytime with your institutional credentials.'}
        className="max-w-md"
        footerActions={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsLogoutModalOpen(false)}
              className="rounded-[4px]"
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              variant="danger"
              size="sm"
              disabled={isLoggingOut}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
              className="rounded-[4px] font-bold"
              onClick={handleConfirmLogout}
            >
              {isLoggingOut ? (isHindi ? 'साइन आउट हो रहा है...' : 'Signing out...') : t('action.signOut')}
            </VFButton>
          </div>
        }
      >
        <div className="p-3.5 rounded-[4px] bg-slate-50 border border-border text-xs text-muted-foreground space-y-1">
          <p>User: <strong className="text-foreground">{displayName}</strong> ({roleLabel})</p>
          <p>Session: <strong className="text-emerald-700 font-mono">{activeSession}</strong></p>
        </div>
      </VFDialog>
    </aside>
  );
}
