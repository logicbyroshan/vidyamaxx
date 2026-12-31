import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ROLES,
  ROUTE_ACCESS_RULES,
  canAccessRouteForRoles,
  type Role,
} from '@vidyafloww/constants';
import { NAVIGATION_GROUPS } from '../layouts/Sidebar';
import {
  ARCHIVED_SHORTCUTS,
  FAMILY_QUICK_ACTIONS,
  PLATFORM_GOVERNANCE_ROUTES,
  PRINCIPAL_QUICK_ACTIONS,
  SCHOOL_EXECUTIVE_QUICK_ACTIONS,
  TEACHER_QUICK_ACTIONS,
  isDashboardRouteAccessible,
} from '../components/dashboard/QuickActionsCard';
import { isWorkspaceTargetAllowed, resolvePermissionTarget } from '../lib/workspaceAccess';
import { apiClient } from '@vidyafloww/api';
import ReportCards from '../pages/ReportCards';
import { useGlobalStore } from '../stores/globalStore';

const ALL_7_ROLES: Role[] = [
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
  ROLES.TEACHER,
  ROLES.STUDENT,
  ROLES.PARENT,
];

describe('Simption-inspired module workspaces & access alignment', () => {
  it('organizes navigation into dashboard + module groups covering key routes', () => {
    const groupIds = NAVIGATION_GROUPS.map((g) => g.id);
    expect(groupIds).toEqual([
      'primary',
      'studentsAdmissions',
      'timetableAcademics',
      'assessments',
      'staffPayroll',
      'feesAccounting',
      'reportsGroup',
      'support',
    ]);

    const allRoutes = new Set(NAVIGATION_GROUPS.flatMap((g) => g.items.map((item) => item.route)));
    for (const required of [
      '/students',
      '/admissions',
      '/attendance',
      '/timetable',
      '/academics',
      '/teaching',
      '/examinations',
      '/teachers',
      '/payroll',
      '/finance',
      '/accounting',
      '/school-profile',
      '/reports',
      '/tasks',
      '/modules',
      '/license',
      '/security',
      '/audit',
      '/settings',
    ]) {
      expect(allRoutes.has(required), `Missing sidebar module route ${required}`).toBe(true);
      expect(ROUTE_ACCESS_RULES[required], `Missing ROUTE_ACCESS_RULES for ${required}`).toBeDefined();
    }
  });

  it('fails closed on unmapped routes and empty role sets', () => {
    expect(canAccessRouteForRoles('/nonexistent-module', ALL_7_ROLES, [])).toBe(false);
    expect(canAccessRouteForRoles('/schools', [ROLES.PLATFORM_ADMIN], [])).toBe(false);
    expect(canAccessRouteForRoles('/', [], [])).toBe(false);
    expect(isWorkspaceTargetAllowed('/nonexistent-module', { effectiveRoles: [ROLES.SCHOOL_ADMIN] })).toBe(false);
  });

  it('enforces the 7-role matrix on enquiries, report-cards, family attendance, and family timetable', () => {
    const matrix: Array<{
      label: string;
      route: string;
      view?: string | null;
      expected: Record<Role, boolean>;
    }> = [
      {
        label: 'Enquiries subview',
        route: '/admissions',
        view: 'enquiries',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: true,
          PRINCIPAL: true,
          TEACHER: false,
          STUDENT: false,
          PARENT: false,
          DEMO: true,
        },
      },
      {
        label: 'Report cards subview',
        route: '/examinations',
        view: 'report-cards',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: false,
          PRINCIPAL: false,
          TEACHER: true,
          STUDENT: false,
          PARENT: false,
          DEMO: true,
        },
      },
      {
        label: 'Attendance family view',
        route: '/attendance',
        view: 'family',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: false,
          PRINCIPAL: false,
          TEACHER: true,
          STUDENT: true,
          PARENT: true,
          DEMO: true,
        },
      },
      {
        label: 'Staff & HR attendance roll view',
        route: '/teachers',
        view: 'attendance',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: true,
          PRINCIPAL: true,
          TEACHER: false,
          STUDENT: false,
          PARENT: false,
          DEMO: true,
        },
      },
      {
        label: 'Staff & HR leave view',
        route: '/teachers',
        view: 'leave',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: true,
          PRINCIPAL: true,
          TEACHER: true,
          STUDENT: false,
          PARENT: false,
          DEMO: true,
        },
      },
      {
        label: 'Timetable session admin view',
        route: '/timetable',
        view: 'session',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: false,
          PRINCIPAL: true,
          TEACHER: false,
          STUDENT: false,
          PARENT: false,
          DEMO: true,
        },
      },
      {
        label: 'Timetable personal / class grid view',
        route: '/timetable',
        view: 'grid',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: true,
          PRINCIPAL: true,
          TEACHER: true,
          STUDENT: true,
          PARENT: true,
          DEMO: true,
        },
      },
      {
        label: 'Timetable yearly calendar view',
        route: '/timetable',
        view: 'calendar',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: true,
          PRINCIPAL: true,
          TEACHER: true,
          STUDENT: true,
          PARENT: true,
          DEMO: true,
        },
      },
      {
        label: 'Timetable auto-build scheduler subview',
        route: '/timetable',
        view: 'auto-build',
        expected: {
          PLATFORM_ADMIN: false,
          PLATFORM_EXECUTIVE: false,
          SCHOOL_ADMIN: false,
          SCHOOL_EXECUTIVE: false,
          PRINCIPAL: true,
          TEACHER: false,
          STUDENT: false,
          PARENT: false,
          DEMO: true,
        },
      },
    ];

    for (const row of matrix) {
      for (const role of ALL_7_ROLES) {
        expect(
          isWorkspaceTargetAllowed(row.route, { effectiveRoles: [role] }, { view: row.view }),
          `${row.label} for ${role}`
        ).toBe(row.expected[role]);
      }
    }

    // Combined PRINCIPAL + SCHOOL_ADMIN unlocks school ops + Principal-only reports
    const combinedRoles = [ROLES.PRINCIPAL, ROLES.SCHOOL_ADMIN];
    expect(isWorkspaceTargetAllowed('/admissions', { effectiveRoles: combinedRoles }, { view: 'enquiries' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/timetable', { effectiveRoles: combinedRoles }, { view: 'auto-build' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/reports', { effectiveRoles: [ROLES.PRINCIPAL] }, { view: 'attendance-reports' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/reports', { effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] }, { view: 'attendance-reports' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/reports', { effectiveRoles: [ROLES.PRINCIPAL] }, { view: 'exam-reports' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/reports', { effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] }, { view: 'exam-reports' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/reports', { effectiveRoles: [ROLES.SCHOOL_ADMIN] }, { view: 'exam-reports' })).toBe(false);
    // Restricted SCHOOL_EXECUTIVE only sees configured modules
    expect(
      isWorkspaceTargetAllowed(
        '/admissions',
        { effectiveRoles: [ROLES.SCHOOL_EXECUTIVE], executiveAccess: { modules: ['students'], actions: ['view'] } },
        { view: 'enquiries' }
      )
    ).toBe(false);
    expect(
      isWorkspaceTargetAllowed(
        '/students',
        { effectiveRoles: [ROLES.SCHOOL_EXECUTIVE], executiveAccess: { modules: ['students'], actions: ['view'] } },
        { view: 'overview' }
      )
    ).toBe(true);
    // Teacher owns examinations workspace (Principal reads /reports?view=exam-reports)
    expect(isWorkspaceTargetAllowed('/examinations', { effectiveRoles: [ROLES.TEACHER] }, { view: 'config' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/examinations', { effectiveRoles: [ROLES.TEACHER] }, { view: 'grading' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/examinations', { effectiveRoles: [ROLES.TEACHER] }, { view: 'reports' })).toBe(true);
    // Help & Support restricted away from students and parents
    expect(isWorkspaceTargetAllowed('/help', { effectiveRoles: [ROLES.STUDENT] })).toBe(false);
    expect(isWorkspaceTargetAllowed('/help', { effectiveRoles: [ROLES.PARENT] })).toBe(false);
    expect(isWorkspaceTargetAllowed('/help', { effectiveRoles: [ROLES.SCHOOL_ADMIN] })).toBe(true);
    expect(isWorkspaceTargetAllowed('/help', { effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] })).toBe(true);
    expect(isWorkspaceTargetAllowed('/help', { effectiveRoles: [ROLES.TEACHER] })).toBe(true);
  });

  it('keeps restricted plan opposite combinations independent across merged workspaces', () => {
    const adminCtx = { effectiveRoles: [ROLES.PRINCIPAL] as Role[] };

    // enquiries enabled, admissions disabled
    expect(
      isWorkspaceTargetAllowed('/admissions', { ...adminCtx, disabledModules: ['admissions'] }, { view: 'enquiries' })
    ).toBe(true);
    expect(
      isWorkspaceTargetAllowed('/admissions', { ...adminCtx, disabledModules: ['admissions'] }, { view: 'applications' })
    ).toBe(false);

    // admissions enabled, enquiries disabled
    expect(
      isWorkspaceTargetAllowed('/admissions', { ...adminCtx, disabledModules: ['enquiries'] }, { view: 'enquiries' })
    ).toBe(false);
    expect(
      isWorkspaceTargetAllowed('/admissions', { ...adminCtx, disabledModules: ['enquiries'] }, { view: 'applications' })
    ).toBe(true);

    // report-cards enabled, examinations disabled (Teacher owns examinations & report-cards)
    const teacherCtx = { effectiveRoles: [ROLES.TEACHER] as Role[] };
    expect(
      isWorkspaceTargetAllowed('/examinations', { ...teacherCtx, disabledModules: ['examinations'] }, { view: 'report-cards' })
    ).toBe(true);
    expect(
      isWorkspaceTargetAllowed('/examinations', { ...teacherCtx, disabledModules: ['examinations'] }, { view: 'marks' })
    ).toBe(false);

    // examinations enabled, report-cards disabled
    expect(
      isWorkspaceTargetAllowed('/examinations', { ...teacherCtx, disabledModules: ['report-cards'] }, { view: 'report-cards' })
    ).toBe(false);
    expect(
      isWorkspaceTargetAllowed('/examinations', { ...teacherCtx, disabledModules: ['report-cards'] }, { view: 'marks' })
    ).toBe(true);

    // QuickActions log-enquiry & assign-proxy stay synchronized
    const enquiryShortcut = ARCHIVED_SHORTCUTS.find((s) => s.id === 'log-enquiry')!;
    const proxyShortcut = ARCHIVED_SHORTCUTS.find((s) => s.id === 'assign-proxy')!;
    expect(enquiryShortcut.moduleId).toBe('enquiries');
    expect(proxyShortcut.search).toEqual({ view: 'grid', action: 'proxy' });
    expect(
      isDashboardRouteAccessible(
        enquiryShortcut.route,
        { effectiveRoles: [ROLES.SCHOOL_ADMIN], disabledModules: ['enquiries'], moduleAccessKnown: true },
        { moduleId: enquiryShortcut.moduleId, view: enquiryShortcut.search?.view }
      )
    ).toBe(false);
    expect(resolvePermissionTarget('/admissions', 'enquiries').moduleId).toBe('enquiries');
  });

  it('does not fetch students or examinations APIs on a report-cards-only plan', () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { results: [], disabled: ['students', 'examinations'] } } as never);
    const client = new QueryClient();
    client.setQueryData(['school-module-settings', 'mem-rc', 'school-rc', false], {
      controlled: ['students', 'examinations', 'report-cards'],
      included: ['report-cards'],
      configured_disabled: [],
      disabled: ['students', 'examinations'],
    });

    const originalState = useGlobalStore.getState();
    useGlobalStore.setState({
      authStatus: 'authenticated',
      activeMembership: {
        id: 'mem-rc',
        user_type: ROLES.SCHOOL_ADMIN,
        tenant_id: 'ten-rc',
        tenant_name: 'Report Cards Only Trust',
        school_id: 'school-rc',
        school_name: 'Report Cards Only School',
        school_code: 'RC-ONLY',
        default_branch_id: null,
      },
      memberships: [],
    });

    try {
      const html = renderToStaticMarkup(
        <QueryClientProvider client={client}>
          <ReportCards />
        </QueryClientProvider>
      );
      expect(html).toContain('Create Marksheet');
      const requestedUrls = getSpy.mock.calls.map((c) => String(c[0]));
      expect(requestedUrls.some((u) => u.includes('/students'))).toBe(false);
      expect(requestedUrls.some((u) => u.includes('/examinations/cycles'))).toBe(false);
      expect(requestedUrls.some((u) => u.includes('/examinations/marks'))).toBe(false);
    } finally {
      useGlobalStore.setState(originalState);
      getSpy.mockRestore();
      client.clear();
    }
  });

  it('provides distinct, bilingual, role-scoped quick actions with accessible destinations', () => {
    const checkPreset = (
      preset: typeof PRINCIPAL_QUICK_ACTIONS,
      roles: Role[],
      label: string,
      executiveAccess: { modules: string[]; actions: string[] } | null = null,
    ) => {
      expect(preset.length, `${label} preset should be non-empty`).toBeGreaterThan(0);
      const ids = new Set<string>();
      for (const action of preset) {
        expect(ids.has(action.id), `Duplicate quick action id ${action.id} in ${label}`).toBe(false);
        ids.add(action.id);
        expect(action.labelEn.trim().length, `Missing EN label on ${action.id}`).toBeGreaterThan(0);
        expect(action.labelHi.trim().length, `Missing HI label on ${action.id}`).toBeGreaterThan(0);
        expect(
          isDashboardRouteAccessible(
            action.route,
            { effectiveRoles: roles, executiveAccess, moduleAccessKnown: true },
            { moduleId: action.moduleId, view: action.search?.view ?? null },
          ),
          `${label} quick action ${action.id} (${action.route}?view=${action.search?.view ?? ''}) must be accessible`,
        ).toBe(true);
      }
    };

    checkPreset(PRINCIPAL_QUICK_ACTIONS, [ROLES.PRINCIPAL], 'Principal');
    checkPreset(SCHOOL_EXECUTIVE_QUICK_ACTIONS, [ROLES.SCHOOL_EXECUTIVE], 'School Executive');
    checkPreset(TEACHER_QUICK_ACTIONS, [ROLES.TEACHER], 'Teacher');
    checkPreset(FAMILY_QUICK_ACTIONS, [ROLES.PARENT], 'Parent');
    checkPreset(FAMILY_QUICK_ACTIONS, [ROLES.STUDENT], 'Student');

    // School Executive quick actions must never include Principal-only or platform governance destinations
    const principalOnlyTargets = new Set([
      '/finance?view=structure',
      '/finance?view=refunds',
      '/admissions?view=configure',
      '/admissions?view=designer',
      '/students?view=bulk-update',
      '/teachers?view=masters',
      '/teachers?view=roles',
      '/timetable?view=auto-build',
      '/reports?view=exam-reports',
    ]);
    for (const action of SCHOOL_EXECUTIVE_QUICK_ACTIONS) {
      expect(PLATFORM_GOVERNANCE_ROUTES.has(action.route)).toBe(false);
      const target = action.search?.view ? `${action.route}?view=${action.search.view}` : action.route;
      expect(principalOnlyTargets.has(target), `Executive preset must not expose ${target}`).toBe(false);
    }

    // Restricted School Executive only sees shortcuts for delegated modules (including aliases like enquiries -> admissions)
    const restrictedAccess = { modules: ['admissions', 'finance'], actions: ['view', 'create'] };
    const visibleForRestricted = SCHOOL_EXECUTIVE_QUICK_ACTIONS.filter((a) =>
      isDashboardRouteAccessible(
        a.route,
        { effectiveRoles: [ROLES.SCHOOL_EXECUTIVE], executiveAccess: restrictedAccess, moduleAccessKnown: true },
        { moduleId: a.moduleId, view: a.search?.view ?? null },
      ),
    );
    expect(visibleForRestricted.map((a) => a.id).sort()).toEqual([
      'collect-fee',
      'enroll-student',
      'log-enquiry',
    ]);
  });

  it('blocks unauthorized direct URL + view navigation for School Executive, Teacher, Family, and Principal', () => {
    const execDenied: Array<[string, string | null]> = [
      ['/finance', 'structure'],
      ['/finance', 'refunds'],
      ['/admissions', 'configure'],
      ['/admissions', 'designer'],
      ['/students', 'bulk-update'],
      ['/teachers', 'masters'],
      ['/teachers', 'bulk-updates'],
      ['/teachers', 'roles'],
      ['/timetable', 'auto-build'],
      ['/timetable', 'session'],
      ['/reports', 'exam-reports'],
      ['/examinations', 'marks'],
      ['/attendance', 'students'],
      ['/modules', null],
      ['/license', null],
      ['/settings', null],
      ['/security', null],
      ['/audit', null],
    ];
    for (const [route, view] of execDenied) {
      expect(
        isWorkspaceTargetAllowed(route, { effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] }, { view }),
        `SCHOOL_EXECUTIVE must be denied ${route}${view ? `?view=${view}` : ''}`,
      ).toBe(false);
    }

    const teacherDenied: Array<[string, string | null]> = [
      ['/finance', null],
      ['/finance', 'collection'],
      ['/teachers', 'payroll'],
      ['/students', 'promotion'],
      ['/students', 'roll-numbers'],
      ['/students', 'gate-pass'],
      ['/admissions', null],
      ['/reports', 'masters'],
      ['/reports', 'exam-reports'],
      ['/attendance', 'leaves'],
      ['/modules', null],
      ['/security', null],
    ];
    for (const [route, view] of teacherDenied) {
      expect(
        isWorkspaceTargetAllowed(route, { effectiveRoles: [ROLES.TEACHER] }, { view }),
        `TEACHER must be denied ${route}${view ? `?view=${view}` : ''}`,
      ).toBe(false);
    }

    const familyDenied: Array<[string, string | null]> = [
      ['/teachers', null],
      ['/finance', 'structure'],
      ['/students', 'promotion'],
      ['/admissions', null],
      ['/examinations', 'marks'],
      ['/teaching', 'planner'],
      ['/payroll', null],
      ['/reports', null],
      ['/modules', null],
      ['/license', null],
      ['/settings', null],
      ['/security', null],
      ['/audit', null],
    ];
    for (const role of [ROLES.PARENT, ROLES.STUDENT]) {
      for (const [route, view] of familyDenied) {
        expect(
          isWorkspaceTargetAllowed(route, { effectiveRoles: [role] }, { view }),
          `${role} must be denied ${route}${view ? `?view=${view}` : ''}`,
        ).toBe(false);
      }
      expect(isWorkspaceTargetAllowed('/attendance', { effectiveRoles: [role] }, { view: 'family' })).toBe(true);
      expect(isWorkspaceTargetAllowed('/attendance', { effectiveRoles: [role] }, { view: 'leaves' })).toBe(true);
      expect(isWorkspaceTargetAllowed('/timetable', { effectiveRoles: [role] }, { view: 'grid' })).toBe(true);
      expect(isWorkspaceTargetAllowed('/homework', { effectiveRoles: [role] }, { view: 'review' })).toBe(true);
    }

    // Principal owns school governance subviews, but not teacher-only marking or platform governance
    expect(isWorkspaceTargetAllowed('/finance', { effectiveRoles: [ROLES.PRINCIPAL] }, { view: 'structure' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/reports', { effectiveRoles: [ROLES.PRINCIPAL] }, { view: 'exam-reports' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/students', { effectiveRoles: [ROLES.PRINCIPAL] }, { view: 'promotion' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/attendance', { effectiveRoles: [ROLES.PRINCIPAL] }, { view: 'students' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/examinations', { effectiveRoles: [ROLES.PRINCIPAL] }, { view: 'marks' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/modules', { effectiveRoles: [ROLES.PRINCIPAL] })).toBe(false);
    expect(isWorkspaceTargetAllowed('/audit', { effectiveRoles: [ROLES.PRINCIPAL] })).toBe(false);
  });

  it('fails closed on narrow grants, revoked access, out-of-scope actions, and unknown module settings', () => {
    const viewOnlyStudents = {
      effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] as Role[],
      executiveAccess: { modules: ['students'], actions: ['view'] },
      moduleAccessKnown: true,
    };

    // Narrow view-only grant permits reading that module only
    expect(isWorkspaceTargetAllowed('/students', viewOnlyStudents, { view: 'overview' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/students', viewOnlyStudents, { view: 'profile' })).toBe(true);

    // Narrow view-only grant MUST NOT grant mutations or unrelated modules
    for (const action of ['create', 'edit', 'delete', 'approve', 'manage']) {
      expect(
        isWorkspaceTargetAllowed('/students', viewOnlyStudents, { view: 'overview', requiredAction: action }),
        `view-only grant must deny requiredAction=${action}`,
      ).toBe(false);
    }
    expect(isWorkspaceTargetAllowed('/students', viewOnlyStudents, { view: 'promotion', action: 'edit' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/students', viewOnlyStudents, { view: 'overview', action: 'bulk-purge' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', viewOnlyStudents)).toBe(false);
    expect(isWorkspaceTargetAllowed('/teachers', viewOnlyStudents)).toBe(false);
    expect(isWorkspaceTargetAllowed('/academics', viewOnlyStudents)).toBe(false);

    // Narrow sub-option or sub-module grant MUST NOT expand to full parent module
    const subviewKeyGrant = {
      effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] as Role[],
      executiveAccess: { modules: ['students?view=roll-numbers'], actions: ['view'] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/students', subviewKeyGrant, { view: 'overview' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/students', subviewKeyGrant, { view: 'profile' })).toBe(false);

    const enquiriesOnlyGrant = {
      effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] as Role[],
      executiveAccess: { modules: ['enquiries'], actions: ['view', 'create'] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesOnlyGrant, { view: 'enquiries' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesOnlyGrant, { view: 'enquiries', action: 'new-enquiry' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesOnlyGrant, { view: 'applications' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesOnlyGrant)).toBe(false);

    // View-only enquiries grant allows viewing enquiries but denies creating a new enquiry
    const enquiriesViewOnly = {
      effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] as Role[],
      executiveAccess: { modules: ['enquiries'], actions: ['view'] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesViewOnly, { view: 'enquiries' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesViewOnly, { view: 'enquiries', action: 'new-enquiry' })).toBe(false);
    expect(
      isDashboardRouteAccessible('/admissions', enquiriesViewOnly, {
        moduleId: 'enquiries',
        view: 'enquiries',
        action: 'new-enquiry',
      }),
    ).toBe(false);

    // Revoked grants (empty modules or empty actions) MUST fail closed
    const revokedModules = {
      effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] as Role[],
      executiveAccess: { modules: [], actions: ['view', 'create', 'edit'] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/students', revokedModules, { view: 'overview' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', revokedModules)).toBe(false);
    expect(SCHOOL_EXECUTIVE_QUICK_ACTIONS.filter((a) =>
      isDashboardRouteAccessible(a.route, revokedModules, {
        moduleId: a.moduleId,
        view: a.search?.view ?? null,
        action: a.search?.action ?? null,
      })
    )).toEqual([]);

    const revokedActions = {
      effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] as Role[],
      executiveAccess: { modules: ['students', 'finance', 'admissions'], actions: [] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/students', revokedActions, { view: 'overview' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', revokedActions)).toBe(false);

    // Narrow and revoked teacherModules MUST fail closed
    const singleTeacherMod = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherModules: ['attendance'],
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/attendance', singleTeacherMod, { view: 'students' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/students', singleTeacherMod, { view: 'overview' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/examinations', singleTeacherMod, { view: 'marks' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/teaching', singleTeacherMod, { view: 'planner' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/reports', singleTeacherMod)).toBe(false);

    const revokedTeacherMods = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherModules: [],
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/attendance', revokedTeacherMods, { view: 'students' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/examinations', revokedTeacherMods, { view: 'marks' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/', revokedTeacherMods)).toBe(true);
    expect(isWorkspaceTargetAllowed('/profile', revokedTeacherMods)).toBe(true);

    // Malformed executiveAccess fails closed instead of throwing or granting access
    const malformedExec = {
      effectiveRoles: [ROLES.SCHOOL_EXECUTIVE] as Role[],
      executiveAccess: { modules: undefined, actions: undefined } as never,
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/students', malformedExec, { view: 'overview' })).toBe(false);

    // Unknown module settings fail closed for non-always-enabled routes
    for (const role of [ROLES.PRINCIPAL, ROLES.SCHOOL_EXECUTIVE, ROLES.TEACHER]) {
      expect(
        isWorkspaceTargetAllowed('/students', { effectiveRoles: [role], moduleAccessKnown: false }, { view: 'overview' }),
        `${role} must fail closed when moduleAccessKnown=false`,
      ).toBe(false);
      expect(
        isWorkspaceTargetAllowed('/', { effectiveRoles: [role], moduleAccessKnown: false }),
      ).toBe(true);
    }

    // View-only School Executive quick actions show only read-only shortcuts for delegated modules
    const viewOnlyQuickActions = SCHOOL_EXECUTIVE_QUICK_ACTIONS.filter((a) =>
      isDashboardRouteAccessible(a.route, viewOnlyStudents, {
        moduleId: a.moduleId,
        view: a.search?.view ?? null,
        action: a.search?.action ?? null,
      }),
    );
    expect(viewOnlyQuickActions.map((a) => a.id)).toEqual(['student-directory', 'student-promotion']);

    // Principal quick actions never target teacher-only classroom mutation routes
    const teacherOnlyRoutes = new Set(['/attendance', '/examinations', '/teaching']);
    for (const action of PRINCIPAL_QUICK_ACTIONS) {
      expect(
        teacherOnlyRoutes.has(action.route),
        `Principal quick action ${action.id} must not point to teacher-only route ${action.route}`,
      ).toBe(false);
      expect(
        PLATFORM_GOVERNANCE_ROUTES.has(action.route),
        `Principal quick action ${action.id} must not point to platform governance route ${action.route}`,
      ).toBe(false);
    }
  });

  it('enforces exact branch operational task grants for teachers and fails closed on empty/malformed maps', () => {
    // fees.history: ['view'] allows /finance?view=history ONLY
    const feeHistoryOnly = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherTasks: { 'fees.history': ['view' as const] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/finance', feeHistoryOnly, { view: 'history' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/finance?view=history', feeHistoryOnly)).toBe(true);
    expect(isWorkspaceTargetAllowed('/finance', feeHistoryOnly, { view: 'collection' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', feeHistoryOnly, { view: 'structure' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', feeHistoryOnly, { view: 'refunds' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', feeHistoryOnly, { action: 'collect' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance?action=collect', feeHistoryOnly)).toBe(false);

    // fees.collection: ['view'] allows read of /finance?view=collection — denies ?action=collect
    const feeCollectionView = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherTasks: { 'fees.collection': ['view' as const] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionView, { view: 'collection' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionView, { view: 'collection', action: 'collect' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionView, { action: 'collect' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionView, { view: 'history' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionView, { view: 'structure' })).toBe(false);

    // fees.collection: ['view', 'create'] permits ?action=collect but still denies structure/refunds
    const feeCollectionCreate = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherTasks: { 'fees.collection': ['view' as const, 'create' as const] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionCreate, { view: 'collection', action: 'collect' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionCreate, { view: 'structure' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/finance', feeCollectionCreate, { view: 'refunds' })).toBe(false);

    // admissions.enquiries: ['view', 'create'] allows enquiries & new-enquiry — denies applications/configure/designer
    const enquiriesGrant = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherTasks: { 'admissions.enquiries': ['view' as const, 'create' as const] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesGrant, { view: 'enquiries' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesGrant, { view: 'enquiries', action: 'new-enquiry' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesGrant, { view: 'applications' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesGrant, { view: 'configure' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/admissions', enquiriesGrant, { view: 'designer' })).toBe(false);

    // academics.calendar: ['view'] allows /calendar — denies ?action=new
    const calendarView = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherTasks: { 'academics.calendar': ['view' as const] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/calendar', calendarView)).toBe(true);
    expect(isWorkspaceTargetAllowed('/calendar', calendarView, { action: 'new' })).toBe(false);

    // timetable.substitutions: ['view', 'create'] allows /timetable?view=grid — denies auto-build & session
    const timetableGrant = {
      effectiveRoles: [ROLES.TEACHER] as Role[],
      teacherTasks: { 'timetable.substitutions': ['view' as const, 'create' as const] },
      moduleAccessKnown: true,
    };
    expect(isWorkspaceTargetAllowed('/timetable', timetableGrant, { view: 'grid' })).toBe(true);
    expect(isWorkspaceTargetAllowed('/timetable', timetableGrant, { view: 'auto-build' })).toBe(false);
    expect(isWorkspaceTargetAllowed('/timetable', timetableGrant, { view: 'session' })).toBe(false);

    // Empty, missing, or malformed teacherTasks fail closed
    for (const badTasks of [
      undefined,
      null,
      {},
      { 'fees.collection': ['create'] } as never, // missing 'view'
      { 'fees.history': ['view', 'create'] } as never, // unsupported action
      [] as never,
    ]) {
      const ctx = {
        effectiveRoles: [ROLES.TEACHER] as Role[],
        teacherTasks: badTasks,
        moduleAccessKnown: true,
      };
      expect(isWorkspaceTargetAllowed('/finance', ctx, { view: 'collection' })).toBe(false);
      expect(isWorkspaceTargetAllowed('/finance', ctx, { action: 'collect' })).toBe(false);
      expect(isWorkspaceTargetAllowed('/admissions', ctx, { view: 'enquiries' })).toBe(false);
    }

    // Even with a valid branch task grant, disabledModules or moduleAccessKnown=false still fails closed
    expect(
      isWorkspaceTargetAllowed(
        '/finance',
        { effectiveRoles: [ROLES.TEACHER], teacherTasks: { 'fees.collection': ['view', 'create'] }, disabledModules: ['finance'], moduleAccessKnown: true },
        { view: 'collection' },
      ),
    ).toBe(false);
    expect(
      isWorkspaceTargetAllowed(
        '/finance',
        { effectiveRoles: [ROLES.TEACHER], teacherTasks: { 'fees.history': ['view'] }, moduleAccessKnown: false },
        { view: 'history' },
      ),
    ).toBe(false);
  });
});
