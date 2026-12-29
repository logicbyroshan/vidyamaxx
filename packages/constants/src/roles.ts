/**
 * @vidyafloww/constants — 4-Tier User Types & Module Access Matrix
 *
 * Canonical frontend/shared mirror of `apps/backend/core/users/models.py` (`UserType`).
 * 4 Tiers: Platform, School, Teacher, End-User (7 user types total).
 */

export const USER_TIERS = {
  PLATFORM: 'platform',
  SCHOOL: 'school',
  TEACHER: 'teacher',
  END_USER: 'end_user',
} as const;

export type UserTier = (typeof USER_TIERS)[keyof typeof USER_TIERS];

export const TIER_LABELS: Record<UserTier, string> = {
  [USER_TIERS.PLATFORM]: 'Platform Tier',
  [USER_TIERS.SCHOOL]: 'School Tier',
  [USER_TIERS.TEACHER]: 'Teacher Tier',
  [USER_TIERS.END_USER]: 'End-User Tier',
};

export const ROLES = {
  // Platform Tier
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
  PLATFORM_EXECUTIVE: 'PLATFORM_EXECUTIVE',
  // School Tier
  SCHOOL_ADMIN: 'SCHOOL_ADMIN',
  SCHOOL_EXECUTIVE: 'SCHOOL_EXECUTIVE',
  // Teacher Tier
  TEACHER: 'TEACHER',
  // End-User Tier
  STUDENT: 'STUDENT',
  PARENT: 'PARENT',
  // Showcase Tier (all modules)
  DEMO: 'DEMO',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  [ROLES.PLATFORM_ADMIN]: 'Platform Admin',
  [ROLES.PLATFORM_EXECUTIVE]: 'Platform Executive',
  [ROLES.SCHOOL_ADMIN]: 'School Admin',
  [ROLES.SCHOOL_EXECUTIVE]: 'School Executive',
  [ROLES.TEACHER]: 'Teacher',
  [ROLES.STUDENT]: 'Student',
  [ROLES.PARENT]: 'Parent',
  [ROLES.DEMO]: 'Demo',
};

export const ROLE_TIERS: Record<Role, UserTier> = {
  [ROLES.PLATFORM_ADMIN]: USER_TIERS.PLATFORM,
  [ROLES.PLATFORM_EXECUTIVE]: USER_TIERS.PLATFORM,
  [ROLES.SCHOOL_ADMIN]: USER_TIERS.SCHOOL,
  [ROLES.SCHOOL_EXECUTIVE]: USER_TIERS.SCHOOL,
  [ROLES.TEACHER]: USER_TIERS.TEACHER,
  [ROLES.STUDENT]: USER_TIERS.END_USER,
  [ROLES.PARENT]: USER_TIERS.END_USER,
  [ROLES.DEMO]: USER_TIERS.SCHOOL,
};

export interface ResponsibilityLike {
  work_division: string;
  actions: string[];
}

export interface MembershipRoleLike {
  user_type: string;
  tenant_id?: string | null;
  school_id?: string | null;
}

export interface RouteAccessRule {
  roles: Role[];
  staffDivisions?: string[];
}

const ALL_ROLES: Role[] = [
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
  ROLES.TEACHER,
  ROLES.STUDENT,
  ROLES.PARENT,
  ROLES.DEMO,
];

const PLATFORM_ONLY: Role[] = [
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
];

const SCHOOL_ONLY: Role[] = [
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
];

/**
 * Strict separate module access map across all tiers & roles:
 * - Platform Admin / Platform Executive: Governance, Licensing, Settings, Security, Audit, Statistics, Reports
 * - School Admin: Full school management, oversight, accounting & operations
 * - School Executive: Operational & HR modules (Teachers, Admissions, Finance, Payroll, Library, Hostel, Transport, etc.)
 * - Teacher: Classroom & common teacher modules; when marked as School Executive by a School Admin, gets union of both
 * - Student / Parent: Self-service portal modules only
 * - Demo: Showcase role with interactive access to every module across the platform
 */
