/**
 * Role-aware Quick Actions launchpad card.
 * Respects route access rules, school disabled modules, teacher delegated modules,
 * combined platform scope, and user-configured shortcut preferences.
 */
import { Link } from '@tanstack/react-router';
import { VFCard, cn } from '@vidyafloww/ui';
import {
  ArrowUpRight,
  Banknote,
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  Home,
  Layers,
  LayoutGrid,
  ListChecks,
  LucideIcon,
  Megaphone,
  MessageSquareWarning,
  NotebookPen,
  PhoneCall,
  Receipt,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ROLES,
  type Role,
  type ResponsibilityLike,
} from '@vidyafloww/constants';
import { useTranslation } from '../../hooks/useTranslation';
import type { TranslationKey } from '../../lib/i18n';
import { ALWAYS_ENABLED_MODULE_IDS } from '../../lib/schoolModules';
import { isWorkspaceTargetAllowed, resolvePermissionTarget } from '../../lib/workspaceAccess';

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
  executiveAccess?: { modules: string[]; actions: string[] } | null;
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
    executiveAccess = null,
    moduleAccessKnown = true,
  }: DashboardAccessOptions,
  moduleIdOrOptions?:
    | string
    | {
        moduleId?: string;
        view?: string | null;
        action?: string | null;
        requiredAction?: string;
      },
): boolean {
  const opts =
    typeof moduleIdOrOptions === 'string'
      ? { moduleId: moduleIdOrOptions }
      : (moduleIdOrOptions ?? {});
  const resolved = resolvePermissionTarget(
    route,
    opts.view ?? null,
    opts.moduleId,
    opts.action ?? null,
  );

  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const alwaysAvailable =
    isDemo ||
    ALWAYS_ENABLED_MODULE_IDS.has(resolved.moduleId) ||
    resolved.moduleId === 'profile' ||
    resolved.moduleId === 'shortcuts';
  if (!alwaysAvailable && !moduleAccessKnown) {
    return false;
  }

  return isWorkspaceTargetAllowed(
    route,
    {
      effectiveRoles,
      responsibilities,
      disabledModules,
      teacherModules,
      executiveAccess,
      moduleAccessKnown,
    },
    opts
  );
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
  labelKey?: TranslationKey;
  labelEn: string;
  labelHi: string;
  route: string;
  search?: Record<string, string>;
  moduleId: string;
  icon: LucideIcon;
  accent: ShortcutAccent;
}

