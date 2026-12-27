/**
 * Role-aware Quick Actions launchpad card.
 * Respects route access rules, school disabled modules, teacher delegated modules,
 * combined platform scope, and user-configured shortcut preferences.
 */
import { Link } from '@tanstack/react-router';
import { VFCard, cn } from '@vidyafloww/ui';
import {
  Award,
  Banknote,
  BarChart3,
  BookMarked,
  BookOpenCheck,
  Bus,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Key,
  Library,
  ListChecks,
  LucideIcon,
  Megaphone,
  MessageSquareWarning,
  MonitorCheck,
  Package,
  PhoneCall,
  School,
  ScrollText,
  Settings,
  Shield,
  ShoppingCart,
  SlidersHorizontal,
  UserPlus,
  Users,
  Vote,
  Wallet,
} from 'lucide-react';
import {
  ROLES,
  canAccessRouteForRoles,
  type Role,
  type ResponsibilityLike,
} from '@vidyafloww/constants';
import { useTranslation } from '../../hooks/useTranslation';
import type { TranslationKey } from '../../lib/i18n';
import { ALWAYS_ENABLED_MODULE_IDS } from '../../lib/schoolModules';

export const PLATFORM_GOVERNANCE_ROUTES = new Set([
  '/modules',
  '/license',
  '/settings',
  '/security',
  '/audit',
]);

export interface DashboardAccessOptions {
  effectiveRoles: Role[];
  responsibilities?: ResponsibilityLike[];
  disabledModules?: string[];
  teacherModules?: string[] | null;
  moduleAccessKnown?: boolean;
}

/**
 * Unified role & module access check matching Sidebar and AppShell routing rules.
 */
export function isDashboardRouteAccessible(
  route: string,
  {
    effectiveRoles,
    responsibilities = [],
    disabledModules = [],
    teacherModules = null,
    moduleAccessKnown = true,
  }: DashboardAccessOptions,
  moduleId?: string,
): boolean {
  const cleanRoute = route === '/' ? '/' : `/${route.split('/').filter(Boolean)[0] ?? ''}`;
  const resolvedId = moduleId ?? (cleanRoute === '/' ? 'dashboard' : cleanRoute.slice(1));

  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const alwaysAvailable = isDemo || ALWAYS_ENABLED_MODULE_IDS.has(resolvedId) ||
    resolvedId === 'profile' || resolvedId === 'shortcuts';
  if (!alwaysAvailable && (!moduleAccessKnown || disabledModules.includes(resolvedId))) {
    return false;
  }

  const applyTeacherModuleFilter =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    teacherModules !== null;

  if (applyTeacherModuleFilter) {
    if (!['dashboard', 'profile'].includes(resolvedId) && !teacherModules.includes(resolvedId)) {
      return false;
    }
  }

  return canAccessRouteForRoles(cleanRoute, effectiveRoles, responsibilities);
}

export type ShortcutAccent =
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'cyan'
  | 'amber'
  | 'indigo'
  | 'pink'
  | 'teal'
  | 'rose'
  | 'sky'
  | 'orange';

export const SHORTCUT_ACCENT_STYLES: Record<
  ShortcutAccent,
  {
    glow: string;
    card: string;
    plate: string;
    icon: string;
    titleHover: string;
  }
