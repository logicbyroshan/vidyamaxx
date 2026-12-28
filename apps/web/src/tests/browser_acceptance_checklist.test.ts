/**
 * Browser Acceptance Role Matrix & Store Context Verification
 *
 * Verifies expected route access, denials, and scoped WorkDivision permissions
 * across all 7 canonical role types and combined-role contexts.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { NAVIGATION_GROUPS } from '../layouts/Sidebar';
import { isDashboardRouteAccessible } from '../components/dashboard/QuickActionsCard';
import {
  ROLES,
  ROLE_LABELS,
  ROUTE_ACCESS_RULES,
  canAccessRoute,
  canAccessRouteForRoles,
  formatEffectiveRoleLabels,
  getEffectiveRoles,
  type ResponsibilityLike,
} from '@vidyafloww/constants';
import {
  useGlobalStore,
  type StaffResponsibilityScope,
  type UserMembership,
} from '../stores/globalStore';

const TEACHER_RESPONSIBILITIES: StaffResponsibilityScope[] = [
  { id: 'r-att', work_division: 'attendance', actions: ['view', 'create', 'edit', 'manage'] },
  { id: 'r-hw', work_division: 'homework', actions: ['view', 'create', 'edit', 'manage'] },
  { id: 'r-exam', work_division: 'examinations', actions: ['view', 'create', 'edit', 'manage'] },
  { id: 'r-lib', work_division: 'library', actions: ['view', 'create', 'edit', 'manage'] },
  { id: 'r-inv', work_division: 'inventory', actions: ['view', 'create', 'edit', 'manage'] },
  { id: 'r-comm', work_division: 'communication', actions: ['view', 'create', 'edit', 'manage'] },
  { id: 'r-fin', work_division: 'fees_finance', actions: ['view', 'create', 'edit', 'manage'] },
];

function seedStoreSession(
  email: string,
  userType: string,
  schoolId: string | null,
  responsibilities: StaffResponsibilityScope[] = []
) {
  const membership: UserMembership = {
    id: `mem-${userType.toLowerCase()}`,
    user_type: userType,
    tenant_id: 'acc-tenant-1',
    tenant_name: 'Acceptance Testing Education Trust',
    school_id: schoolId,
    school_name: schoolId ? 'Acceptance North Academy' : null,
    school_code: schoolId ? 'ACC-NORTH' : null,
    default_branch_id: schoolId ? 'acc-branch-main' : null,
  };

  useGlobalStore.getState().setAuthSession({
    user: {
      id: `user-${userType.toLowerCase()}`,
      full_name: `Acceptance ${userType}`,
      email,
      phone: null,
      is_verified: true,
      user_type: userType,
      active_school_id: schoolId,
    },
    activeMembership: membership,
    memberships: [membership],
    responsibilities,
  });
}

describe('Browser Acceptance Role Access Checklist', () => {
  beforeEach(() => {
    useGlobalStore.getState().clearAuthSession();
  });

  it('grants Platform Tier (PLATFORM_ADMIN & PLATFORM_EXECUTIVE) governance routes and denies school-only clutter', () => {
    for (const role of [ROLES.PLATFORM_ADMIN, ROLES.PLATFORM_EXECUTIVE]) {
      expect(canAccessRoute('/', role)).toBe(true);
      expect(canAccessRoute('/modules', role)).toBe(true);
      expect(canAccessRoute('/license', role)).toBe(true);
      expect(canAccessRoute('/settings', role)).toBe(true);
      expect(canAccessRoute('/security', role)).toBe(true);
      expect(canAccessRoute('/audit', role)).toBe(true);
      expect(canAccessRoute('/statistics', role)).toBe(true);
      expect(canAccessRoute('/reports', role)).toBe(true);

      expect(canAccessRoute('/homework', role)).toBe(false);
      expect(canAccessRoute('/accounting', role)).toBe(false);
      expect(canAccessRoute('/library', role)).toBe(false);
    }

    seedStoreSession('acc.platformadmin@acceptance.vidyafloww.local', ROLES.PLATFORM_ADMIN, null);
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'manage')).toBe(true);
  });

  it('grants SCHOOL_ADMIN full school operations & accounting while denying platform governance', () => {
    expect(canAccessRoute('/students', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/admissions', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/finance', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/accounting', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/library', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/hostel', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/operations', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.SCHOOL_ADMIN)).toBe(true);
    expect(canAccessRoute('/messages', ROLES.SCHOOL_ADMIN)).toBe(true);

    expect(canAccessRoute('/modules', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/license', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/settings', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/security', ROLES.SCHOOL_ADMIN)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.SCHOOL_ADMIN)).toBe(false);

    seedStoreSession('acc.schooladmin@acceptance.vidyafloww.local', ROLES.SCHOOL_ADMIN, 'acc-north');
    expect(useGlobalStore.getState().hasDivisionAccess('fees_finance', 'manage')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(false);
  });

  it('grants SCHOOL_EXECUTIVE common & operational routes while hiding teacher-only, school-admin-only & platform routes', () => {
    // Common workspace modules
    expect(canAccessRoute('/dashboard', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/profile', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/students', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/communication', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/tasks', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/complaints', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/surveys', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/reports', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    // Executive operational modules
    expect(canAccessRoute('/teachers', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/admissions', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/enquiries', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/finance', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/library', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/transport', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/hostel', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/certificates', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/id-cards', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/report-cards', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/integrations', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/purchasing', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/operations', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    // Executive operational & register modules
    expect(canAccessRoute('/attendance', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    // Teacher / classroom-only modules hidden in Executive mode
    expect(canAccessRoute('/timetable', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/academics', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/teaching', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/homework', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/examinations', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/online-exams', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/leave', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    // School Admin-only & platform governance hidden
    expect(canAccessRoute('/accounting', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/payroll', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/modules', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/license', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
  });

  it('restricts TEACHER to teaching-only routes even when extra responsibilities exist', () => {
    const resp: ResponsibilityLike[] = TEACHER_RESPONSIBILITIES;
    expect(canAccessRoute('/students', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/attendance', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/timetable', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/academics', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/teaching', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/homework', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/online-exams', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/leave', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/tasks', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/surveys', ROLES.TEACHER, resp)).toBe(true);

    // Operational/finance/admin modules require holding School Executive (SCHOOL_EXECUTIVE)
    expect(canAccessRoute('/finance', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/purchasing', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/library', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/operations', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/communication', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/complaints', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/reports', ROLES.TEACHER, resp)).toBe(true);
    expect(canAccessRoute('/admissions', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/enquiries', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/transport', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/teachers', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/accounting', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/report-cards', ROLES.TEACHER, resp)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.TEACHER, resp)).toBe(false);

    // Holding SCHOOL_EXECUTIVE unlocks operational tasks
    expect(canAccessRoute('/finance', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/purchasing', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/library', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/operations', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    seedStoreSession(
      'acc.teacher@acceptance.vidyafloww.local',
      ROLES.TEACHER,
      'acc-north',
      TEACHER_RESPONSIBILITIES
    );
    expect(useGlobalStore.getState().hasDivisionAccess('library', 'create')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('admissions', 'view')).toBe(false);
  });

  it('gives TEACHER without extra responsibilities the same teaching-only routes and blocks operational modules', () => {
    expect(canAccessRoute('/homework', ROLES.TEACHER, [])).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.TEACHER, [])).toBe(true);
    expect(canAccessRoute('/online-exams', ROLES.TEACHER, [])).toBe(true);

    expect(canAccessRoute('/library', ROLES.TEACHER, [])).toBe(false);
    expect(canAccessRoute('/finance', ROLES.TEACHER, [])).toBe(false);
    expect(canAccessRoute('/purchasing', ROLES.TEACHER, [])).toBe(false);
    expect(canAccessRoute('/communication', ROLES.TEACHER, [])).toBe(true);
    expect(canAccessRoute('/complaints', ROLES.TEACHER, [])).toBe(true);
    expect(canAccessRoute('/reports', ROLES.TEACHER, [])).toBe(true);
    expect(canAccessRoute('/operations', ROLES.TEACHER, [])).toBe(false);
    expect(canAccessRoute('/admissions', ROLES.TEACHER, [])).toBe(false);

    seedStoreSession('acc.teacher.base@acceptance.vidyafloww.local', ROLES.TEACHER, 'acc-north', []);
    expect(useGlobalStore.getState().hasDivisionAccess('attendance', 'view')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('library', 'view')).toBe(false);
  });

  it('verifies all 8 ROLES (7 core + DEMO), ROLE_LABELS, and DEMO full module access', () => {
    expect(Object.keys(ROLES)).toHaveLength(8);
    expect(Object.keys(ROLE_LABELS)).toHaveLength(8);

    const demoMembership: UserMembership = {
      id: 'mem-demo',
      user_type: ROLES.DEMO,
      tenant_id: 'acc-tenant-1',
      tenant_name: 'Acceptance Testing Education Trust',
      school_id: 'acc-north',
      school_name: 'Acceptance North Academy',
      school_code: 'ACC-NORTH',
      default_branch_id: 'acc-branch-main',
    };
    const demoEffective = getEffectiveRoles(demoMembership, [demoMembership]);
    expect(formatEffectiveRoleLabels(demoEffective)).toBe('Demo');
    for (const route of Object.keys(ROUTE_ACCESS_RULES)) {
      expect(canAccessRoute(route, ROLES.DEMO), `canAccessRoute(${route}, DEMO)`).toBe(true);
      expect(canAccessRouteForRoles(route, demoEffective), `canAccessRouteForRoles(${route}, demoEffective)`).toBe(true);
    }
    const sidebarRoutes = NAVIGATION_GROUPS.flatMap((g) => g.items.map((item) => ({ id: item.id, route: item.route })));
    for (const item of sidebarRoutes) {
      expect(canAccessRoute(item.route, ROLES.DEMO), `Sidebar ${item.route} -> DEMO`).toBe(true);
      expect(
        isDashboardRouteAccessible(
          item.route,
          {
            effectiveRoles: demoEffective,
            disabledModules: ['accounting', 'finance', 'library', 'transport', 'hostel'],
            moduleAccessKnown: false,
          },
          item.id,
        ),
        `Dashboard access with disabled modules bypassed for ${item.id}`,
      ).toBe(true);
    }

    const paMembership: UserMembership = {
      id: 'mem-pa',
      user_type: ROLES.PLATFORM_ADMIN,
      tenant_id: 'acc-tenant-1',
      tenant_name: 'Acceptance Testing Education Trust',
      school_id: null,
      school_name: null,
      school_code: null,
      default_branch_id: null,
    };
    const saMembership: UserMembership = {
      id: 'mem-sa',
      user_type: ROLES.SCHOOL_ADMIN,
      tenant_id: 'acc-tenant-1',
      tenant_name: 'Acceptance Testing Education Trust',
      school_id: 'acc-north',
      school_name: 'Acceptance North Academy',
      school_code: 'ACC-NORTH',
      default_branch_id: 'acc-branch-main',
    };

    const platformSchoolRoles = getEffectiveRoles(paMembership, [paMembership, saMembership]);
    expect(platformSchoolRoles).toEqual([ROLES.PLATFORM_ADMIN, ROLES.SCHOOL_ADMIN]);
    expect(formatEffectiveRoleLabels(platformSchoolRoles)).toBe('Platform Admin + School Admin');
    for (const route of ['/license', '/audit', '/school-profile', '/operations', '/finance', '/students', '/settings']) {
      expect(canAccessRouteForRoles(route, platformSchoolRoles), route).toBe(true);
    }

    const teacherMembership: UserMembership = {
      id: 'mem-teacher',
      user_type: ROLES.TEACHER,
      tenant_id: 'acc-tenant-1',
      tenant_name: 'Acceptance Testing Education Trust',
      school_id: 'acc-north',
      school_name: 'Acceptance North Academy',
      school_code: 'ACC-NORTH',
      default_branch_id: 'acc-branch-main',
    };
    const execMembership: UserMembership = {
      ...teacherMembership,
      id: 'mem-exec',
      user_type: ROLES.SCHOOL_EXECUTIVE,
    };

    const teacherExecRoles = getEffectiveRoles(teacherMembership, [teacherMembership, execMembership]);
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
      '/operations',
      '/library',
      '/hostel',
      '/transport',
    ]) {
      expect(canAccessRouteForRoles(route, teacherExecRoles), route).toBe(true);
    }
  });

  it('grants STUDENT & PARENT end-user portal routes and denies teacher/admin/governance routes', () => {
    expect(canAccessRoute('/attendance', ROLES.STUDENT)).toBe(true);
    expect(canAccessRoute('/timetable', ROLES.STUDENT)).toBe(true);
    expect(canAccessRoute('/homework', ROLES.STUDENT)).toBe(true);
    expect(canAccessRoute('/online-exams', ROLES.STUDENT)).toBe(true);
    expect(canAccessRoute('/messages', ROLES.STUDENT)).toBe(true);
    expect(canAccessRoute('/students', ROLES.STUDENT)).toBe(false);
    expect(canAccessRoute('/accounting', ROLES.STUDENT)).toBe(false);
    expect(canAccessRoute('/report-cards', ROLES.STUDENT)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.STUDENT)).toBe(false);

    expect(canAccessRoute('/attendance', ROLES.PARENT)).toBe(true);
    expect(canAccessRoute('/timetable', ROLES.PARENT)).toBe(true);
    expect(canAccessRoute('/homework', ROLES.PARENT)).toBe(true);
    expect(canAccessRoute('/messages', ROLES.PARENT)).toBe(true);
    expect(canAccessRoute('/reports', ROLES.PARENT)).toBe(false);
    expect(canAccessRoute('/students', ROLES.PARENT)).toBe(false);
    expect(canAccessRoute('/examinations', ROLES.PARENT)).toBe(false);
    expect(canAccessRoute('/accounting', ROLES.PARENT)).toBe(false);
    expect(canAccessRoute('/license', ROLES.PARENT)).toBe(false);
  });
});
