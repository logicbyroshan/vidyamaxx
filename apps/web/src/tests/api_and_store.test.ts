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
  USER_TIERS,
  canAccessRoute,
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

  it('enforces division access for SCHOOL_ADMIN vs scoped STAFF', () => {
    const store = useGlobalStore.getState();
    store.setAuthSession({
      user: { id: 'u1', full_name: 'Principal', email: 'p@vf.in', phone: null, is_verified: true },
      activeMembership: {
        id: 'm1',
        user_type: 'SCHOOL_ADMIN',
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
    expect(useGlobalStore.getState().hasDivisionAccess('fees_finance')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('counselling_support')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'view')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('school_administration', 'edit')).toBe(false);

    // Switch to scoped STAFF with only transport responsibility
    store.setAuthSession({
      user: { id: 'u2', full_name: 'Teacher', email: 't@vf.in', phone: null, is_verified: true },
      activeMembership: {
        id: 'm2',
        user_type: 'STAFF',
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

  it('maps all 4 tiers, 7 user types, exact labels, and separate module access', () => {
    expect(getUserTypeLabel(ROLES.SUPER_ADMIN)).toBe('Super Admin');
    expect(getUserTypeLabel(ROLES.SUPER_EXECUTIVE)).toBe('Super Executive');
    expect(getUserTypeLabel(ROLES.SCHOOL_ADMIN)).toBe('Principal');
    expect(getUserTypeLabel(ROLES.SCHOOL_EXECUTIVE)).toBe('Executive');
    expect(getUserTypeLabel(ROLES.STAFF)).toBe('Teacher');
    expect(getUserTypeLabel(ROLES.STUDENT)).toBe('Student');
    expect(getUserTypeLabel(ROLES.PARENT)).toBe('Parent');

    expect(getUserTier(ROLES.SUPER_ADMIN)).toBe(USER_TIERS.PLATFORM);
    expect(getUserTier(ROLES.SUPER_EXECUTIVE)).toBe(USER_TIERS.PLATFORM);
    expect(getUserTier(ROLES.SCHOOL_ADMIN)).toBe(USER_TIERS.SCHOOL);
    expect(getUserTier(ROLES.SCHOOL_EXECUTIVE)).toBe(USER_TIERS.SCHOOL);
    expect(getUserTier(ROLES.STAFF)).toBe(USER_TIERS.STAFF);
    expect(getUserTier(ROLES.STUDENT)).toBe(USER_TIERS.END_USER);
    expect(getUserTier(ROLES.PARENT)).toBe(USER_TIERS.END_USER);

    // Platform Tier owns license, settings, security, audit; Principal & Executive do not
    expect(canAccessRoute('/license', ROLES.SUPER_ADMIN)).toBe(true);
    expect(canAccessRoute('/settings', ROLES.SUPER_ADMIN)).toBe(true);
    expect(canAccessRoute('/security', ROLES.SUPER_ADMIN)).toBe(true);
    expect(canAccessRoute('/audit', ROLES.SUPER_ADMIN)).toBe(true);
    expect(canAccessRoute('/license', ROLES.SUPER_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/homework', ROLES.SUPER_ADMIN)).toBe(false);

    // School Tier (Principal & Executive) has ZERO platform governance modules
    expect(canAccessRoute('/license', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/settings', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/security', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/students', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/teaching', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/reports', ROLES.SCHOOL_ADMIN)).toBe(true);

    expect(canAccessRoute('/security', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/license', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/settings', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/teaching', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/students', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/operations', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    // Teacher (STAFF) gets teaching + scoped self-service routes; finance/purchasing require SCHOOL_EXECUTIVE
    expect(canAccessRoute('/teaching', ROLES.STAFF)).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.STAFF)).toBe(true);
    expect(canAccessRoute('/communication', ROLES.STAFF)).toBe(true);
    expect(canAccessRoute('/complaints', ROLES.STAFF)).toBe(true);
    expect(canAccessRoute('/reports', ROLES.STAFF)).toBe(true);
    expect(canAccessRoute('/finance', ROLES.STAFF)).toBe(false);
    expect(canAccessRoute('/purchasing', ROLES.STAFF)).toBe(false);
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
});
