import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiClient, clearSessionTokens, getAuthToken, setTenantHeaders } from '@vidyafloww/api';
import {
  API_ENDPOINTS,
  ROLES,
  getEffectiveRoles,
  normalizeUserType,
  type Role,
} from '@vidyafloww/constants';

// Theme is permanently light — crisp white architectural surfaces
export type Theme = 'light';

export type Language = 'en' | 'hi';

export type AuthStatus = 'idle' | 'checking' | 'authenticated' | 'unauthenticated';

export interface AuthUser {
  id: string;
  full_name: string;
  erp_id?: string;
  username?: string;
  hindi_name?: string;
  email: string | null;
  phone: string | null;
  is_verified: boolean;
  user_type?: string | null;
  active_school_id?: string | null;
}

export interface UserMembership {
  id: string;
  user_type: string;
  tenant_id: string;
  tenant_name: string;
  school_id: string | null;
  school_name: string | null;
  school_code: string | null;
  default_branch_id: string | null;
  preferences?: Record<string, unknown>;
}

export function getEffectiveUserRoles(
  activeMembership: UserMembership | null | undefined,
  memberships: UserMembership[] = [],
  fallbackUserType?: string | null,
): Role[] {
  const effective = getEffectiveRoles(activeMembership, memberships);
  if (effective.length > 0) return effective;
  const fallback = normalizeUserType(fallbackUserType);
  return fallback ? [fallback] : [];
}

export interface StaffResponsibilityScope {
  id: string;
  work_division: string;
  submodule_code?: string;
  actions: string[];
  branch_ids?: string[];
  grade_class_ids?: string[];
  section_ids?: string[];
  subject_ids?: string[];
}

export interface SupportSessionInfo {
  grantId: string;
  targetName: string;
  targetErpId: string;
  endsAt: string;
}

export interface BranchSummary {
  id: string;
  code: string;
  name: string;
  city: string;
  board?: string;
  principal_name?: string;
  is_primary?: boolean;
  status: string;
}

export interface AcademicSessionSummary {
  id: string;
  code: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
}

export interface Notification {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'warning' | 'info';
  read: boolean;
  createdAt: number;
  actionUrl?: string;
  fromServer?: boolean;
}

export interface SchoolProfile {
  id?: string;
  name: string;
  shortCode: string;
  tagline: string;
  boardAffiliation?: string;
  affiliation: string;
  udiseCode?: string;
  boardSchoolCode?: string;
  mediumOfInstruction?: string;
  logoType: 'icon' | 'custom_image' | 'preset';
  logoPreset: 'building' | 'shield' | 'graduation' | 'award' | 'book';
  customLogoUrl?: string;
  city: string;
  state?: string;
  pincode?: string;
  establishedYear?: string;
  academicLevel?: string;
  principalName?: string;
}

export const DEFAULT_DASHBOARD_SHORTCUTS = [
  'enroll-student',
  'collect-fee',
  'mark-attendance',
  'log-enquiry',
  'add-staff',
  'enter-marks',
  'assign-proxy',
  'send-notice',
  'issue-id-card',
  'create-task',
  'lodge-complaint',
  'export-report',
];

export const DEFAULT_DASHBOARD_SECTIONS = [
  'quick_shortcuts',
  'student_attendance',
];

export const DEFAULT_DASHBOARD_KPIS = [
  'students',
  'teachers',
  'attendance',
  'admissions',
];

export type DashboardRightWidget = 'all' | 'notifications' | 'logs' | 'attendance';

interface GlobalState {
  // Theme (always light)
  theme: Theme;

  // Auth & Tenant Context
  authStatus: AuthStatus;
  currentUser: AuthUser | null;
  activeMembership: UserMembership | null;
  memberships: UserMembership[];
  responsibilities: StaffResponsibilityScope[];
  teacherModules: string[] | null;
  executiveAccess: { modules: string[]; actions: string[] } | null;
  classScope: {
    restricted: boolean;
    grade_class_ids: string[];
    section_ids: string[];
  } | null;
  branches: BranchSummary[];
  activeBranchId: string | null;
  academicSessionRecords: AcademicSessionSummary[];
  supportSession: SupportSessionInfo | null;
  setSupportSession: (session: SupportSessionInfo | null) => void;
  setAuthStatus: (status: AuthStatus) => void;
  setAuthSession: (payload: {
    user: AuthUser;
    activeMembership: UserMembership | null;
    memberships: UserMembership[];
    responsibilities?: StaffResponsibilityScope[];
    teacherModules?: string[] | null;
    executiveAccess?: { modules: string[]; actions: string[] } | null;
    classScope?: {
      restricted: boolean;
      grade_class_ids: string[];
      section_ids: string[];
    } | null;
  }) => void;
  clearAuthSession: () => void;
  setBranches: (branches: BranchSummary[]) => void;
  setActiveBranch: (branchId: string | null) => void;
  switchActiveSchool: (schoolId: string) => void;
  switchActiveMembership: (membershipId: string) => void;
  setAcademicSessionRecords: (records: AcademicSessionSummary[]) => void;
  hasDivisionAccess: (division: string, action?: string) => boolean;

