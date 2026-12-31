import {
  ALWAYS_ENABLED_MODULE_IDS,
  schoolModuleSettingsPath,
  useSchoolModuleSettings,
} from '../lib/schoolModules';
import * as React from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { Sidebar } from './Sidebar';
import { portalRedirect, preservePortalView } from './portalRouting';
import { isMergedModulePath, mergedModuleForView, MERGED_MODULE_VIEWS } from '../lib/mergedModuleViews';
import { isWorkspaceTargetAllowed, resolvePermissionTarget } from '../lib/workspaceAccess';
import { useTeacherTasks } from '../hooks/useTeacherTasks';
import { Header } from './Header';
import { CommandPalette } from './CommandPalette';
import { GlobalActionModalHost } from './GlobalActionModalHost';
import { ToastContainer, showToast } from './ToastContainer';

import IdCardsPage from '../pages/IdCards';
import AdmissionsPage from '../pages/Admissions';
import LeavePage from '../pages/Leave';
import PayrollPage from '../pages/Payroll';
import CalendarPage from '../pages/Calendar';
import SchedulerPage from '../pages/Scheduler';
import ReportCardsPage from '../pages/ReportCards';

const EnquiriesMergedPage = () => <AdmissionsPage mode="enquiries" />;

const mergedViews: Record<string, React.ComponentType> = {
  '/id-cards': IdCardsPage,
  '/enquiries': EnquiriesMergedPage,
  '/leave': LeavePage,
  '/payroll': PayrollPage,
  '/calendar': CalendarPage,
  '/scheduler': SchedulerPage,
  '/report-cards': ReportCardsPage,
};
import {
  useGlobalStore,
  getEffectiveUserRoles,
  initTheme,
  type AcademicSessionSummary,
  type BranchSummary,
  type Notification,
} from '../stores/globalStore';
import {
  ApiError,
  apiClient,
  getAuthToken,
  isSupportSessionActive,
  registerAuthFailureHandler,
  refreshAccessToken,
} from '@vidyafloww/api';
import { endSupportSession } from '../lib/supportSession';
import {
  API_ENDPOINTS,
  ROLES,
  formatEffectiveRoleLabels,
  getUserTierLabel,
} from '@vidyafloww/constants';
import { VFButton, VFPage } from '@vidyafloww/ui';
import { Monitor, Smartphone, Laptop, ArrowRight, ShieldAlert } from 'lucide-react';

function SmallScreenBlocker() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-8 text-center relative overflow-hidden">
      <div
        className="absolute inset-0 opacity-[0.035] pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)`,
          backgroundSize: '32px 32px',
        }}
      />
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[480px] rounded-full bg-primary/8 blur-[100px] pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center max-w-md">
        <div className="relative mb-8">
          <div className="w-20 h-20 rounded-[4px] bg-card border border-border/80 flex items-center justify-center shadow-lg">
            <Monitor className="h-9 w-9 text-primary" />
          </div>
          <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-[4px] bg-destructive/15 border border-destructive/30 flex items-center justify-center">
            <Smartphone className="h-4 w-4 text-destructive" />
          </div>
        </div>

        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 bg-destructive/10 border border-destructive/25 text-destructive text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded-[4px]">
            <span className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse inline-block" />
            Screen Too Small
          </span>
        </div>

        <h1 className="text-3xl font-black text-foreground tracking-tight leading-tight mt-3">
          Desktop Required
        </h1>
        <p className="text-base text-muted-foreground mt-3 leading-relaxed">
          AdarshFlow Command Portal is built exclusively for desktop screens. Your current viewport is too narrow to display it correctly.
        </p>

        <div className="mt-8 w-full bg-card border border-border/70 rounded-[4px] overflow-hidden">
          <div className="px-5 py-3 border-b border-border/50 bg-muted/30">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Minimum Requirements</p>
          </div>
          <div className="px-5 py-4 flex items-center gap-4">
            <div className="flex-1 flex items-center gap-3">
              <div className="h-9 w-9 rounded-[4px] bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                <Laptop className="h-4 w-4 text-primary" />
              </div>
              <div className="text-left">
                <p className="text-sm font-bold text-foreground">1000px minimum width</p>
                <p className="text-xs text-muted-foreground">Desktop or large tablet landscape</p>
              </div>
            </div>
            <div className="shrink-0 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wide rounded-[4px]">
              Required
            </div>
          </div>
        </div>

        <button
          onClick={() => window.location.reload()}
          className="mt-6 flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold uppercase tracking-wide px-6 py-2.5 rounded-[4px] transition-all active:scale-95 cursor-pointer"
        >
          Try Again
          <ArrowRight className="h-4 w-4" />
        </button>

        <p className="text-xs text-muted-foreground mt-4">
          Current viewport: <span className="text-foreground font-bold">{typeof window !== 'undefined' ? window.innerWidth : '—'}px</span>
          &nbsp;·&nbsp; Required: <span className="text-primary font-bold">≥ 1000px</span>
        </p>
      </div>
    </div>
  );
}

