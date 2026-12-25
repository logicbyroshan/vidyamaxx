/**
 * @vidyafloww/constants — 4-Tier User Types & Module Access Matrix
 *
 * Canonical frontend/shared mirror of `apps/backend/core/users/models.py` (`UserType`).
 * 4 Tiers: Platform, School, Staff, End-User (7 user types total).
 */

export const USER_TIERS = {
  PLATFORM: 'platform',
  SCHOOL: 'school',
  STAFF: 'staff',
  END_USER: 'end_user',
} as const;

export type UserTier = (typeof USER_TIERS)[keyof typeof USER_TIERS];

export const TIER_LABELS: Record<UserTier, string> = {
  [USER_TIERS.PLATFORM]: 'Platform Tier',
  [USER_TIERS.SCHOOL]: 'School Tier',
  [USER_TIERS.STAFF]: 'Staff Tier',
  [USER_TIERS.END_USER]: 'End-User Tier',
};

export const ROLES = {
  // Platform Tier
  SUPER_ADMIN: 'SUPER_ADMIN',
  SUPER_EXECUTIVE: 'SUPER_EXECUTIVE',
  // School Tier
  SCHOOL_ADMIN: 'SCHOOL_ADMIN',
  SCHOOL_EXECUTIVE: 'SCHOOL_EXECUTIVE',
  // Staff Tier
  STAFF: 'STAFF',
  // End-User Tier
  STUDENT: 'STUDENT',
  PARENT: 'PARENT',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  [ROLES.SUPER_ADMIN]: 'Super Admin',
  [ROLES.SUPER_EXECUTIVE]: 'Super Executive',
  [ROLES.SCHOOL_ADMIN]: 'Principal',
  [ROLES.SCHOOL_EXECUTIVE]: 'Executive',
  [ROLES.STAFF]: 'Teacher',
  [ROLES.STUDENT]: 'Student',
  [ROLES.PARENT]: 'Parent',
};

export const ROLE_TIERS: Record<Role, UserTier> = {
  [ROLES.SUPER_ADMIN]: USER_TIERS.PLATFORM,
  [ROLES.SUPER_EXECUTIVE]: USER_TIERS.PLATFORM,
  [ROLES.SCHOOL_ADMIN]: USER_TIERS.SCHOOL,
  [ROLES.SCHOOL_EXECUTIVE]: USER_TIERS.SCHOOL,
  [ROLES.STAFF]: USER_TIERS.STAFF,
  [ROLES.STUDENT]: USER_TIERS.END_USER,
  [ROLES.PARENT]: USER_TIERS.END_USER,
};

export interface ResponsibilityLike {
  work_division: string;
  actions: string[];
}

export interface RouteAccessRule {
  roles: Role[];
  /** Reserved for future division metadata; STAFF extra tasks require switching to SCHOOL_EXECUTIVE. */
  staffDivisions?: string[];
}

const ALL_ROLES: Role[] = [
  ROLES.SUPER_ADMIN,
  ROLES.SUPER_EXECUTIVE,
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
  ROLES.STAFF,
  ROLES.STUDENT,
  ROLES.PARENT,
];

const PLATFORM_ONLY: Role[] = [
  ROLES.SUPER_ADMIN,
  ROLES.SUPER_EXECUTIVE,
];

const SCHOOL_ONLY: Role[] = [
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
];

/**
 * Strict separate module access map across all 4 tiers:
 * - Platform Tier (Super Admin, Super Executive): Governance, Licensing, Settings, Security, Audit, Statistics, Reports
 * - School Tier:
 *   - Principal (SCHOOL_ADMIN): Full school management, oversight, accounting & operations (no License, Settings, Security, or Audit)
 *   - Executive (SCHOOL_EXECUTIVE): Common workspace modules + Executive operational & HR modules (Teachers, Staff Leave, Payroll) — no teaching-only classroom tools, accounting, or platform governance
 * - Staff Tier (Teacher): Teaching & classroom modules + common self-service ONLY — extra operational tasks require switching role to Executive
 * - End-User Tier (Student, Parent): Self-service portal modules only
 */
