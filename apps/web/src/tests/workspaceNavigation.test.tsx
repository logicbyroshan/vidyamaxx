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
});
