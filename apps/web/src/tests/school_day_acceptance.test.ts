import { describe, it, expect, beforeEach } from 'vitest';
import { clearSessionTokens, getTenantHeaders } from '@vidyafloww/api';
import {
  ROLES,
  type Role,
  type ResponsibilityLike,
  canAccessRoute,
  canAccessRouteForRoles,
  formatEffectiveRoleLabels,
  getEffectiveRoles,
} from '@vidyafloww/constants';
import { useGlobalStore, type StaffResponsibilityScope, type UserMembership } from '../stores/globalStore';

const SCHOOL_DAY_ROUTES = [
  '/admissions',
  '/students',
  '/attendance',
  '/homework',
  '/examinations',
  '/dashboard',
] as const;

type SchoolDayRoute = (typeof SCHOOL_DAY_ROUTES)[number];

const SCHOOL_DAY_DIVISIONS = [
  'admissions',
  'students',
  'attendance',
  'homework',
  'examinations',
] as const;

function setRoleSession(
  role: Role,
  responsibilities: StaffResponsibilityScope[] = [],
  overrides: Partial<UserMembership> = {},
) {
  const membership: UserMembership = {
    id: `m-${role.toLowerCase()}`,
    user_type: role,
    tenant_id: 'tenant-syn-1',
    tenant_name: 'Synthetic Education Trust',
    school_id: role === ROLES.PLATFORM_ADMIN || role === ROLES.PLATFORM_EXECUTIVE ? null : 'school-syn-1',
    school_name: role === ROLES.PLATFORM_ADMIN || role === ROLES.PLATFORM_EXECUTIVE ? null : 'Synthetic Academy',
    school_code: role === ROLES.PLATFORM_ADMIN || role === ROLES.PLATFORM_EXECUTIVE ? null : 'SYN-01',
    default_branch_id: role === ROLES.PLATFORM_ADMIN || role === ROLES.PLATFORM_EXECUTIVE ? null : 'branch-syn-a',
    ...overrides,
  };
  useGlobalStore.getState().setAuthSession({
    user: {
      id: `u-${role.toLowerCase()}`,
      full_name: `Synthetic ${role}`,
      email: `${role.toLowerCase()}@synthetic.example`,
      phone: null,
      is_verified: true,
    },
    activeMembership: membership,
    memberships: [membership],
    responsibilities,
  });
}

describe('School-Day Role Access Matrix (canAccessRoute across all 7 roles)', () => {
  const expectedBaseMatrix: Record<Role, Record<SchoolDayRoute, boolean>> = {
    [ROLES.PLATFORM_ADMIN]: {
      '/admissions': false,
      '/students': false,
      '/attendance': false,
      '/homework': false,
      '/examinations': false,
      '/dashboard': true,
    },
    [ROLES.PLATFORM_EXECUTIVE]: {
      '/admissions': false,
      '/students': false,
      '/attendance': false,
      '/homework': false,
      '/examinations': false,
      '/dashboard': true,
    },
    [ROLES.SCHOOL_ADMIN]: {
      '/admissions': false,
      '/students': false,
      '/attendance': false,
      '/homework': false,
      '/examinations': false,
      '/dashboard': true,
    },
    [ROLES.SCHOOL_EXECUTIVE]: {
      '/admissions': true,
      '/students': true,
      '/attendance': false,
      '/homework': true,
      '/examinations': false,
      '/dashboard': true,
    },
    [ROLES.PRINCIPAL]: {
      '/admissions': true,
      '/students': true,
      '/attendance': false,
      '/homework': true,
      '/examinations': false,
      '/dashboard': true,
    },
    [ROLES.TEACHER]: {
      '/admissions': false,
      '/students': true,
      '/attendance': true,
      '/homework': true,
      '/examinations': true,
      '/dashboard': true,
    },
    [ROLES.STUDENT]: {
      '/admissions': false,
      '/students': false,
      '/attendance': true,
      '/homework': true,
      '/examinations': false,
      '/dashboard': true,
    },
    [ROLES.PARENT]: {
      '/admissions': false,
      '/students': false,
      '/attendance': true,
      '/homework': true,
      '/examinations': false,
      '/dashboard': true,
    },
    [ROLES.DEMO]: {
      '/admissions': true,
      '/students': true,
      '/attendance': true,
      '/homework': true,
      '/examinations': true,
      '/dashboard': true,
    },
  };

  it('enforces exact base route access across all 7 roles for every school-day route', () => {
    for (const role of Object.values(ROLES)) {
      for (const route of SCHOOL_DAY_ROUTES) {
        expect(canAccessRoute(route, role), `${role} -> ${route}`).toBe(
          expectedBaseMatrix[role][route],
        );
      }
    }
  });

  it('keeps TEACHER on teaching-only routes; extra tasks like admissions require SCHOOL_EXECUTIVE', () => {
    const admissionsGrant: ResponsibilityLike[] = [
      { work_division: 'admissions', actions: ['view', 'create'] },
    ];
    const examsGrant: ResponsibilityLike[] = [
      { work_division: 'examinations', actions: ['view', 'create'] },
    ];

    expect(canAccessRoute('/admissions', ROLES.TEACHER, admissionsGrant)).toBe(false);
    expect(canAccessRoute('/admissions', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.TEACHER)).toBe(true);

    // Non-TEACHER end-user roles cannot unlock admin routes via responsibilities
    expect(canAccessRoute('/admissions', ROLES.STUDENT, admissionsGrant)).toBe(false);
    expect(canAccessRoute('/examinations', ROLES.PARENT, examsGrant)).toBe(false);
  });

  it('denies unauthenticated or unrecognized roles across all school-day routes', () => {
    for (const route of SCHOOL_DAY_ROUTES) {
      expect(canAccessRoute(route, null)).toBe(false);
      expect(canAccessRoute(route, undefined)).toBe(false);
      expect(canAccessRoute(route, 'UNKNOWN_ROLE')).toBe(false);
    }
  });
});