const BASE_ROUTE_ACCESS_RULES: Record<string, RouteAccessRule> = {
  // Common across all roles
  '/': { roles: ALL_ROLES },
  '/dashboard': { roles: ALL_ROLES },
  '/profile': { roles: ALL_ROLES },
  '/help': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY, ROLES.TEACHER] },
  // Common school & teacher modules
  '/students': { roles: [...SCHOOL_ONLY, ROLES.TEACHER] },
  '/communication': { roles: [...SCHOOL_ONLY, ROLES.TEACHER] },
  '/tasks': { roles: [...SCHOOL_ONLY, ROLES.TEACHER] },
  '/complaints': { roles: [...SCHOOL_ONLY, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/surveys': { roles: [...SCHOOL_ONLY, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/reports': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY, ROLES.TEACHER] },
  // Teacher / classroom modules
  '/attendance': { roles: [...SCHOOL_ONLY, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/timetable': { roles: [ROLES.SCHOOL_ADMIN, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/calendar': { roles: [...SCHOOL_ONLY, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/academics': { roles: [ROLES.SCHOOL_ADMIN, ROLES.TEACHER, ROLES.STUDENT] },
  '/teaching': { roles: [ROLES.SCHOOL_ADMIN, ROLES.TEACHER] },
  '/homework': { roles: [ROLES.SCHOOL_ADMIN, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/examinations': { roles: [ROLES.SCHOOL_ADMIN, ROLES.TEACHER] },
  '/online-exams': { roles: [ROLES.SCHOOL_ADMIN, ROLES.TEACHER, ROLES.STUDENT] },
  '/leave': { roles: [...SCHOOL_ONLY, ROLES.TEACHER] },
  // School operational modules (School Admin / School Executive; Teachers gain these when also marked Executive)
  '/teachers': { roles: SCHOOL_ONLY },
  '/admissions': { roles: SCHOOL_ONLY },
  '/enquiries': { roles: SCHOOL_ONLY },
  '/finance': { roles: SCHOOL_ONLY },
  '/transport': { roles: SCHOOL_ONLY },
  '/certificates': { roles: SCHOOL_ONLY },
  '/report-cards': { roles: SCHOOL_ONLY },
  '/library': { roles: SCHOOL_ONLY },
  '/hostel': { roles: SCHOOL_ONLY },
  '/celebrations': { roles: [...SCHOOL_ONLY, ROLES.TEACHER] },
  '/ptm': { roles: [...SCHOOL_ONLY, ROLES.TEACHER] },
  '/lost-found': { roles: [...SCHOOL_ONLY, ROLES.TEACHER] },
  '/achievements': { roles: [...SCHOOL_ONLY, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/canteen': { roles: [...SCHOOL_ONLY, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/integrations': { roles: SCHOOL_ONLY },
  '/purchasing': { roles: SCHOOL_ONLY },
  '/operations': { roles: SCHOOL_ONLY },
  '/shortcuts': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY] },
  // School Admin & Executive admin/doc tools
  '/payroll': { roles: SCHOOL_ONLY },
  '/forms': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STUDENT, ROLES.PARENT] },
  '/messages': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STUDENT, ROLES.PARENT] },
  '/accounting': { roles: [ROLES.SCHOOL_ADMIN] },
  '/scheduler': { roles: [ROLES.SCHOOL_ADMIN] },
  '/alumni': { roles: [ROLES.SCHOOL_ADMIN] },
  '/id-cards': { roles: SCHOOL_ONLY },
  '/statistics': { roles: [...PLATFORM_ONLY, ROLES.SCHOOL_ADMIN] },
  '/school-profile': { roles: [...PLATFORM_ONLY, ROLES.SCHOOL_ADMIN] },
  '/login': { roles: ALL_ROLES },
  // Platform Tier governance
  '/modules': { roles: PLATFORM_ONLY },
  '/license': { roles: PLATFORM_ONLY },
  '/settings': { roles: PLATFORM_ONLY },
  '/security': { roles: PLATFORM_ONLY },
  '/audit': { roles: PLATFORM_ONLY },
};

export const ROUTE_ACCESS_RULES: Record<string, RouteAccessRule> = Object.fromEntries(
  Object.entries(BASE_ROUTE_ACCESS_RULES).map(([route, rule]) => [
    route,
    {
      ...rule,
      roles: rule.roles.includes(ROLES.DEMO) ? rule.roles : [...rule.roles, ROLES.DEMO],
    },
  ])
);

/**
 * Modules assignable to Teacher accounts by School Admin or School Executive.
 * `dashboard` and `profile` are always enabled so teachers can never lock themselves out.
 */
export interface AssignableTeacherModule {
  id: string;
  route: string;
  label: string;
  group: 'classroom' | 'common';
}

export const TEACHER_ASSIGNABLE_MODULES: AssignableTeacherModule[] = [
  { id: 'students', route: '/students', label: 'Students', group: 'classroom' },
  { id: 'attendance', route: '/attendance', label: 'Attendance', group: 'classroom' },
  { id: 'timetable', route: '/timetable', label: 'Timetable', group: 'classroom' },
  { id: 'academics', route: '/academics', label: 'Academics', group: 'classroom' },
  { id: 'teaching', route: '/teaching', label: 'Teaching', group: 'classroom' },
  { id: 'homework', route: '/homework', label: 'Homework', group: 'classroom' },
  { id: 'examinations', route: '/examinations', label: 'Examinations', group: 'classroom' },
  { id: 'online-exams', route: '/online-exams', label: 'Tests & Quizzes', group: 'classroom' },
  { id: 'communication', route: '/communication', label: 'Communication', group: 'common' },
  { id: 'calendar', route: '/calendar', label: 'Yearly Calendar', group: 'common' },
  { id: 'leave', route: '/leave', label: 'Staff Leave', group: 'common' },
  { id: 'tasks', route: '/tasks', label: 'My Tasks', group: 'common' },
  { id: 'complaints', route: '/complaints', label: 'Complaints', group: 'common' },
  { id: 'surveys', route: '/surveys', label: 'Surveys', group: 'common' },
  { id: 'celebrations', route: '/celebrations', label: 'Birthday Wishes', group: 'common' },
  { id: 'ptm', route: '/ptm', label: 'PTM Scheduler', group: 'common' },
  { id: 'lost-found', route: '/lost-found', label: 'Lost & Found', group: 'common' },
  { id: 'achievements', route: '/achievements', label: 'Achievements', group: 'common' },
  { id: 'canteen', route: '/canteen', label: 'Canteen Menu', group: 'common' },
  { id: 'reports', route: '/reports', label: 'Reports', group: 'common' },
];

export const DEFAULT_TEACHER_MODULE_IDS: string[] = TEACHER_ASSIGNABLE_MODULES.map((m) => m.id);

/** Normalize any role string to one of the 7 canonical UserType codes if recognized. */
export function normalizeUserType(userType?: string | null): Role | null {
  if (!userType) return null;
  const upper = userType.toUpperCase() as Role;
  return upper in ROLE_LABELS ? upper : null;
}

/** Return the human-readable display label for a canonical UserType code. */
export function getUserTypeLabel(userType?: string | null): string {
  const role = normalizeUserType(userType);
  if (role) return ROLE_LABELS[role];
  if (!userType) return ROLE_LABELS[ROLES.TEACHER];
  return userType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Return the canonical tier key for a UserType code. */
export function getUserTier(userType?: string | null): UserTier {
  const role = normalizeUserType(userType);
  return role ? ROLE_TIERS[role] : USER_TIERS.TEACHER;
}

/** Return the human-readable tier label for a UserType code. */
export function getUserTierLabel(userType?: string | null): string {
  return TIER_LABELS[getUserTier(userType)];
}

/**
 * Compute all effective roles for the active tenant/school context:
 * - Includes activeMembership's role.
 * - Combines PLATFORM_ADMIN + SCHOOL_ADMIN when the same email holds both on the tenant/school.
 * - Combines TEACHER + SCHOOL_EXECUTIVE when a Teacher has also been granted School Executive on the school.
 */
export function getEffectiveRoles(
  activeMembership: MembershipRoleLike | null | undefined,
  memberships: MembershipRoleLike[] = []
): Role[] {
  const activeRole = normalizeUserType(activeMembership?.user_type);
  if (!activeRole) return [];
  if (activeRole === ROLES.DEMO) {
    return [
      ROLES.DEMO,
      ROLES.PLATFORM_ADMIN,
      ROLES.PLATFORM_EXECUTIVE,
      ROLES.SCHOOL_ADMIN,
      ROLES.SCHOOL_EXECUTIVE,
    ];
  }
  const roles = new Set<Role>([activeRole]);
  const tenantId = activeMembership?.tenant_id ?? null;
  const schoolId = activeMembership?.school_id ?? null;

  const sameTenant = memberships.filter((m) => !tenantId || !m.tenant_id || m.tenant_id === tenantId);

  if (activeRole === ROLES.PLATFORM_ADMIN || activeRole === ROLES.SCHOOL_ADMIN) {
    const hasPlatformAdmin = sameTenant.some((m) => normalizeUserType(m.user_type) === ROLES.PLATFORM_ADMIN);
    const hasSchoolAdmin = sameTenant.some(
      (m) =>
        normalizeUserType(m.user_type) === ROLES.SCHOOL_ADMIN &&
        (!schoolId || m.school_id === schoolId)
    );
    if (hasPlatformAdmin && hasSchoolAdmin) {
      roles.add(ROLES.PLATFORM_ADMIN);
      roles.add(ROLES.SCHOOL_ADMIN);
    }
  }

  if ((activeRole === ROLES.TEACHER || activeRole === ROLES.SCHOOL_EXECUTIVE) && schoolId) {
    const sameSchool = sameTenant.filter((m) => m.school_id === schoolId);
    const hasTeacher = sameSchool.some((m) => normalizeUserType(m.user_type) === ROLES.TEACHER);
    const hasExecutive = sameSchool.some((m) => normalizeUserType(m.user_type) === ROLES.SCHOOL_EXECUTIVE);
    if (hasTeacher && hasExecutive) {
      roles.add(ROLES.TEACHER);
      roles.add(ROLES.SCHOOL_EXECUTIVE);
    }
  }

  return Array.from(roles);
}

export function formatEffectiveRoleLabels(roles: Role[]): string {
  if (roles.length === 0) return ROLE_LABELS[ROLES.TEACHER];
  if (roles.includes(ROLES.DEMO)) return ROLE_LABELS[ROLES.DEMO];
  const order: Role[] = [
    ROLES.DEMO,
    ROLES.PLATFORM_ADMIN,
    ROLES.PLATFORM_EXECUTIVE,
    ROLES.SCHOOL_ADMIN,
    ROLES.SCHOOL_EXECUTIVE,
    ROLES.TEACHER,
    ROLES.STUDENT,
    ROLES.PARENT,
  ];
  const sorted = order.filter((r) => roles.includes(r));
  return sorted.map((r) => ROLE_LABELS[r]).join(' + ');
}

export function canAccessRouteForRoles(
  pathname: string,
  roles: Role[],
  responsibilities: ResponsibilityLike[] = []
): boolean {
  if (roles.length === 0) return false;
  const cleanPath = pathname === '/' ? '/' : `/${pathname.split('/').filter(Boolean)[0] ?? ''}`;
  const rule = ROUTE_ACCESS_RULES[cleanPath];
  if (!rule) return false;
  if (roles.some((r) => rule.roles.includes(r))) return true;

  if (roles.includes(ROLES.TEACHER) && rule.staffDivisions && rule.staffDivisions.length > 0) {
    return responsibilities.some(
      (r) =>
        rule.staffDivisions!.includes(r.work_division) &&
        (r.actions.includes('view') || r.actions.includes('manage') || r.actions.includes('*'))
    );
  }
  return false;
}

/**
 * Evaluate whether a user type (and optional scoped TEACHER responsibilities) can access a route.
 */
export function canAccessRoute(
  pathname: string,
  userType?: string | null,
  responsibilities: ResponsibilityLike[] = []
): boolean {
  const role = normalizeUserType(userType);
  if (!role) return false;
  return canAccessRouteForRoles(pathname, [role], responsibilities);
}