export const ROUTE_ACCESS_RULES: Record<string, RouteAccessRule> = {
  // Common across all roles
  '/': { roles: ALL_ROLES },
  '/dashboard': { roles: ALL_ROLES },
  '/profile': { roles: ALL_ROLES },
  // Common school & staff modules
  '/students': { roles: [...SCHOOL_ONLY, ROLES.STAFF] },
  '/communication': { roles: [...SCHOOL_ONLY, ROLES.STAFF] },
  '/tasks': { roles: [...SCHOOL_ONLY, ROLES.STAFF] },
  '/complaints': { roles: [...SCHOOL_ONLY, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/surveys': { roles: [...SCHOOL_ONLY, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/reports': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY, ROLES.STAFF] },
  // Teacher / classroom-only modules (hidden in Executive mode)
  '/attendance': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/timetable': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/calendar': { roles: [...SCHOOL_ONLY, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/academics': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF, ROLES.STUDENT] },
  '/teaching': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF] },
  '/homework': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/examinations': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF] },
  '/online-exams': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF, ROLES.STUDENT] },
  '/leave': { roles: [...SCHOOL_ONLY, ROLES.STAFF] },
  // School operational modules (Executive / Principal ONLY — Teacher must switch role to Executive)
  '/teachers': { roles: SCHOOL_ONLY },
  '/admissions': { roles: SCHOOL_ONLY },
  '/enquiries': { roles: SCHOOL_ONLY },
  '/finance': { roles: SCHOOL_ONLY },
  '/transport': { roles: SCHOOL_ONLY },
  '/certificates': { roles: SCHOOL_ONLY },
  '/report-cards': { roles: SCHOOL_ONLY },
  // Standalone subsystems (shown with dedicated placeholder pages until split out)
  '/library': { roles: SCHOOL_ONLY },
  '/hostel': { roles: SCHOOL_ONLY },
  '/integrations': { roles: SCHOOL_ONLY },
  '/purchasing': { roles: SCHOOL_ONLY },
  '/operations': { roles: SCHOOL_ONLY },
  '/shortcuts': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY] },
  // Principal-only school administration & accounting
  '/payroll': { roles: SCHOOL_ONLY },
  '/forms': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STUDENT, ROLES.PARENT] },
  '/messages': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STUDENT, ROLES.PARENT] },
  '/accounting': { roles: [ROLES.SCHOOL_ADMIN] },
  '/scheduler': { roles: [ROLES.SCHOOL_ADMIN] },
  '/alumni': { roles: [ROLES.SCHOOL_ADMIN] },
  '/id-cards': { roles: SCHOOL_ONLY },
  '/statistics': { roles: [...PLATFORM_ONLY, ROLES.SCHOOL_ADMIN] },
  // Platform Tier governance ONLY (above School Admin; also visible in combined Principal + Super Admin scope)
  '/modules': { roles: PLATFORM_ONLY },
  '/license': { roles: PLATFORM_ONLY },
  '/settings': { roles: PLATFORM_ONLY },
  '/security': { roles: PLATFORM_ONLY },
  '/audit': { roles: PLATFORM_ONLY },
};

/**
 * Modules assignable to Teacher (STAFF) accounts by School Admin or Executive.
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
  { id: 'reports', route: '/reports', label: 'Reports', group: 'common' },
];

export const DEFAULT_TEACHER_MODULE_IDS: string[] = TEACHER_ASSIGNABLE_MODULES.map((m) => m.id);

/** Normalize any role string to the canonical UserType code if recognized. */
export function normalizeUserType(userType?: string | null): Role | null {
  if (!userType) return null;
  const upper = userType.toUpperCase() as Role;
  return upper in ROLE_LABELS ? upper : null;
}

/** Return the human-readable display label for a UserType code. */
export function getUserTypeLabel(userType?: string | null): string {
  const role = normalizeUserType(userType);
  if (role) return ROLE_LABELS[role];
  if (!userType) return ROLE_LABELS[ROLES.STAFF];
  return userType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Return the canonical tier key for a UserType code. */
export function getUserTier(userType?: string | null): UserTier {
  const role = normalizeUserType(userType);
  return role ? ROLE_TIERS[role] : USER_TIERS.STAFF;
}

/** Return the human-readable tier label for a UserType code. */
export function getUserTierLabel(userType?: string | null): string {
  return TIER_LABELS[getUserTier(userType)];
}

/**
 * Evaluate whether a user type (and optional scoped STAFF responsibilities) can access a route.
 */
export function canAccessRoute(
  pathname: string,
  userType?: string | null,
  responsibilities: ResponsibilityLike[] = []
): boolean {
  const cleanPath = pathname === '/' ? '/' : `/${pathname.split('/').filter(Boolean)[0] ?? ''}`;
  const rule = ROUTE_ACCESS_RULES[cleanPath];
  if (!rule) return true;

  const role = normalizeUserType(userType);
  if (!role) return false;
  if (rule.roles.includes(role)) return true;

  if (role === ROLES.STAFF && rule.staffDivisions && rule.staffDivisions.length > 0) {
    return responsibilities.some(
      (r) =>
        rule.staffDivisions!.includes(r.work_division) &&
        (r.actions.includes('view') || r.actions.includes('manage') || r.actions.includes('*'))
    );
  }
  return false;
}