  // Language / Locale
  language: Language;
  setLanguage: (lang: Language) => void;

  // School Identity & Branding
  schoolProfile: SchoolProfile;
  updateSchoolProfile: (profile: Partial<SchoolProfile>) => void;

  // Academic Sessions & Active Session State
  academicSessions: string[];
  activeSession: string;
  setActiveSession: (session: string) => void;

  // Sidebar
  sidebarExpanded: boolean;
  toggleSidebar: () => void;
  setSidebarExpanded: (expanded: boolean) => void;

  // First-visit preloader flag
  hasSeenPreloader: boolean;
  setHasSeenPreloader: () => void;

  // Dashboard Right Panel (Fixed 25% Feed Widget Mode)
  dashboardRightWidget: DashboardRightWidget;
  setDashboardRightWidget: (widget: DashboardRightWidget) => void;

  dashboardSectionOrder: string[];
  setDashboardSectionOrder: (sections: string[]) => void;
  resetDashboardSectionOrder: () => void;

  dashboardKpiOrder: string[];
  setDashboardKpiOrder: (kpis: string[]) => void;
  resetDashboardKpiOrder: () => void;

  // Dashboard Quick Action Shortcuts Configuration
  dashboardShortcuts: string[];
  setDashboardShortcuts: (shortcuts: string[]) => void;
  resetDashboardShortcuts: () => void;

