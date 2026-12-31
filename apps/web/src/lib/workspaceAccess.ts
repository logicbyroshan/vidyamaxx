import {
  ROLES,
  canAccessRouteForRoles,
  type ResponsibilityLike,
  type Role,
} from '@vidyafloww/constants';
import {
  TEACHER_TASK_CATALOG,
  getTeacherTaskKeysForRoute,
  hasTeacherTask,
  type TeacherTaskAction,
  type TeacherTaskGrantMap,
} from '../hooks/useTeacherTasks';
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
  teacherTasks?: TeacherTaskGrantMap | null;
  executiveAccess?: ExecutiveAccessConfig | null;
  moduleAccessKnown?: boolean;
}

const READ_ONLY_QUERY_ACTIONS = new Set([
  'view',
  'read',
  'preview',
  'print',
  'download',
  'export',
]);

const QUERY_ACTION_REQUIREMENT: Record<string, string> = {
  apply: 'create',
  collect: 'create',
  'new-enquiry': 'create',
  add: 'create',
  proxy: 'edit',
  compose: 'create',
  new: 'create',
  create: 'create',
  edit: 'edit',
  update: 'edit',
  manage: 'manage',
  delete: 'delete',
  remove: 'delete',
  approve: 'approve',
  revoke: 'delete',
};

function resolveRequiredAction(
  queryAction: string | null,
  explicitRequiredAction?: string,
): string {
  if (explicitRequiredAction) return explicitRequiredAction;
  if (!queryAction) return 'view';
  const normalized = queryAction.trim().toLowerCase();
  if (!normalized || READ_ONLY_QUERY_ACTIONS.has(normalized)) return 'view';
  return QUERY_ACTION_REQUIREMENT[normalized] ?? 'manage';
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
  '/students?view=roll-numbers': SCHOOL_ONLY_ROLES,
  '/students?view=gate-pass': SCHOOL_ONLY_ROLES,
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
  '/attendance?view=leaves': [ROLES.STUDENT, ROLES.PARENT],
  '/attendance?view=overview': [ROLES.TEACHER],
  '/attendance?view=students': [ROLES.TEACHER],
  '/attendance?view=student-leave': [ROLES.TEACHER],
  '/attendance?view=reports': [ROLES.TEACHER],
  '/attendance?view=notifications': [ROLES.TEACHER],

  // Staff & HR subviews
  '/teachers?view=overview': SCHOOL_ONLY_ROLES,
  '/teachers?view=departments': SCHOOL_ONLY_ROLES,
  '/teachers?view=subjects': SCHOOL_ONLY_ROLES,
  '/teachers?view=subjects-class-teacher': SCHOOL_ONLY_ROLES,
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

  // Payroll subviews (Principal & School Executive with payroll access)
  '/payroll?view=runs': SCHOOL_ONLY_ROLES,
  '/payroll?view=heads': SCHOOL_ONLY_ROLES,
  '/payroll?view=structures': SCHOOL_ONLY_ROLES,
  '/payroll?view=loans': SCHOOL_ONLY_ROLES,
  '/payroll?view=monthly': SCHOOL_ONLY_ROLES,
  '/payroll?view=statutory': SCHOOL_ONLY_ROLES,
  '/payroll?view=reports': SCHOOL_ONLY_ROLES,

  // Fees & Accounting governance (refunds/accounts/periods Principal only; Fee Structure viewable by Principal & Executive)
  '/finance?view=structure': SCHOOL_ONLY_ROLES,
  '/finance?view=refunds': PRINCIPAL_ONLY_ROLES,
  '/finance?view=invoices': SCHOOL_ONLY_ROLES,
  '/finance?view=history': SCHOOL_ONLY_ROLES,
  '/finance?view=receipt-design': SCHOOL_ONLY_ROLES,
  '/accounting?view=accounts': PRINCIPAL_ONLY_ROLES,
  '/accounting?view=periods': PRINCIPAL_ONLY_ROLES,

  // Teaching & Homework subviews (Teacher only for teaching)
  '/teaching?view=planner': [ROLES.TEACHER],
  '/teaching?view=diary': [ROLES.TEACHER],
  '/teaching?view=classwork': [ROLES.TEACHER],
  '/teaching?view=lp-fields': [ROLES.TEACHER],
  '/teaching?view=homework': [ROLES.TEACHER],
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
  '/reports?view=masters': SCHOOL_ONLY_ROLES,
  '/reports?view=attendance-reports': ALL_INSTITUTIONAL_ROLES,
  '/reports?view=exam-reports': PRINCIPAL_ONLY_ROLES,
};

/**
 * Maps sub-module IDs to their parent executive module IDs so restricted
 * School Executives delegated e.g. `admissions` can also open `enquiries`,
 * while keeping `disabledModules` plan checks strictly independent per module.
 */
