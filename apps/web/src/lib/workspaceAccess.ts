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
const ADMIN_EXEC_TEACHER_ROLES: Role[] = [...SCHOOL_ONLY_ROLES, ROLES.TEACHER];
const ADMIN_EXEC_FAMILY_TEACHER_ROLES: Role[] = [
  ...ADMIN_EXEC_TEACHER_ROLES,
  ROLES.STUDENT,
  ROLES.PARENT,
];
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
 * task subviews (e.g. family accounts opening /teachers?view=attendance or /timetable?view=load).
 */
export const SUBVIEW_ROLE_RULES: Record<string, Role[]> = {
  // Students subviews
  '/students?view=overview': ADMIN_EXEC_TEACHER_ROLES,
  '/students?view=profile': ADMIN_EXEC_TEACHER_ROLES,
  '/students?view=classes': SCHOOL_ONLY_ROLES,
  '/students?view=promotion': SCHOOL_ONLY_ROLES,
  '/students?view=transfer': SCHOOL_ONLY_ROLES,
  '/students?view=reports': SCHOOL_ONLY_ROLES,

  // Attendance subviews (Student-focused)
  '/attendance?view=family': ADMIN_EXEC_FAMILY_TEACHER_ROLES,
  '/attendance?view=overview': ADMIN_EXEC_TEACHER_ROLES,
  '/attendance?view=students': ADMIN_EXEC_TEACHER_ROLES,
  '/attendance?view=student-leave': ADMIN_EXEC_TEACHER_ROLES,
  '/attendance?view=reports': SCHOOL_ONLY_ROLES,
  '/attendance?view=notifications': ADMIN_EXEC_TEACHER_ROLES,

  // Staff & HR subviews
  '/teachers?view=overview': SCHOOL_ONLY_ROLES,
  '/teachers?view=attendance': SCHOOL_ONLY_ROLES,
  '/teachers?view=payroll': SCHOOL_ONLY_ROLES,
  '/teachers?view=reports': SCHOOL_ONLY_ROLES,
  '/teachers?view=roles': [ROLES.PRINCIPAL, ROLES.SCHOOL_ADMIN],

  // Timetable subviews
  '/timetable?view=overview': SCHOOL_ONLY_ROLES,
  '/timetable?view=session': SCHOOL_ONLY_ROLES,
  '/timetable?view=subjects': SCHOOL_ONLY_ROLES,
  '/timetable?view=teachers': SCHOOL_ONLY_ROLES,
  '/timetable?view=load': SCHOOL_ONLY_ROLES,
  '/timetable?view=grid': ADMIN_EXEC_FAMILY_TEACHER_ROLES,
  '/timetable?view=reports': SCHOOL_ONLY_ROLES,

  // Examinations subviews
  '/examinations?view=overview': ADMIN_EXEC_TEACHER_ROLES,
  '/examinations?view=config': SCHOOL_ONLY_ROLES,
  '/examinations?view=timetable': ADMIN_EXEC_TEACHER_ROLES,
  '/examinations?view=marks': ADMIN_EXEC_TEACHER_ROLES,
  '/examinations?view=grading': SCHOOL_ONLY_ROLES,
  '/examinations?view=analytics': ADMIN_EXEC_TEACHER_ROLES,
  '/examinations?view=reports': SCHOOL_ONLY_ROLES,

  // Teaching & Homework subviews
  '/teaching?view=planner': ADMIN_EXEC_TEACHER_ROLES,
  '/teaching?view=diary': ADMIN_EXEC_TEACHER_ROLES,
  '/teaching?view=notes': ADMIN_EXEC_TEACHER_ROLES,
  '/teaching?view=live': ADMIN_EXEC_TEACHER_ROLES,
  '/homework?view=give': ADMIN_EXEC_TEACHER_ROLES,
  '/homework?view=review': ADMIN_EXEC_FAMILY_TEACHER_ROLES,

  // Statutory reports subviews
  '/reports?view=udise': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=cbse': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=mpbse': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=rte': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=filings': ALL_INSTITUTIONAL_ROLES,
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