describe('School-Day Store Division Access & Multi-School/Branch Context (useGlobalStore)', () => {
  beforeEach(() => {
    useGlobalStore.getState().clearAuthSession();
    clearSessionTokens();
  });

  it('grants school-day work divisions to operational tiers while keeping Platform and School Admin oversight-only', () => {
    for (const oversightRole of [ROLES.PLATFORM_ADMIN, ROLES.PLATFORM_EXECUTIVE]) {
      setRoleSession(oversightRole);
      for (const division of SCHOOL_DAY_DIVISIONS) {
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(true);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'approve')).toBe(false);
      }
      expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(true);
      expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(true);
    }

    setRoleSession(ROLES.SCHOOL_ADMIN);
    for (const division of SCHOOL_DAY_DIVISIONS) {
      expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(true);
      expect(useGlobalStore.getState().hasDivisionAccess(division, 'create')).toBe(false);
      expect(useGlobalStore.getState().hasDivisionAccess(division, 'approve')).toBe(false);
    }
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(true);

    for (const opsRole of [ROLES.PRINCIPAL, ROLES.SCHOOL_EXECUTIVE]) {
      setRoleSession(opsRole);
      for (const division of SCHOOL_DAY_DIVISIONS) {
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(true);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'create')).toBe(true);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'approve')).toBe(true);
      }
      expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(false);
      expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'view')).toBe(true);
      expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(opsRole === ROLES.PRINCIPAL);
    }
  });

  it('enforces granular action-level work divisions for TEACHER base vs scoped teacher accounts', () => {
    // Base TEACHER without assignments has zero division permissions
    setRoleSession(ROLES.TEACHER, []);
    for (const division of SCHOOL_DAY_DIVISIONS) {
      expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(false);
      expect(useGlobalStore.getState().hasDivisionAccess(division, 'create')).toBe(false);
    }

    // Scoped classroom teacher assigned attendance, homework, and examinations (no approve)
    setRoleSession(ROLES.TEACHER, [
      { id: 'r-att', work_division: 'attendance', actions: ['view', 'create'] },
      { id: 'r-hw', work_division: 'homework', actions: ['view', 'create', 'edit'] },
      { id: 'r-ex', work_division: 'examinations', actions: ['view', 'create'] },
    ]);

    expect(useGlobalStore.getState().hasDivisionAccess('attendance', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('attendance', 'create')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('attendance', 'approve')).toBe(false);

    expect(useGlobalStore.getState().hasDivisionAccess('homework', 'edit')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('homework', 'delete')).toBe(false);

    expect(useGlobalStore.getState().hasDivisionAccess('examinations', 'create')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('examinations', 'approve')).toBe(false);

    expect(useGlobalStore.getState().hasDivisionAccess('admissions', 'view')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('students', 'create')).toBe(false);

    // Granting 'manage' on examinations unlocks lock/publish approval
    setRoleSession(ROLES.TEACHER, [
      { id: 'r-ex-mgr', work_division: 'examinations', actions: ['manage'] },
    ]);
    expect(useGlobalStore.getState().hasDivisionAccess('examinations', 'approve')).toBe(true);
  });

  it('grants combined route and division access when holding PLATFORM_ADMIN + SCHOOL_ADMIN or TEACHER + SCHOOL_EXECUTIVE', () => {
    const mPlatform: UserMembership = {
      id: 'm-pa',
      user_type: ROLES.PLATFORM_ADMIN,
      tenant_id: 'tenant-syn-1',
      tenant_name: 'Synthetic Education Trust',
      school_id: null,
      school_name: null,
      school_code: null,
      default_branch_id: null,
    };
    const mSchoolAdmin: UserMembership = {
      id: 'm-sa',
      user_type: ROLES.SCHOOL_ADMIN,
      tenant_id: 'tenant-syn-1',
      tenant_name: 'Synthetic Education Trust',
      school_id: 'school-syn-1',
      school_name: 'Synthetic Academy',
      school_code: 'SYN-01',
      default_branch_id: 'branch-syn-a',
    };

    const platformSchoolRoles = getEffectiveRoles(mPlatform, [mPlatform, mSchoolAdmin]);
    expect(platformSchoolRoles).toEqual([ROLES.PLATFORM_ADMIN, ROLES.SCHOOL_ADMIN]);
    expect(formatEffectiveRoleLabels(platformSchoolRoles)).toBe('Platform Admin + School Admin');
    for (const route of ['/license', '/audit', '/school-profile', '/reports', '/security', '/settings']) {
      expect(canAccessRouteForRoles(route, platformSchoolRoles), route).toBe(true);
    }
    for (const opsRoute of ['/finance', '/students', '/admissions']) {
      expect(canAccessRouteForRoles(opsRoute, platformSchoolRoles), opsRoute).toBe(false);
    }

    const mTeacher: UserMembership = {
      ...mSchoolAdmin,
      id: 'm-t',
      user_type: ROLES.TEACHER,
    };
    const mExec: UserMembership = {
      ...mSchoolAdmin,
      id: 'm-se',
      user_type: ROLES.SCHOOL_EXECUTIVE,
    };

    const teacherExecRoles = getEffectiveRoles(mTeacher, [mTeacher, mExec]);
    expect(teacherExecRoles).toEqual([ROLES.TEACHER, ROLES.SCHOOL_EXECUTIVE]);
    expect(formatEffectiveRoleLabels(teacherExecRoles)).toBe('School Executive + Teacher');
    for (const route of [
      '/teaching',
      '/homework',
      '/academics',
      '/attendance',
      '/examinations',
      '/students',
      '/admissions',
      '/finance',
    ]) {
      expect(canAccessRouteForRoles(route, teacherExecRoles), route).toBe(true);
    }

    useGlobalStore.getState().setAuthSession({
      user: {
        id: 'u-te',
        full_name: 'Teacher Executive',
        email: 'te@synthetic.example',
        phone: null,
        is_verified: true,
      },
      activeMembership: mTeacher,
      memberships: [mTeacher, mExec],
      responsibilities: [],
    });
    expect(useGlobalStore.getState().hasDivisionAccess('admissions', 'create')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(false);
  });

  it('blocks STUDENT and PARENT from all institutional work divisions even if responsibilities are present', () => {
    for (const endUserRole of [ROLES.STUDENT, ROLES.PARENT]) {
      setRoleSession(endUserRole, [
        { id: 'r-ignored', work_division: 'examinations', actions: ['manage'] },
      ]);
      for (const division of SCHOOL_DAY_DIVISIONS) {
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(false);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'create')).toBe(false);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'approve')).toBe(false);
      }
    }
  });

  it('synchronizes X-School-ID and X-Branch-ID tenant headers cleanly when switching branch or school', () => {
    const mSchoolA: UserMembership = {
      id: 'm-a',
      user_type: ROLES.PARENT,
      tenant_id: 'tenant-syn-1',
      tenant_name: 'Synthetic Trust',
      school_id: 'school-syn-a',
      school_name: 'Synthetic Academy A',
      school_code: 'SYN-A',
      default_branch_id: 'branch-a1',
    };
    const mSchoolB: UserMembership = {
      id: 'm-b',
      user_type: ROLES.PARENT,
      tenant_id: 'tenant-syn-1',
      tenant_name: 'Synthetic Trust',
      school_id: 'school-syn-b',
      school_name: 'Synthetic Academy B',
      school_code: 'SYN-B',
      default_branch_id: 'branch-b1',
    };

    useGlobalStore.getState().setAuthSession({
      user: {
        id: 'u-parent-multi',
        full_name: 'Multi-Campus Parent',
        email: 'parent.multi@synthetic.example',
        phone: null,
        is_verified: true,
      },
      activeMembership: mSchoolA,
      memberships: [mSchoolA, mSchoolB],
      responsibilities: [],
    });

    expect(getTenantHeaders()).toEqual({ schoolId: 'school-syn-a', branchId: 'branch-a1' });

    // Switch branch within School A
    useGlobalStore.getState().setActiveBranch('branch-a2');
    expect(useGlobalStore.getState().activeBranchId).toBe('branch-a2');
    expect(getTenantHeaders()).toEqual({ schoolId: 'school-syn-a', branchId: 'branch-a2' });

    // Switch school to School B -> resets activeBranchId to School B's default branch
    useGlobalStore.getState().switchActiveSchool('school-syn-b');
    expect(useGlobalStore.getState().activeMembership?.school_id).toBe('school-syn-b');
    expect(useGlobalStore.getState().activeBranchId).toBe('branch-b1');
    expect(getTenantHeaders()).toEqual({ schoolId: 'school-syn-b', branchId: 'branch-b1' });
  });
});