const EXECUTIVE_MODULE_ALIASES: Record<string, string[]> = {
  enquiries: ['enquiries', 'admissions'],
  'id-cards': ['id-cards', 'students'],
  fees: ['fees', 'finance'],
  calendar: ['calendar', 'timetable'],
  leave: ['leave', 'hr', 'teachers'],
  homework: ['homework', 'academics'],
  'report-cards': ['report-cards', 'examinations'],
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
  explicitAction?: string | null,
): {
  cleanRoute: string;
  permissionPath: string;
  moduleId: string;
  subviewKey: string | null;
  resolvedView: string | null;
  queryAction: string | null;
} {
  const [rawPath, rawSearch] = route.split('?');
  const cleanRoute = normalizeRoutePath(rawPath || '/');
  const params = rawSearch ? new URLSearchParams(rawSearch) : null;
  const resolvedView =
    view !== undefined
      ? view
      : params
        ? params.get('view')
        : null;
  const queryAction =
    explicitAction !== undefined
      ? explicitAction
      : params
        ? params.get('action')
        : null;

  const mergedLegacy = mergedModuleForView(cleanRoute, resolvedView ?? null);
  const permissionPath = mergedLegacy ?? cleanRoute;
  const moduleId =
    explicitModuleId ??
    (permissionPath === '/'
      ? 'dashboard'
      : permissionPath.split('/').filter(Boolean)[0] ?? 'dashboard');
  const subviewKey = resolvedView ? `${cleanRoute}?view=${resolvedView}` : null;

  return { cleanRoute, permissionPath, moduleId, subviewKey, resolvedView, queryAction };
}

const VALID_TEACHER_TASK_ACTIONS = new Set<TeacherTaskAction>(['view', 'create', 'edit']);

/**
 * Single source of truth for route + ?view= + ?action= + role + school-plan + delegated-module/task access.
 * Strictly fails closed on missing/empty/malformed grants and never treats a narrow grant
 * (e.g. `view`-only, a single sub-option like `enquiries`, `fees.history`, or a single subview key)
 * as full module access.
 */
export function isWorkspaceTargetAllowed(
  route: string,
  {
    effectiveRoles,
    responsibilities = [],
    disabledModules = [],
    teacherModules = null,
    teacherTasks = null,
    executiveAccess = null,
    moduleAccessKnown = true,
  }: WorkspaceAccessOptions,
  options?: {
    view?: string | null;
    moduleId?: string;
    action?: string | null;
    requiredAction?: string;
    allowedRoles?: Role[];
  },
): boolean {
  if (!Array.isArray(effectiveRoles) || effectiveRoles.length === 0) return false;

  const { cleanRoute, permissionPath, moduleId, subviewKey, resolvedView, queryAction } =
    resolvePermissionTarget(
      route,
      options?.view,
      options?.moduleId,
      options?.action,
    );
  const effectiveRequiredAction = resolveRequiredAction(queryAction, options?.requiredAction);

  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const alwaysAvailable =
    isDemo ||
    ALWAYS_ENABLED_MODULE_IDS.has(moduleId) ||
    moduleId === 'profile' ||
    moduleId === 'shortcuts';

  if (
    !alwaysAvailable &&
    (!moduleAccessKnown || !Array.isArray(disabledModules) || disabledModules.includes(moduleId))
  ) {
    return false;
  }

  const isTeacherOnly =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.PLATFORM_ADMIN) &&
    !effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE) &&
    !isDemo;

  if (isTeacherOnly) {
    const taskKeys = getTeacherTaskKeysForRoute(cleanRoute, resolvedView);
    if (taskKeys.length > 0) {
      const taskAction = VALID_TEACHER_TASK_ACTIONS.has(effectiveRequiredAction as TeacherTaskAction)
        ? (effectiveRequiredAction as TeacherTaskAction)
        : null;
      const taskPermitted =
        taskAction !== null &&
        teacherTasks !== null &&
        typeof teacherTasks === 'object' &&
        !Array.isArray(teacherTasks) &&
        taskKeys.some(
          (key) =>
            TEACHER_TASK_CATALOG[key].allowedActions.includes(taskAction) &&
            hasTeacherTask(teacherTasks, key, taskAction),
        );

      // Mutation requests on task-controlled routes require an explicit branch task grant.
      if (effectiveRequiredAction !== 'view') {
        return taskPermitted;
      }
      // Read requests granted via an explicit branch task bypass classroom role/module denials.
      if (taskPermitted) {
        return true;
      }
    }
  }

  const applyExecutiveModuleFilter =
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL) &&
    executiveAccess !== null;

  if (applyExecutiveModuleFilter) {
    if (!['dashboard', 'profile', 'shortcuts'].includes(moduleId)) {
      if (
        !Array.isArray(executiveAccess.modules) ||
        !Array.isArray(executiveAccess.actions) ||
        executiveAccess.actions.length === 0
      ) {
        return false;
      }
      const candidateIds = EXECUTIVE_MODULE_ALIASES[moduleId] ?? [moduleId];
      if (!candidateIds.some((id) => executiveAccess.modules.includes(id))) {
        return false;
      }
      if (effectiveRequiredAction === 'manage') {
        if (
          !executiveAccess.actions.includes('edit') &&
          !executiveAccess.actions.includes('create')
        ) {
          return false;
        }
      } else if (!executiveAccess.actions.includes(effectiveRequiredAction)) {
        return false;
      }
    }
  }

  const applyTeacherModuleFilter =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    teacherModules !== null;

  if (applyTeacherModuleFilter) {
    if (!['dashboard', 'profile', 'shortcuts'].includes(moduleId)) {
      if (!Array.isArray(teacherModules) || !teacherModules.includes(moduleId)) {
        return false;
      }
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
