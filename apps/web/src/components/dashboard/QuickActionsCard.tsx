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
    cardHover: string;
    plate: string;
    icon: string;
    titleHover: string;
  }
> = {
  blue: {
    glow: 'rgba(59, 130, 246, 0.12)',
    cardHover: 'hover:border-blue-300',
    plate: 'bg-gradient-to-b from-blue-50 to-blue-100/60 border-blue-200/90 group-hover/shortcut:border-blue-300 group-hover/shortcut:bg-blue-100/80 shadow-xs',
    icon: 'text-blue-600 group-hover/shortcut:text-blue-700',
    titleHover: 'group-hover/shortcut:text-blue-700',
  },
  emerald: {
    glow: 'rgba(16, 185, 129, 0.12)',
    cardHover: 'hover:border-emerald-300',
    plate: 'bg-gradient-to-b from-emerald-50 to-emerald-100/60 border-emerald-200/90 group-hover/shortcut:border-emerald-300 group-hover/shortcut:bg-emerald-100/80 shadow-xs',
    icon: 'text-emerald-600 group-hover/shortcut:text-emerald-700',
    titleHover: 'group-hover/shortcut:text-emerald-700',
  },
  violet: {
    glow: 'rgba(139, 92, 246, 0.12)',
    cardHover: 'hover:border-violet-300',
    plate: 'bg-gradient-to-b from-violet-50 to-violet-100/60 border-violet-200/90 group-hover/shortcut:border-violet-300 group-hover/shortcut:bg-violet-100/80 shadow-xs',
    icon: 'text-violet-600 group-hover/shortcut:text-violet-700',
    titleHover: 'group-hover/shortcut:text-violet-700',
  },
  cyan: {
    glow: 'rgba(6, 182, 212, 0.12)',
    cardHover: 'hover:border-cyan-300',
    plate: 'bg-gradient-to-b from-cyan-50 to-cyan-100/60 border-cyan-200/90 group-hover/shortcut:border-cyan-300 group-hover/shortcut:bg-cyan-100/80 shadow-xs',
    icon: 'text-cyan-600 group-hover/shortcut:text-cyan-700',
    titleHover: 'group-hover/shortcut:text-cyan-700',
  },
  amber: {
    glow: 'rgba(245, 158, 11, 0.12)',
    cardHover: 'hover:border-amber-300',
    plate: 'bg-gradient-to-b from-amber-50 to-amber-100/60 border-amber-200/90 group-hover/shortcut:border-amber-300 group-hover/shortcut:bg-amber-100/80 shadow-xs',
    icon: 'text-amber-600 group-hover/shortcut:text-amber-700',
    titleHover: 'group-hover/shortcut:text-amber-700',
  },
  indigo: {
    glow: 'rgba(99, 102, 241, 0.12)',
    cardHover: 'hover:border-indigo-300',
    plate: 'bg-gradient-to-b from-indigo-50 to-indigo-100/60 border-indigo-200/90 group-hover/shortcut:border-indigo-300 group-hover/shortcut:bg-indigo-100/80 shadow-xs',
    icon: 'text-indigo-600 group-hover/shortcut:text-indigo-700',
    titleHover: 'group-hover/shortcut:text-indigo-700',
  },
  pink: {
    glow: 'rgba(236, 72, 153, 0.12)',
    cardHover: 'hover:border-pink-300',
    plate: 'bg-gradient-to-b from-pink-50 to-pink-100/60 border-pink-200/90 group-hover/shortcut:border-pink-300 group-hover/shortcut:bg-pink-100/80 shadow-xs',
    icon: 'text-pink-600 group-hover/shortcut:text-pink-700',
    titleHover: 'group-hover/shortcut:text-pink-700',
  },
  teal: {
    glow: 'rgba(20, 184, 166, 0.12)',
    cardHover: 'hover:border-teal-300',
    plate: 'bg-gradient-to-b from-teal-50 to-teal-100/60 border-teal-200/90 group-hover/shortcut:border-teal-300 group-hover/shortcut:bg-teal-100/80 shadow-xs',
    icon: 'text-teal-600 group-hover/shortcut:text-teal-700',
    titleHover: 'group-hover/shortcut:text-teal-700',
  },
  rose: {
    glow: 'rgba(244, 63, 94, 0.12)',
    cardHover: 'hover:border-rose-300',
    plate: 'bg-gradient-to-b from-rose-50 to-rose-100/60 border-rose-200/90 group-hover/shortcut:border-rose-300 group-hover/shortcut:bg-rose-100/80 shadow-xs',
    icon: 'text-rose-600 group-hover/shortcut:text-rose-700',
    titleHover: 'group-hover/shortcut:text-rose-700',
  },
  sky: {
    glow: 'rgba(14, 165, 233, 0.12)',
    cardHover: 'hover:border-sky-300',
    plate: 'bg-gradient-to-b from-sky-50 to-sky-100/60 border-sky-200/90 group-hover/shortcut:border-sky-300 group-hover/shortcut:bg-sky-100/80 shadow-xs',
    icon: 'text-sky-600 group-hover/shortcut:text-sky-700',
    titleHover: 'group-hover/shortcut:text-sky-700',
  },
  orange: {
    glow: 'rgba(249, 115, 22, 0.12)',
    cardHover: 'hover:border-orange-300',
    plate: 'bg-gradient-to-b from-orange-50 to-orange-100/60 border-orange-200/90 group-hover/shortcut:border-orange-300 group-hover/shortcut:bg-orange-100/80 shadow-xs',
    icon: 'text-orange-600 group-hover/shortcut:text-orange-700',
    titleHover: 'group-hover/shortcut:text-orange-700',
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
      headerClassName="p-3 shrink-0"
      className={cn('border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-0', className)}
      bodyClassName="p-3 flex-1 min-h-0 overflow-y-auto"
      actions={
        isDashboardRouteAccessible('/shortcuts', access) ? (
          <Link to="/shortcuts" aria-label={t('action.edit')} title={t('action.edit')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-border hover:bg-muted">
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
                'relative overflow-hidden py-2.5 px-2 rounded-[4px] border border-border bg-white hover:bg-slate-50/90 transition-all duration-200 flex flex-col items-center justify-center gap-1.5 text-center group/shortcut shadow-xs hover:shadow-sm cursor-pointer',
                style.cardHover
              )}
            >
              <div
                className="absolute inset-0 pointer-events-none transition-opacity duration-300 opacity-35 group-hover/shortcut:opacity-80"
                style={{
                  background: `radial-gradient(circle at 50% 38%, ${style.glow} 0%, rgba(255, 255, 255, 0) 68%)`,
                }}
              />
              <div
                className={cn(
                  'relative z-1 w-9 h-9 rounded-[4px] border flex items-center justify-center transition-all duration-200 group-hover/shortcut:-translate-y-0.5 shrink-0',
                  style.plate
                )}
              >
                <Icon className={cn('w-4 h-4 transition-colors shrink-0', style.icon)} strokeWidth={2} />
              </div>
              <p className={cn('relative z-1 w-full text-[11px] font-bold text-foreground transition-colors leading-tight truncate px-0.5', style.titleHover)}>
                {t(action.labelKey)}
              </p>
            </Link>
          );
        })}
      </div>
    </VFCard>
  );
}