const ROUTE_PAGE_NAMES: Record<string, string> = {
  '/': 'Dashboard',
  '/dashboard': 'Dashboard',
  '/profile': 'My Profile',
  '/students': 'Students',
  '/attendance': 'Attendance',
  '/timetable': 'Timetable',
  '/calendar': 'Yearly Calendar',
  '/teachers': 'Teachers',
  '/academics': 'Academics',
  '/teaching': 'Teaching Workspace',
  '/homework': 'Homework',
  '/examinations': 'Examinations',
  '/online-exams': 'Online Exams',
  '/scheduler': 'Auto Timetable',
  '/admissions': 'Admissions',
  '/enquiries': 'Enquiries',
  '/alumni': 'Alumni',
  '/certificates': 'Certificates',
  '/id-cards': 'ID Cards',
  '/report-cards': 'Report Cards',
  '/forms': 'Forms',
  '/finance': 'Fee Collection & Finance',
  '/accounting': 'Accounting',
  '/payroll': 'Payroll',
  '/purchasing': 'Purchasing & Inventory',
  '/operations': 'Campus Operations',
  '/integrations': 'Integrations',
  '/communication': 'Communication',
  '/leave': 'Leave Management',
  '/tasks': 'My Tasks',
  '/complaints': 'Complaints & Helpdesk',
  '/surveys': 'Surveys',
  '/reports': 'Reports',
  '/modules': 'Module Control',
  '/settings': 'Settings',
  '/school-profile': 'School Profile',
  '/help': 'Help & Support',
  '/security': 'Security & Permissions',
  '/audit': 'Audit Trail',
  '/shortcuts': 'Quick Shortcuts',
  '/license': 'License Details',
  '/login': 'Login',
};

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    authStatus,
    currentUser,
    activeMembership,
    memberships,
    responsibilities,
    teacherModules,
    executiveAccess,
    supportSession,
    setAuthStatus,
    setAuthSession,
    clearAuthSession,
    setBranches,
    setAcademicSessionRecords,
    setNotificationsFromServer,
    updateSchoolProfile,
    addNotification,
    schoolProfile,
    language,
  } = useGlobalStore();

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = React.useState(false);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = React.useState<number>(5);
  const mainRef = React.useRef<HTMLElement | null>(null);
  const hasHydratedTenantRef = React.useRef(false);
  const [viewportWidth, setViewportWidth] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  const isFullScreenPage = location.pathname === '/login';
  const [sessionCheckFailed, setSessionCheckFailed] = React.useState(false);
  const [sessionCheckAttempt, retrySessionCheck] = React.useReducer((attempt: number) => attempt + 1, 0);

  const [isEndingSupport, setIsEndingSupport] = React.useState(false);

  const handleEndSupportSession = React.useCallback(async () => {
    setIsEndingSupport(true);
    try {
      const outcome = await endSupportSession(true);
      if (outcome === 'restored') {
        showToast({ title: 'Support session ended. Returned to your account.', type: 'info' });
        navigate({ to: '/help' as never, search: { view: 'access' } as never });
      } else {
        navigate({ to: '/login' });
      }
    } finally {
      setIsEndingSupport(false);
    }
  }, [navigate]);

  // Register global 401 failure handler
  React.useEffect(() => {
    registerAuthFailureHandler(() => {
      if (isSupportSessionActive()) {
        void endSupportSession(false).then((outcome) => {
          if (outcome === 'restored') {
            showToast({ title: 'Support session ended or was revoked. Returned to your account.', type: 'warning' });
            navigate({ to: '/help' as never, search: { view: 'access' } as never });
          } else if (window.location.pathname !== '/login') {
            navigate({ to: '/login' });
          }
        });
        return;
      }
      clearAuthSession();
      if (window.location.pathname !== '/login') {
        navigate({ to: '/login' });
      }
    });
    return () => registerAuthFailureHandler(null);
  }, [clearAuthSession, navigate]);

  // Bootstrap real session, school profile, branches, sessions & notifications on app load & login
  React.useEffect(() => {
    if (isFullScreenPage) {
      hasHydratedTenantRef.current = false;
      return;
    }
    const alreadyHasToken = useGlobalStore.getState().authStatus === 'authenticated' && Boolean(getAuthToken());
    if (alreadyHasToken && hasHydratedTenantRef.current) return;

    let cancelled = false;
    async function bootstrapSession() {
      setSessionCheckFailed(false);
      if (!alreadyHasToken) {
        setAuthStatus('checking');
      }
      try {
        // Attempt silent refresh from HttpOnly cookie if in-memory token was cleared by page reload
        if (!getAuthToken()) {
          await refreshAccessToken(apiClient);
        }

        if (!getAuthToken()) {
          if (!cancelled) {
            clearAuthSession();
            navigate({ to: '/login' });
          }
          return;
        }

        const meRes = await apiClient.get(API_ENDPOINTS.AUTH.ME);
        if (cancelled) return;

        const me = meRes.data;
        const activeMem = me.active_membership ?? me.memberships?.[0] ?? null;
        if (typeof me.security_policy?.session_timeout_minutes === 'number') {
          setSessionTimeoutMinutes(me.security_policy.session_timeout_minutes);
        }
        setAuthSession({
          user: me.user,
          activeMembership: activeMem,
          memberships: me.memberships ?? [],
          responsibilities: me.responsibilities ?? [],
          teacherModules: Array.isArray(me.teacher_modules) ? me.teacher_modules : null,
          executiveAccess: me.executive_access ?? null,
          classScope: me.class_scope ?? null,
        });

        const hasSchoolContext = Boolean(activeMem?.school_id || me.user?.active_school_id);
        if (!hasSchoolContext) {
          hasHydratedTenantRef.current = true;
          return;
        }

        // Hydrate school branding, branches, module entitlements, and notifications in parallel;
        // fetch academic sessions only when `academics` is enabled to prevent restricted-plan 403 noise.
        const [schoolRes, branchesRes, moduleSettingsRes, notifsRes] = await Promise.allSettled([
          apiClient.get(API_ENDPOINTS.SCHOOLS.CURRENT),
          apiClient.get(API_ENDPOINTS.SCHOOLS.BRANCHES),
          apiClient.get<{ disabled?: string[] }>(schoolModuleSettingsPath),
          apiClient.get(API_ENDPOINTS.NOTIFICATIONS.LIST),
        ]);
        const disabledList =
          moduleSettingsRes.status === 'fulfilled' && Array.isArray(moduleSettingsRes.value.data?.disabled)
            ? moduleSettingsRes.value.data.disabled
            : [];
        const sessionsRes = !disabledList.includes('academics')
          ? await Promise.allSettled([apiClient.get(API_ENDPOINTS.ACADEMICS.SESSIONS)]).then((r) => r[0])
          : ({ status: 'rejected', reason: 'academics module disabled' } as const);

        if (cancelled) return;

        if (schoolRes.status === 'fulfilled') {
          const sc = schoolRes.value.data?.school ?? schoolRes.value.data?.data ?? schoolRes.value.data;
          if (sc?.name) {
            updateSchoolProfile({
              id: sc.id,
              name: sc.name,
              shortCode: sc.short_code || schoolProfile.shortCode,
              tagline: sc.tagline || schoolProfile.tagline,
              boardAffiliation: sc.board_affiliation || 'CBSE',
              affiliation: sc.affiliation_number ? String(sc.affiliation_number) : '',
              udiseCode: sc.udise_code ? String(sc.udise_code) : '',
              boardSchoolCode: sc.board_school_code ? String(sc.board_school_code) : '',
              mediumOfInstruction: sc.medium_of_instruction ? String(sc.medium_of_instruction) : 'English',
              city: sc.city || schoolProfile.city,
              state: sc.state ? String(sc.state) : '',
              pincode: sc.pincode ? String(sc.pincode) : '',
              establishedYear: sc.established_year,
              academicLevel: sc.academic_level,
              principalName: sc.principal_name,
              customLogoUrl: sc.custom_logo_url || sc.logo_url || '',
            });
          }
        }

        if (branchesRes.status === 'fulfilled') {
          const rows = (branchesRes.value.data?.results ?? branchesRes.value.data?.data ?? []) as BranchSummary[];
          if (Array.isArray(rows) && rows.length > 0) {
            setBranches(rows);
          }
        }

        if (sessionsRes.status === 'fulfilled') {
          const rows = (sessionsRes.value.data?.results ?? sessionsRes.value.data?.data ?? []) as AcademicSessionSummary[];
          if (Array.isArray(rows) && rows.length > 0) {
            setAcademicSessionRecords(rows);
          }
        }

        if (notifsRes.status === 'fulfilled') {
          const raw = notifsRes.value.data?.results ?? notifsRes.value.data?.data ?? [];
          if (Array.isArray(raw)) {
            const mapped: Notification[] = raw.map((n: Record<string, unknown>) => ({
              id: String(n.id),
              title: String(n.title ?? ''),
              description: n.description ? String(n.description) : undefined,
              type: (['success', 'error', 'warning', 'info'].includes(String(n.notification_type))
                ? String(n.notification_type)
                : 'info') as Notification['type'],
              read: Boolean(n.is_read),
              createdAt: n.created_at ? new Date(String(n.created_at)).getTime() : Date.now(),
              actionUrl: n.action_url ? String(n.action_url) : undefined,
              fromServer: true,
            }));
            setNotificationsFromServer(mapped);
          }
        }
        hasHydratedTenantRef.current = true;
      } catch (error) {
        if (!cancelled) {
          if (error instanceof ApiError && error.status === 401) {
            clearAuthSession();
            navigate({ to: '/login' });
          } else {
            setSessionCheckFailed(true);
          }
        }
      }
    }

    bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, [
    isFullScreenPage,
    sessionCheckAttempt,
    setAuthStatus,
    setAuthSession,
    clearAuthSession,
    setBranches,
    setAcademicSessionRecords,
    setNotificationsFromServer,
    updateSchoolProfile,
    navigate,
  ]);

  // Enforce 5-minute default idle auto-logout (respects school SecurityPolicy.session_timeout_minutes)
  React.useEffect(() => {
    if (isFullScreenPage || authStatus !== 'authenticated') return;
    const effectiveMinutes = Math.max(5, sessionTimeoutMinutes);
    const timeoutMs = effectiveMinutes * 60 * 1000;
    const warnMs = Math.max(60_000, timeoutMs - 60_000);
    let warnTimer: number | null = null;
    let logoutTimer: number | null = null;
    let lastResetAt = 0;

    const scheduleTimers = () => {
      if (warnTimer) window.clearTimeout(warnTimer);
      if (logoutTimer) window.clearTimeout(logoutTimer);
      warnTimer = window.setTimeout(() => {
        showToast({
          type: 'warning',
          title: language === 'hi' ? 'सत्र जल्द समाप्त होगा' : 'Session expiring in 1 minute',
          description:
            language === 'hi'
              ? 'लॉग इन रहने के लिए माउस हिलाएं या कोई कुंजी दबाएं।'
              : 'You have been inactive. Move your mouse or press a key to stay signed in.',
          duration: 8000,
        });
      }, warnMs);
      logoutTimer = window.setTimeout(() => {
        void apiClient.post(API_ENDPOINTS.AUTH.LOGOUT).catch(() => {});
        clearAuthSession();
        showToast({
          type: 'info',
          title: language === 'hi' ? 'स्वतः लॉग आउट' : 'Signed out due to inactivity',
          description:
            language === 'hi'
              ? `${effectiveMinutes} मिनट निष्क्रिय रहने के कारण सुरक्षा हेतु लॉग आउट किया गया।`
              : `Logged out automatically after ${effectiveMinutes} minutes of inactivity.`,
          duration: 6000,
        });
        navigate({ to: '/login' });
      }, timeoutMs);
    };

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastResetAt < 1000) return;
      lastResetAt = now;
      scheduleTimers();
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'click',
      'scroll',
      'touchstart',
    ];
    events.forEach((ev) => window.addEventListener(ev, handleActivity, { passive: true }));
    lastResetAt = Date.now();
    scheduleTimers();
    return () => {
      if (warnTimer) window.clearTimeout(warnTimer);
      if (logoutTimer) window.clearTimeout(logoutTimer);
      events.forEach((ev) => window.removeEventListener(ev, handleActivity));
    };
  }, [isFullScreenPage, authStatus, sessionTimeoutMinutes, clearAuthSession, navigate, language]);

  // Dynamic Browser Tab Title
  React.useEffect(() => {
    const pageName = ROUTE_PAGE_NAMES[location.pathname] || 'Dashboard';
    const schoolName = schoolProfile?.name || 'AdarshFlow International Academy';
    document.title = `AdarshFlow@${schoolName} - ${pageName}`;
  }, [location.pathname, schoolProfile?.name]);

  // Scroll to top on route change
  React.useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [location.pathname]);

  React.useEffect(() => {
    const checkWidth = () => setViewportWidth(window.innerWidth);
    checkWidth();
    window.addEventListener('resize', checkWidth);
    return () => window.removeEventListener('resize', checkWidth);
  }, []);

  React.useEffect(() => {
    const html = document.documentElement;
    if (language === 'hi') {
      html.classList.add('lang-hi');
      html.setAttribute('lang', 'hi');
    } else {
      html.classList.remove('lang-hi');
      html.setAttribute('lang', 'en');
    }
  }, [language]);

  React.useEffect(() => {
    initTheme();
    const justLoggedIn = sessionStorage.getItem('vidyafloww_just_logged_in');
    if (justLoggedIn && !isFullScreenPage) {
      sessionStorage.removeItem('vidyafloww_just_logged_in');
      const timer = setTimeout(() => {
        addNotification({
          title: 'Welcome to AdarshFlow',
          description: 'Your authenticated enterprise school workspace is connected.',
          type: 'success',
        });
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [isFullScreenPage, addNotification]);

  const activeUserType = activeMembership?.user_type || currentUser?.user_type || null;
  const effectiveRoles = getEffectiveUserRoles(
    activeMembership,
    memberships,
    currentUser?.user_type,
  );
  const moduleScopeId = activeMembership?.school_id || currentUser?.active_school_id || 'platform';
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const isTeacherOnly =
    !isDemo &&
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.PLATFORM_ADMIN) &&
    !effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);
  const needsModuleSettings = !isDemo && moduleScopeId !== 'platform';
  const moduleSettingsQuery = useSchoolModuleSettings(moduleScopeId);
  const teacherTasksState = useTeacherTasks();
  const isModuleAccessLoading = needsModuleSettings && moduleSettingsQuery.isLoading;
  const moduleAccessKnown = !needsModuleSettings || moduleSettingsQuery.isSuccess;
  const disabledModules = isDemo ? [] : (moduleSettingsQuery.data?.disabled ?? []);
  const resolvedTeacherTasks = teacherTasksState.isError ? {} : teacherTasksState.tasks;
  React.useEffect(() => {
    const isEndUserRole =
      effectiveRoles.length > 0 &&
      effectiveRoles.every((r) => r === 'STUDENT' || r === 'PARENT');
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (isEndUserRole) return;
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [effectiveRoles]);

  const legacyRoute = isMergedModulePath(location.pathname) ? MERGED_MODULE_VIEWS[location.pathname] : null;
  const viewParam = new URLSearchParams(location.searchStr).get('view');
  const selectedModule = mergedModuleForView(location.pathname, viewParam);
  const MergedView = selectedModule ? mergedViews[selectedModule] : undefined;
  const redirectOrigin = !legacyRoute && (isFullScreenPage || authStatus === 'authenticated')
    ? portalRedirect(import.meta.env.VITE_API_URL, window.location.origin, isFullScreenPage, activeUserType, location.pathname)
    : null;
  const destination = redirectOrigin
    ? preservePortalView(redirectOrigin, location.pathname, location.searchStr)
    : null;
  React.useEffect(() => {
    if (destination) window.location.replace(destination);
  }, [destination]);
  if (destination) return null;

  if (isFullScreenPage) {
    return (
      <div className="w-full min-h-screen bg-background text-foreground overflow-hidden">
        <Outlet />
      </div>
    );
  }

  if (viewportWidth < 1000) {
    return <SmallScreenBlocker />;
  }

  if (authStatus !== 'authenticated') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
        {sessionCheckFailed ? (
          <>
            <p role="alert" className="text-sm text-muted-foreground">
              {language === 'hi' ? 'सत्र की पुष्टि नहीं हो सकी।' : 'Could not verify your session.'}
            </p>
            <VFButton size="sm" onClick={retrySessionCheck}>
              {language === 'hi' ? 'फिर से कोशिश करें' : 'Try again'}
            </VFButton>
          </>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            {language === 'hi' ? 'सत्र की पुष्टि हो रही है…' : 'Checking your session…'}
          </p>
        )}
      </div>
    );
  }

  const currentTarget = resolvePermissionTarget(location.pathname, viewParam);
  const isAlwaysEnabledRoute =
    isDemo ||
    ALWAYS_ENABLED_MODULE_IDS.has(currentTarget.moduleId) ||
    currentTarget.moduleId === 'profile' ||
    currentTarget.moduleId === 'shortcuts';
  const isTaskEligibleRoute =
    currentTarget.cleanRoute === '/finance' ||
    currentTarget.cleanRoute === '/admissions' ||
    currentTarget.cleanRoute === '/enquiries' ||
    currentTarget.cleanRoute === '/calendar' ||
    currentTarget.cleanRoute === '/timetable';
  const isAwaitingModuleAccess = !isAlwaysEnabledRoute && isModuleAccessLoading;
  const isAwaitingTeacherTasks = isTeacherOnly && isTaskEligibleRoute && teacherTasksState.isLoading;
  const isModuleAccessFailed = !isAlwaysEnabledRoute && needsModuleSettings && !isModuleAccessLoading && !moduleAccessKnown;

  const hasRouteAccess = isWorkspaceTargetAllowed(
    location.pathname,
    {
      effectiveRoles,
      responsibilities,
      disabledModules,
      teacherModules,
      executiveAccess,
      teacherTasks: resolvedTeacherTasks,
      moduleAccessKnown,
    },
    { view: viewParam }
  );

  return (
    <div className="w-full bg-background min-h-screen">
      <div className="max-w-[2000px] mx-auto min-w-[1000px] h-screen overflow-hidden flex flex-row bg-background">
        <VFPage className="flex-row h-screen overflow-hidden w-full bg-background">
          <Sidebar />
          <div className="flex-1 flex flex-col h-full overflow-hidden relative transition-all duration-300 ease-in-out min-w-0 bg-background">
            {supportSession && (
              <div
                role="alert"
                className="shrink-0 flex items-center justify-between gap-3 bg-amber-950 text-amber-50 px-4 py-2 border-b border-amber-700 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0 truncate">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                  <span className="font-bold">
                    {language === 'hi' ? 'सपोर्ट सत्र सक्रिय:' : 'Support session active:'}
                  </span>
                  <span className="truncate">
                    {supportSession.targetName} ({supportSession.targetErpId})
                  </span>
                  <span className="text-amber-300 shrink-0 font-mono">
                    · {language === 'hi' ? 'समाप्त:' : 'Ends'}{' '}
                    {new Date(supportSession.endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span className="text-amber-300 hidden md:inline shrink-0">
                    · {language === 'hi' ? 'सभी कार्य लॉग किए जा रहे हैं' : 'All actions are logged'}
                  </span>
                </div>
                <VFButton
                  size="sm"
                  variant="outline"
                  isLoading={isEndingSupport}
                  onClick={() => void handleEndSupportSession()}
                  className="h-7 px-3 text-xs border-amber-400/60 bg-amber-900/60 text-amber-50 hover:bg-amber-800 hover:text-white shrink-0"
                >
                  {language === 'hi' ? 'सत्र समाप्त करें' : 'End session'}
                </VFButton>
              </div>
            )}
            <Header
              onSearchClick={() => setIsCommandPaletteOpen(true)}
            />
            <main ref={mainRef} className="flex-1 min-h-0 overflow-hidden min-w-0 bg-background relative flex flex-col">
              {isAwaitingModuleAccess || isAwaitingTeacherTasks ? (
                <div className="flex-1 flex items-center justify-center p-6">
                  <p role="status" className="text-sm text-muted-foreground">
                    {isAwaitingTeacherTasks
                      ? language === 'hi'
                        ? 'कार्य अनुमति की पुष्टि हो रही है…'
                        : 'Checking task access…'
                      : language === 'hi'
                        ? 'मॉड्यूल अनुमति की पुष्टि हो रही है…'
                        : 'Checking module access…'}
                  </p>
                </div>
              ) : isModuleAccessFailed ? (
                <div className="flex-1 flex items-center justify-center p-6">
                  <div className="max-w-md w-full rounded-[4px] border border-slate-200 bg-white p-6 text-center space-y-3 shadow-xs">
                    <p role="alert" className="text-sm font-semibold text-foreground">
                      {language === 'hi' ? 'मॉड्यूल अनुमति की पुष्टि नहीं हो सकी।' : 'Could not verify module access.'}
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {language === 'hi'
                        ? 'सुरक्षा कारणों से यह पृष्ठ सत्यापन होने तक बंद है।'
                        : 'For security, this workspace remains locked until module access is verified.'}
                    </p>
                    <VFButton size="sm" onClick={() => void moduleSettingsQuery.refetch()}>
                      {language === 'hi' ? 'फिर से कोशिश करें' : 'Try again'}
                    </VFButton>
                  </div>
                </div>
              ) : !hasRouteAccess ? (
                <div className="flex-1 flex items-center justify-center p-6">
                  <div className="max-w-md w-full rounded-[4px] border border-slate-200 bg-white p-6 text-center space-y-3 shadow-xs">
                    <div className="h-11 w-11 mx-auto rounded-[4px] bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                      <ShieldAlert className="h-5 w-5" />
                    </div>
                    <h2 className="text-lg font-black text-foreground">Access Restricted</h2>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Your role (<strong>{formatEffectiveRoleLabels(effectiveRoles)}</strong> · {getUserTierLabel(effectiveRoles[0] ?? activeUserType)}) does not have access to <code className="font-mono text-foreground">{location.pathname}</code>.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate({ to: '/' })}
                      className="h-9 px-4 rounded-[4px] bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Back to Dashboard
                    </button>
                  </div>
                </div>
              ) : (
                <div className="w-full flex-1 flex flex-col h-full min-h-0 overflow-hidden">
                  {legacyRoute ? (
                    <Navigate to={legacyRoute.route} search={{ view: legacyRoute.view } as never} replace />
                  ) : MergedView ? (
                    <MergedView />
                  ) : <Outlet />}
                </div>
              )}
            </main>
          </div>
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
          />
          <GlobalActionModalHost />
          <ToastContainer />
        </VFPage>
      </div>
    </div>
  );
}
