import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  extractApiList,
  setAuthToken,
  getAuthToken,
  setTenantHeaders,
  getTenantHeaders,
  clearSessionTokens,
  createApiClient,
  refreshAccessToken,
} from '@vidyafloww/api';
import {
  ROLES,
  ROLE_LABELS,
  USER_TIERS,
  canAccessRoute,
  canAccessRouteForRoles,
  formatEffectiveRoleLabels,
  getEffectiveRoles,
  getUserTier,
  getUserTypeLabel,
} from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';

describe('@vidyafloww/api shared helpers', () => {
  beforeEach(() => {
    clearSessionTokens();
  });

  it('shares one refresh request between concurrent callers', async () => {
    const client = createApiClient({ baseURL: '/api/v1' });
    const post = vi.spyOn(client, 'post').mockResolvedValue({ data: { access_token: 'fixture' } });
    const requests = [refreshAccessToken(client), refreshAccessToken(client)];
    expect(requests[0]).toBe(requests[1]);
    expect(await Promise.all(requests)).toEqual(['fixture', 'fixture']);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('unwraps Axios response envelopes cleanly (bare array, results, nested data)', () => {
    expect(extractApiList({ data: [{ id: 1 }] })).toEqual([{ id: 1 }]);
    expect(extractApiList({ data: { success: true, data: [{ id: 2 }] } })).toEqual([{ id: 2 }]);
    expect(extractApiList({ data: { success: true, results: [{ id: 3 }] } })).toEqual([{ id: 3 }]);
    expect(extractApiList(null)).toEqual([]);
    expect(extractApiList({ data: {} })).toEqual([]);
  });

  it('tracks access tokens and tenant headers cleanly and clears on logout', () => {
    expect(getAuthToken()).toBeNull();
    setAuthToken('jwt-access-123');
    setTenantHeaders('school-uuid-1', 'branch-uuid-2');
    expect(getAuthToken()).toBe('jwt-access-123');
    expect(getTenantHeaders()).toEqual({
      schoolId: 'school-uuid-1',
      branchId: 'branch-uuid-2',
    });

    clearSessionTokens();
    expect(getAuthToken()).toBeNull();
    expect(getTenantHeaders()).toEqual({ schoolId: null, branchId: null });
  });
});

describe('useGlobalStore RBAC & auth state', () => {
  beforeEach(() => {
    useGlobalStore.getState().clearAuthSession();
  });

  it('enforces division access for SCHOOL_ADMIN vs scoped TEACHER', () => {
    const store = useGlobalStore.getState();
    store.setAuthSession({
      user: { id: 'u1', full_name: 'School Admin', email: 'sa@vf.in', phone: null, is_verified: true },
      activeMembership: {
        id: 'm1',
        user_type: ROLES.SCHOOL_ADMIN,
        tenant_id: 't1',
        tenant_name: 'VidyaFloww Trust',
        school_id: 's1',
        school_name: 'DPS',
        school_code: 'DPS-01',
        default_branch_id: 'b1',
      },
      memberships: [],
      responsibilities: [],
    });
    expect(useGlobalStore.getState().hasDivisionAccess('fees_finance', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('fees_finance', 'create')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('counselling_support', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(true);

    // Switch to scoped TEACHER with only transport responsibility
    store.setAuthSession({
      user: { id: 'u2', full_name: 'Teacher', email: 't@vf.in', phone: null, is_verified: true },
      activeMembership: {
        id: 'm2',
        user_type: ROLES.TEACHER,
        tenant_id: 't1',
        tenant_name: 'VidyaFloww Trust',
        school_id: 's1',
        school_name: 'DPS',
        school_code: 'DPS-01',
        default_branch_id: 'b1',
      },
      memberships: [],
      responsibilities: [{ id: 'r1', work_division: 'transport', actions: ['view', 'create', 'edit'] }],
    });
    expect(useGlobalStore.getState().hasDivisionAccess('transport')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('counselling_support')).toBe(false);
  });

  it('defines all canonical ROLES and ROLE_LABELS across tiers including PRINCIPAL and DEMO', () => {
    expect(Object.keys(ROLES)).toHaveLength(9);
    expect(Object.values(ROLES)).toEqual([
      'PLATFORM_ADMIN',
      'PLATFORM_EXECUTIVE',
      'SCHOOL_ADMIN',
      'SCHOOL_EXECUTIVE',
      'PRINCIPAL',
      'TEACHER',
      'STUDENT',
      'PARENT',
      'DEMO',
    ]);
    expect(Object.keys(ROLE_LABELS)).toHaveLength(9);
    expect(ROLE_LABELS).toEqual({
      PLATFORM_ADMIN: 'Platform Admin',
      PLATFORM_EXECUTIVE: 'Platform Executive',
      SCHOOL_ADMIN: 'School Admin',
      PRINCIPAL: 'Principal',
      SCHOOL_EXECUTIVE: 'School Executive',
      TEACHER: 'Teacher',
      STUDENT: 'Student',
      PARENT: 'Parent',
      DEMO: 'Demo',
    });
  });

  it('maps all 4 tiers, user types, exact labels, and separate module access', () => {
    expect(getUserTypeLabel(ROLES.PLATFORM_ADMIN)).toBe('Platform Admin');
    expect(getUserTypeLabel(ROLES.PLATFORM_EXECUTIVE)).toBe('Platform Executive');
    expect(getUserTypeLabel(ROLES.SCHOOL_ADMIN)).toBe('School Admin');
    expect(getUserTypeLabel(ROLES.SCHOOL_EXECUTIVE)).toBe('School Executive');
    expect(getUserTypeLabel(ROLES.TEACHER)).toBe('Teacher');
    expect(getUserTypeLabel(ROLES.STUDENT)).toBe('Student');
    expect(getUserTypeLabel(ROLES.PARENT)).toBe('Parent');
    expect(getUserTypeLabel(ROLES.DEMO)).toBe('Demo');

    expect(getUserTier(ROLES.PLATFORM_ADMIN)).toBe(USER_TIERS.PLATFORM);
    expect(getUserTier(ROLES.PLATFORM_EXECUTIVE)).toBe(USER_TIERS.PLATFORM);
    expect(getUserTier(ROLES.SCHOOL_ADMIN)).toBe(USER_TIERS.SCHOOL);
    expect(getUserTier(ROLES.SCHOOL_EXECUTIVE)).toBe(USER_TIERS.SCHOOL);
    expect(getUserTier(ROLES.TEACHER)).toBe(USER_TIERS.TEACHER);
    expect(getUserTier(ROLES.STUDENT)).toBe(USER_TIERS.END_USER);
    expect(getUserTier(ROLES.PARENT)).toBe(USER_TIERS.END_USER);

    // Platform Tier owns license, settings, security, audit; School Admin & School Executive do not
    expect(canAccessRoute('/license', ROLES.PLATFORM_ADMIN)).toBe(true);
    expect(canAccessRoute('/settings', ROLES.PLATFORM_ADMIN)).toBe(true);
    expect(canAccessRoute('/security', ROLES.PLATFORM_ADMIN)).toBe(true);
    expect(canAccessRoute('/audit', ROLES.PLATFORM_ADMIN)).toBe(true);
    expect(canAccessRoute('/license', ROLES.PLATFORM_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/homework', ROLES.PLATFORM_ADMIN)).toBe(false);

    // School Admin is oversight-only with Executive Control (/security), no platform governance or operational menus
    expect(canAccessRoute('/license', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/settings', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/security', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/audit', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/students', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/teaching', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/reports', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/tasks', ROLES.SCHOOL_ADMIN)).toBe(true);

    // Principal & School Executive own full day-to-day school operations
    expect(canAccessRoute('/security', ROLES.PRINCIPAL)).toBe(true);
    expect(canAccessRoute('/students', ROLES.PRINCIPAL)).toBe(true);
    expect(canAccessRoute('/finance', ROLES.PRINCIPAL)).toBe(true);
    expect(canAccessRoute('/accounting', ROLES.PRINCIPAL)).toBe(true);

    expect(canAccessRoute('/security', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/license', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/settings', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/teaching', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/teaching', ROLES.PRINCIPAL)).toBe(false);
    expect(canAccessRoute('/attendance', ROLES.PRINCIPAL)).toBe(false);
    expect(canAccessRoute('/attendance', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/examinations', ROLES.PRINCIPAL)).toBe(false);
    expect(canAccessRoute('/examinations', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/students', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/finance', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/accounting', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    // Teacher gets teaching + common routes; finance requires SCHOOL_EXECUTIVE
    expect(canAccessRoute('/teaching', ROLES.TEACHER)).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.TEACHER)).toBe(true);
    expect(canAccessRoute('/reports', ROLES.TEACHER)).toBe(true);
    expect(canAccessRoute('/finance', ROLES.TEACHER)).toBe(false);
    expect(canAccessRoute('/reports', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    // End-User tier isolation
    expect(canAccessRoute('/homework', ROLES.STUDENT)).toBe(true);
    expect(canAccessRoute('/teachers', ROLES.STUDENT)).toBe(false);
    expect(canAccessRoute('/settings', ROLES.STUDENT)).toBe(false);
    expect(canAccessRoute('/reports', ROLES.PARENT)).toBe(false);
    expect(canAccessRoute('/students', ROLES.PARENT)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.PARENT)).toBe(false);

    // SCHOOL_EXECUTIVE division guard in store
    useGlobalStore.getState().setAuthSession({
      user: { id: 'u3', full_name: 'Exec', email: 'e@vf.in', phone: null, is_verified: true },
      activeMembership: {
        id: 'm3',
        user_type: ROLES.SCHOOL_EXECUTIVE,
        tenant_id: 't1',
        tenant_name: 'VidyaFloww Trust',
        school_id: 's1',
        school_name: 'DPS',
        school_code: 'DPS-01',
        default_branch_id: 'b1',
      },
      memberships: [],
      responsibilities: [],
    });
    expect(useGlobalStore.getState().hasDivisionAccess('students')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(false);
  });

  it('combines PLATFORM_ADMIN and SCHOOL_ADMIN on an active school into a union of routes and divisions', () => {
    const platformMembership = {
      id: 'm-pa',
      user_type: ROLES.PLATFORM_ADMIN,
      tenant_id: 't1',
      tenant_name: 'VidyaFloww Trust',
      school_id: null,
      school_name: null,
      school_code: null,
      default_branch_id: null,
    };
    const schoolAdminMembership = {
      id: 'm-sa',
      user_type: ROLES.SCHOOL_ADMIN,
      tenant_id: 't1',
      tenant_name: 'VidyaFloww Trust',
      school_id: 's1',
      school_name: 'DPS',
      school_code: 'DPS-01',
      default_branch_id: 'b1',
    };
    const memberships = [platformMembership, schoolAdminMembership];

    const effectiveFromPlatform = getEffectiveRoles(platformMembership, memberships);
    expect(effectiveFromPlatform).toEqual([ROLES.PLATFORM_ADMIN, ROLES.SCHOOL_ADMIN]);
    expect(formatEffectiveRoleLabels(effectiveFromPlatform)).toBe('Platform Admin + School Admin');

    const effectiveFromSchool = getEffectiveRoles(schoolAdminMembership, memberships);
    expect(effectiveFromSchool).toHaveLength(2);
    expect(effectiveFromSchool).toContain(ROLES.PLATFORM_ADMIN);
    expect(effectiveFromSchool).toContain(ROLES.SCHOOL_ADMIN);
    expect(formatEffectiveRoleLabels(effectiveFromSchool)).toBe('Platform Admin + School Admin');

    for (const route of [
      '/license',
      '/audit',
      '/settings',
      '/security',
      '/modules',
      '/school-profile',
      '/reports',
      '/tasks',
    ]) {
      expect(canAccessRouteForRoles(route, effectiveFromPlatform), route).toBe(true);
      expect(canAccessRouteForRoles(route, effectiveFromSchool), route).toBe(true);
    }
    for (const opsRoute of ['/finance', '/students', '/accounting', '/teaching']) {
      expect(canAccessRouteForRoles(opsRoute, effectiveFromPlatform), opsRoute).toBe(false);
      expect(canAccessRouteForRoles(opsRoute, effectiveFromSchool), opsRoute).toBe(false);
    }

    useGlobalStore.getState().setAuthSession({
      user: { id: 'u-combo-pa', full_name: 'Platform + School Admin', email: 'combo@vf.in', phone: null, is_verified: true },
      activeMembership: schoolAdminMembership,
      memberships,
      responsibilities: [],
    });
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'manage')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('fees_finance', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('fees_finance', 'manage')).toBe(false);
  });

  it('combines TEACHER and SCHOOL_EXECUTIVE on an active school into a union of classroom and operational modules', () => {
    const teacherMembership = {
      id: 'm-t',
      user_type: ROLES.TEACHER,
      tenant_id: 't1',
      tenant_name: 'VidyaFloww Trust',
      school_id: 's1',
      school_name: 'DPS',
      school_code: 'DPS-01',
      default_branch_id: 'b1',
    };
    const executiveMembership = {
      id: 'm-se',
      user_type: ROLES.SCHOOL_EXECUTIVE,
      tenant_id: 't1',
      tenant_name: 'VidyaFloww Trust',
      school_id: 's1',
      school_name: 'DPS',
      school_code: 'DPS-01',
      default_branch_id: 'b1',
    };
    const otherSchoolExecutive = {
      ...executiveMembership,
      id: 'm-se-other',
      school_id: 's2',
    };

    const memberships = [teacherMembership, executiveMembership];
    const effective = getEffectiveRoles(teacherMembership, memberships);
    expect(effective).toEqual([ROLES.TEACHER, ROLES.SCHOOL_EXECUTIVE]);
    expect(formatEffectiveRoleLabels(effective)).toBe('School Executive + Teacher');

    const teacherRoutes = ['/teaching', '/homework', '/academics', '/attendance', '/examinations', '/timetable'];
    const executiveRoutes = ['/students', '/admissions', '/finance', '/payroll'];
    for (const route of [...teacherRoutes, ...executiveRoutes]) {
      expect(canAccessRouteForRoles(route, effective), route).toBe(true);
    }

    // Platform governance stays restricted; School Executive has full school ops including accounting
    expect(canAccessRouteForRoles('/license', effective)).toBe(false);
    expect(canAccessRouteForRoles('/audit', effective)).toBe(false);
    expect(canAccessRouteForRoles('/accounting', effective)).toBe(true);

    // Executive membership on a different school does NOT leak into s1
    const isolatedRoles = getEffectiveRoles(teacherMembership, [teacherMembership, otherSchoolExecutive]);
    expect(isolatedRoles).toEqual([ROLES.TEACHER]);
    expect(canAccessRouteForRoles('/finance', isolatedRoles)).toBe(false);
  });
});
