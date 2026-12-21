import { useState } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { cn, VFAvatar } from '@vidyafloww/ui';
import {
  BarChart3,
  UserPlus,
  Wallet,
  ClipboardCheck,
  Megaphone,
  MessageSquare,
  Library,
  Bus,
  Bed,
  Award,
  Plug,
  Banknote,
  MonitorCheck,
  ListPlus,
  ShoppingCart,
  BookOpen,
  CalendarRange,
  CalendarOff,
  ListChecks,
  Contact,
  IdCard,
  BookMarked,
  BookOpenCheck,
  Calendar,
  CalendarCheck,
  FileSpreadsheet,
  GraduationCap,
  Key,
  LayoutDashboard,
  LucideIcon,
  MessageSquareWarning,
  School,
  Settings,
  Users,
  Vote,
} from 'lucide-react';
import { hasCombinedPlatformScope, useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TranslationKey } from '../lib/i18n';
import { canAccessRoute, getUserTypeLabel } from '@vidyafloww/constants';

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
    id: 'school-modules',
    items: [
      { id: 'admissions', labelKey: 'nav.admissions', route: '/admissions', icon: UserPlus },
      { id: 'finance', labelKey: 'nav.finance', route: '/finance', icon: Wallet },
      { id: 'examinations', labelKey: 'nav.examinations', route: '/examinations', icon: ClipboardCheck },
      { id: 'communication', labelKey: 'nav.communication', route: '/communication', icon: Megaphone },
      { id: 'messages', labelKey: 'nav.messages', route: '/messages', icon: MessageSquare },
      { id: 'library', labelKey: 'nav.library', route: '/library', icon: Library },
      { id: 'transport', labelKey: 'nav.transport', route: '/transport', icon: Bus },
      { id: 'hostel', labelKey: 'nav.hostel', route: '/hostel', icon: Bed },
      { id: 'certificates', labelKey: 'nav.certificates', route: '/certificates', icon: Award },
      { id: 'integrations', labelKey: 'nav.integrations', route: '/integrations', icon: Plug },
      { id: 'payroll', labelKey: 'nav.payroll', route: '/payroll', icon: Banknote },
      { id: 'online-exams', labelKey: 'nav.online-exams', route: '/online-exams', icon: MonitorCheck },
      { id: 'forms', labelKey: 'nav.forms', route: '/forms', icon: ListPlus },
      { id: 'purchasing', labelKey: 'nav.purchasing', route: '/purchasing', icon: ShoppingCart },
      { id: 'accounting', labelKey: 'nav.accounting', route: '/accounting', icon: BookOpen },
      { id: 'scheduler', labelKey: 'nav.scheduler', route: '/scheduler', icon: CalendarRange },
      { id: 'leave', labelKey: 'nav.leave', route: '/leave', icon: CalendarOff },
      { id: 'tasks', labelKey: 'nav.tasks', route: '/tasks', icon: ListChecks },
      { id: 'alumni', labelKey: 'nav.alumni', route: '/alumni', icon: Contact },
      { id: 'id-cards', labelKey: 'nav.id-cards', route: '/id-cards', icon: IdCard },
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
      { id: 'security', labelKey: 'nav.security', route: '/security', icon: Key },
      { id: 'audit', labelKey: 'nav.audit', route: '/audit', icon: FileSpreadsheet },
      { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const { sidebarExpanded, currentUser, activeMembership, memberships, responsibilities } = useGlobalStore();
  const { t, lang } = useTranslation();
  const location = useLocation();

  const userType = activeMembership?.user_type || currentUser?.user_type || 'STAFF';
  const displayName = currentUser?.full_name || 'Authenticated User';
  const roleLabel = getUserTypeLabel(userType);

  const combined = hasCombinedPlatformScope(activeMembership, memberships);
  const allowedGroups = NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessRoute(item.route, userType, responsibilities) ||
      (combined && ['/license', '/settings', '/security', '/audit'].includes(item.route))),
  })).filter((group) => group.items.length > 0);
  const [showCatalog, setShowCatalog] = useState(false);
  const [preferences, setPreferences] = useState<Record<string, string[]>>({});
  const scope = activeMembership?.id ?? '';
  const storageKey = 'vidyafloww:workspace-modules:' + scope;
  const defaults = userType.startsWith('SUPER_')
    ? ['statistics', 'reports', 'license', 'settings', 'security', 'audit']
    : userType === 'SCHOOL_ADMIN' || userType === 'SCHOOL_EXECUTIVE'
      ? ['students', 'teachers', 'attendance', 'timetable', 'admissions', 'finance', 'reports', 'statistics', ...(combined ? ['license', 'settings', 'security', 'audit'] : [])]
      : userType === 'STAFF'
        ? ['attendance', 'timetable', 'teaching', 'homework', 'tasks', 'leave']
        : userType === 'PARENT'
          ? ['attendance', 'homework', 'messages', 'forms', 'reports']
          : ['timetable', 'attendance', 'homework', 'online-exams', 'messages'];
  let saved: unknown;
  if (scope) {
    try { saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null'); } catch { saved = null; }
  }
  const pinned = preferences[scope] ?? (Array.isArray(saved) ? saved : defaults);
  const visibleGroups = allowedGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => showCatalog || item.id === 'dashboard' || pinned.includes(item.id)),
  })).filter((group) => group.items.length > 0);
  function togglePin(id: string) {
    const next = pinned.includes(id) ? pinned.filter((item) => item !== id) : [...pinned, id];
    setPreferences((current) => ({ ...current, [scope]: next }));
    if (scope) {
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* session preferences still work */ }
    }
  }

  // Compact sidebar widths; 57px collapsed = 56px interior + 1px border-r for exact integer left/right symmetry
  const expandedWidth = 192;
  const collapsedWidth = 57;

  return (
    <aside
      className="flex flex-col h-full bg-white border-r border-border transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] relative z-40 shrink-0 select-none overflow-hidden"
      style={{
        width: sidebarExpanded ? `${expandedWidth}px` : `${collapsedWidth}px`,
      }}
    >
      {/* Keep the logo aligned with the main header in both sidebar states. */}
      <div className="flex h-[72px] items-center justify-start px-3 border-b border-border bg-card relative shrink-0 overflow-hidden">
        {/* Logo: strictly centered at x = 28px in both states (zero horizontal jump) */}
        <div className="h-8 w-8 min-w-[32px] shrink-0 flex items-center justify-center overflow-hidden">
          <img src="/logo.png" alt="VidyaFlow Logo" className="h-8 w-8 object-contain" />
        </div>

        {/* Brand text: fades and collapses smoothly without unmounting mid-transition */}
        <div
          aria-hidden={!sidebarExpanded}
          className={cn(
            'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            sidebarExpanded
              ? 'ml-2.5 opacity-100 max-w-[130px] translate-x-0'
              : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
          )}
        >
          <span className="text-[17px] font-black tracking-tight leading-none text-foreground">
            Vidya<span className="text-primary">Flow</span>
          </span>
        </div>
      </div>

      {/* ── NAV LIST ── px-2.5 (10px) left & right + 36px (h-9) square item = 56px interior */}
      <div className="flex-1 overflow-y-auto no-scrollbar py-2.5 px-2.5">
        {visibleGroups.map((group, groupIdx) => (
          <div key={groupIdx}>
            {/* Divider between navigation groups */}
            {groupIdx > 0 && (
              <div className="h-[1px] bg-border my-2 -mx-2.5" />
            )}

            <div className="flex flex-col gap-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const label = t(item.labelKey);
                const isActive =
                  item.route === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.route);

                return (
                  <div key={item.id} className="flex min-w-0 items-center">
                  <Link
                    to={item.route === '/' ? '/dashboard' : item.route}
                    title={!sidebarExpanded ? label : undefined}
                    className={cn(
                      'flex items-center w-full h-9 px-2 justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
                      isActive
                        ? 'bg-orange-50 border-orange-200 text-orange-700 font-bold shadow-xs'
                        : 'border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                    )}
                  >
                    {/* Icon: always visible, fixed 18px, 19px from left & right in collapsed mode */}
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
                        'text-[13px] leading-snug overflow-hidden font-[inherit] whitespace-nowrap truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                        sidebarExpanded
                          ? 'ml-2 opacity-100 max-w-[126px] translate-x-0'
                          : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
                      )}
                    >
                      {label}
                    </span>
                  </Link>
                  {showCatalog && sidebarExpanded && item.id !== 'dashboard' && (
                    <input type="checkbox" className="mr-1 shrink-0" checked={pinned.includes(item.id)}
                      aria-label={lang === 'hi' ? `${label} साइडबार में दिखाएँ` : `Show ${label} in sidebar`}
                      onChange={() => togglePin(item.id)} />
                  )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* ── BOTTOM USER PROFILE CARD ── px-2.5 (10px) + px-[2px] keeps 32px avatar centered at 12px left & right */}
      <div className="border-t border-border bg-card shrink-0 py-2.5 px-2.5">
        <button type="button" aria-pressed={showCatalog} onClick={() => setShowCatalog((show) => !show)}
          className="mb-2 flex h-9 w-full items-center gap-2 rounded-[4px] px-2 text-sm text-foreground hover:bg-muted"
          title={lang === 'hi' ? 'मॉड्यूल सेटिंग' : 'Module settings'}>
          <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
          {sidebarExpanded && (lang === 'hi' ? 'मॉड्यूल सेटिंग' : 'Module settings')}
        </button>
        {canAccessRoute('/settings', userType, responsibilities) ? (
          <Link
            to="/settings"
            className="flex items-center h-9 w-full px-[2px] justify-start overflow-hidden rounded-[4px] cursor-pointer hover:bg-slate-100/80 transition-colors duration-200"
            title={`${displayName} (${roleLabel})`}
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
                  ? 'ml-2 opacity-100 flex-1 max-w-[126px] translate-x-0'
                  : 'ml-0 opacity-0 flex-none max-w-0 -translate-x-1 pointer-events-none'
              )}
            >
              <p className="text-xs font-bold text-foreground truncate leading-none">{displayName}</p>
              <p className="text-[10px] text-muted-foreground font-semibold truncate mt-[3px]">{roleLabel}</p>
            </div>
          </Link>
        ) : (
          <div
            className="flex items-center h-9 w-full px-[2px] justify-start overflow-hidden rounded-[4px]"
            title={`${displayName} (${roleLabel})`}
          >
            <div className="h-8 w-8 min-w-[32px] max-w-[32px] shrink-0 flex items-center justify-center">
              <VFAvatar fallback={displayName} size="sm" className="h-8 w-8 text-xs font-bold rounded-[4px] bg-orange-50 text-orange-700 border border-orange-200" />
            </div>
            <div
              aria-hidden={!sidebarExpanded}
              className={cn(
                'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                sidebarExpanded
                  ? 'ml-2 opacity-100 flex-1 max-w-[126px] translate-x-0'
                  : 'ml-0 opacity-0 flex-none max-w-0 -translate-x-1 pointer-events-none'
              )}
            >
              <p className="text-xs font-bold text-foreground truncate leading-none">{displayName}</p>
              <p className="text-[10px] text-muted-foreground font-semibold truncate mt-[3px]">{roleLabel}</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
