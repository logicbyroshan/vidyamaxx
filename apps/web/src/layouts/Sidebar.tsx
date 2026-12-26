import { Link, useLocation } from '@tanstack/react-router';
import { cn, VFAvatar } from '@vidyafloww/ui';
import {
  BarChart3,
  UserPlus,
  PhoneCall,
  Wallet,
  ClipboardCheck,
  Megaphone,
  MessageSquare,
  Bus,
  Building2,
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
  ClipboardList,
  BookMarked,
  BookOpenCheck,
  Calendar,
  CalendarCheck,
  CalendarDays,
  FileSpreadsheet,
  GraduationCap,
  Key,
  LayoutDashboard,
  Library,
  LucideIcon,
  MessageSquareWarning,
  Package,
  School,
  ScrollText,
  Settings,
  Shield,
  SlidersHorizontal,
  Users,
  Vote,
} from 'lucide-react';
import { getEffectiveUserRoles, useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { TranslationKey } from '../lib/i18n';
import {
  ROLES,
  canAccessRouteForRoles,
  formatEffectiveRoleLabels,
} from '@vidyafloww/constants';
import {
  ALWAYS_ENABLED_MODULE_IDS,
  useSchoolDisabledModules,
} from '../lib/schoolModules';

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

export const NAVIGATION_GROUPS: NavGroup[] = [
  {
    id: 'primary',
    items: [
      { id: 'dashboard', labelKey: 'nav.dashboard', route: '/', icon: LayoutDashboard },
    ],
  },
  {
    id: 'core',
    labelKey: 'navGroup.core',
    items: [
      { id: 'students', labelKey: 'nav.students', route: '/students', icon: GraduationCap },
      { id: 'attendance', labelKey: 'nav.attendance', route: '/attendance', icon: CalendarCheck },
      { id: 'timetable', labelKey: 'nav.timetable', route: '/timetable', icon: Calendar },
      { id: 'calendar', labelKey: 'nav.calendar', route: '/calendar', icon: CalendarDays },
      { id: 'teachers', labelKey: 'nav.teachers', route: '/teachers', icon: Users },
    ],
  },
  {
    id: 'academics',
    labelKey: 'navGroup.academics',
    items: [
      { id: 'academics', labelKey: 'nav.academics', route: '/academics', icon: School },
      { id: 'teaching', labelKey: 'nav.teaching', route: '/teaching', icon: BookOpenCheck },
      { id: 'homework', labelKey: 'nav.homework', route: '/homework', icon: BookMarked },
    ],
  },
  {
    id: 'assessments',
    labelKey: 'navGroup.assessments',
    items: [
      { id: 'examinations', labelKey: 'nav.examinations', route: '/examinations', icon: ClipboardCheck },
      { id: 'online-exams', labelKey: 'nav.online-exams', route: '/online-exams', icon: MonitorCheck },
      { id: 'scheduler', labelKey: 'nav.scheduler', route: '/scheduler', icon: CalendarRange },
    ],
  },
  {
    id: 'admissions',
    labelKey: 'navGroup.admissions',
    items: [
      { id: 'admissions', labelKey: 'nav.admissions', route: '/admissions', icon: UserPlus },
      { id: 'enquiries', labelKey: 'nav.enquiries', route: '/enquiries', icon: PhoneCall },
      { id: 'alumni', labelKey: 'nav.alumni', route: '/alumni', icon: Contact },
    ],
  },
  {
    id: 'documents',
    labelKey: 'navGroup.documents',
    items: [
      { id: 'certificates', labelKey: 'nav.certificates', route: '/certificates', icon: Award },
      { id: 'id-cards', labelKey: 'nav.id-cards', route: '/id-cards', icon: IdCard },
      { id: 'report-cards', labelKey: 'nav.report-cards', route: '/report-cards', icon: ClipboardList },
      { id: 'forms', labelKey: 'nav.forms', route: '/forms', icon: ListPlus },
    ],
  },
  {
    id: 'finance',
    labelKey: 'navGroup.finance',
    items: [
      { id: 'finance', labelKey: 'nav.finance', route: '/finance', icon: Wallet },
      { id: 'accounting', labelKey: 'nav.accounting', route: '/accounting', icon: BookOpen },
      { id: 'payroll', labelKey: 'nav.payroll', route: '/payroll', icon: Banknote },
      { id: 'purchasing', labelKey: 'nav.purchasing', route: '/purchasing', icon: ShoppingCart },
    ],
  },
  {
    id: 'campus',
    labelKey: 'navGroup.campus',
    items: [
      { id: 'transport', labelKey: 'nav.transport', route: '/transport', icon: Bus },
      { id: 'library', labelKey: 'nav.library', route: '/library', icon: Library },
      { id: 'hostel', labelKey: 'nav.hostel', route: '/hostel', icon: Building2 },
      { id: 'operations', labelKey: 'nav.operations', route: '/operations', icon: Package },
      { id: 'integrations', labelKey: 'nav.integrations', route: '/integrations', icon: Plug },
    ],
  },
  {
    id: 'communication',
    labelKey: 'navGroup.communication',
    items: [
      { id: 'communication', labelKey: 'nav.communication', route: '/communication', icon: Megaphone },
      { id: 'messages', labelKey: 'nav.messages', route: '/messages', icon: MessageSquare },
      { id: 'leave', labelKey: 'nav.leave', route: '/leave', icon: CalendarOff },
      { id: 'tasks', labelKey: 'nav.tasks', route: '/tasks', icon: ListChecks },
    ],
  },
  {
    id: 'insights',
    labelKey: 'navGroup.insights',
    items: [
      { id: 'statistics', labelKey: 'nav.statistics', route: '/statistics', icon: BarChart3 },
      { id: 'complaints', labelKey: 'nav.complaints', route: '/complaints', icon: MessageSquareWarning },
      { id: 'surveys', labelKey: 'nav.surveys', route: '/surveys', icon: Vote },
      { id: 'reports', labelKey: 'nav.reports', route: '/reports', icon: FileSpreadsheet },
    ],
  },
  {
    id: 'platform',
    labelKey: 'navGroup.platform',
    items: [
      { id: 'modules', labelKey: 'nav.modules', route: '/modules', icon: SlidersHorizontal },
      { id: 'license', labelKey: 'nav.license', route: '/license', icon: Key },
      { id: 'security', labelKey: 'nav.security', route: '/security', icon: Shield },
      { id: 'audit', labelKey: 'nav.audit', route: '/audit', icon: ScrollText },
      { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const { sidebarExpanded, currentUser, activeMembership, memberships, responsibilities, teacherModules } = useGlobalStore();
  const { t } = useTranslation();
  const location = useLocation();

  const effectiveRoles = getEffectiveUserRoles(
    activeMembership,
    memberships,
    currentUser?.user_type,
  );
  const displayName = currentUser?.full_name || 'Authenticated User';
  const roleLabel = formatEffectiveRoleLabels(effectiveRoles);

  const moduleScopeId = activeMembership?.school_id || currentUser?.active_school_id || 'platform';
  const disabledModules = useSchoolDisabledModules(moduleScopeId);
  const applyTeacherModuleFilter =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    teacherModules !== null;

  const allowedGroups = NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      canAccessRouteForRoles(item.route, effectiveRoles, responsibilities)
    ),
  })).filter((group) => group.items.length > 0);

  // Every role sees ALL features allowed for their role (unless disabled for the school by an admin
  // or removed from a teacher-only account's delegated module allowlist).
  const visibleGroups = allowedGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (ALWAYS_ENABLED_MODULE_IDS.has(item.id)) return true;
        if (disabledModules.includes(item.id)) return false;
        if (applyTeacherModuleFilter) {
          return teacherModules.includes(item.id);
        }
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const dashboardItem =
    visibleGroups
      .find((group) => group.id === 'primary')
      ?.items.find((item) => item.id === 'dashboard') ?? null;

  const scrollableGroups = visibleGroups.filter((group) => group.id !== 'primary');

  // Compact sidebar widths; 73px collapsed = 72px interior (16px + 40px + 16px) + 1px border-r
  const expandedWidth = 216;
  const collapsedWidth = 73;

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const label = t(item.labelKey);
    const isActive =
      item.route === '/'
        ? location.pathname === '/' ||
          location.pathname === '/dashboard' ||
          location.pathname.startsWith('/dashboard/')
        : location.pathname === item.route || location.pathname.startsWith(`${item.route}/`);

    return (
      <Link
        key={item.id}
        to={item.route === '/' ? '/dashboard' : item.route}
        title={!sidebarExpanded ? label : undefined}
        className={cn(
          'flex items-center w-full h-[40px] px-[10px] justify-start rounded-[4px] border outline-none overflow-hidden transition-colors duration-200',
          isActive
            ? 'bg-slate-900 border-slate-950 text-white font-bold shadow-sm'
            : 'border-transparent text-slate-800 hover:bg-slate-200/90 hover:text-slate-950 font-semibold'
        )}
      >
        {/* Icon: always visible, fixed 18px, dead-centered inside 72px collapsed width */}
        <Icon
          className={cn(
            'shrink-0 h-[18px] w-[18px] transition-colors duration-200',
            isActive ? 'text-orange-400' : 'text-slate-700'
          )}
        />

        {/* Label: smoothly fades and collapses width in sync with sidebar */}
        <span
          aria-hidden={!sidebarExpanded}
          className={cn(
            'text-sm leading-snug overflow-hidden font-[inherit] whitespace-nowrap truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            sidebarExpanded
              ? 'ml-2.5 opacity-100 max-w-[140px] translate-x-0'
              : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
          )}
        >
          {label}
        </span>
      </Link>
    );
  };

  return (
    <aside
      className="flex flex-col h-full bg-slate-100 border-r border-border transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] relative z-40 shrink-0 select-none overflow-hidden shadow-xs"
      style={{
        width: sidebarExpanded ? `${expandedWidth}px` : `${collapsedWidth}px`,
      }}
    >
      {/* Keep the logo aligned with the main header in both sidebar states (72px height, 16px all-4-side padding). */}
      <div className="flex h-[72px] items-center justify-start p-[16px] border-b border-border bg-slate-200/90 relative shrink-0 overflow-hidden">
        {/* Logo: strictly centered horizontally & vertically with uniform 16px padding */}
        <div className="h-[40px] w-[40px] min-w-[40px] shrink-0 flex items-center justify-center overflow-hidden">
          <img src="/logo.png" alt="VidyaFlow Logo" className="h-[36px] w-[36px] object-contain" />
        </div>

        {/* Brand text: fades and collapses smoothly without unmounting mid-transition */}
        <div
          aria-hidden={!sidebarExpanded}
          className={cn(
            'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            sidebarExpanded
              ? 'ml-2.5 opacity-100 max-w-[134px] translate-x-0'
              : 'ml-0 opacity-0 max-w-0 -translate-x-1 pointer-events-none'
          )}
        >
          <span className="text-[18px] font-black tracking-tight leading-none text-foreground">
            Vidya<span className="text-primary">Flow</span>
          </span>
        </div>
      </div>

      {/* ── STICKY PINNED DASHBOARD ── Always remains visible above scrollable module groups */}
      {dashboardItem && (
        <div className="shrink-0 p-[16px] border-b border-border bg-slate-100">
          {renderNavItem(dashboardItem)}
        </div>
      )}

      {/* ── SCROLLABLE MODULE GROUPS ── 16px on all 4 sides + 40px item = 72px interior */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-[16px]">
        {scrollableGroups.map((group, groupIdx) => (
          <div key={group.id}>
            {/* Divider between operation groups */}
            {groupIdx > 0 && (
              <div className="h-[1px] bg-border my-2.5 -mx-[16px]" />
            )}

            <div className="flex flex-col gap-1">
              {group.items.map(renderNavItem)}
            </div>
          </div>
        ))}
      </div>

      {/* ── BOTTOM USER PROFILE CARD ── 16px on all 4 sides keeps 40px item dead-center */}
      <div className="border-t border-border bg-slate-200/90 shrink-0 p-[16px]">
        <Link
          to="/profile"
          className={cn(
            'flex items-center h-[40px] w-full justify-start overflow-hidden rounded-[4px] cursor-pointer transition-colors duration-200 border',
            location.pathname === '/profile'
              ? 'bg-slate-900 border-slate-950 shadow-sm'
              : 'border-transparent hover:bg-slate-300/70'
          )}
          title={`${displayName} (${roleLabel})`}
        >
          {/* Avatar: fills 38px inner height cleanly inside h-10 bordered link */}
          <div className="h-[38px] w-[38px] min-w-[38px] max-w-[38px] shrink-0 flex items-center justify-center">
            <VFAvatar fallback={displayName} size="sm" className={cn('h-[38px] w-[38px] text-xs font-bold rounded-[4px] border', location.pathname === '/profile' ? 'bg-orange-600 text-white border-orange-400' : 'bg-slate-800 text-white border-slate-950')} />
          </div>

          {/* User info: fades and collapses smoothly */}
          <div
            aria-hidden={!sidebarExpanded}
            className={cn(
              'flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              sidebarExpanded
                ? 'ml-2.5 opacity-100 flex-1 max-w-[136px] translate-x-0'
                : 'ml-0 opacity-0 flex-none max-w-0 -translate-x-1 pointer-events-none'
            )}
          >
            <p className={cn('text-xs font-bold truncate leading-none', location.pathname === '/profile' ? 'text-white' : 'text-slate-950')}>{displayName}</p>
            <p className={cn('text-[11px] font-semibold truncate mt-1', location.pathname === '/profile' ? 'text-orange-300' : 'text-slate-700')}>{roleLabel}</p>
          </div>
        </Link>
      </div>
    </aside>
  );
}
