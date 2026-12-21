import { describe, it, expect, beforeEach } from 'vitest';
import { clearSessionTokens, getTenantHeaders } from '@vidyafloww/api';
import {
  ROLES,
  type Role,
  type ResponsibilityLike,
  canAccessRoute,
} from '@vidyafloww/constants';
import { useGlobalStore, type StaffResponsibilityScope, type UserMembership } from '../stores/globalStore';

const SCHOOL_DAY_ROUTES = [
  '/admissions',
  '/students',
  '/attendance',
  '/homework',
  '/examinations',
  '/online-exams',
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
    school_id: role === ROLES.SUPER_ADMIN || role === ROLES.SUPER_EXECUTIVE ? null : 'school-syn-1',
    school_name: role === ROLES.SUPER_ADMIN || role === ROLES.SUPER_EXECUTIVE ? null : 'Synthetic Academy',
    school_code: role === ROLES.SUPER_ADMIN || role === ROLES.SUPER_EXECUTIVE ? null : 'SYN-01',
    default_branch_id: role === ROLES.SUPER_ADMIN || role === ROLES.SUPER_EXECUTIVE ? null : 'branch-syn-a',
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
    [ROLES.SUPER_ADMIN]: {
      '/admissions': false,
      '/students': false,
      '/attendance': false,
      '/homework': false,
      '/examinations': false,
      '/online-exams': false,
      '/dashboard': true,
    },
    [ROLES.SUPER_EXECUTIVE]: {
      '/admissions': false,
      '/students': false,
      '/attendance': false,
      '/homework': false,
      '/examinations': false,
      '/online-exams': false,
      '/dashboard': true,
    },
    [ROLES.SCHOOL_ADMIN]: {
      '/admissions': true,
      '/students': true,
      '/attendance': true,
      '/homework': true,
      '/examinations': true,
      '/online-exams': true,
      '/dashboard': true,
    },
    [ROLES.SCHOOL_EXECUTIVE]: {
      '/admissions': true,
      '/students': true,
      '/attendance': true,
      '/homework': false,
      '/examinations': true,
      '/online-exams': true,
      '/dashboard': true,
    },
    [ROLES.STAFF]: {
      '/admissions': false,
      '/students': true,
      '/attendance': true,
      '/homework': true,
      '/examinations': false,
      '/online-exams': false,
      '/dashboard': true,
    },
    [ROLES.STUDENT]: {
      '/admissions': false,
      '/students': false,
      '/attendance': true,
      '/homework': true,
      '/examinations': false,
      '/online-exams': true,
      '/dashboard': true,
    },
    [ROLES.PARENT]: {
      '/admissions': false,
      '/students': false,
      '/attendance': true,
      '/homework': true,
      '/examinations': false,
      '/online-exams': false,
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

  it('unlocks division-gated school-day routes for STAFF only when granted matching work divisions', () => {
    const admissionsGrant: ResponsibilityLike[] = [
      { work_division: 'admissions', actions: ['view', 'create'] },
    ];
    const examsGrant: ResponsibilityLike[] = [
      { work_division: 'examinations', actions: ['view', 'create'] },
    ];
    const createOnlyExamsGrant: ResponsibilityLike[] = [
      { work_division: 'examinations', actions: ['create'] },
    ];

    expect(canAccessRoute('/admissions', ROLES.STAFF, admissionsGrant)).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.STAFF, admissionsGrant)).toBe(false);
    expect(canAccessRoute('/online-exams', ROLES.STAFF, admissionsGrant)).toBe(false);

    expect(canAccessRoute('/examinations', ROLES.STAFF, examsGrant)).toBe(true);
    expect(canAccessRoute('/online-exams', ROLES.STAFF, examsGrant)).toBe(true);
    expect(canAccessRoute('/admissions', ROLES.STAFF, examsGrant)).toBe(false);

    // Without 'view' or 'manage', route navigation remains locked
    expect(canAccessRoute('/examinations', ROLES.STAFF, createOnlyExamsGrant)).toBe(false);

    // Non-STAFF end-user roles cannot unlock admin routes via responsibilities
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

  it('grants school-day work divisions to Platform and School tiers while enforcing governance boundaries', () => {
    for (const platformRole of [ROLES.SUPER_ADMIN, ROLES.SUPER_EXECUTIVE]) {
      setRoleSession(platformRole);
      for (const division of SCHOOL_DAY_DIVISIONS) {
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(true);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'approve')).toBe(true);
      }
      expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(true);
      expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(true);
    }

    for (const schoolRole of [ROLES.SCHOOL_ADMIN, ROLES.SCHOOL_EXECUTIVE]) {
      setRoleSession(schoolRole);
      for (const division of SCHOOL_DAY_DIVISIONS) {
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(true);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'create')).toBe(true);
        expect(useGlobalStore.getState().hasDivisionAccess(division, 'approve')).toBe(true);
      }
      expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(false);
      expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'view')).toBe(true);
      expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(false);
    }
  });

  it('enforces granular action-level work divisions for STAFF base vs scoped teacher accounts', () => {
    // Base STAFF without assignments has zero division permissions
    setRoleSession(ROLES.STAFF, []);
    for (const division of SCHOOL_DAY_DIVISIONS) {
      expect(useGlobalStore.getState().hasDivisionAccess(division, 'view')).toBe(false);
      expect(useGlobalStore.getState().hasDivisionAccess(division, 'create')).toBe(false);
    }

    // Scoped classroom teacher assigned attendance, homework, and examinations (no approve)
    setRoleSession(ROLES.STAFF, [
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
    setRoleSession(ROLES.STAFF, [
      { id: 'r-ex-mgr', work_division: 'examinations', actions: ['manage'] },
    ]);
    expect(useGlobalStore.getState().hasDivisionAccess('examinations', 'approve')).toBe(true);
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
