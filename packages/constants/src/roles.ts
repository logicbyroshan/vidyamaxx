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
  // Platform Tier (multi-school mode)
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
  PLATFORM_EXECUTIVE: 'PLATFORM_EXECUTIVE',
  // School Tier (single-school admin roles + always-enabled Principal)
  SCHOOL_ADMIN: 'SCHOOL_ADMIN',
  SCHOOL_EXECUTIVE: 'SCHOOL_EXECUTIVE',
  PRINCIPAL: 'PRINCIPAL',
  // Teacher Tier
  TEACHER: 'TEACHER',
  // End-User Tier
  STUDENT: 'STUDENT',
  PARENT: 'PARENT',
  // Showcase Tier (all modules)
  DEMO: 'DEMO',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const SCHOOL_BASE_ROLES: Role[] = [
  ROLES.PRINCIPAL,
  ROLES.TEACHER,
  ROLES.STUDENT,
  ROLES.PARENT,
];

export const SINGLE_SCHOOL_ADMIN_ROLES: Role[] = [
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
];

export const MULTI_SCHOOL_ADMIN_ROLES: Role[] = [
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
];

export const ROLE_LABELS: Record<Role, string> = {
  [ROLES.PLATFORM_ADMIN]: 'Platform Admin',
  [ROLES.PLATFORM_EXECUTIVE]: 'Platform Executive',
  [ROLES.SCHOOL_ADMIN]: 'School Admin',
  [ROLES.SCHOOL_EXECUTIVE]: 'School Executive',
  [ROLES.PRINCIPAL]: 'Principal',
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
  [ROLES.PRINCIPAL]: USER_TIERS.SCHOOL,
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
  ROLES.PRINCIPAL,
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
  ROLES.PRINCIPAL,
];

// Day-to-day school operations: Principal & School Executive (School Admin / Platform Admin / Platform Executive are oversight-only)
const SCHOOL_OPS: Role[] = [
  ROLES.PRINCIPAL,
  ROLES.SCHOOL_EXECUTIVE,
];

const OVERSIGHT_ROLES: Role[] = [
  ...PLATFORM_ONLY,
  ROLES.SCHOOL_ADMIN,
  ROLES.PRINCIPAL,
];

/**
 * Strict separate module access map across all tiers & roles:
 * - Platform Admin / Platform Executive: Oversight & Governance (Reports, Tasks, Executive Control, Licensing, Settings, Security, Audit)
 * - School Admin: Oversight-only (Dashboard, Reports, Tasks, Executive Control, School Profile, Help) — no direct day-to-day edits
 * - Principal: Full day-to-day school operations + Executive Control (controls School Executive alongside School Admin)
 * - School Executive: Full day-to-day school operations (under both Principal & School Admin, subject to module/action toggles)
 * - Teacher: Classroom & common teacher modules; when marked as School Executive, gets union of both
 * - Student / Parent: Self-service portal modules only
 * - Demo: Showcase role with interactive access to every module across the platform
 */
const BASE_ROUTE_ACCESS_RULES: Record<string, RouteAccessRule> = {
  // Common across all roles
  '/': { roles: ALL_ROLES },
  '/dashboard': { roles: ALL_ROLES },
  '/profile': { roles: ALL_ROLES },
  '/help': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY, ROLES.TEACHER] },
  '/tasks': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY, ROLES.TEACHER] },
  '/reports': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY, ROLES.TEACHER] },
  '/school-profile': { roles: [...PLATFORM_ONLY, ROLES.SCHOOL_ADMIN, ROLES.PRINCIPAL, ROLES.SCHOOL_EXECUTIVE] },
  '/shortcuts': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY] },
  '/login': { roles: ALL_ROLES },
  // Teacher / classroom modules
  '/students': { roles: [...SCHOOL_OPS, ROLES.TEACHER] },
  // Attendance & Examinations: removed from Principal and School Executive (reports live inside /reports)
  '/attendance': { roles: [ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/timetable': { roles: [...SCHOOL_OPS, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/calendar': { roles: [...SCHOOL_OPS, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/academics': { roles: [...SCHOOL_OPS, ROLES.TEACHER, ROLES.STUDENT] },
  '/teaching': { roles: [ROLES.TEACHER] },
  '/homework': { roles: [...SCHOOL_OPS, ROLES.TEACHER, ROLES.STUDENT, ROLES.PARENT] },
  '/examinations': { roles: [ROLES.TEACHER] },
  '/leave': { roles: [...SCHOOL_OPS, ROLES.TEACHER] },
  // School operational modules (Principal & School Executive)
  '/teachers': { roles: SCHOOL_OPS },
  '/admissions': { roles: SCHOOL_OPS },
  '/enquiries': { roles: SCHOOL_OPS },
  '/finance': { roles: SCHOOL_OPS },
  '/report-cards': { roles: [ROLES.TEACHER] },
  '/payroll': { roles: SCHOOL_OPS },
  '/accounting': { roles: SCHOOL_OPS },
  '/scheduler': { roles: [ROLES.PRINCIPAL] },
  // Executive Control & Security (Platform Admin/Exec, School Admin, Principal)
  '/security': { roles: OVERSIGHT_ROLES },
  // Platform Tier governance
  '/modules': { roles: PLATFORM_ONLY },
  '/license': { roles: PLATFORM_ONLY },
  '/settings': { roles: PLATFORM_ONLY },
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
  { id: 'calendar', route: '/calendar', label: 'Yearly Calendar', group: 'common' },
  { id: 'leave', route: '/leave', label: 'Staff Leave', group: 'common' },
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
    ROLES.PRINCIPAL,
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
