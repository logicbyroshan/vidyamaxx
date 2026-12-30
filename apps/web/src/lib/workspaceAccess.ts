import {
  ROLES,
  canAccessRouteForRoles,
  type ResponsibilityLike,
  type Role,
} from '@vidyafloww/constants';
import { mergedModuleForView } from './mergedModuleViews';
import { ALWAYS_ENABLED_MODULE_IDS } from './schoolModules';

export interface ExecutiveAccessConfig {
  modules: string[];
  actions: string[];
}

export interface WorkspaceAccessOptions {
  effectiveRoles: Role[];
  responsibilities?: ResponsibilityLike[];
  disabledModules?: string[];
  teacherModules?: string[] | null;
  executiveAccess?: ExecutiveAccessConfig | null;
  moduleAccessKnown?: boolean;
}

const SCHOOL_ONLY_ROLES: Role[] = [ROLES.PRINCIPAL, ROLES.SCHOOL_EXECUTIVE];
const PRINCIPAL_ONLY_ROLES: Role[] = [ROLES.PRINCIPAL];
const ADMIN_EXEC_TEACHER_ROLES: Role[] = [...SCHOOL_ONLY_ROLES, ROLES.TEACHER];
const TEACHER_FAMILY_ROLES: Role[] = [ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT];
const ALL_INSTITUTIONAL_ROLES: Role[] = [
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
  ROLES.PRINCIPAL,
];

/**
 * Explicit subview-level role allowances used by Sidebar, AppShell direct URL guards,
 * CommandPalette, and QuickActionsCard so parent route access never exposes unrelated
 * task subviews (e.g. family accounts opening /teachers?view=attendance or Principal/Executive
 * opening teacher-only attendance marking or exam entry).
 */
export const SUBVIEW_ROLE_RULES: Record<string, Role[]> = {
  // Admissions setup/designer subviews (Principal only)
  '/admissions?view=configure': PRINCIPAL_ONLY_ROLES,
  '/admissions?view=designer': PRINCIPAL_ONLY_ROLES,

  // Students subviews
  '/students?view=overview': ADMIN_EXEC_TEACHER_ROLES,
  '/students?view=profile': ADMIN_EXEC_TEACHER_ROLES,
  '/students?view=promotion': SCHOOL_ONLY_ROLES,
  '/students?view=transfer': SCHOOL_ONLY_ROLES,
  '/students?view=bulk-update': PRINCIPAL_ONLY_ROLES,
  '/students?view=reports': SCHOOL_ONLY_ROLES,

  // Academics subviews
  '/academics?view=classes': ADMIN_EXEC_TEACHER_ROLES,
  '/academics?view=class-teachers': SCHOOL_ONLY_ROLES,
  '/academics?view=subject-matrix': SCHOOL_ONLY_ROLES,
  '/academics?view=houses': SCHOOL_ONLY_ROLES,
  '/academics?view=syllabus': SCHOOL_ONLY_ROLES,
  '/academics?view=optional': SCHOOL_ONLY_ROLES,

  // Attendance subviews (Teacher marks registers; Student/Parent view own; Principal/Exec use /reports?view=attendance-reports)
  '/attendance?view=family': TEACHER_FAMILY_ROLES,
  '/attendance?view=overview': [ROLES.TEACHER],
  '/attendance?view=students': [ROLES.TEACHER],
  '/attendance?view=student-leave': [ROLES.TEACHER],
  '/attendance?view=reports': [ROLES.TEACHER],
  '/attendance?view=notifications': [ROLES.TEACHER],

  // Staff & HR subviews
  '/teachers?view=overview': SCHOOL_ONLY_ROLES,
  '/teachers?view=masters': PRINCIPAL_ONLY_ROLES,
  '/teachers?view=bulk-updates': PRINCIPAL_ONLY_ROLES,
  '/teachers?view=attendance': SCHOOL_ONLY_ROLES,
  '/teachers?view=payroll': SCHOOL_ONLY_ROLES,
  '/teachers?view=reports': SCHOOL_ONLY_ROLES,
  '/teachers?view=roles': [ROLES.PRINCIPAL, ROLES.SCHOOL_ADMIN],

  // Timetable subviews (setup/auto-build Principal only)
  '/timetable?view=overview': SCHOOL_ONLY_ROLES,
  '/timetable?view=session': PRINCIPAL_ONLY_ROLES,
  '/timetable?view=subjects': PRINCIPAL_ONLY_ROLES,
  '/timetable?view=teachers': PRINCIPAL_ONLY_ROLES,
  '/timetable?view=load': PRINCIPAL_ONLY_ROLES,
  '/timetable?view=auto-build': PRINCIPAL_ONLY_ROLES,
  '/timetable?view=grid': [...SCHOOL_ONLY_ROLES, ...TEACHER_FAMILY_ROLES],
  '/timetable?view=reports': SCHOOL_ONLY_ROLES,

  // Examinations subviews (Teacher only; Principal views exam reports inside /reports?view=exam-reports)
  '/examinations?view=overview': [ROLES.TEACHER],
  '/examinations?view=config': [ROLES.TEACHER],
  '/examinations?view=timetable': [ROLES.TEACHER],
  '/examinations?view=marks': [ROLES.TEACHER],
  '/examinations?view=grading': [ROLES.TEACHER],
  '/examinations?view=analytics': [ROLES.TEACHER],
  '/examinations?view=reports': [ROLES.TEACHER],

  // Fees & Accounting governance (structure/refunds/accounts/periods Principal only)
  '/finance?view=structure': PRINCIPAL_ONLY_ROLES,
  '/finance?view=refunds': PRINCIPAL_ONLY_ROLES,
  '/accounting?view=accounts': PRINCIPAL_ONLY_ROLES,
  '/accounting?view=periods': PRINCIPAL_ONLY_ROLES,

  // Teaching & Homework subviews (Teacher only for teaching)
  '/teaching?view=planner': [ROLES.TEACHER],
  '/teaching?view=diary': [ROLES.TEACHER],
  '/teaching?view=notes': [ROLES.TEACHER],
  '/teaching?view=live': [ROLES.TEACHER],
  '/homework?view=give': [ROLES.TEACHER],
  '/homework?view=review': [...SCHOOL_ONLY_ROLES, ...TEACHER_FAMILY_ROLES],

  // Statutory & operational reports subviews
  '/reports?view=udise': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=cbse': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=mpbse': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=rte': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=filings': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=attendance-reports': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=exam-reports': PRINCIPAL_ONLY_ROLES,
};

