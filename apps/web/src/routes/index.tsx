import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  VFPageContainer,
  VFStatCard,
  VFCard,
  VFButton,
  VFBadge,
  VFDrawer,
  VFEmptyState,
  VFLoadingList,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  Users,
  GraduationCap,
  CalendarCheck,
  Calendar,
  BookMarked,
  MessageSquareWarning,
  Shield,
  School,
  ScrollText,
  Settings,
  Bell,
  CheckCircle2,
  AlertCircle,
  Info,
  ListChecks,
  CalendarOff,
  Wallet,
  Clock,
  ArrowRight,
  Key,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
import {
  useGlobalStore,
  getEffectiveUserRoles,
} from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import {
  API_ENDPOINTS,
  ROLES,
} from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { FamilyDashboard } from '../pages/FamilyDashboard';
import { useSchoolModuleSettings } from '../lib/schoolModules';
import {
  ARCHIVED_SHORTCUTS,
  QuickActionsCard,
  isDashboardRouteAccessible,
  type DashboardAccessOptions,
} from '../components/dashboard/QuickActionsCard';

export const Route = createFileRoute('/')({
  component: DashboardPage,
});

function useDashboardAccess(): DashboardAccessOptions {
  const { activeMembership, currentUser, memberships, responsibilities, teacherModules } = useGlobalStore();
  const schoolId = activeMembership?.school_id || currentUser?.active_school_id;
  const settings = useSchoolModuleSettings(schoolId || 'platform');
  const effectiveRoles = getEffectiveUserRoles(
    activeMembership,
    memberships,
    currentUser?.user_type,
  );
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  return {
    effectiveRoles,
    responsibilities,
    teacherModules,
    disabledModules: isDemo ? [] : settings.data?.disabled,
    moduleAccessKnown: isDemo || !schoolId || Boolean(settings.data),
  };
}

function renderNotifIcon(type: 'success' | 'error' | 'warning' | 'info') {
  switch (type) {
    case 'success':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />;
    case 'error':
      return <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />;
    case 'warning':
      return <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />;
    default:
      return <Info className="h-3.5 w-3.5 text-primary shrink-0" />;
  }
}

function formatRelativeTime(timestampMs: number, isHindi: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return isHindi ? 'अभी' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isHindi ? `${diffMin} मि. पहले` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isHindi ? `${diffHr} घं. पहले` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return isHindi ? `${diffDays} दि. पहले` : `${diffDays}d ago`;
}

interface NotificationsPanelProps {
  isHindi: boolean;
  onViewAll: () => void;
}

function NotificationsPanel({
  isHindi,
  onViewAll,
  className,
}: NotificationsPanelProps & { className?: string }) {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useGlobalStore();
  const navigate = useNavigate();

  const sortedNotifications = React.useMemo(
    () => [...notifications].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [notifications]
  );

  const unreadNotifCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  return (
    <div className={cn('w-full min-w-0 min-h-0 flex flex-col', className)}>
      <VFCard
        title={
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate">{isHindi ? 'नोटिफिकेशन्स' : 'Notifications'}</span>
            {unreadNotifCount > 0 && (
              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-[3px] bg-orange-100 border border-orange-500 text-orange-950 text-[10px] font-bold font-mono leading-[1.2] shrink-0">
                {unreadNotifCount}
              </span>
            )}
          </div>
        }
        headerClassName="px-3.5 py-2.5 shrink-0"
        className="rounded-[4px] border-border/80 bg-card shadow-xs flex flex-col flex-1 h-full min-h-0"
        bodyClassName="p-3 flex flex-col flex-1 min-h-0 overflow-hidden"
        actions={
          <div className="flex items-center gap-1.5">
            {unreadNotifCount > 0 && (
              <button
                type="button"
                onClick={() => markAllNotificationsRead()}
                className="h-7 px-2 rounded-[4px] bg-white hover:bg-slate-50 border border-border text-[11px] font-semibold text-foreground flex items-center justify-center transition-colors cursor-pointer shadow-xs"
              >
                {isHindi ? 'सभी पढ़ें' : 'Mark read'}
              </button>
            )}
            <button
              type="button"
              onClick={onViewAll}
              className="h-7 px-2.5 rounded-[4px] bg-primary hover:bg-orange-800 border border-orange-800/70 text-[11px] font-bold text-white flex items-center justify-center transition-colors cursor-pointer shadow-xs"
            >
              {isHindi ? 'सभी देखें' : 'View All'}
            </button>
          </div>
        }
      >
        <div className="space-y-2 overflow-y-auto flex-1 min-h-0 no-scrollbar">
          {sortedNotifications.length === 0 ? (
            <VFEmptyState
              compact
              className="h-full border-0 bg-transparent"
              icon={<Bell className="h-4 w-4 text-primary" />}
              title={isHindi ? 'कोई नया नोटिफिकेशन नहीं' : 'All Caught Up'}
              description={isHindi ? 'नई सूचनाएं यहाँ दिखाई देंगी।' : 'New alerts and updates will appear here.'}
            />
          ) : (
            sortedNotifications.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  if (!item.read) markNotificationRead(item.id);
                  if (item.actionUrl) navigate({ to: item.actionUrl as '/' });
                }}
                className={cn(
                  'px-2.5 py-2 rounded-[4px] border transition-colors cursor-pointer flex items-center gap-2',
                  !item.read
                    ? 'bg-orange-100/90 border-orange-400 hover:bg-orange-200/70'
                    : 'bg-slate-100 border-border hover:bg-slate-200/80'
                )}
              >
                {renderNotifIcon(item.type)}
                <p
                  className={cn(
                    'text-xs truncate flex-1 min-w-0',
                    !item.read ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'
                  )}
                >
                  {item.title}
                </p>
                <span
                  className={cn(
                    'text-[10px] whitespace-nowrap shrink-0',
                    !item.read ? 'text-orange-800 font-semibold' : 'text-slate-600'
                  )}
                >
                  {formatRelativeTime(item.createdAt || Date.now(), isHindi)}
                </span>
              </div>
            ))
          )}
        </div>
      </VFCard>
    </div>
  );
}

