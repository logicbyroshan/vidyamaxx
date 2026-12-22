import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'framer-motion';
import {
  VFPageContainer,
  VFStatCard,
  VFCard,
  VFButton,
  VFBadge,
  VFDrawer,
  VFEmptyState,
  cn,
} from '@vidyafloww/ui';
import {
  Users,
  GraduationCap,
  CalendarCheck,
  FileText,
  Calendar,
  BookMarked,
  MessageSquareWarning,
  Shield,
  BookOpen,
  Award,
  Building2,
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
  UserPlus,
} from 'lucide-react';
import {
  useGlobalStore,
  DEFAULT_DASHBOARD_KPIS,
} from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS, canAccessRoute, getUserTypeLabel } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { FamilyDashboard } from '../pages/FamilyDashboard';
import { ALWAYS_ENABLED_MODULE_IDS, useSchoolDisabledModules } from '../lib/schoolModules';

export const Route = createFileRoute('/')({
  component: DashboardPage,
});

const HERO_WELCOME_DURATION_MS = 4500;
const HERO_STATS_DURATION_MS = 15 * 60 * 1000;

function useHeroSlideRotation() {
  const [activeTopSlide, setActiveTopSlide] = React.useState<'welcome' | 'stats'>('welcome');

  React.useEffect(() => {
    const delay =
      activeTopSlide === 'welcome' ? HERO_WELCOME_DURATION_MS : HERO_STATS_DURATION_MS;
    const timer = window.setTimeout(() => {
      setActiveTopSlide((prev) => (prev === 'welcome' ? 'stats' : 'welcome'));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [activeTopSlide]);

  return [activeTopSlide, setActiveTopSlide] as const;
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

function renderSchoolLogoPreset(preset?: string) {
  switch (preset) {
    case 'shield':
      return <Shield className="h-6 w-6 sm:h-7 sm:w-7 text-white shrink-0" />;
    case 'graduation':
      return <GraduationCap className="h-6 w-6 sm:h-7 sm:w-7 text-white shrink-0" />;
    case 'award':
      return <Award className="h-6 w-6 sm:h-7 sm:w-7 text-white shrink-0" />;
    case 'book':
      return <BookOpen className="h-6 w-6 sm:h-7 sm:w-7 text-white shrink-0" />;
    case 'building':
    default:
      return <Building2 className="h-6 w-6 sm:h-7 sm:w-7 text-white shrink-0" />;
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

const LiveClock = React.memo(function LiveClock({ isHindi }: { isHindi: boolean }) {
  const [currentDateTime, setCurrentDateTime] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setCurrentDateTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const locale = isHindi ? 'hi-IN' : 'en-US';
  const dayName = currentDateTime.toLocaleDateString(locale, { weekday: 'long' });
  const dateFormatted = currentDateTime.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  const timeFormatted = currentDateTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  return (
    <div className="flex flex-col md:items-end justify-center shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-white/20">
      <div className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight tabular-nums leading-none">
        {timeFormatted}
      </div>
      <div className="text-xs sm:text-[13px] font-semibold text-orange-100 mt-1.5 flex items-center gap-1.5">
        <Calendar className="h-3.5 w-3.5 text-orange-200 shrink-0" />
        <span>{dayName}, {dateFormatted}</span>
      </div>
    </div>
  );
});

interface NotificationsPanelProps {
  isHindi: boolean;
  onViewAll: () => void;
}

function NotificationsPanel({ isHindi, onViewAll }: NotificationsPanelProps) {
  const { notifications, markNotificationRead } = useGlobalStore();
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
    <div className="w-full lg:w-[28%] flex-[1] min-w-0 min-h-0 flex flex-col">
      <VFCard
        title={
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate">{isHindi ? 'नोटिफिकेशन्स' : 'Notifications'}</span>
            {unreadNotifCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-[3px] bg-primary/15 border border-primary/30 text-primary text-[10px] font-bold font-mono leading-none shrink-0">
                {unreadNotifCount}
              </span>
            )}
          </div>
        }
        headerClassName="py-2 px-3 shrink-0"
        className="rounded-[4px] border-border/80 bg-card shadow-xs flex flex-col flex-1 h-full min-h-0"
        bodyClassName="p-2 flex flex-col flex-1 min-h-0 overflow-hidden"
        actions={
          <button
            type="button"
            onClick={onViewAll}
            className="h-7 px-2.5 rounded-[4px] bg-white hover:bg-slate-50 border border-border text-[11px] font-bold text-primary hover:text-orange-700 flex items-center justify-center transition-colors cursor-pointer shadow-xs"
          >
            {isHindi ? 'सभी देखें' : 'View All'}
          </button>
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

interface HeroBannerProps {
  activeSlide: 'welcome' | 'stats';
  onChangeSlide: (slide: 'welcome' | 'stats') => void;
  title: string;
  subtitle: string;
  logoUrl?: string;
  logoPreset?: string;
  showSchoolLogo: boolean;
  isHindi: boolean;
  statsContent: React.ReactNode;
}

function HeroBanner({
  activeSlide,
  onChangeSlide,
  title,
  subtitle,
  logoUrl,
  logoPreset,
  showSchoolLogo,
  isHindi,
  statsContent,
}: HeroBannerProps) {
  const [logoError, setLogoError] = React.useState(false);
  React.useEffect(() => {
    setLogoError(false);
  }, [logoUrl]);

  return (
    <div className="w-full relative shrink-0">
      <div className="w-full relative overflow-hidden rounded-[4px] border border-orange-500/40 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-600 px-4 py-3 shadow-md shadow-orange-950/20 text-white">
        <div
          className="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full blur-3xl opacity-25 z-0"
          style={{
            background: 'radial-gradient(circle, rgba(255, 255, 255, 0.5) 0%, transparent 70%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 w-full h-[80px] overflow-hidden">
          <AnimatePresence initial={false}>
            {activeSlide === 'welcome' ? (
              <motion.div
                key="welcome-slide"
                initial={{ x: '100%' }}
                animate={{ x: '0%' }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 w-full h-full flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-[4px] bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                    {showSchoolLogo && logoUrl && !logoError ? (
                      <img
                        src={logoUrl}
                        alt={title}
                        onError={() => setLogoError(true)}
                        className="h-full w-full object-contain p-1"
                      />
                    ) : (
                      renderSchoolLogoPreset(showSchoolLogo ? logoPreset : 'shield')
                    )}
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-white tracking-tight leading-snug truncate">
                      {title}
                    </h1>
                    <p className="text-xs sm:text-[13px] text-orange-100 font-medium leading-snug truncate mt-0.5">
                      {subtitle}
                    </p>
                  </div>
                </div>
                <LiveClock isHindi={isHindi} />
              </motion.div>
            ) : (
              <motion.div
                key="stats-slide"
                initial={{ x: '100%' }}
                animate={{ x: '0%' }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 w-full h-full grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 items-stretch"
              >
                {statsContent}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Slider Dots */}
      <div className="flex items-center justify-center gap-1.5 pt-1.5">
        <button
          type="button"
          onClick={() => onChangeSlide('welcome')}
          aria-label={isHindi ? 'वेलकम बैनर दिखाएं' : 'Show welcome banner'}
          className={cn(
            'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
            activeSlide === 'welcome' ? 'w-5 bg-primary' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
          )}
        />
        <button
          type="button"
          onClick={() => onChangeSlide('stats')}
          aria-label={isHindi ? 'लाइव स्टैट्स दिखाएं' : 'Show live stats'}
          className={cn(
            'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
            activeSlide === 'stats' ? 'w-5 bg-primary' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
          )}
        />
      </div>
    </div>
  );
}

export function DashboardPage() {
  const role = useGlobalStore((s) => s.activeMembership?.user_type ?? s.currentUser?.user_type);
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  if (role === 'PARENT' || role === 'STUDENT') return <FamilyDashboard key={membership?.id} />;
  if (role === 'STAFF' || !membership?.school_id) {
    return (
      <WorkspaceDashboard
        key={`${membership?.id ?? 'anon'}:${branch ?? ''}`}
        staff={role === 'STAFF'}
      />
    );
  }
  return <SchoolDashboard key={`${membership.id}:${branch ?? ''}`} />;
}

interface StaffTimetableRow {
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

interface StaffHomeworkRow {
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

interface StaffTaskRow {
  id: string;
  title: string;
  due_date: string;
  status?: 'todo' | 'in_progress' | 'done';
  done: boolean;
}

interface StaffLeaveRow {
  id: string;
  name?: string;
  start: string;
  end: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
}

function WorkspaceDashboard({ staff }: { staff: boolean }) {
  const {
    schoolProfile,
    activeSession,
    currentUser,
    activeMembership,
    responsibilities,
    notifications,
    addNotification,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const navigate = useNavigate();
  const isHindi = lang === 'hi';
  const role = activeMembership?.user_type ?? currentUser?.user_type ?? null;
  const roleLabel = getUserTypeLabel(role);
  const disabledModules = useSchoolDisabledModules(activeMembership?.school_id || 'platform');
  const isModuleEnabled = (id: string) =>
    ALWAYS_ENABLED_MODULE_IDS.has(id) || !disabledModules.includes(id);

  const [isAllNotifsOpen, setIsAllNotifsOpen] = React.useState(false);
  const [activeTopSlide, setActiveTopSlide] = useHeroSlideRotation();

  React.useEffect(() => {
    document.title = t('page.dashboard') + ' \u2013 VidyaFloww';
  }, [t]);

  const [loading, setLoading] = React.useState(staff);
  const [timetable, setTimetable] = React.useState<StaffTimetableRow[]>([]);
  const [homework, setHomework] = React.useState<StaffHomeworkRow[]>([]);
  const [tasks, setTasks] = React.useState<StaffTaskRow[]>([]);
  const [leaves, setLeaves] = React.useState<StaffLeaveRow[]>([]);
  const [togglingTaskId, setTogglingTaskId] = React.useState<string | null>(null);

  const loadStaffWorkspace = React.useCallback(async () => {
    if (!staff) return;
    setLoading(true);
    const [ttRes, hwRes, taskRes, leaveRes] = await Promise.allSettled([
      apiClient.get(API_ENDPOINTS.TIMETABLE.ENTRIES, { params: { session: activeSession } }),
      apiClient.get(API_ENDPOINTS.HOMEWORK.ASSIGNMENTS, { params: { session: activeSession } }),
      apiClient.get('/api/v1/operations/tasks/'),
      apiClient.get('/api/v1/operations/leave/'),
    ]);

    if (ttRes.status === 'fulfilled') {
      setTimetable(extractApiList<StaffTimetableRow>(ttRes.value.data));
    }
    if (hwRes.status === 'fulfilled') {
      setHomework(extractApiList<StaffHomeworkRow>(hwRes.value.data));
    }
    if (taskRes.status === 'fulfilled') {
      const list = taskRes.value.data?.results;
      setTasks(Array.isArray(list) ? list : extractApiList<StaffTaskRow>(taskRes.value.data));
    }
    if (leaveRes.status === 'fulfilled') {
      const list = leaveRes.value.data?.results;
      setLeaves(Array.isArray(list) ? list : extractApiList<StaffLeaveRow>(leaveRes.value.data));
    }
    setLoading(false);
  }, [staff, activeSession]);

  React.useEffect(() => {
    void loadStaffWorkspace();
  }, [loadStaffWorkspace]);

  const handleToggleTask = async (task: StaffTaskRow) => {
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
  const completedTasksCount = tasks.length - pendingTasks.length;

  const activeHomework = React.useMemo(
    () =>
      homework.filter((hw) => {
        const s = (hw.status || '').toLowerCase();
        return s !== 'closed' && s !== 'archived';
      }),
    [homework]
  );

  // Attention-only homework: submissions waiting to be graded OR overdue/due within 3 days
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

  const pendingEvaluations = React.useMemo(
    () =>
      homework.reduce(
        (sum, hw) => sum + Math.max(0, (hw.submitted_count ?? 0) - (hw.evaluated_count ?? 0)),
        0
      ),
    [homework]
  );

  const pendingLeaves = React.useMemo(
    () => leaves.filter((l) => l.status === 'pending'),
    [leaves]
  );
  const pendingLeavesCount = pendingLeaves.length;
  const approvedLeavesCount = React.useMemo(
    () => leaves.filter((l) => l.status === 'approved').length,
    [leaves]
  );

  const unreadNotifCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const staffSections = [
    { id: 'timetable', route: '/timetable' },
    { id: 'homework', route: '/homework' },
    { id: 'tasks', route: '/tasks' },
    { id: 'leave', route: '/leave' },
  ].filter(
    (s) => canAccessRoute(s.route, role, responsibilities) && isModuleEnabled(s.id)
  );

  const platformSections = [
    {
      id: 'license',
      title: t('nav.license'),
      route: '/license',
      icon: Key,
      desc: isHindi ? 'सब्सक्रिप्शन व प्लान स्थिति' : 'Subscription plan & billing details',
      accent: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    },
    {
      id: 'settings',
      title: t('nav.settings'),
      route: '/settings',
      icon: Building2,
      desc: isHindi ? 'स्कूल प्रोफ़ाइल व ब्रांच नियंत्रण' : 'School identity, branding & campuses',
      accent: 'text-orange-600 bg-orange-50 border-orange-200',
    },
    {
      id: 'security',
      title: t('nav.security'),
      route: '/security',
      icon: Shield,
      desc: isHindi ? 'सुरक्षा नीतियाँ व अधिकार मैट्रिक्स' : 'Policies & scoped staff responsibilities',
      accent: 'text-rose-600 bg-rose-50 border-rose-200',
    },
    {
      id: 'audit',
      title: t('nav.audit'),
      route: '/audit',
      icon: FileText,
      desc: isHindi ? 'कंप्लायंस व सुरक्षा इवेंट्स' : 'Immutable activity & compliance events',
      accent: 'text-sky-600 bg-sky-50 border-sky-200',
    },
  ].filter((s) => canAccessRoute(s.route, role, responsibilities));

  const heroTitle = staff
    ? (schoolProfile.name || t('nav.dashboard'))
    : (isHindi ? 'प्लेटफ़ॉर्म डैशबोर्ड' : 'Platform Governance Console');
  const heroSubtitle = currentUser?.full_name
    ? `${currentUser.full_name} · ${roleLabel}${activeMembership?.school_name ? ` · ${activeMembership.school_name}` : ''}`
    : roleLabel;

  const statsContent = staff ? (
    <>
      <button type="button" onClick={() => navigate({ to: '/timetable' })} className="relative h-full min-w-0 text-left cursor-pointer">
        <VFStatCard
          title={t('nav.timetable')}
          value={loading ? '—' : String(timetable.length)}
          icon={<Calendar className="h-5 w-5" />}
          trend="up"
          trendLabel={loading ? (isHindi ? 'लोड हो रहा है...' : 'Loading...') : `${todayPeriods.length} ${isHindi ? 'आज' : 'today'}`}
          accentColor="blue"
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </button>
      <button type="button" onClick={() => navigate({ to: '/homework' })} className="relative h-full min-w-0 text-left cursor-pointer">
        <VFStatCard
          title={t('nav.homework')}
          value={loading ? '—' : String(activeHomework.length)}
          icon={<BookMarked className="h-5 w-5" />}
          trend={pendingEvaluations > 0 ? 'neutral' : 'up'}
          trendLabel={loading ? (isHindi ? 'लोड हो रहा है...' : 'Loading...') : `${pendingEvaluations} ${isHindi ? 'समीक्षा बाकी' : 'to grade'}`}
          accentColor="cyan"
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </button>
      <button type="button" onClick={() => navigate({ to: '/tasks' })} className="relative h-full min-w-0 text-left cursor-pointer">
        <VFStatCard
          title={t('nav.tasks')}
          value={loading ? '—' : String(pendingTasks.length)}
          icon={<ListChecks className="h-5 w-5" />}
          trend={pendingTasks.length === 0 ? 'up' : 'neutral'}
          trendLabel={loading ? (isHindi ? 'लोड हो रहा है...' : 'Loading...') : `${completedTasksCount} ${isHindi ? 'पूर्ण' : 'completed'}`}
          accentColor="emerald"
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </button>
      <button type="button" onClick={() => navigate({ to: '/leave' })} className="relative h-full min-w-0 text-left cursor-pointer">
        <VFStatCard
          title={t('nav.leave')}
          value={loading ? '—' : String(pendingLeavesCount)}
          icon={<CalendarOff className="h-5 w-5" />}
          trend="neutral"
          trendLabel={loading ? (isHindi ? 'लोड हो रहा है...' : 'Loading...') : `${approvedLeavesCount} ${isHindi ? 'स्वीकृत' : 'approved'}`}
          accentColor="purple"
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </button>
    </>
  ) : (
    <>
      <button type="button" onClick={() => navigate({ to: '/settings' })} className="relative h-full min-w-0 text-left cursor-pointer">
        <VFStatCard
          title={t('nav.settings')}
          value={String(platformSections.length)}
          icon={<Shield className="h-5 w-5" />}
          trend="up"
          trendLabel={roleLabel}
          accentColor="blue"
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </button>
      <button type="button" onClick={() => navigate({ to: '/audit' })} className="relative h-full min-w-0 text-left cursor-pointer">
        <VFStatCard
          title={t('nav.audit')}
          value={String(unreadNotifCount)}
          icon={<Bell className="h-5 w-5" />}
          trend="neutral"
          trendLabel={`${notifications.length} ${isHindi ? 'कुल' : 'total'}`}
          accentColor="cyan"
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </button>
      <div className="relative h-full min-w-0">
        <VFStatCard
          title={isHindi ? 'सक्रिय सत्र' : 'Active Session'}
          value={activeSession}
          icon={<Calendar className="h-5 w-5" />}
          trend="up"
          trendLabel={isHindi ? 'लाइव' : 'Current'}
          accentColor="emerald"
          showTopBar={false}
          className="h-full bg-white/95 border-white/80 rounded-[4px] shadow-sm"
        />
      </div>
      <button type="button" onClick={() => navigate({ to: '/security' })} className="relative h-full min-w-0 text-left cursor-pointer">
        <VFStatCard
          title={t('nav.security')}
          value={isHindi ? 'सक्रिय' : 'Active'}
          icon={<Key className="h-5 w-5" />}
          trend="up"
          trendLabel={isHindi ? 'मॉनिटरिंग चालू' : 'Monitoring'}
          accentColor="purple"
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </button>
    </>
  );

  const leaveBadgeVariant = (status: StaffLeaveRow['status']) =>
    status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warning';

  const leaveStatusLabel = (status: StaffLeaveRow['status']) =>
    status === 'approved'
      ? (isHindi ? 'स्वीकृत' : 'Approved')
      : status === 'rejected'
      ? (isHindi ? 'अस्वीकृत' : 'Rejected')
      : (isHindi ? 'लंबित' : 'Pending');

  // Balanced 2×2 daily cards so the dashboard always fills the full page cleanly
  const teacherDailyCards: React.ReactNode[] = [];
  if (staff) {
    if (staffSections.some((s) => s.id === 'timetable')) {
      teacherDailyCards.push(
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
            <p className="text-xs text-muted-foreground p-2">{isHindi ? 'लोड हो रहा है...' : 'Loading...'}</p>
          ) : schedulePreview.rows.length === 0 ? (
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

    if (staffSections.some((s) => s.id === 'homework')) {
      const hwDisplay = attentionHomework.length > 0 ? attentionHomework : activeHomework;
      teacherDailyCards.push(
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
            <p className="text-xs text-muted-foreground p-2">{isHindi ? 'लोड हो रहा है...' : 'Loading...'}</p>
          ) : hwDisplay.length === 0 ? (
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

    if (staffSections.some((s) => s.id === 'tasks')) {
      teacherDailyCards.push(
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
            <p className="text-xs text-muted-foreground p-2">{isHindi ? 'लोड हो रहा है...' : 'Loading...'}</p>
          ) : pendingTasks.length === 0 ? (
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
                        <VFBadge variant="primary" className="h-5 px-1.5 text-[10px] rounded-[3px] shrink-0">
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

    if (staffSections.some((s) => s.id === 'leave')) {
      const leaveDisplay = pendingLeaves.length > 0 ? pendingLeaves : leaves.slice(0, 5);
      teacherDailyCards.push(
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
            <p className="text-xs text-muted-foreground p-2">{isHindi ? 'लोड हो रहा है...' : 'Loading...'}</p>
          ) : leaveDisplay.length === 0 ? (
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

  return (
    <VFPageContainer className="overflow-hidden">
      <HeroBanner
        activeSlide={activeTopSlide}
        onChangeSlide={setActiveTopSlide}
        title={heroTitle}
        subtitle={heroSubtitle}
        logoUrl={schoolProfile.customLogoUrl}
        logoPreset={schoolProfile.logoPreset}
        showSchoolLogo={staff}
        isHindi={isHindi}
        statsContent={statsContent}
      />

      {/* ── MAIN CONTENT: BALANCED 2×2 WORKSPACE (72%) + NOTIFICATIONS (28%) ── */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 items-stretch overflow-hidden">
        <div
          className={cn(
            'w-full lg:w-[72%] flex-[3] min-w-0 min-h-0 grid gap-3 auto-rows-fr overflow-y-auto lg:overflow-hidden no-scrollbar',
            'grid-cols-1 md:grid-cols-2 md:grid-rows-2',
          )}
        >
          {staff ? (
            teacherDailyCards
          ) : (
            platformSections.map((section) => {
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
                  headerClassName="py-2 px-3 shrink-0"
                  className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[140px] lg:min-h-0 h-full"
                  bodyClassName="p-3 flex flex-col justify-between flex-1 min-h-0"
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
            })
          )}
        </div>

        <NotificationsPanel isHindi={isHindi} onViewAll={() => setIsAllNotifsOpen(true)} />
      </div>

      <AllNotificationsDialog
        isOpen={isAllNotifsOpen}
        onClose={() => setIsAllNotifsOpen(false)}
        isHindi={isHindi}
      />
    </VFPageContainer>
  );
}

function SchoolDashboard() {
  const {
    dashboardKpiOrder,
    schoolProfile,
    activeSession,
    activeMembership,
    responsibilities,
    currentUser,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const role = activeMembership?.user_type ?? currentUser?.user_type ?? null;
  const disabledModules = useSchoolDisabledModules(activeMembership?.school_id || 'platform');
  const isModuleEnabled = (id: string) =>
    ALWAYS_ENABLED_MODULE_IDS.has(id) || !disabledModules.includes(id);

  const [isAllNotifsOpen, setIsAllNotifsOpen] = React.useState(false);
  const [activeTopSlide, setActiveTopSlide] = useHeroSlideRotation();

  React.useEffect(() => {
    document.title = t('page.dashboard') + ' \u2013 VidyaFloww';
  }, [t]);

  const currentKpis = React.useMemo(() => {
    return dashboardKpiOrder && dashboardKpiOrder.length === 4
      ? dashboardKpiOrder
      : DEFAULT_DASHBOARD_KPIS;
  }, [dashboardKpiOrder]);

  const [dashboardData, setDashboardData] = React.useState<{
    total_students: number;
    active_students?: number;
    total_staff: number;
    active_staff?: number;
    total_classes: number;
    open_grievances: number;
    pending_admissions: number;
    daily_attendance_pct: string;
    fee_collection_status: string;
    attendance_exceptions?: Array<{
      id: string;
      admission_number: string;
      student: string;
      class_section: string;
      roll_number: string;
      status: string;
      remarks: string;
      severity: 'danger' | 'warning';
    }>;
  } | null>(null);

  const [dashboardError, setDashboardError] = React.useState(false);

  const fetchDashboardKpis = React.useCallback(async () => {
    try {
      setDashboardError(false);
      const res = await apiClient.get(API_ENDPOINTS.ANALYTICS.DASHBOARD, {
        params: { session: activeSession },
      });
      const d = res.data?.data ?? res.data;
      if (d) setDashboardData(d);
    } catch {
      setDashboardError(true);
    }
  }, [activeSession]);

  React.useEffect(() => {
    void fetchDashboardKpis();
  }, [fetchDashboardKpis]);

  const studentExceptions = React.useMemo(() => {
    const rows = dashboardData?.attendance_exceptions ?? [];
    return rows.map((ex) => ({
      id: ex.id,
      student: ex.student,
      class: `Class ${ex.class_section}${ex.roll_number ? ` · Roll #${ex.roll_number}` : ''}`,
      alert: ex.remarks,
      severity: ex.severity,
    }));
  }, [dashboardData]);

  const renderKpiCard = (kpiId: string) => {
    const fallbackLabel = dashboardError
      ? (isHindi ? 'डेटा लोड नहीं हुआ' : 'Unavailable')
      : (isHindi ? 'लोड हो रहा है...' : 'Loading...');
    let kpiProps: {
      title: string;
      value: string;
      icon: React.ReactNode;
      trend: 'up' | 'down' | 'neutral';
      trendLabel: string;
      accentColor: 'blue' | 'cyan' | 'emerald' | 'purple';
    } | null = null;
    if (kpiId === 'students') {
      kpiProps = {
        title: t('nav.students'),
        value: dashboardData ? dashboardData.total_students.toLocaleString('en-IN') : '—',
        icon: <Users className="h-5 w-5" />,
        trend: 'up',
        trendLabel: dashboardData ? `${dashboardData.total_classes} Classes` : fallbackLabel,
        accentColor: 'blue',
      };
    } else if (kpiId === 'staff' || kpiId === 'teachers') {
      const staffCount = dashboardData?.total_staff ?? 0;
      const activeStaff = dashboardData?.active_staff ?? staffCount;
      const coverage = staffCount > 0 ? `${Math.round((activeStaff / staffCount) * 100)}%` : '0%';
      kpiProps = {
        title: t('nav.teachers'),
        value: dashboardData ? `${staffCount}` : '—',
        icon: <GraduationCap className="h-5 w-5" />,
        trend: 'up',
        trendLabel: dashboardData ? `${coverage} faculty` : fallbackLabel,
        accentColor: 'cyan',
      };
    } else if (kpiId === 'attendance') {
      kpiProps = {
        title: t('nav.attendance'),
        value: dashboardData?.daily_attendance_pct ?? '—',
        icon: <CalendarCheck className="h-5 w-5" />,
        trend: 'up',
        trendLabel: dashboardData ? `${studentExceptions.length} exceptions` : fallbackLabel,
        accentColor: 'emerald',
      };
    } else if (kpiId === 'admissions') {
      kpiProps = {
        title: t('nav.admissions'),
        value: dashboardData ? String(dashboardData.pending_admissions) : '—',
        icon: <FileText className="h-5 w-5" />,
        trend: 'neutral',
        trendLabel: dashboardData ? `${dashboardData.open_grievances} open` : fallbackLabel,
        accentColor: 'purple',
      };
    }

    if (!kpiProps) return null;

    return (
      <div key={kpiId} className="relative h-full min-w-0">
        <VFStatCard
          {...kpiProps}
          showTopBar={false}
          className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
        />
      </div>
    );
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <HeroBanner
        activeSlide={activeTopSlide}
        onChangeSlide={setActiveTopSlide}
        title={schoolProfile.name}
        subtitle={schoolProfile.tagline || activeSession}
        logoUrl={schoolProfile.customLogoUrl}
        logoPreset={schoolProfile.logoPreset}
        showSchoolLogo={true}
        isHindi={isHindi}
        statsContent={currentKpis.map((kpiId) => renderKpiCard(kpiId))}
      />

      {/* ── MAIN CONTENT: LIVE SECTIONS (72%) + NOTIFICATIONS PANEL (28%) ── */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 items-stretch overflow-hidden">
        <div className="w-full lg:w-[72%] flex-[3] min-w-0 min-h-0 grid grid-cols-1 md:grid-cols-2 md:grid-rows-2 gap-3 auto-rows-fr overflow-y-auto lg:overflow-hidden no-scrollbar">
          {/* Attendance (matches Sidebar label) */}
          {canAccessRoute('/attendance', role, responsibilities) && isModuleEnabled('attendance') && (
            <VFCard
              title={
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarCheck className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">{t('nav.attendance')}</span>
                </div>
              }
              headerClassName="py-2 px-3 shrink-0"
              className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[180px] lg:min-h-0 h-full"
              bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2"
              actions={
                <Link to="/attendance" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
                  {isHindi ? 'खोलें' : 'Open'}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              }
            >
              <div className="flex items-center justify-between px-3 py-2 rounded-[4px] border border-emerald-200 bg-emerald-50/70">
                <span className="text-xs font-semibold text-emerald-900">{isHindi ? 'दैनिक दर' : 'Daily Rate'}</span>
                <span className="text-sm font-black text-emerald-700 font-mono">
                  {dashboardData?.daily_attendance_pct ?? '—'}
                </span>
              </div>
              {studentExceptions.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  {isHindi ? 'कोई उपस्थिति अपवाद नहीं' : 'No attendance exceptions logged'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {studentExceptions.map((ex) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border border-border bg-white"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">{ex.student}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{ex.class} · {ex.alert}</p>
                      </div>
                      <VFBadge variant={ex.severity === 'danger' ? 'danger' : 'warning'} className="rounded-[3px] text-[10px] shrink-0">
                        {ex.severity === 'danger' ? (isHindi ? 'गंभीर' : 'Alert') : (isHindi ? 'ध्यान' : 'Note')}
                      </VFBadge>
                    </div>
                  ))}
                </div>
              )}
            </VFCard>
          )}

          {/* Students & Teachers (matches Sidebar labels) */}
          {canAccessRoute('/students', role, responsibilities) && isModuleEnabled('students') && (
            <VFCard
              title={
                <div className="flex items-center gap-2 min-w-0">
                  <GraduationCap className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">{t('nav.students')}</span>
                </div>
              }
              headerClassName="py-2 px-3 shrink-0"
              className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[180px] lg:min-h-0 h-full"
              bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2"
              actions={
                <Link to="/students" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
                  {isHindi ? 'खोलें' : 'Open'}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              }
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="p-3 rounded-[4px] border border-border bg-slate-50/70">
                  <p className="text-[11px] font-semibold text-muted-foreground">{t('nav.students')}</p>
                  <p className="text-xl font-black text-foreground font-mono mt-0.5">
                    {dashboardData ? dashboardData.total_students.toLocaleString('en-IN') : '—'}
                  </p>
                </div>
                <div className="p-3 rounded-[4px] border border-border bg-slate-50/70">
                  <p className="text-[11px] font-semibold text-muted-foreground">{t('nav.academics')}</p>
                  <p className="text-xl font-black text-foreground font-mono mt-0.5">
                    {dashboardData ? dashboardData.total_classes : '—'}
                  </p>
                </div>
              </div>
              {canAccessRoute('/teachers', role, responsibilities) && isModuleEnabled('teachers') && (
                <Link
                  to="/teachers"
                  className="flex items-center justify-between px-3 py-2.5 rounded-[4px] border border-border bg-white hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Users className="h-4 w-4 text-cyan-600 shrink-0" />
                    <span className="text-xs font-bold text-foreground truncate">{t('nav.teachers')}</span>
                  </div>
                  <VFBadge variant="secondary" className="rounded-[3px] font-mono text-[10px]">
                    {dashboardData ? `${dashboardData.active_staff ?? dashboardData.total_staff}/${dashboardData.total_staff}` : '—'}
                  </VFBadge>
                </Link>
              )}
            </VFCard>
          )}

          {/* Admissions (matches Sidebar label) */}
          {canAccessRoute('/admissions', role, responsibilities) && isModuleEnabled('admissions') && (
            <VFCard
              title={
                <div className="flex items-center gap-2 min-w-0">
                  <UserPlus className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">{t('nav.admissions')}</span>
                </div>
              }
              headerClassName="py-2 px-3 shrink-0"
              className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[180px] lg:min-h-0 h-full"
              bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2"
              actions={
                <Link to="/admissions" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
                  {isHindi ? 'खोलें' : 'Open'}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              }
            >
              <div className="flex items-center justify-between px-3 py-2.5 rounded-[4px] border border-border bg-slate-50/70">
                <span className="text-xs font-semibold text-foreground">{isHindi ? 'लंबित आवेदन' : 'Pending Applications'}</span>
                <VFBadge variant={(dashboardData?.pending_admissions ?? 0) > 0 ? 'warning' : 'success'} className="rounded-[3px] font-mono text-xs">
                  {dashboardData ? dashboardData.pending_admissions : '—'}
                </VFBadge>
              </div>
              {canAccessRoute('/complaints', role, responsibilities) && isModuleEnabled('complaints') && (
                <Link
                  to="/complaints"
                  className="flex items-center justify-between px-3 py-2.5 rounded-[4px] border border-border bg-white hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquareWarning className="h-4 w-4 text-rose-600 shrink-0" />
                    <span className="text-xs font-bold text-foreground truncate">{t('nav.complaints')}</span>
                  </div>
                  <VFBadge variant={(dashboardData?.open_grievances ?? 0) > 0 ? 'danger' : 'success'} className="rounded-[3px] font-mono text-[10px]">
                    {dashboardData ? `${dashboardData.open_grievances} open` : '—'}
                  </VFBadge>
                </Link>
              )}
            </VFCard>
          )}

          {/* Finance (matches Sidebar label) */}
          {canAccessRoute('/finance', role, responsibilities) && isModuleEnabled('finance') && (
            <VFCard
              title={
                <div className="flex items-center gap-2 min-w-0">
                  <Wallet className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">{t('nav.finance')}</span>
                </div>
              }
              headerClassName="py-2 px-3 shrink-0"
              className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-[180px] lg:min-h-0 h-full"
              bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2"
              actions={
                <Link to="/finance" className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1 shrink-0">
                  {isHindi ? 'खोलें' : 'Open'}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              }
            >
              <div className="flex items-center justify-between px-3 py-2.5 rounded-[4px] border border-border bg-slate-50/70">
                <span className="text-xs font-semibold text-foreground">{isHindi ? 'शुल्क संग्रह स्थिति' : 'Collection Status'}</span>
                <VFBadge variant="secondary" className="rounded-[3px] text-xs font-mono">
                  {dashboardData?.fee_collection_status || '—'}
                </VFBadge>
              </div>
              {canAccessRoute('/reports', role, responsibilities) && isModuleEnabled('reports') && (
                <Link
                  to="/reports"
                  className="flex items-center justify-between px-3 py-2.5 rounded-[4px] border border-border bg-white hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-sky-600 shrink-0" />
                    <span className="text-xs font-bold text-foreground truncate">{t('nav.reports')}</span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </Link>
              )}
            </VFCard>
          )}
        </div>

        <NotificationsPanel isHindi={isHindi} onViewAll={() => setIsAllNotifsOpen(true)} />
      </div>

      <AllNotificationsDialog
        isOpen={isAllNotifsOpen}
        onClose={() => setIsAllNotifsOpen(false)}
        isHindi={isHindi}
      />
    </VFPageContainer>
  );
}