export function normalizeRoutePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const firstSegment = pathname.split('/').filter(Boolean)[0];
  return firstSegment ? `/${firstSegment}` : '/';
}

export function resolvePermissionTarget(
  route: string,
  view?: string | null,
  explicitModuleId?: string,
): {
  cleanRoute: string;
  permissionPath: string;
  moduleId: string;
  subviewKey: string | null;
} {
  const [rawPath, rawSearch] = route.split('?');
  const cleanRoute = normalizeRoutePath(rawPath || '/');
  const resolvedView =
    view !== undefined
      ? view
      : rawSearch
        ? new URLSearchParams(rawSearch).get('view')
        : null;

  const mergedLegacy = mergedModuleForView(cleanRoute, resolvedView ?? null);
  const permissionPath = mergedLegacy ?? cleanRoute;
  const moduleId =
    explicitModuleId ??
    (permissionPath === '/'
      ? 'dashboard'
      : permissionPath.split('/').filter(Boolean)[0] ?? 'dashboard');
  const subviewKey = resolvedView ? `${cleanRoute}?view=${resolvedView}` : null;

  return { cleanRoute, permissionPath, moduleId, subviewKey };
}

/**
 * Single source of truth for route + ?view= + role + school-plan + teacher-module access.
 */
export function isWorkspaceTargetAllowed(
  route: string,
  {
    effectiveRoles,
    responsibilities = [],
    disabledModules = [],
    teacherModules = null,
    executiveAccess = null,
    moduleAccessKnown = true,
  }: WorkspaceAccessOptions,
  options?: {
    view?: string | null;
    moduleId?: string;
    allowedRoles?: Role[];
  },
): boolean {
  if (effectiveRoles.length === 0) return false;

  const { permissionPath, moduleId, subviewKey } = resolvePermissionTarget(
    route,
    options?.view,
    options?.moduleId,
  );

  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const alwaysAvailable =
    isDemo ||
    ALWAYS_ENABLED_MODULE_IDS.has(moduleId) ||
    moduleId === 'profile' ||
    moduleId === 'shortcuts';

  if (!alwaysAvailable && (!moduleAccessKnown || disabledModules.includes(moduleId))) {
    return false;
  }

  const applyExecutiveModuleFilter =
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL) &&
    executiveAccess !== null;

  if (applyExecutiveModuleFilter) {
    if (!['dashboard', 'profile', 'shortcuts'].includes(moduleId) && !executiveAccess.modules.includes(moduleId)) {
      return false;
    }
  }

  const applyTeacherModuleFilter =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    teacherModules !== null;

  if (applyTeacherModuleFilter) {
    if (!['dashboard', 'profile', 'shortcuts'].includes(moduleId) && !teacherModules.includes(moduleId)) {
      return false;
    }
  }

  if (!canAccessRouteForRoles(permissionPath, effectiveRoles, responsibilities)) {
    return false;
  }

  if (isDemo) return true;

  if (options?.allowedRoles && options.allowedRoles.length > 0) {
    if (!effectiveRoles.some((r) => options.allowedRoles!.includes(r))) {
      return false;
    }
  }

  if (subviewKey && SUBVIEW_ROLE_RULES[subviewKey]) {
    const allowed = SUBVIEW_ROLE_RULES[subviewKey];
    if (!effectiveRoles.some((r) => allowed.includes(r))) {
      return false;
    }
  }

  return true;
}