> = {
  blue: {
    glow: 'rgba(29, 78, 216, 0.14)',
    card: 'bg-gradient-to-b from-blue-50 to-blue-100 border-blue-300 hover:border-blue-600 hover:to-blue-200/80',
    plate: 'bg-blue-700 border-blue-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-blue-900',
  },
  emerald: {
    glow: 'rgba(4, 120, 87, 0.14)',
    card: 'bg-gradient-to-b from-emerald-50 to-emerald-100 border-emerald-300 hover:border-emerald-600 hover:to-emerald-200/80',
    plate: 'bg-emerald-700 border-emerald-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-emerald-900',
  },
  violet: {
    glow: 'rgba(109, 40, 217, 0.14)',
    card: 'bg-gradient-to-b from-violet-50 to-violet-100 border-violet-300 hover:border-violet-600 hover:to-violet-200/80',
    plate: 'bg-violet-700 border-violet-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-violet-900',
  },
  cyan: {
    glow: 'rgba(14, 116, 144, 0.14)',
    card: 'bg-gradient-to-b from-cyan-50 to-cyan-100 border-cyan-300 hover:border-cyan-600 hover:to-cyan-200/80',
    plate: 'bg-cyan-700 border-cyan-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-cyan-900',
  },
  amber: {
    glow: 'rgba(180, 83, 9, 0.14)',
    card: 'bg-gradient-to-b from-amber-50 to-amber-100 border-amber-300 hover:border-amber-600 hover:to-amber-200/80',
    plate: 'bg-amber-700 border-amber-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-amber-950',
  },
  indigo: {
    glow: 'rgba(67, 56, 202, 0.14)',
    card: 'bg-gradient-to-b from-indigo-50 to-indigo-100 border-indigo-300 hover:border-indigo-600 hover:to-indigo-200/80',
    plate: 'bg-indigo-700 border-indigo-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-indigo-900',
  },
  pink: {
    glow: 'rgba(190, 24, 93, 0.14)',
    card: 'bg-gradient-to-b from-pink-50 to-pink-100 border-pink-300 hover:border-pink-600 hover:to-pink-200/80',
    plate: 'bg-pink-700 border-pink-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-pink-900',
  },
  teal: {
    glow: 'rgba(15, 118, 110, 0.14)',
    card: 'bg-gradient-to-b from-teal-50 to-teal-100 border-teal-300 hover:border-teal-600 hover:to-teal-200/80',
    plate: 'bg-teal-700 border-teal-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-teal-900',
  },
  rose: {
    glow: 'rgba(190, 18, 60, 0.14)',
    card: 'bg-gradient-to-b from-rose-50 to-rose-100 border-rose-300 hover:border-rose-600 hover:to-rose-200/80',
    plate: 'bg-rose-700 border-rose-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-rose-900',
  },
  sky: {
    glow: 'rgba(3, 105, 161, 0.14)',
    card: 'bg-gradient-to-b from-sky-50 to-sky-100 border-sky-300 hover:border-sky-600 hover:to-sky-200/80',
    plate: 'bg-sky-700 border-sky-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-sky-900',
  },
  orange: {
    glow: 'rgba(194, 65, 12, 0.14)',
    card: 'bg-gradient-to-b from-orange-50 to-orange-100 border-orange-300 hover:border-orange-600 hover:to-orange-200/80',
    plate: 'bg-orange-700 border-orange-900 shadow-xs',
    icon: 'text-white',
    titleHover: 'group-hover/shortcut:text-orange-950',
  },
};

export interface ShortcutAction {
  id: string;
  labelKey: TranslationKey;
  route: string;
  icon: LucideIcon;
  accent: ShortcutAccent;
}