function AllNotificationsDialog({
  isOpen,
  onClose,
  isHindi,
}: {
  isOpen: boolean;
  onClose: () => void;
  isHindi: boolean;
}) {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useGlobalStore();
  const navigate = useNavigate();

  const sortedNotifications = React.useMemo(
    () => [...notifications].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [notifications]
  );

  const unreadNotifCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  return (
    <VFDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={isHindi ? 'सभी नोटिफिकेशन्स' : 'All Notifications'}
      className="max-w-md"
      bodyClassName="p-4"
      footerActions={
        <div className="flex items-center justify-between w-full">
          <span className="text-xs text-muted-foreground font-medium">
            {unreadNotifCount > 0
              ? isHindi
                ? `${unreadNotifCount} अपठित`
                : `${unreadNotifCount} unread`
              : isHindi
              ? 'सभी पढ़े गए'
              : 'All read'}
          </span>
          <div className="flex items-center gap-2">
            {unreadNotifCount > 0 && (
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={markAllNotificationsRead}
              >
                {isHindi ? 'सभी पढ़ा हुआ चिह्नित करें' : 'Mark all read'}
              </VFButton>
            )}
            <VFButton size="sm" className="rounded-[4px]" onClick={onClose}>
              {isHindi ? 'बंद करें' : 'Close'}
            </VFButton>
          </div>
        </div>
      }
    >
      <div className="space-y-2 max-h-[380px] overflow-y-auto no-scrollbar">
        {sortedNotifications.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            <Bell className="h-6 w-6 text-primary/60 mx-auto mb-2" />
            <p className="font-bold text-foreground">
              {isHindi ? 'कोई नोटिफिकेशन नहीं' : 'No notifications yet'}
            </p>
          </div>
        ) : (
          sortedNotifications.map((item) => (
            <div
              key={item.id}
              onClick={() => {
                if (!item.read) markNotificationRead(item.id);
                if (item.actionUrl) {
                  onClose();
                  navigate({ to: item.actionUrl as '/' });
                }
              }}
              className={cn(
                'px-3 py-2 rounded-[4px] border transition-colors cursor-pointer flex items-center gap-2.5',
                !item.read
                  ? 'bg-orange-50 border-orange-300 hover:bg-orange-100/70'
                  : 'bg-slate-50/60 border-border hover:bg-slate-100/70'
              )}
            >
              {renderNotifIcon(item.type)}
              <p
                className={cn(
                  'text-xs truncate flex-1 min-w-0',
                  !item.read ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'
                )}
              >
                {item.title}
              </p>
              <span
                className={cn(
                  'text-[10px] whitespace-nowrap shrink-0',
                  !item.read ? 'text-orange-700 font-semibold' : 'text-slate-400'
                )}
              >
                {formatRelativeTime(item.createdAt || Date.now(), isHindi)}
              </span>
            </div>
          ))
        )}
      </div>
    </VFDrawer>
  );
}

export function DashboardPage() {
  const currentUser = useGlobalStore((s) => s.currentUser);
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveUserRoles(
    membership,
    memberships,
    currentUser?.user_type,
  );
  if (
    effectiveRoles.includes(ROLES.PARENT) ||
    effectiveRoles.includes(ROLES.STUDENT)
  ) {
    return <FamilyDashboard key={membership?.id} />;
  }
  const isTeacherOnly =
    effectiveRoles.length === 1 && effectiveRoles[0] === ROLES.TEACHER;
  if (isTeacherOnly || !membership?.school_id) {
    return (
      <WorkspaceDashboard
        key={`${membership?.id ?? 'anon'}:${branch ?? ''}`}
        isTeacher={effectiveRoles.includes(ROLES.TEACHER)}
      />
    );
  }
  return <SchoolDashboard key={`${membership.id}:${branch ?? ''}`} />;
}

interface TeacherTimetableRow {
  id: string;
  class_section_label?: string;
  day_of_week?: string;
  period_number?: number;
  time_label?: string;
  subject_name?: string;
  subject_code?: string;
  teacher_name?: string;
  room_label?: string;
}

interface TeacherHomeworkRow {
  id: string;
  assignment_code?: string;
  title?: string;
  class_section_label?: string;
  subject_name?: string;
  due_date?: string;
  submitted_count?: number;
  evaluated_count?: number;
  total_students?: number;
  status?: string;
}

interface TeacherTaskRow {
  id: string;
  title: string;
  due_date: string;
  status?: 'todo' | 'in_progress' | 'done';
  done: boolean;
}

interface TeacherLeaveRow {
  id: string;
  name?: string;
  start: string;
  end: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
}

const TEACHER_ROUTES = {
  timetable: '/timetable',
  homework: '/homework',
  tasks: '/tasks',
  leave: '/leave',
} as const;

function getPlatformGovernanceSections(
  t: (key: any) => string,
  isHindi: boolean,
  canOpen: (route: string) => boolean,
) {
  return [
    {
      id: 'modules',
      title: t('nav.modules'),
      route: '/modules',
      icon: SlidersHorizontal,
      desc: isHindi ? 'विद्यालय मॉड्यूल और फीचर नियंत्रण' : 'School module enablement & feature control',
      accent: 'text-white bg-indigo-700 border-indigo-900',
    },
    {
      id: 'license',
      title: t('nav.license'),
      route: '/license',
      icon: Key,
      desc: isHindi ? 'सब्सक्रिप्शन व प्लान स्थिति' : 'Subscription plan & billing details',
      accent: 'text-white bg-violet-700 border-violet-900',
    },
    {
      id: 'settings',
      title: t('nav.settings'),
      route: '/settings',
      icon: Settings,
      desc: isHindi ? 'स्कूल प्रोफ़ाइल व ब्रांच नियंत्रण' : 'School identity, branding & campuses',
      accent: 'text-white bg-orange-700 border-orange-900',
    },
    {
      id: 'security',
      title: t('nav.security'),
      route: '/security',
      icon: Shield,
      desc: isHindi ? 'सुरक्षा नीतियाँ व अधिकार मैट्रिक्स' : 'Policies & scoped teacher responsibilities',
      accent: 'text-white bg-rose-700 border-rose-900',
    },
    {
      id: 'audit',
      title: t('nav.audit'),
      route: '/audit',
      icon: ScrollText,
      desc: isHindi ? 'कंप्लायंस व सुरक्षा इवेंट्स' : 'Immutable activity & compliance events',
      accent: 'text-white bg-sky-700 border-sky-900',
    },
  ].filter((section) => canOpen(section.route));
}

