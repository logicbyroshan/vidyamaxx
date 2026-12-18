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

const PLATFORM_AND_PRINCIPAL: Role[] = [
  ROLES.SUPER_ADMIN,
  ROLES.SUPER_EXECUTIVE,
  ROLES.SCHOOL_ADMIN,
];

const PLATFORM_AND_SCHOOL: Role[] = [
  ROLES.SUPER_ADMIN,
  ROLES.SUPER_EXECUTIVE,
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
 * Separate module access map per route across Platform, School, Staff, and End-User tiers.
 */
export const ROUTE_ACCESS_RULES: Record<string, RouteAccessRule> = {
  '/': { roles: ALL_ROLES },
  '/dashboard': { roles: ALL_ROLES },
  '/students': { roles: [...PLATFORM_AND_SCHOOL, ROLES.STAFF] },
  '/attendance': { roles: ALL_ROLES },
  '/timetable': { roles: ALL_ROLES },
  '/teachers': { roles: PLATFORM_AND_SCHOOL, staffDivisions: ['staff_hr'] },
  '/academics': { roles: [...PLATFORM_AND_SCHOOL, ROLES.STAFF, ROLES.STUDENT] },
  '/teaching': { roles: [...PLATFORM_AND_SCHOOL, ROLES.STAFF] },
  '/homework': { roles: ALL_ROLES },
  '/statistics': { roles: PLATFORM_AND_SCHOOL, staffDivisions: ['reports_analytics'] },
  '/operations': { roles: PLATFORM_AND_SCHOOL, staffDivisions: SCHOOL_OPERATIONS_DIVISIONS },
  '/complaints': { roles: ALL_ROLES },
  '/surveys': { roles: ALL_ROLES },
  '/reports': { roles: [...PLATFORM_AND_SCHOOL, ROLES.PARENT], staffDivisions: ['reports_analytics'] },
  '/shortcuts': { roles: [...PLATFORM_AND_SCHOOL, ROLES.STAFF] },
  '/settings': { roles: PLATFORM_AND_PRINCIPAL, staffDivisions: ['school_administration'] },
  '/security': { roles: PLATFORM_AND_PRINCIPAL, staffDivisions: ['security_audit'] },
  '/audit': { roles: PLATFORM_AND_PRINCIPAL, staffDivisions: ['security_audit'] },
  '/license': { roles: PLATFORM_AND_PRINCIPAL },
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