export const ARCHIVED_SHORTCUTS: ShortcutAction[] = [
  { id: 'students', labelKey: 'nav.students', route: '/students', icon: GraduationCap, accent: 'blue' },
  { id: 'attendance', labelKey: 'nav.attendance', route: '/attendance', icon: CalendarCheck, accent: 'emerald' },
  { id: 'timetable', labelKey: 'nav.timetable', route: '/timetable', icon: Calendar, accent: 'violet' },
  { id: 'calendar', labelKey: 'nav.calendar', route: '/calendar', icon: CalendarDays, accent: 'sky' },
  { id: 'teachers', labelKey: 'nav.teachers', route: '/teachers', icon: Users, accent: 'cyan' },
  { id: 'academics', labelKey: 'nav.academics', route: '/academics', icon: School, accent: 'amber' },
  { id: 'teaching', labelKey: 'nav.teaching', route: '/teaching', icon: BookOpenCheck, accent: 'indigo' },
  { id: 'homework', labelKey: 'nav.homework', route: '/homework', icon: BookMarked, accent: 'pink' },
  { id: 'tasks', labelKey: 'nav.tasks', route: '/tasks', icon: ListChecks, accent: 'teal' },
  { id: 'leave', labelKey: 'nav.leave', route: '/leave', icon: CalendarOff, accent: 'amber' },
  { id: 'examinations', labelKey: 'nav.examinations', route: '/examinations', icon: ClipboardCheck, accent: 'violet' },
  { id: 'online-exams', labelKey: 'nav.online-exams', route: '/online-exams', icon: MonitorCheck, accent: 'cyan' },
  { id: 'communication', labelKey: 'nav.communication', route: '/communication', icon: Megaphone, accent: 'blue' },
  { id: 'library', labelKey: 'nav.library', route: '/library', icon: Library, accent: 'emerald' },
  { id: 'admissions', labelKey: 'nav.admissions', route: '/admissions', icon: UserPlus, accent: 'indigo' },
  { id: 'enquiries', labelKey: 'nav.enquiries', route: '/enquiries', icon: PhoneCall, accent: 'pink' },
  { id: 'certificates', labelKey: 'nav.certificates', route: '/certificates', icon: Award, accent: 'amber' },
  { id: 'transport', labelKey: 'nav.transport', route: '/transport', icon: Bus, accent: 'teal' },
  { id: 'finance', labelKey: 'nav.finance', route: '/finance', icon: Wallet, accent: 'orange' },
  { id: 'payroll', labelKey: 'nav.payroll', route: '/payroll', icon: Banknote, accent: 'orange' },
  { id: 'purchasing', labelKey: 'nav.purchasing', route: '/purchasing', icon: ShoppingCart, accent: 'rose' },
  { id: 'operations', labelKey: 'nav.operations', route: '/operations', icon: Package, accent: 'sky' },
  { id: 'statistics', labelKey: 'nav.statistics', route: '/statistics', icon: BarChart3, accent: 'teal' },
  { id: 'complaints', labelKey: 'nav.complaints', route: '/complaints', icon: MessageSquareWarning, accent: 'rose' },
  { id: 'surveys', labelKey: 'nav.surveys', route: '/surveys', icon: Vote, accent: 'indigo' },
  { id: 'reports', labelKey: 'nav.reports', route: '/reports', icon: FileSpreadsheet, accent: 'sky' },
  { id: 'modules', labelKey: 'nav.modules', route: '/modules', icon: SlidersHorizontal, accent: 'indigo' },
  { id: 'license', labelKey: 'nav.license', route: '/license', icon: Key, accent: 'indigo' },
  { id: 'security', labelKey: 'nav.security', route: '/security', icon: Shield, accent: 'rose' },
  { id: 'audit', labelKey: 'nav.audit', route: '/audit', icon: ScrollText, accent: 'sky' },
  { id: 'settings', labelKey: 'nav.settings', route: '/settings', icon: Settings, accent: 'orange' },
];

export interface QuickActionsCardProps extends DashboardAccessOptions {
  title: string;
  shortcuts?: ShortcutAction[];
  className?: string;
}

export function QuickActionsCard({
  title,
  shortcuts = ARCHIVED_SHORTCUTS,
  className,
  ...access
}: QuickActionsCardProps) {
  const { t } = useTranslation();
  const visible = shortcuts.filter((action) =>
    isDashboardRouteAccessible(action.route, access, action.id)
  );
  if (visible.length === 0) return null;

  return (
    <VFCard
      title={title}
      headerClassName="px-3 py-2 shrink-0"
      className={cn('border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-0', className)}
      bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto"
      actions={
        isDashboardRouteAccessible('/shortcuts', access) ? (
          <Link to="/shortcuts" aria-label={t('action.edit')} title={t('action.edit')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-orange-800/70 bg-primary text-white hover:bg-orange-800 shadow-xs">
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </Link>
        ) : undefined
      }
    >
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-2">
        {visible.map((action) => {
          const Icon = action.icon;
          const style = SHORTCUT_ACCENT_STYLES[action.accent];
          return (
            <Link
              key={action.id}
              to={action.route}
              className={cn(
                'relative overflow-hidden py-2 px-1.5 rounded-[4px] border transition-all duration-200 flex flex-col items-center justify-center gap-1 text-center group/shortcut shadow-sm cursor-pointer',
                style.card
              )}
            >
              <div
                className="absolute inset-0 pointer-events-none transition-opacity duration-300 opacity-50 group-hover/shortcut:opacity-90"
                style={{
                  background: `radial-gradient(circle at 50% 38%, ${style.glow} 0%, rgba(255, 255, 255, 0) 68%)`,
                }}
              />
              <div
                className={cn(
                  'relative z-1 w-8 h-8 rounded-[4px] border flex items-center justify-center transition-[transform,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/shortcut:scale-[1.06] shrink-0',
                  style.plate
                )}
              >
                <Icon className={cn('w-4 h-4 transition-colors shrink-0', style.icon)} strokeWidth={2.2} />
              </div>
              <p className={cn('relative z-1 w-full text-[11px] font-bold text-slate-900 transition-colors leading-tight truncate px-0.5', style.titleHover)}>
                {t(action.labelKey)}
              </p>
            </Link>
          );
        })}
      </div>
    </VFCard>
  );
}