function useTeacherClassroomWorkspace(
  enabled: boolean,
  activeSession: string,
  access: DashboardAccessOptions,
) {
  const { addNotification } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const canOpen = (route: string) => isDashboardRouteAccessible(route, access);
  const showTimetable = enabled && canOpen(TEACHER_ROUTES.timetable);
  const showHomework = enabled && canOpen(TEACHER_ROUTES.homework);
  const showTasks = enabled && canOpen(TEACHER_ROUTES.tasks);
  const showLeave = enabled && canOpen(TEACHER_ROUTES.leave);

  const [loading, setLoading] = React.useState(enabled);
  const [timetable, setTimetable] = React.useState<TeacherTimetableRow[]>([]);
  const [homework, setHomework] = React.useState<TeacherHomeworkRow[]>([]);
  const [tasks, setTasks] = React.useState<TeacherTaskRow[]>([]);
  const [leaves, setLeaves] = React.useState<TeacherLeaveRow[]>([]);
  const [summaryStats, setSummaryStats] = React.useState<{
    class_teacher_of: string[];
    class_total_students: number;
    class_attendance: {
      date: string | null;
      total: number;
      present: number;
      absent: number;
      late: number;
      leave: number;
      half_day: number;
    };
    assigned_classes: string[];
    assigned_subjects: Array<{
      id: string;
      class_name: string;
      subject_name: string;
      subject_code: string;
      completed_chapters: number;
      total_chapters: number;
      weekly_periods: number;
    }>;
    students_on_leave_count: number;
    students_on_leave: Array<{
      id: string;
      name: string;
      class_section: string;
      status: string;
      leave_type: string;
    }>;
    chapters_completed: number;
    chapters_total: number;
    pending_tasks_count: number;
  } | null>(null);
  const [unavailable, setUnavailable] = React.useState<string[]>([]);
  const [togglingTaskId, setTogglingTaskId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    const params = { session: activeSession };
    setLoading(true);
    setUnavailable([]);
    const load = async <T,>(id: string, url: string, setRows: (rows: T[]) => void) => {
      try {
        const response = await apiClient.get(url, { params, signal });
        if (!signal.aborted) setRows(extractApiList<T>(response));
      } catch {
        if (!signal.aborted) {
          setRows([]);
          setUnavailable((previous) => [...previous, id]);
        }
      }
    };
    const loadSummary = async () => {
      try {
        const res = await apiClient.get('/api/v1/analytics/teacher-dashboard/', { params, signal });
        if (!signal.aborted) setSummaryStats(res.data?.data ?? res.data);
      } catch {
        if (!signal.aborted) setSummaryStats(null);
      }
    };
    void Promise.all([
      loadSummary(),
      showTimetable && load('timetable', API_ENDPOINTS.TIMETABLE.ENTRIES, setTimetable),
      showHomework && load('homework', API_ENDPOINTS.HOMEWORK.ASSIGNMENTS, setHomework),
      showTasks && load('tasks', '/api/v1/operations/tasks/', setTasks),
      showLeave && load('leave', '/api/v1/operations/leave/', setLeaves),
    ]).then(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [enabled, activeSession, showTimetable, showHomework, showTasks, showLeave]);

  const handleToggleTask = async (task: TeacherTaskRow) => {
    setTogglingTaskId(task.id);
    try {
      const nextDone = !task.done;
      await apiClient.patch(`/api/v1/operations/tasks/${task.id}/`, {
        status: nextDone ? 'done' : 'todo',
        done: nextDone,
      });
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id
            ? { ...item, done: nextDone, status: nextDone ? 'done' : 'todo' }
            : item
        )
      );
      addNotification({
        title: !task.done
          ? (isHindi ? 'कार्य पूर्ण' : 'Task Completed')
          : (isHindi ? 'कार्य पुनः खोला गया' : 'Task Reopened'),
        description: task.title,
        type: 'success',
      });
    } catch {
      addNotification({
        title: isHindi ? 'अपडेट विफल' : 'Update Failed',
        description: isHindi ? 'कार्य की स्थिति अपडेट नहीं हो सकी।' : 'Unable to update task status.',
        type: 'error',
      });
    } finally {
      setTogglingTaskId(null);
    }
  };

  const todayName = React.useMemo(
    () => new Date().toLocaleDateString('en-US', { weekday: 'long' }),
    []
  );

  const todayPeriods = React.useMemo(
    () =>
      timetable
        .filter((r) => (r.day_of_week || '').toLowerCase() === todayName.toLowerCase())
        .sort((a, b) => (a.period_number ?? 99) - (b.period_number ?? 99)),
    [timetable, todayName]
  );

  const schedulePreview = React.useMemo(() => {
    if (todayPeriods.length > 0) return { rows: todayPeriods, isToday: true };
    const sorted = [...timetable].sort((a, b) => (a.period_number ?? 99) - (b.period_number ?? 99));
    return { rows: sorted, isToday: false };
  }, [todayPeriods, timetable]);

  const pendingTasks = React.useMemo(() => tasks.filter((item) => !item.done), [tasks]);

  const activeHomework = React.useMemo(
    () =>
      homework.filter((hw) => {
        const s = (hw.status || '').toLowerCase();
        return s !== 'closed' && s !== 'archived';
      }),
    [homework]
  );

  const attentionHomework = React.useMemo(() => {
    const todayMs = new Date(new Date().toDateString()).getTime();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    return activeHomework.filter((hw) => {
      const awaitingGrade = (hw.submitted_count ?? 0) > (hw.evaluated_count ?? 0);
      if (awaitingGrade) return true;
      if (hw.due_date) {
        const dueMs = new Date(`${hw.due_date}T00:00:00`).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= todayMs + threeDaysMs) return true;
      }
      return false;
    });
  }, [activeHomework]);

  const pendingLeaves = React.useMemo(
    () => leaves.filter((l) => l.status === 'pending'),
    [leaves]
  );

  const loadFailed = <p role="status" className="p-3 text-xs text-muted-foreground">{isHindi ? 'डेटा लोड नहीं हुआ।' : 'Could not load this section.'}</p>;

  const leaveBadgeVariant = (status: TeacherLeaveRow['status']) =>
    status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warning';

  const leaveStatusLabel = (status: TeacherLeaveRow['status']) =>
    status === 'approved'
      ? (isHindi ? 'स्वीकृत' : 'Approved')
      : status === 'rejected'
      ? (isHindi ? 'अस्वीकृत' : 'Rejected')
      : (isHindi ? 'लंबित' : 'Pending');

  const cards: React.ReactNode[] = [];
  if (enabled) {
    // 1. My Class Attendance (Teacher's own class-teacher section ONLY)
    const clsAtt = summaryStats?.class_attendance;
    const clsLabel = summaryStats?.class_teacher_of?.[0] || '';
    const leaveRows = summaryStats?.students_on_leave ?? [];
    cards.push(
      <VFCard
        key="teacher-class-attendance"
        title={
          <div className="flex items-center gap-2 min-w-0">
            <CalendarCheck className="h-4 w-4 text-emerald-700 shrink-0" />
            <span className="truncate">{isHindi ? 'मेरी कक्षा की उपस्थिति' : 'My Class Attendance'}</span>
            {clsLabel && (
              <VFBadge variant="secondary" className="rounded-[3px] text-[10px] shrink-0">
                {clsLabel}
              </VFBadge>
            )}
          </div>
        }
        headerClassName="py-2 px-3 shrink-0"
        className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[170px] lg:min-h-0 h-full"
        bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2"
        actions={
          <Link to="/attendance" search={{ view: 'students' } as never} className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
            {isHindi ? 'रजिस्टर खोलें' : 'Mark Register'}
            <ArrowRight className="h-3 w-3" />
          </Link>
        }
      >
        {loading ? (
          <VFLoadingList rows={3} showIcon={false} showBadge />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              <div className="rounded-[4px] border border-emerald-200 bg-emerald-50/60 px-2.5 py-2">
                <p className="text-[10px] font-bold uppercase text-emerald-800">{isHindi ? 'उपस्थित' : 'Present'}</p>
                <p className="text-lg font-black font-mono text-emerald-900 leading-tight">
                  {clsAtt && clsAtt.total > 0 ? `${clsAtt.present}/${clsAtt.total}` : '0'}
                </p>
              </div>
              <div className="rounded-[4px] border border-rose-200 bg-rose-50/60 px-2.5 py-2">
                <p className="text-[10px] font-bold uppercase text-rose-800">{isHindi ? 'अनुपस्थित' : 'Absent'}</p>
                <p className="text-lg font-black font-mono text-rose-900 leading-tight">{clsAtt?.absent ?? 0}</p>
              </div>
              <div className="rounded-[4px] border border-amber-200 bg-amber-50/60 px-2.5 py-2">
                <p className="text-[10px] font-bold uppercase text-amber-800">{isHindi ? 'अवकाश' : 'On Leave'}</p>
                <p className="text-lg font-black font-mono text-amber-900 leading-tight">{summaryStats?.students_on_leave_count ?? 0}</p>
              </div>
            </div>
            {leaveRows.length > 0 ? (
              <div className="space-y-1">
                {leaveRows.slice(0, 4).map((lv) => (
                  <div key={lv.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] border border-border bg-white text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{lv.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{lv.leave_type}</p>
                    </div>
                    <VFBadge variant={lv.status === 'Approved' ? 'success' : 'warning'} className="rounded-[3px] text-[10px] shrink-0">
                      {lv.status}
                    </VFBadge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground px-1">
                {clsLabel
                  ? (isHindi ? 'आज कोई छात्र अवकाश पर नहीं है।' : 'No students on leave today.')
                  : (isHindi ? 'कोई कक्षा-शिक्षक अनुभाग आवंटित नहीं है।' : 'No class-teacher section assigned yet.')}
              </p>
            )}
          </>
        )}
      </VFCard>,
    );

    // 2. My Subjects & Syllabus Progress (moved out of stat cards!)
    const assignedSubjects = summaryStats?.assigned_subjects ?? [];
    cards.push(
      <VFCard
        key="teacher-syllabus-progress"
        title={
          <div className="flex items-center gap-2 min-w-0">
            <BookMarked className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">{isHindi ? 'मेरे विषय व पाठ्यक्रम' : 'My Subjects & Syllabus'}</span>
            {summaryStats && summaryStats.chapters_total > 0 && (
              <VFBadge variant="secondary" className="rounded-[3px] font-mono text-[10px] shrink-0">
                {summaryStats.chapters_completed}/{summaryStats.chapters_total} ch
              </VFBadge>
            )}
          </div>
        }
        headerClassName="py-2 px-3 shrink-0"
        className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[170px] lg:min-h-0 h-full"
        bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar"
        actions={
          <Link to="/academics" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
            {isHindi ? 'खोलें' : 'Open'}
            <ArrowRight className="h-3 w-3" />
          </Link>
        }
      >
        {loading ? (
          <VFLoadingList rows={3} showIcon={false} showBadge />
        ) : assignedSubjects.length === 0 ? (
          <VFEmptyState
            compact
            className="h-full border-0 bg-transparent"
            icon={<BookMarked className="h-4 w-4 text-primary" />}
            title={isHindi ? 'कोई विषय आवंटित नहीं' : 'No Subjects Assigned'}
            description={isHindi ? 'आपके विषय यहाँ दिखाई देंगे।' : 'Your assigned classes & syllabus will appear here.'}
          />
        ) : (
          <div className="space-y-2">
            {assignedSubjects.map((sub) => {
              const pct = sub.total_chapters > 0 ? Math.round((sub.completed_chapters / sub.total_chapters) * 100) : 0;
              return (
                <div key={sub.id} className="rounded-[4px] border border-border bg-white px-2.5 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-foreground truncate">
                      {sub.subject_name} <span className="font-normal text-muted-foreground">· {sub.class_name}</span>
                    </span>
                    <span className="font-mono text-[11px] font-bold text-emerald-800 shrink-0">
                      {sub.completed_chapters}/{sub.total_chapters} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-[3px] bg-slate-200 overflow-hidden">
                    <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </VFCard>,
    );

    if (showTimetable) {
      cards.push(
        <VFCard
          key="daily-timetable"
          title={
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{t('nav.timetable')}</span>
              <VFBadge variant="secondary" className="rounded-[3px] text-[10px] shrink-0">
                {schedulePreview.isToday ? todayName : (isHindi ? 'आगामी' : 'Schedule')}
              </VFBadge>
            </div>
          }
          headerClassName="py-2 px-3 shrink-0"
          className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[170px] lg:min-h-0 h-full"
          bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar"
          actions={
            <Link to="/timetable" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
              {isHindi ? 'खोलें' : 'Open'}
              <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <VFLoadingList rows={4} showIcon showBadge />
          ) : unavailable.includes('timetable') ? loadFailed : schedulePreview.rows.length === 0 ? (
            <VFEmptyState
              compact
              className="h-full border-0 bg-transparent"
              icon={<Clock className="h-4 w-4 text-primary" />}
              title={isHindi ? 'आज कोई पीरियड नहीं' : 'No Classes Today'}
              description={isHindi ? 'आपका पूरा शेड्यूल टाइमटेबल में देखें।' : 'View your full weekly schedule in Timetable.'}
            />
          ) : (
            <div className="space-y-1.5">
              {schedulePreview.rows.slice(0, 6).map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[4px] border border-border bg-slate-50/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-8 w-8 rounded-[4px] bg-orange-50 border border-orange-200 text-orange-700 font-bold text-xs flex items-center justify-center shrink-0">
                      P{row.period_number ?? '—'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">
                        {row.subject_name || row.subject_code || 'Class Period'}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {row.class_section_label ? `Class ${row.class_section_label}` : 'Class'}
                        {row.room_label ? ` · ${row.room_label}` : ''}
                      </p>
                    </div>
                  </div>
                  <VFBadge variant="secondary" className="rounded-[3px] font-mono text-[10px] shrink-0">
                    {row.time_label || '—'}
                  </VFBadge>
                </div>
              ))}
            </div>
          )}
        </VFCard>,
      );
    }

    if (showHomework) {
      const hwDisplay = attentionHomework.length > 0 ? attentionHomework : activeHomework;
      cards.push(
        <VFCard
          key="daily-homework"
          title={
            <div className="flex items-center gap-2 min-w-0">
              <BookMarked className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{t('nav.homework')}</span>
              {hwDisplay.length > 0 && (
                <VFBadge variant={attentionHomework.length > 0 ? 'warning' : 'secondary'} className="rounded-[3px] text-[10px] shrink-0">
                  {hwDisplay.length}
                </VFBadge>
              )}
            </div>
          }
          headerClassName="py-2 px-3 shrink-0"
          className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[170px] lg:min-h-0 h-full"
          bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar"
          actions={
            <Link to="/homework" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
              {isHindi ? 'खोलें' : 'Open'}
              <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <VFLoadingList rows={4} showIcon={false} showBadge />
          ) : unavailable.includes('homework') ? loadFailed : hwDisplay.length === 0 ? (
            <VFEmptyState
              compact
              className="h-full border-0 bg-transparent"
              icon={<BookMarked className="h-4 w-4 text-primary" />}
              title={isHindi ? 'कोई सक्रिय होमवर्क नहीं' : 'All Caught Up'}
              description={isHindi ? 'नया होमवर्क देने के लिए होमवर्क खोलें।' : 'No pending homework right now.'}
            />
          ) : (
            <div className="space-y-1.5">
              {hwDisplay.slice(0, 6).map((hw) => {
                const awaiting = Math.max(0, (hw.submitted_count ?? 0) - (hw.evaluated_count ?? 0));
                return (
                  <Link
                    key={hw.id}
                    to="/homework"
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border border-border bg-white hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">
                        {hw.title || hw.assignment_code || t('nav.homework')}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {hw.class_section_label ? `Class ${hw.class_section_label}` : ''}
                        {hw.due_date ? ` · Due ${hw.due_date}` : ''}
                      </p>
                    </div>
                    <VFBadge variant={awaiting > 0 ? 'warning' : 'secondary'} className="rounded-[3px] text-[10px] shrink-0">
                      {awaiting > 0
                        ? `${awaiting} ${isHindi ? 'समीक्षा' : 'to grade'}`
                        : (isHindi ? 'सक्रिय' : 'Active')}
                    </VFBadge>
                  </Link>
                );
              })}
            </div>
          )}
        </VFCard>,
      );
    }

    if (showTasks) {
      cards.push(
        <VFCard
          key="daily-tasks"
          title={
            <div className="flex items-center gap-2 min-w-0">
              <ListChecks className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{t('nav.tasks')}</span>
              {pendingTasks.length > 0 && (
                <VFBadge variant="warning" className="rounded-[3px] text-[10px] shrink-0">
                  {pendingTasks.length}
                </VFBadge>
              )}
            </div>
          }
          headerClassName="py-2 px-3 shrink-0"
          className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[170px] lg:min-h-0 h-full"
          bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar"
          actions={
            <Link to="/tasks" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
              {isHindi ? 'खोलें' : 'Open'}
              <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <VFLoadingList rows={4} showIcon={false} showBadge />
          ) : unavailable.includes('tasks') ? loadFailed : pendingTasks.length === 0 ? (
            <VFEmptyState
              compact
              className="h-full border-0 bg-transparent"
              icon={<ListChecks className="h-4 w-4 text-emerald-600" />}
              title={isHindi ? 'कोई लंबित कार्य नहीं' : 'All Tasks Done'}
              description={isHindi ? 'बोर्ड पर नया कार्य जोड़ने के लिए खोलें।' : 'Add a card anytime on your Kanban board.'}
            />
          ) : (
            <div className="space-y-1.5">
              {pendingTasks.slice(0, 6).map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border border-border bg-white"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">{task.title}</p>
                      {task.status === 'in_progress' && (
                        <VFBadge variant="primary" className="min-h-[22px] px-1.5 text-[10px] rounded-[3px] shrink-0">
                          {isHindi ? 'प्रगति पर' : 'In Progress'}
                        </VFBadge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground font-mono">{task.due_date}</p>
                  </div>
                  <VFButton
                    size="sm"
                    variant="outline"
                    disabled={togglingTaskId === task.id}
                    onClick={() => void handleToggleTask(task)}
                    className="h-6 px-2 text-[10px] rounded-[3px] shrink-0"
                  >
                    {togglingTaskId === task.id ? '...' : (isHindi ? 'पूर्ण' : 'Done')}
                  </VFButton>
                </div>
              ))}
            </div>
          )}
        </VFCard>,
      );
    }

    if (showLeave) {
      const leaveDisplay = pendingLeaves.length > 0 ? pendingLeaves : leaves.slice(0, 5);
      cards.push(
        <VFCard
          key="daily-leave"
          title={
            <div className="flex items-center gap-2 min-w-0">
              <CalendarOff className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{t('nav.leave')}</span>
              {pendingLeaves.length > 0 && (
                <VFBadge variant="warning" className="rounded-[3px] text-[10px] shrink-0">
                  {pendingLeaves.length}
                </VFBadge>
              )}
            </div>
          }
          headerClassName="py-2 px-3 shrink-0"
          className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[170px] lg:min-h-0 h-full"
          bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar"
          actions={
            <Link to="/leave" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
              {isHindi ? 'खोलें' : 'Open'}
              <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <VFLoadingList rows={3} showIcon={false} showBadge />
          ) : unavailable.includes('leave') ? loadFailed : leaveDisplay.length === 0 ? (
            <VFEmptyState
              compact
              className="h-full border-0 bg-transparent"
              icon={<CalendarOff className="h-4 w-4 text-primary" />}
              title={isHindi ? 'कोई अवकाश आवेदन नहीं' : 'No Leave Requests'}
              description={isHindi ? 'नया आवेदन देने के लिए स्टाफ लीव खोलें।' : 'Submit a leave request anytime from Staff Leave.'}
            />
          ) : (
            <div className="space-y-1.5">
              {leaveDisplay.map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border border-border bg-white"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{row.reason}</p>
                    <p className="text-[11px] text-muted-foreground font-mono truncate">
                      {row.start} – {row.end}
                    </p>
                  </div>
                  <VFBadge variant={leaveBadgeVariant(row.status)} className="rounded-[3px] text-[10px] shrink-0">
                    {leaveStatusLabel(row.status)}
                  </VFBadge>
                </div>
              ))}
            </div>
          )}
        </VFCard>,
      );
    }
  }

  // Keep top 4 cards: Total Students, Students on Leave, Pending Tasks, My Class & Periods (Chapters moved to card!)
  const visibleCards = cards.slice(0, 4);

  return {
    loading,
    unavailable,
    cards: visibleCards,
    metrics: [
      {
        id: 'total-students',
        visible: true,
        title: isHindi ? 'कुल छात्र' : 'Total Students',
        value: summaryStats?.class_total_students ?? 0,
        icon: Users,
        accent: 'blue',
      },
      {
        id: 'students-on-leave',
        visible: true,
        title: isHindi ? 'छात्र अवकाश पर' : 'Students on Leave',
        value: summaryStats?.students_on_leave_count ?? 0,
        icon: CalendarOff,
        accent: 'amber',
      },
      {
        id: 'tasks',
        visible: showTasks,
        title: isHindi ? 'लंबित कार्य' : 'Pending Tasks',
        value: summaryStats ? summaryStats.pending_tasks_count : pendingTasks.length,
        icon: ListChecks,
        accent: 'emerald',
      },
      {
        id: 'my-classes',
        visible: showTimetable,
        title: isHindi ? 'मेरी कक्षाएँ' : 'My Class & Periods',
        value: summaryStats?.class_teacher_of?.length
          ? `${summaryStats.class_teacher_of[0]} (${todayPeriods.length})`
          : todayPeriods.length,
        icon: Calendar,
        accent: 'cyan',
      },
    ] as const,
  };
}

function WorkspaceDashboard({ isTeacher }: { isTeacher: boolean }) {
  const {
    activeSession,
    notifications,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const access = useDashboardAccess();
  const canOpen = (route: string) => isDashboardRouteAccessible(route, access);

  const [isAllNotifsOpen, setIsAllNotifsOpen] = React.useState(false);

  React.useEffect(() => {
    document.title = t('page.dashboard') + ' \u2013 AdarshFlow';
  }, [t]);

  const teacherWorkspace = useTeacherClassroomWorkspace(isTeacher, activeSession, access);

  const unreadNotifCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const platformSections = getPlatformGovernanceSections(t, isHindi, canOpen);

  const metrics = isTeacher ? teacherWorkspace.metrics : [
    { id: 'permissions', visible: platformSections.length > 0, title: isHindi ? 'उपलब्ध प्रशासनिक मॉड्यूल' : 'Governance modules', value: platformSections.length, icon: Shield, accent: 'blue' },
    { id: 'notifications', visible: true, title: isHindi ? 'अपठित सूचनाएँ' : 'Unread notifications', value: unreadNotifCount, icon: Bell, accent: 'cyan' },
    { id: 'session', visible: Boolean(activeSession), title: isHindi ? 'सक्रिय सत्र' : 'Active session', value: activeSession, icon: Calendar, accent: 'emerald' },
  ] as const;
  const statsContent = metrics.filter((metric) => metric.visible).map(({ id, title, icon: Icon, value, accent }) => (
    <VFStatCard
      key={id}
      title={title}
      value={teacherWorkspace.unavailable.includes(id) ? (isHindi ? 'अनुपलब्ध' : 'Unavailable') : value}
      icon={<Icon className="h-5 w-5" />}
      accentColor={accent}
      isLoading={isTeacher ? teacherWorkspace.loading : false}
    />
  ));

  return (
    <VFPageContainer className="overflow-hidden">
      {statsContent.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2 shrink-0">{statsContent}</div>
      )}

      {/* ── MAIN CONTENT: WORKSPACE (70%) + NOTIFICATIONS (30%) ── */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 items-stretch overflow-hidden">
        {isTeacher ? (
          <div
            className={cn(
              'w-full lg:w-[70%] flex-[2.4] min-w-0 min-h-0 grid gap-2.5 auto-rows-fr overflow-y-auto lg:overflow-hidden no-scrollbar',
              'grid-cols-1 md:grid-cols-2 md:grid-rows-2',
            )}
          >
            {teacherWorkspace.cards}
          </div>
        ) : (
          <div className="w-full lg:w-[70%] flex-[2.4] min-w-0 min-h-0 flex flex-col gap-2.5 overflow-y-auto no-scrollbar">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {platformSections.map((section) => {
                const Icon = section.icon;
                return (
                  <VFCard
                    key={section.id}
                    title={
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={cn('h-7 w-7 rounded-[4px] border flex items-center justify-center shrink-0', section.accent)}>
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{section.title}</span>
                      </div>
                    }
                    headerClassName="px-2.5 py-1.5 shrink-0"
                    className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col"
                    bodyClassName="p-3 flex flex-col justify-between"
                    actions={
                      <Link to={section.route} className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
                        {isHindi ? 'खोलें' : 'Open'}
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    }
                  >
                    <p className="text-xs text-muted-foreground leading-relaxed">{section.desc}</p>
                    <Link
                      to={section.route}
                      className="mt-3 inline-flex items-center justify-center h-8 px-3 rounded-[4px] border border-border bg-white hover:bg-slate-50 text-xs font-bold text-foreground transition-colors w-fit"
                    >
                      {section.title}
                    </Link>
                  </VFCard>
                );
              })}
            </div>
            <QuickActionsCard title={t('dashboard.shortcuts')} {...access} />
          </div>
        )}

        <NotificationsPanel isHindi={isHindi} onViewAll={() => setIsAllNotifsOpen(true)} className="lg:w-[30%] flex-[1]" />
      </div>

      <AllNotificationsDialog
        isOpen={isAllNotifsOpen}
        onClose={() => setIsAllNotifsOpen(false)}
        isHindi={isHindi}
      />
    </VFPageContainer>
  );
}

interface SchoolSummary {
  total_students?: number;
  active_students?: number;
  total_staff?: number;
  active_staff?: number;
  total_classes?: number;
  total_sections?: number;
  open_grievances?: number;
  pending_admissions?: number;
  daily_attendance_pct?: string;
  attendance_date?: string | null;
  student_present_count?: number;
  student_total_count?: number;
  staff_present_count?: number;
  staff_total_count?: number;
  staff_attendance_date?: string | null;
  teachers_on_leave_count?: number;
  pending_staff_leaves_count?: number;
  pending_student_leaves_count?: number;
  fee_collection_status?: string | null;
  fee_collection_pct?: number | null;
  fee_total_assessed_inr?: string;
  fee_total_paid_inr?: string;
  fee_total_due_inr?: string;
  total_expenses_inr?: string;
  recent_expenses?: {
    id: string;
    entry_number: string;
    entry_date: string;
    account_name: string;
    description: string;
    amount_inr: string;
  }[];
  attendance_exceptions?: {
    id: string;
    student: string;
    class_section: string;
    roll_number: string;
    remarks: string;
    severity: 'danger' | 'warning';
  }[];
}

function SchoolDashboard() {
  const {
    dashboardShortcuts, activeSession, activeMembership, activeBranchId,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => isHindi ? hi : en;
  const access = useDashboardAccess();
  const canOpen = (route: string) => isDashboardRouteAccessible(route, access);
  const effectiveRoles = access.effectiveRoles;
  const hasPlatformScope =
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);
  const hasTeacherScope = effectiveRoles.includes(ROLES.TEACHER);
  const hasDualTeacherExecutive =
    hasTeacherScope && effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE);
  const teacherWorkspace = useTeacherClassroomWorkspace(hasTeacherScope, activeSession, access);
  const platformSections = hasPlatformScope
    ? getPlatformGovernanceSections(t, isHindi, canOpen)
    : [];
  const [isAllNotifsOpen, setIsAllNotifsOpen] = React.useState(false);
  const [schoolDashTab, setSchoolDashTab] = React.useState<'overview' | 'classroom' | 'platform'>('overview');
  const summary = useQuery({
    queryKey: ['school-dashboard', activeMembership?.id, activeBranchId, activeSession],
    enabled: Boolean(activeMembership?.school_id),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ data: SchoolSummary }>(API_ENDPOINTS.ANALYTICS.DASHBOARD, {
        signal, params: { session: activeSession },
      });
      return response.data.data;
    },
  });
  const data = summary.data;
  const formatNumber = (value: number) => value.toLocaleString(isHindi ? 'hi-IN' : 'en-IN');
  const formatInr = (raw: string | number | undefined) => {
    const n = Number(raw ?? 0);
    if (!Number.isFinite(n)) return '₹0';
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  };
  const studentAttText =
    data?.student_total_count && data.student_total_count > 0
      ? `${formatNumber(data.student_present_count ?? 0)} / ${formatNumber(data.student_total_count)}`
      : data?.attendance_date
        ? data.daily_attendance_pct ?? '—'
        : '—';
  const staffAttText =
    data?.staff_total_count && data.staff_total_count > 0
      ? `${formatNumber(data.staff_present_count ?? 0)} / ${formatNumber(data.staff_total_count)}`
      : '—';

  const metrics = [
    canOpen('/students') && (
      <Link key="students" to="/students" className="block group/kpi focus:outline-none">
        <VFStatCard
          title={t('nav.students')}
          value={data?.total_students !== undefined ? formatNumber(data.total_students) : '—'}
          accentColor="blue"
          icon={<GraduationCap className="h-5 w-5" />}
          isLoading={summary.isPending}
          className="h-full transition-colors group-hover/kpi:border-primary/60"
        />
      </Link>
    ),
    canOpen('/teachers') && (
      <Link key="staff" to="/teachers" className="block group/kpi focus:outline-none">
        <VFStatCard
          title={tr('Total Staff', 'कुल स्टाफ')}
          value={data?.total_staff !== undefined ? formatNumber(data.total_staff) : '—'}
          accentColor="cyan"
          icon={<Users className="h-5 w-5" />}
          isLoading={summary.isPending}
          className="h-full transition-colors group-hover/kpi:border-primary/60"
        />
      </Link>
    ),
    canOpen('/attendance') && (
      <Link key="student-att" to="/attendance" search={{ view: 'overview' } as never} className="block group/kpi focus:outline-none">
        <VFStatCard
          title={tr('Student Attendance', 'छात्र उपस्थिति')}
          value={studentAttText}
          accentColor="emerald"
          icon={<CalendarCheck className="h-5 w-5" />}
          isLoading={summary.isPending}
          className="h-full transition-colors group-hover/kpi:border-primary/60"
        />
      </Link>
    ),
    canOpen('/teachers') && (
      <Link key="staff-att" to="/teachers" search={{ view: 'attendance' } as never} className="block group/kpi focus:outline-none">
        <VFStatCard
          title={tr('Staff Attendance', 'स्टाफ उपस्थिति')}
          value={staffAttText}
          accentColor="amber"
          icon={<Clock className="h-5 w-5" />}
          isLoading={summary.isPending}
          className="h-full transition-colors group-hover/kpi:border-primary/60"
        />
      </Link>
    ),
  ].filter(Boolean);

  React.useEffect(() => {
    document.title = t('page.dashboard') + ' – AdarshFlow';
  }, [t]);

  const feePaidNum = Number(data?.fee_total_paid_inr ?? 0);
  const feeDueNum = Number(data?.fee_total_due_inr ?? 0);
  const feeAssessedNum = Number(data?.fee_total_assessed_inr ?? (feePaidNum + feeDueNum));
  const feePct = typeof data?.fee_collection_pct === 'number'
    ? data.fee_collection_pct
    : feeAssessedNum > 0
      ? Math.round((feePaidNum / feeAssessedNum) * 1000) / 10
      : 0;
  const recentExpenses = data?.recent_expenses ?? [];
  const totalExpensesNum = Number(data?.total_expenses_inr ?? 0);

  const rows = [
    {
      route: '/leave',
      label: tr('Staff on Leave', 'अवकाश पर स्टाफ'),
      icon: CalendarOff,
      value: data?.teachers_on_leave_count ?? 0,
      detail: data?.pending_staff_leaves_count
        ? tr(`${data.pending_staff_leaves_count} pending request(s)`, `${data.pending_staff_leaves_count} लंबित आवेदन`)
        : tr('Approved today', 'आज स्वीकृत'),
    },
    {
      route: '/academics',
      label: tr('Classes / Sections', 'कक्षाएँ / अनुभाग'),
      icon: School,
      value: data?.total_classes !== undefined
        ? `${formatNumber(data.total_classes)} / ${formatNumber(data.total_sections ?? 0)}`
        : '—',
      detail: tr('Active academic units', 'सक्रिय कक्षा संरचना'),
    },
    {
      route: '/admissions',
      label: t('nav.admissions'),
      icon: UserPlus,
      value: data?.pending_admissions ?? 0,
      detail: tr('Pending applications', 'लंबित आवेदन'),
    },
    {
      route: '/complaints',
      label: t('nav.complaints'),
      icon: MessageSquareWarning,
      value: data?.open_grievances ?? 0,
      detail: tr('Open complaints', 'खुली शिकायतें'),
    },
  ].filter((row) => canOpen(row.route));
  const shortcutItems = React.useMemo(() => {
    const ids = [...(dashboardShortcuts ?? [])];
    if (hasDualTeacherExecutive) {
      for (const id of ['enroll-student', 'collect-fee', 'add-staff', 'assign-proxy', 'create-task']) {
        if (!ids.includes(id)) ids.push(id);
      }
    }
    const mapped = ids
      .map((id) => ARCHIVED_SHORTCUTS.find((shortcut) => shortcut.id === id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
    return mapped.length > 0 ? mapped : ARCHIVED_SHORTCUTS;
  }, [dashboardShortcuts, hasDualTeacherExecutive]);

  const showClassroomTab = hasTeacherScope && teacherWorkspace.cards.length > 0;
  const showPlatformTab = hasPlatformScope && platformSections.length > 0;
  const dashTabs = [
    { id: 'overview', label: tr('School Overview', 'स्कूल अवलोकन') },
    ...(showClassroomTab ? [{ id: 'classroom', label: tr('My Classroom', 'मेरी कक्षाएँ') }] : []),
    ...(showPlatformTab ? [{ id: 'platform', label: tr('Platform Admin', 'प्लेटफ़ॉर्म नियंत्रण') }] : []),
  ];
  const effectiveDashTab = dashTabs.some((tab) => tab.id === schoolDashTab) ? schoolDashTab : 'overview';

  return (
    <VFPageContainer className="overflow-hidden">
      {metrics.some(Boolean) && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">{metrics}</div>
      )}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row gap-2.5 overflow-hidden">
        <div className="min-h-0 min-w-0 w-full lg:w-[70%] flex-[2.4] flex flex-col gap-2.5 overflow-y-auto no-scrollbar">
          {summary.isError && (
            <div role="status" className="flex items-center justify-between gap-3 rounded-[4px] border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 shrink-0">
              <span>{tr('Could not load the latest school summary.', 'नवीनतम विद्यालय सारांश लोड नहीं हुआ।')}</span>
              <VFButton size="sm" variant="outline" className="h-7 rounded-[4px] bg-white text-[11px]" onClick={() => void summary.refetch()}>
                {tr('Retry', 'पुनः प्रयास')}
              </VFButton>
            </div>
          )}
          {dashTabs.length > 1 && (
            <div className="shrink-0">
              <VFTabs
                variant="pills"
                activeTabId={effectiveDashTab}
                onTabChange={(id) => setSchoolDashTab(id as typeof schoolDashTab)}
                items={dashTabs}
              />
            </div>
          )}

          {effectiveDashTab === 'classroom' && showClassroomTab ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {teacherWorkspace.cards}
            </div>
          ) : effectiveDashTab === 'platform' && showPlatformTab ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {platformSections.map((section) => {
                const Icon = section.icon;
                return (
                  <VFCard
                    key={section.id}
                    title={
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={cn('h-7 w-7 rounded-[4px] border flex items-center justify-center shrink-0', section.accent)}>
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{section.title}</span>
                      </div>
                    }
                    className="rounded-[4px] border-border/80 bg-card shadow-xs"
                    bodyClassName="p-3 flex flex-col justify-between gap-3"
                  >
                    <p className="text-xs text-muted-foreground leading-relaxed">{section.desc}</p>
                    <Link
                      to={section.route}
                      className="inline-flex items-center justify-between h-8 px-3 rounded-[4px] border border-border bg-white hover:bg-slate-50 text-xs font-bold text-foreground transition-colors"
                    >
                      <span>{tr('Open', 'खोलें')}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-primary" />
                    </Link>
                  </VFCard>
                );
              })}
            </div>
          ) : (
            <>
              {summary.isPending && !data ? (
                <VFCard title={tr('Campus Snapshot', 'कैंपस सारांश')} headerClassName="px-3.5 py-2.5" bodyClassName="p-3" className="rounded-[4px] border-border/80 bg-card shadow-xs shrink-0">
                  <VFLoadingList rows={4} showIcon showBadge />
                </VFCard>
              ) : (
                <VFCard
                  title={tr('Campus Snapshot', 'कैंपस सारांश')}
                  headerClassName="px-3.5 py-2.5"
                  bodyClassName="p-3 space-y-3"
                  className="rounded-[4px] border-border/80 bg-card shadow-xs shrink-0"
                  actions={
                    canOpen('/finance') ? (
                      <Link
                        to="/finance"
                        className="text-[11px] font-bold text-primary hover:underline whitespace-nowrap"
                      >
                        {tr('Open Finance →', 'वित्त खोलें →')}
                      </Link>
                    ) : undefined
                  }
                >
                  {/* Fee Collection Summary */}
                  {canOpen('/finance') && (
                    <div className="rounded-[4px] border border-border bg-slate-50/70 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="h-7 w-7 rounded-[4px] border border-emerald-200 bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <Wallet className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-xs font-bold text-foreground leading-none">{tr('Fee Collection Overview', 'शुल्क संग्रह सारांश')}</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {tr(`Assessed: ${formatInr(feeAssessedNum)}`, `कुल निर्धारित: ${formatInr(feeAssessedNum)}`)}
                            </p>
                          </div>
                        </div>
                        <VFBadge variant={feePct >= 80 ? 'success' : 'warning'} className="font-mono text-[11px]">
                          {feePct.toFixed(1)}%
                        </VFBadge>
                      </div>
                      <div className="h-2 w-full rounded-[3px] bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, feePct))}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                        <div className="rounded-[4px] border border-emerald-200 bg-white px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-emerald-800">{tr('Collected', 'संग्रहीत')}</span>
                          <span className="text-sm font-black font-mono tabular-nums text-emerald-900">{formatInr(feePaidNum)}</span>
                        </div>
                        <div className="rounded-[4px] border border-amber-200 bg-white px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-amber-800">{tr('Yet to Collect', 'शेष वसूली')}</span>
                          <span className="text-sm font-black font-mono tabular-nums text-amber-900">{formatInr(feeDueNum)}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Core Operational Counters (Leave, Classes/Sections, Admissions, Complaints) */}
                  {rows.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {rows.map(({ route, label, icon: Icon, value, detail }) => (
                        <Link
                          key={route}
                          to={route}
                          className="flex items-center gap-3 p-2.5 rounded-[4px] border border-border bg-white hover:border-primary/60 hover:bg-orange-50/30 transition-colors"
                        >
                          <span className="h-8 w-8 rounded-[4px] border border-orange-200 bg-orange-50 text-primary flex items-center justify-center shrink-0">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-foreground">{label}</p>
                            {detail && <p className="truncate text-[11px] text-muted-foreground">{detail}</p>}
                          </div>
                          <span className="text-sm font-black font-mono tabular-nums text-foreground shrink-0">
                            {value === undefined ? '—' : typeof value === 'number' ? formatNumber(value) : value}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {/* Recent Spending / Expenses */}
                  {canOpen('/accounting') && (
                    <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                      <div className="px-3 py-2 border-b border-border bg-slate-50/70 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ScrollText className="h-3.5 w-3.5 text-slate-600" />
                          <span className="text-xs font-bold text-foreground">{tr('Recent Spending & Expenses', 'हालिया व्यय विवरण')}</span>
                        </div>
                        <span className="text-[11px] font-mono font-bold text-rose-700">
                          {tr('Total:', 'कुल:')} {formatInr(totalExpensesNum)}
                        </span>
                      </div>
                      {recentExpenses.length === 0 ? (
                        <div className="px-3 py-4 text-xs text-muted-foreground text-center">
                          {tr('No expense entries recorded yet in Accounting.', 'लेखांकन में अभी कोई व्यय दर्ज नहीं है।')}
                        </div>
                      ) : (
                        <ul className="divide-y divide-border">
                          {recentExpenses.map((exp) => (
                            <li key={exp.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs hover:bg-slate-50">
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-foreground truncate">{exp.description || exp.account_name}</p>
                                <p className="text-[11px] text-muted-foreground truncate">
                                  {exp.account_name} · {exp.entry_date}
                                </p>
                              </div>
                              <span className="font-mono font-black text-rose-700 whitespace-nowrap shrink-0">
                                {formatInr(exp.amount_inr)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </VFCard>
              )}

              <QuickActionsCard title={t('dashboard.shortcuts')} shortcuts={shortcutItems} {...access} />
            </>
          )}
        </div>

        <div className="w-full lg:w-[30%] flex-[1] min-w-0 min-h-0 flex flex-col overflow-hidden">
          <NotificationsPanel isHindi={isHindi} onViewAll={() => setIsAllNotifsOpen(true)} className="flex-1 min-h-0" />
        </div>
      </div>
      <AllNotificationsDialog isOpen={isAllNotifsOpen} onClose={() => setIsAllNotifsOpen(false)} isHindi={isHindi} />
    </VFPageContainer>
  );
}
