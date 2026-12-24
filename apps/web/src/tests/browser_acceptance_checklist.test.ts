/**
 * Browser Acceptance Role Matrix & Store Context Verification
 *
 * Verifies expected route access, denials, and scoped WorkDivision permissions
 * across all 7 acceptance role types (+ unscoped STAFF control).
 */

import { beforeEach, describe, expect, it } from 'vitest';
import {
  ROLES,
  canAccessRoute,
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

  it('grants Platform Tier (SUPER_ADMIN & SUPER_EXECUTIVE) governance routes and denies school-only clutter', () => {
    for (const role of [ROLES.SUPER_ADMIN, ROLES.SUPER_EXECUTIVE]) {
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

    seedStoreSession('acc.superadmin@acceptance.vidyafloww.local', ROLES.SUPER_ADMIN, null);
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

    seedStoreSession('acc.principal@acceptance.vidyafloww.local', ROLES.SCHOOL_ADMIN, 'acc-north');
    expect(useGlobalStore.getState().hasDivisionAccess('fees_finance', 'manage')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('security_audit', 'view')).toBe(false);
  });

  it('grants SCHOOL_EXECUTIVE common & operational routes while hiding teacher-only, principal-only & platform routes', () => {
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

    // Teacher / classroom-only modules hidden in Executive mode
    expect(canAccessRoute('/attendance', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/timetable', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/academics', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/teaching', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/homework', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/examinations', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/online-exams', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/leave', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    // Principal-only & platform governance hidden
    expect(canAccessRoute('/accounting', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/payroll', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/modules', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/license', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.SCHOOL_EXECUTIVE)).toBe(false);
  });

  it('restricts STAFF (Teacher) to teaching-only routes even when extra responsibilities exist', () => {
    const resp: ResponsibilityLike[] = TEACHER_RESPONSIBILITIES;
    expect(canAccessRoute('/students', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/attendance', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/timetable', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/academics', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/teaching', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/homework', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/online-exams', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/leave', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/tasks', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/surveys', ROLES.STAFF, resp)).toBe(true);

    // Operational/finance/admin modules require switching role to Executive (SCHOOL_EXECUTIVE)
    expect(canAccessRoute('/finance', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/purchasing', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/library', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/operations', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/communication', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/complaints', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/reports', ROLES.STAFF, resp)).toBe(true);
    expect(canAccessRoute('/admissions', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/enquiries', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/transport', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/teachers', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/accounting', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/report-cards', ROLES.STAFF, resp)).toBe(false);
    expect(canAccessRoute('/audit', ROLES.STAFF, resp)).toBe(false);

    // Switching role to SCHOOL_EXECUTIVE unlocks operational tasks
    expect(canAccessRoute('/finance', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/purchasing', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/library', ROLES.SCHOOL_EXECUTIVE)).toBe(true);
    expect(canAccessRoute('/operations', ROLES.SCHOOL_EXECUTIVE)).toBe(true);

    seedStoreSession(
      'acc.teacher@acceptance.vidyafloww.local',
      ROLES.STAFF,
      'acc-north',
      TEACHER_RESPONSIBILITIES
    );
    expect(useGlobalStore.getState().hasDivisionAccess('library', 'create')).toBe(true);
    expect(useGlobalStore.getState().hasDivisionAccess('admissions', 'view')).toBe(false);
  });

  it('gives unscoped STAFF the same teaching-only routes and blocks operational modules', () => {
    expect(canAccessRoute('/homework', ROLES.STAFF, [])).toBe(true);
    expect(canAccessRoute('/examinations', ROLES.STAFF, [])).toBe(true);
    expect(canAccessRoute('/online-exams', ROLES.STAFF, [])).toBe(true);

    expect(canAccessRoute('/library', ROLES.STAFF, [])).toBe(false);
    expect(canAccessRoute('/finance', ROLES.STAFF, [])).toBe(false);
    expect(canAccessRoute('/purchasing', ROLES.STAFF, [])).toBe(false);
    expect(canAccessRoute('/communication', ROLES.STAFF, [])).toBe(true);
    expect(canAccessRoute('/complaints', ROLES.STAFF, [])).toBe(true);
    expect(canAccessRoute('/reports', ROLES.STAFF, [])).toBe(true);
    expect(canAccessRoute('/operations', ROLES.STAFF, [])).toBe(false);
    expect(canAccessRoute('/admissions', ROLES.STAFF, [])).toBe(false);

    seedStoreSession('acc.unscoped@acceptance.vidyafloww.local', ROLES.STAFF, 'acc-north', []);
    expect(useGlobalStore.getState().hasDivisionAccess('attendance', 'view')).toBe(false);
    expect(useGlobalStore.getState().hasDivisionAccess('library', 'view')).toBe(false);
  });

  it('grants STUDENT & PARENT end-user portal routes and denies staff/admin/governance routes', () => {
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