  // Notifications
  notifications: Notification[];
  setNotificationsFromServer: (items: Notification[]) => void;
  addNotification: (notification: Omit<Notification, 'id' | 'read' | 'createdAt'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;
}

export const useGlobalStore = create<GlobalState>()(
  persist(
    (set, get) => ({
      // Always light
      theme: 'light',

      // Auth & Tenant Context
      authStatus: 'idle',
      currentUser: null,
      activeMembership: null,
      memberships: [],
      responsibilities: [],
      teacherModules: null,
      executiveAccess: null,
      classScope: null,
      branches: [],
      activeBranchId: null,
      academicSessionRecords: [],
      supportSession: null,

      setSupportSession: (supportSession) => set({ supportSession }),
      setAuthStatus: (authStatus) => set({ authStatus }),
      setAuthSession: ({
        user,
        activeMembership,
        memberships,
        responsibilities = [],
        teacherModules = null,
        executiveAccess = null,
        classScope = null,
      }) => {
        const schoolId = activeMembership?.school_id ?? user.active_school_id ?? null;
        const branchId = activeMembership?.default_branch_id ?? null;
        setTenantHeaders(schoolId, branchId, activeMembership?.id ?? null);
        const prefs = (activeMembership?.preferences ?? {}) as Record<string, unknown>;
        const updates: Partial<GlobalState> = {
          authStatus: 'authenticated',
          currentUser: user,
          activeMembership,
          memberships,
          responsibilities,
          teacherModules,
          executiveAccess,
          classScope,
          activeBranchId: branchId,
          dashboardShortcuts: DEFAULT_DASHBOARD_SHORTCUTS,
          dashboardKpiOrder: DEFAULT_DASHBOARD_KPIS,
          dashboardSectionOrder: DEFAULT_DASHBOARD_SECTIONS,
        };
        if (Array.isArray(prefs.dashboardShortcuts)) {
          updates.dashboardShortcuts = prefs.dashboardShortcuts as string[];
        }
        if (Array.isArray(prefs.dashboardKpiOrder) && prefs.dashboardKpiOrder.length === 4) {
          updates.dashboardKpiOrder = prefs.dashboardKpiOrder as string[];
        }
        if (Array.isArray(prefs.dashboardSectionOrder) && prefs.dashboardSectionOrder.length > 0) {
          updates.dashboardSectionOrder = prefs.dashboardSectionOrder as string[];
        }
        if (prefs.language === 'en' || prefs.language === 'hi') {
          updates.language = prefs.language;
        }
        set(updates);
      },
      clearAuthSession: () => {
        clearSessionTokens();
        set({
          authStatus: 'unauthenticated',
          currentUser: null,
          activeMembership: null,
          memberships: [],
          responsibilities: [],
          teacherModules: null,
          executiveAccess: null,
          classScope: null,
          branches: [],
          activeBranchId: null,
          supportSession: null,
        });
      },
      setBranches: (branches) =>
        set((state) => {
          const validCurrent = branches.find((b) => b.id === state.activeBranchId);
          const primary = validCurrent ?? branches.find((b) => b.is_primary) ?? branches[0] ?? null;
          const nextBranchId = primary?.id ?? null;
          const schoolId = state.activeMembership?.school_id ?? state.currentUser?.active_school_id ?? null;
          setTenantHeaders(schoolId, nextBranchId);
          return { branches, activeBranchId: nextBranchId };
        }),
      setActiveBranch: (branchId) => {
        const state = get();
        const effectiveRoles = getEffectiveUserRoles(
          state.activeMembership,
          state.memberships,
          state.currentUser?.user_type,
        );
        // Teacher-only users belong to a single assigned campus and cannot switch branches
        if (effectiveRoles.length === 1 && effectiveRoles[0] === ROLES.TEACHER) return;
        const schoolId = state.activeMembership?.school_id ?? state.currentUser?.active_school_id ?? null;
        setTenantHeaders(schoolId, branchId);
        set({ activeBranchId: branchId });
      },
      switchActiveSchool: (schoolId) => {
        const state = get();
        const nextMembership =
          state.memberships.find((m) => m.school_id === schoolId) ?? state.activeMembership;
        const nextBranchId = nextMembership?.default_branch_id ?? null;
        setTenantHeaders(schoolId, nextBranchId, nextMembership?.id ?? null);
        set({
          activeMembership: nextMembership,
          activeBranchId: nextBranchId,
        });
      },
      switchActiveMembership: (membershipId) => {
        const state = get();
        const nextMembership = state.memberships.find((m) => m.id === membershipId);
        if (!nextMembership) return;
        const nextSchoolId = nextMembership.school_id ?? state.currentUser?.active_school_id ?? null;
        const nextBranchId = nextMembership.default_branch_id ?? null;
        setTenantHeaders(nextSchoolId, nextBranchId, nextMembership.id);
        set({
          activeMembership: nextMembership,
          activeBranchId: nextBranchId,
        });
      },
      setAcademicSessionRecords: (records) =>
        set(() => {
          const codes = records.map((r) => r.code);
          const current = records.find((r) => r.is_current) ?? records[0];
          return {
            academicSessionRecords: records,
            academicSessions: codes.length > 0 ? codes : ['2026-2027'],
            activeSession: current?.code ?? '2026-2027',
          };
        }),
      hasDivisionAccess: (division, action = 'view') => {
        const { activeMembership, memberships, responsibilities, executiveAccess } = get();
        const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
        if (effectiveRoles.length === 0) return false;
        if (
          effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
          effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE)
        ) {
          const oversightExempt = new Set([
            'school_administration', 'security_audit', 'tasks', 'reports',
            'reports_analytics', 'support', 'settings', 'platform_settings', 'licensing',
          ]);
          if (oversightExempt.has(division) || action === 'view') return true;
          if (
            !effectiveRoles.includes(ROLES.PRINCIPAL) &&
            !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE)
          ) {
            return false;
          }
        }
        if (effectiveRoles.includes(ROLES.PRINCIPAL)) {
          if (division === 'security_audit') return false;
          return true;
        }
        if (effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE)) {
          if (division === 'security_audit') return false;
          if (division === 'school_administration' && action !== 'view') return false;
          if (executiveAccess) {
            const divToMod: Record<string, string> = {
              admissions: 'admissions',
              students: 'students',
              attendance: 'attendance',
              academics: 'academics',
              timetable: 'timetable',
              examinations: 'examinations',
              teaching: 'academics',
              homework: 'academics',
              learning_resources: 'academics',
              online_classes: 'academics',
              staff_hr: 'teachers',
              hr: 'hr',
              payroll: 'payroll',
              fees_finance: 'finance',
              accounting: 'accounting',
              reports_analytics: 'reports',
              reports: 'reports',
              tasks: 'tasks',
              school_profile: 'school-profile',
              support: 'help',
            };
            const mod = divToMod[division];
            if (mod && !executiveAccess.modules.includes(mod)) return false;
            if (action === 'manage') {
              return executiveAccess.actions.includes('edit') || executiveAccess.actions.includes('create');
            }
            if (!executiveAccess.actions.includes(action)) return false;
          }
          return true;
        }
        if (effectiveRoles.includes(ROLES.SCHOOL_ADMIN)) {
          if (division === 'security_audit') return false;
          const oversightExempt = new Set([
            'school_administration', 'tasks', 'reports', 'reports_analytics',
            'support', 'settings', 'school_profile',
          ]);
          return oversightExempt.has(division) || action === 'view';
        }
        if (effectiveRoles.includes(ROLES.TEACHER)) {
          return responsibilities.some(
            (r) =>
              r.work_division === division &&
              (r.actions.includes(action) || r.actions.includes('manage') || r.actions.includes('*'))
          );
        }
        return false;
      },

      // Language default — English
      language: 'en',
      setLanguage: (language) => set({ language }),

      // School Profile default (hydrated from GET /api/v1/schools/current/)
      schoolProfile: {
        name: 'AdarshFlow International Academy',
        shortCode: 'VF-DELHI',
        tagline: 'Excellence in Education & Character',
        boardAffiliation: 'CBSE',
        affiliation: '1630982',
        udiseCode: '',
        boardSchoolCode: '',
        mediumOfInstruction: 'English',
        logoType: 'preset',
        logoPreset: 'building',
        customLogoUrl: '',
        city: 'New Delhi, India',
      },
      updateSchoolProfile: (profile) =>
        set((state) => ({
          schoolProfile: {
            ...state.schoolProfile,
            ...profile,
          },
        })),

      // Academic Session state (hydrated from GET /api/v1/academics/sessions/)
      academicSessions: ['2026-2027'],
      activeSession: '2026-2027',
      setActiveSession: (activeSession) => set({ activeSession }),

      // Sidebar state
      sidebarExpanded: true,
      toggleSidebar: () => set((state) => ({ sidebarExpanded: !state.sidebarExpanded })),
      setSidebarExpanded: (sidebarExpanded) => set({ sidebarExpanded }),

      // Preloader: false = not yet seen (show it); true = already seen
      hasSeenPreloader: false,
      setHasSeenPreloader: () => set({ hasSeenPreloader: true }),

      // Dashboard Right Panel Widget (Fixed 25% Notifications & Logs Feed)
      dashboardRightWidget: 'all',
      setDashboardRightWidget: (dashboardRightWidget) => set({ dashboardRightWidget }),

      dashboardSectionOrder: DEFAULT_DASHBOARD_SECTIONS,
      setDashboardSectionOrder: (dashboardSectionOrder) => set({ dashboardSectionOrder }),
      resetDashboardSectionOrder: () => set({ dashboardSectionOrder: DEFAULT_DASHBOARD_SECTIONS }),

      dashboardKpiOrder: DEFAULT_DASHBOARD_KPIS,
      setDashboardKpiOrder: (dashboardKpiOrder) => set({ dashboardKpiOrder }),
      resetDashboardKpiOrder: () => set({ dashboardKpiOrder: DEFAULT_DASHBOARD_KPIS }),

      // Dashboard Quick Action Shortcuts
      dashboardShortcuts: DEFAULT_DASHBOARD_SHORTCUTS,
      setDashboardShortcuts: (dashboardShortcuts) => set({ dashboardShortcuts }),
      resetDashboardShortcuts: () => set({ dashboardShortcuts: DEFAULT_DASHBOARD_SHORTCUTS }),

      // Notifications state
      notifications: [],
      setNotificationsFromServer: (items) =>
        set((state) => {
          const localOnly = state.notifications.filter((n) => !n.fromServer);
          const merged = [...items, ...localOnly].slice(0, 50);
          return { notifications: merged };
        }),
      addNotification: (notif) =>
        set((state) => ({
          notifications: [
            {
              ...notif,
              id: Math.random().toString(36).substring(2, 9),
              read: false,
              createdAt: Date.now(),
              fromServer: false,
            },
            ...state.notifications,
          ].slice(0, 50),
        })),
      markNotificationRead: (id) => {
        const target = get().notifications.find((n) => n.id === id);
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        }));
        if (target?.fromServer && getAuthToken() && get().activeMembership?.school_id) {
          void apiClient.post(`${API_ENDPOINTS.NOTIFICATIONS.LIST}${id}/read/`, {}).catch(() => {});
        }
      },
      markAllNotificationsRead: () => {
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
        }));
        if (getAuthToken() && get().activeMembership?.school_id) {
          void apiClient.post(API_ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ, {}).catch(() => {});
        }
      },
      removeNotification: (id) =>
        set((state) => ({
          notifications: state.notifications.filter((n) => n.id !== id),
        })),
      clearNotifications: () => set({ notifications: [] }),
    }),
    {
      name: 'vidyafloww-global-storage',
      partialize: (state) => ({
        schoolProfile: state.schoolProfile,
        sidebarExpanded: state.sidebarExpanded,
        hasSeenPreloader: state.hasSeenPreloader,
        dashboardShortcuts: state.dashboardShortcuts,
        dashboardKpiOrder: state.dashboardKpiOrder,
        dashboardSectionOrder: state.dashboardSectionOrder,
        dashboardRightWidget: state.dashboardRightWidget,
        language: state.language,
      }),
    }
  )
);

// Force light mode on every load — crisp white theme
export const initTheme = () => {
  document.documentElement.classList.remove('dark', 'system');
  document.documentElement.classList.add('light');
};