export const ARCHIVED_SHORTCUTS: ShortcutAction[] = [
  {
    id: 'enroll-student',
    labelEn: 'Enroll Student',
    labelHi: 'छात्र नामांकन',
    route: '/admissions',
    search: { view: 'applications', action: 'apply' },
    moduleId: 'admissions',
    icon: UserPlus,
    accent: 'indigo',
  },
  {
    id: 'collect-fee',
    labelEn: 'Collect Fee',
    labelHi: 'शुल्क जमा करें',
    route: '/finance',
    search: { action: 'collect' },
    moduleId: 'finance',
    icon: Wallet,
    accent: 'orange',
  },
  {
    id: 'mark-attendance',
    labelEn: 'Mark Attendance',
    labelHi: 'उपस्थिति दर्ज करें',
    route: '/attendance',
    search: { view: 'students' },
    moduleId: 'attendance',
    icon: CalendarCheck,
    accent: 'emerald',
  },
  {
    id: 'log-enquiry',
    labelEn: 'Log Enquiry',
    labelHi: 'पूछताछ दर्ज करें',
    route: '/admissions',
    search: { view: 'enquiries', action: 'new-enquiry' },
    moduleId: 'enquiries',
    icon: PhoneCall,
    accent: 'pink',
  },
  {
    id: 'add-staff',
    labelEn: 'Add Staff',
    labelHi: 'स्टाफ जोड़ें',
    route: '/teachers',
    search: { action: 'add' },
    moduleId: 'teachers',
    icon: Users,
    accent: 'cyan',
  },
  {
    id: 'enter-marks',
    labelEn: 'Enter Marks',
    labelHi: 'अंक दर्ज करें',
    route: '/examinations',
    search: { view: 'marks' },
    moduleId: 'examinations',
    icon: ClipboardCheck,
    accent: 'violet',
  },
  {
    id: 'assign-proxy',
    labelEn: 'Assign Proxy',
    labelHi: 'प्रॉक्सी लगाएँ',
    route: '/timetable',
    search: { view: 'grid', action: 'proxy' },
    moduleId: 'timetable',
    icon: Calendar,
    accent: 'sky',
  },
  {
    id: 'send-notice',
    labelEn: 'Send Notice',
    labelHi: 'सूचना भेजें',
    route: '/communication',
    search: { action: 'compose' },
    moduleId: 'communication',
    icon: Megaphone,
    accent: 'blue',
  },
  {
    id: 'issue-id-card',
    labelEn: 'Issue ID Card',
    labelHi: 'पहचान पत्र बनाएँ',
    route: '/students',
    search: { view: 'id-cards' },
    moduleId: 'id-cards',
    icon: GraduationCap,
    accent: 'amber',
  },
  {
    id: 'create-task',
    labelEn: 'New Task',
    labelHi: 'नया कार्य',
    route: '/tasks',
    search: { action: 'new' },
    moduleId: 'tasks',
    icon: ListChecks,
    accent: 'teal',
  },
  {
    id: 'lodge-complaint',
    labelEn: 'Log Complaint',
    labelHi: 'शिकायत दर्ज करें',
    route: '/complaints',
    search: { action: 'new' },
    moduleId: 'complaints',
    icon: MessageSquareWarning,
    accent: 'rose',
  },
  {
    id: 'export-report',
    labelEn: 'Export Report',
    labelHi: 'रिपोर्ट डाउनलोड',
    route: '/reports',
    search: { action: 'new' },
    moduleId: 'reports',
    icon: FileSpreadsheet,
    accent: 'sky',
  },
  {
    id: 'student-promotion',
    labelEn: 'Promote Students',
    labelHi: 'छात्र पदोन्नति',
    route: '/students',
    search: { view: 'promotion' },
    moduleId: 'students',
    icon: ArrowUpRight,
    accent: 'indigo',
  },
  {
    id: 'student-directory',
    labelEn: 'Student Directory',
    labelHi: 'छात्र निर्देशिका',
    route: '/students',
    search: { view: 'profile' },
    moduleId: 'students',
    icon: GraduationCap,
    accent: 'blue',
  },
  {
    id: 'classes-houses',
    labelEn: 'Classes & Houses',
    labelHi: 'कक्षाएँ व हाउस',
    route: '/academics',
    search: { view: 'houses' },
    moduleId: 'academics',
    icon: Home,
    accent: 'teal',
  },
  {
    id: 'staff-attendance',
    labelEn: 'Staff Attendance',
    labelHi: 'स्टाफ उपस्थिति',
    route: '/teachers',
    search: { view: 'attendance' },
    moduleId: 'teachers',
    icon: UserCheck,
    accent: 'emerald',
  },
  {
    id: 'staff-payroll',
    labelEn: 'Staff Payroll',
    labelHi: 'स्टाफ पेरोल',
    route: '/payroll',
    moduleId: 'payroll',
    icon: Banknote,
    accent: 'amber',
  },
  {
    id: 'fee-structure',
    labelEn: 'Fee Structure',
    labelHi: 'शुल्क संरचना',
    route: '/finance',
    search: { view: 'structure' },
    moduleId: 'finance',
    icon: Layers,
    accent: 'violet',
  },
  {
    id: 'attendance-reports',
    labelEn: 'Attendance Reports',
    labelHi: 'उपस्थिति रिपोर्ट',
    route: '/reports',
    search: { view: 'attendance-reports' },
    moduleId: 'reports',
    icon: CalendarCheck,
    accent: 'emerald',
  },
  {
    id: 'exam-reports',
    labelEn: 'Exam Reports',
    labelHi: 'परीक्षा रिपोर्ट',
    route: '/reports',
    search: { view: 'exam-reports' },
    moduleId: 'reports',
    icon: ClipboardCheck,
    accent: 'violet',
  },
];

export const PRINCIPAL_QUICK_ACTIONS: ShortcutAction[] = [
  'enroll-student',
  'collect-fee',
  'log-enquiry',
  'student-promotion',
  'classes-houses',
  'add-staff',
  'assign-proxy',
  'staff-payroll',
  'fee-structure',
  'exam-reports',
  'export-report',
  'create-task',
].map((id) => ARCHIVED_SHORTCUTS.find((s) => s.id === id)!);

