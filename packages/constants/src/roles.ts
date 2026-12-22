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
  /** Additional WorkDivisions that unlock this route for STAFF (Teacher) accounts. */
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

const SCHOOL_OPERATIONS_DIVISIONS = [
  'inventory',
  'assets_maintenance',
  'front_office',
  'events_calendar',
  'student_activities',
  'student_health',
  'counselling_support',
  'documents_certificates',
];

/**
 * Strict separate module access map across all 4 tiers:
 * - Platform Tier (Super Admin, Super Executive): Governance, Licensing, Settings, Security, Audit, Statistics, Reports
 * - School Tier (Principal, Executive): School management & operations (no License, Settings, Security, or Audit)
 * - Staff Tier (Teacher): Teaching & classroom modules + scoped StaffResponsibilityAssignment divisions
 * - End-User Tier (Student, Parent): Self-service portal modules only
 */
export const ROUTE_ACCESS_RULES: Record<string, RouteAccessRule> = {
  '/': { roles: ALL_ROLES },
  '/dashboard': { roles: ALL_ROLES },
  // School + Staff classroom modules (excluded from Platform governance clutter)
  '/students': { roles: [...SCHOOL_ONLY, ROLES.STAFF] },
  '/attendance': { roles: [...SCHOOL_ONLY, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/timetable': { roles: [...SCHOOL_ONLY, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/teachers': { roles: SCHOOL_ONLY, staffDivisions: ['staff_hr'] },
  '/academics': { roles: [...SCHOOL_ONLY, ROLES.STAFF, ROLES.STUDENT] },
  '/teaching': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF] },
  '/homework': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/admissions': { roles: SCHOOL_ONLY, staffDivisions: ['admissions'] },
  '/finance': { roles: SCHOOL_ONLY, staffDivisions: ['fees_finance'] },
  '/examinations': { roles: SCHOOL_ONLY, staffDivisions: ['examinations'] },
  '/communication': { roles: SCHOOL_ONLY, staffDivisions: ['communication'] },
  '/library': { roles: SCHOOL_ONLY, staffDivisions: ['library'] },
  '/transport': { roles: SCHOOL_ONLY, staffDivisions: ['transport'] },
  '/hostel': { roles: SCHOOL_ONLY, staffDivisions: ['hostel'] },
  '/certificates': { roles: SCHOOL_ONLY, staffDivisions: ['documents_certificates'] },
  '/integrations': { roles: SCHOOL_ONLY },
  '/payroll': { roles: [ROLES.SCHOOL_ADMIN] },
  '/online-exams': { roles: [...SCHOOL_ONLY, ROLES.STUDENT], staffDivisions: ['examinations'] },
  '/forms': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STUDENT, ROLES.PARENT] },
  '/messages': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STUDENT, ROLES.PARENT] },
  '/accounting': { roles: [ROLES.SCHOOL_ADMIN] },
  '/purchasing': { roles: SCHOOL_ONLY, staffDivisions: ['inventory', 'assets_maintenance'] },
  '/scheduler': { roles: [ROLES.SCHOOL_ADMIN] },
  '/alumni': { roles: [ROLES.SCHOOL_ADMIN] },
  '/id-cards': { roles: [ROLES.SCHOOL_ADMIN] },
  '/leave': { roles: [ROLES.SCHOOL_ADMIN, ROLES.STAFF] },
  '/tasks': { roles: [...SCHOOL_ONLY, ROLES.STAFF] },
  '/operations': { roles: SCHOOL_ONLY, staffDivisions: SCHOOL_OPERATIONS_DIVISIONS },
  '/complaints': { roles: [...SCHOOL_ONLY, ROLES.STUDENT, ROLES.PARENT], staffDivisions: ['complaints_grievances'] },
  '/surveys': { roles: [...SCHOOL_ONLY, ROLES.STAFF, ROLES.STUDENT, ROLES.PARENT] },
  '/shortcuts': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY, ROLES.STAFF] },
  // Analytics & reporting (Platform + Principal; Parent read-only reports; Staff via reports_analytics)
  '/statistics': { roles: [...PLATFORM_ONLY, ROLES.SCHOOL_ADMIN], staffDivisions: ['reports_analytics'] },
  '/reports': { roles: [...PLATFORM_ONLY, ...SCHOOL_ONLY], staffDivisions: ['reports_analytics'] },
  // Platform Tier governance ONLY (removed from Principal, Executive, Teacher, Student, Parent)
  '/license': { roles: PLATFORM_ONLY },
  '/settings': { roles: PLATFORM_ONLY, staffDivisions: ['school_administration'] },
  '/security': { roles: PLATFORM_ONLY, staffDivisions: ['security_audit'] },
  '/audit': { roles: PLATFORM_ONLY, staffDivisions: ['security_audit'] },
};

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