export const SCHOOL_EXECUTIVE_QUICK_ACTIONS: ShortcutAction[] = [
  'enroll-student',
  'collect-fee',
  'log-enquiry',
  'student-directory',
  'student-promotion',
  'classes-houses',
  'add-staff',
  'staff-attendance',
  'assign-proxy',
  'attendance-reports',
  'export-report',
  'create-task',
].map((id) => ARCHIVED_SHORTCUTS.find((s) => s.id === id)!);

export const TEACHER_QUICK_ACTIONS: ShortcutAction[] = [
  {
    id: 'teacher-mark-attendance',
    labelEn: 'Attendance',
    labelHi: 'उपस्थिति',
    route: '/attendance',
    search: { view: 'students' },
    moduleId: 'attendance',
    icon: CalendarCheck,
    accent: 'emerald',
  },
  {
    id: 'teacher-enter-marks',
    labelEn: 'Enter Marks',
    labelHi: 'अंक प्रविष्टि',
    route: '/examinations',
    search: { view: 'marks' },
    moduleId: 'examinations',
    icon: ClipboardCheck,
    accent: 'violet',
  },
  {
    id: 'teacher-lesson-plan',
    labelEn: 'Lesson Plan',
    labelHi: 'पाठ योजना',
    route: '/teaching',
    search: { view: 'planner' },
    moduleId: 'teaching',
    icon: BookOpen,
    accent: 'blue',
  },
  {
    id: 'teacher-study-notes',
    labelEn: 'Study Notes',
    labelHi: 'अध्ययन सामग्री',
    route: '/teaching',
    search: { view: 'notes' },
    moduleId: 'teaching',
    icon: Layers,
    accent: 'sky',
  },
  {
    id: 'teacher-give-homework',
    labelEn: 'Homework',
    labelHi: 'होमवर्क',
    route: '/teaching',
    search: { view: 'homework' },
    moduleId: 'homework',
    icon: ClipboardList,
    accent: 'orange',
  },
  {
    id: 'teacher-class-diary',
    labelEn: 'Class Diary',
    labelHi: 'कक्षा डायरी',
    route: '/teaching',
    search: { view: 'diary' },
    moduleId: 'teaching',
    icon: NotebookPen,
    accent: 'teal',
  },
  {
    id: 'teacher-classwork',
    labelEn: 'Class-Work',
    labelHi: 'क्लास-वर्क',
    route: '/teaching',
    search: { view: 'classwork' },
    moduleId: 'teaching',
    icon: ListChecks,
    accent: 'indigo',
  },
  {
    id: 'teacher-timetable',
    labelEn: 'My Timetable',
    labelHi: 'मेरी समय-सारणी',
    route: '/timetable',
    search: { view: 'grid' },
    moduleId: 'timetable',
    icon: Calendar,
    accent: 'cyan',
  },
  {
    id: 'teacher-my-students',
    labelEn: 'My Students',
    labelHi: 'मेरे छात्र',
    route: '/students',
    search: { view: 'overview' },
    moduleId: 'students',
    icon: GraduationCap,
    accent: 'amber',
  },
];

export const FAMILY_QUICK_ACTIONS: ShortcutAction[] = [
  {
    id: 'family-attendance',
    labelEn: 'Attendance',
    labelHi: 'उपस्थिति',
    route: '/attendance',
    search: { view: 'family' },
    moduleId: 'attendance',
    icon: CalendarCheck,
    accent: 'emerald',
  },
  {
    id: 'family-leave',
    labelEn: 'Leave Requests',
    labelHi: 'अवकाश आवेदन',
    route: '/attendance',
    search: { view: 'leaves' },
    moduleId: 'attendance',
    icon: CalendarOff,
    accent: 'amber',
  },
  {
    id: 'family-timetable',
    labelEn: 'Timetable',
    labelHi: 'समय-सारणी',
    route: '/timetable',
    search: { view: 'grid' },
    moduleId: 'timetable',
    icon: Calendar,
    accent: 'cyan',
  },
  {
    id: 'family-homework',
    labelEn: 'Homework',
    labelHi: 'होमवर्क',
    route: '/homework',
    search: { view: 'review' },
    moduleId: 'homework',
    icon: ClipboardList,
    accent: 'orange',
  },
  {
    id: 'family-fees',
    labelEn: 'Fees Status',
    labelHi: 'शुल्क स्थिति',
    route: '/',
    search: { view: 'fees' },
    moduleId: 'dashboard',
    icon: Wallet,
    accent: 'rose',
  },
  {
    id: 'family-fee-history',
    labelEn: 'Fee History',
    labelHi: 'शुल्क इतिहास',
    route: '/',
    search: { view: 'fee-history' },
    moduleId: 'dashboard',
    icon: Receipt,
    accent: 'teal',
  },
  {
    id: 'family-exams',
    labelEn: 'Exam Results',
    labelHi: 'परीक्षा परिणाम',
    route: '/',
    search: { view: 'exams' },
    moduleId: 'dashboard',
    icon: GraduationCap,
    accent: 'indigo',
  },
  {
    id: 'family-circulars',
    labelEn: 'Circulars',
    labelHi: 'सूचनाएँ',
    route: '/',
    search: { view: 'circulars' },
    moduleId: 'dashboard',
    icon: Megaphone,
    accent: 'blue',
  },
];

export interface QuickActionsCardProps extends DashboardAccessOptions {
  title: string;
  shortcuts?: ShortcutAction[];
  className?: string;
  compact?: boolean;
  showEditButton?: boolean;
}

export function QuickActionsCard({
  title,
  shortcuts = ARCHIVED_SHORTCUTS,
  className,
  compact = false,
  showEditButton = true,
  ...access
}: QuickActionsCardProps) {
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const visible = shortcuts.filter((action) =>
    isDashboardRouteAccessible(action.route, access, {
      moduleId: action.moduleId,
      view: action.search?.view ?? null,
      action: action.search?.action ?? null,
    })
  );
  if (visible.length === 0) return null;

  return (
    <VFCard
      title={
        <div className="flex items-center gap-2 min-w-0">
          <LayoutGrid className="h-4 w-4 text-primary shrink-0" />
          <span className="truncate">{title}</span>
        </div>
      }
      className={cn('border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-0', className)}
      bodyClassName={compact ? 'p-2.5' : 'p-3.5 flex-1 min-h-0 overflow-y-auto'}
      actions={
        showEditButton && isDashboardRouteAccessible('/shortcuts', access) ? (
          <Link to="/shortcuts" aria-label={t('action.edit')} title={t('action.edit')}
            className="inline-flex h-7 px-2.5 items-center justify-center gap-1 rounded-[4px] border border-border bg-white hover:bg-slate-50 hover:border-slate-400 text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0 transition-colors cursor-pointer">
            <SlidersHorizontal className="h-3 w-3 text-primary" />
            <span>{t('action.edit')}</span>
          </Link>
        ) : undefined
      }
    >
      <div
        className={cn(
          'grid gap-2',
          compact
            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3'
            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5'
        )}
      >
        {visible.map((action) => {
          const Icon = action.icon;
          const style = SHORTCUT_ACCENT_STYLES[action.accent];
          const label = isHindi ? action.labelHi : action.labelEn;
          return (
            <Link
              key={action.id}
              to={action.route as never}
              search={(action.search ?? {}) as never}
              className={cn(
                'relative overflow-hidden rounded-[4px] border transition-all duration-200 flex flex-col items-center justify-center text-center group/shortcut shadow-sm cursor-pointer',
                compact ? 'py-2 px-1.5 gap-1' : 'py-3 px-2.5 gap-1.5',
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
                  'relative z-1 rounded-[4px] border flex items-center justify-center transition-[transform,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/shortcut:scale-[1.06] shrink-0',
                  compact ? 'w-7 h-7' : 'w-8 h-8',
                  style.plate
                )}
              >
                <Icon className={cn(compact ? 'w-3.5 h-3.5' : 'w-4 h-4', 'transition-colors shrink-0', style.icon)} strokeWidth={2.2} />
              </div>
              <p className={cn('relative z-1 w-full font-bold text-slate-900 transition-colors leading-tight truncate px-0.5', compact ? 'text-[10.5px]' : 'text-[11px]', style.titleHover)}>
                {label}
              </p>
            </Link>
          );
        })}
      </div>
    </VFCard>
  );
}
