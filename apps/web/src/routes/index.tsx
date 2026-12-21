import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'framer-motion';
import {
  VFPageContainer,
  VFStatCard,
  VFCard,
  VFButton,
  VFDialog,
  cn,
} from '@vidyafloww/ui';
import {
  Users,
  GraduationCap,
  CalendarCheck,
  FileText,
  SlidersHorizontal,
  Calendar,
  School,
  BookOpenCheck,
  BookMarked,
  BarChart3,
  MessageSquareWarning,
  FileSpreadsheet,
  Settings,
  LucideIcon,
  Shield,
  BookOpen,
  Award,
  Building2,
  Bell,
  CheckCircle2,
  AlertCircle,
  Info,
  Vote,
} from 'lucide-react';
import {
  useGlobalStore,
  DEFAULT_DASHBOARD_KPIS,
} from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS, canAccessRoute } from '@vidyafloww/constants';
import { apiClient } from '@vidyafloww/api';
import { FamilyDashboard } from '../pages/FamilyDashboard';

export const Route = createFileRoute('/')({
  component: DashboardPage,
});

type ShortcutAccent =
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'cyan'
  | 'amber'
  | 'indigo'
  | 'pink'
  | 'teal'
  | 'rose'
  | 'sky'
  | 'orange';

const SHORTCUT_ACCENT_STYLES: Record<
  ShortcutAccent,
  {
    glow: string;
    cardHover: string;
    plate: string;
    icon: string;
    titleHover: string;
  }
> = {
  blue: {
    glow: 'rgba(59, 130, 246, 0.12)',
    cardHover: 'hover:border-blue-300',
    plate:
      'bg-gradient-to-b from-blue-50 to-blue-100/60 border-blue-200/90 group-hover/shortcut:border-blue-300 group-hover/shortcut:bg-blue-100/80 shadow-xs',
    icon: 'text-blue-600 group-hover/shortcut:text-blue-700',
    titleHover: 'group-hover/shortcut:text-blue-700',
  },
  emerald: {
    glow: 'rgba(16, 185, 129, 0.12)',
    cardHover: 'hover:border-emerald-300',
    plate:
      'bg-gradient-to-b from-emerald-50 to-emerald-100/60 border-emerald-200/90 group-hover/shortcut:border-emerald-300 group-hover/shortcut:bg-emerald-100/80 shadow-xs',
    icon: 'text-emerald-600 group-hover/shortcut:text-emerald-700',
    titleHover: 'group-hover/shortcut:text-emerald-700',
  },
  violet: {
    glow: 'rgba(139, 92, 246, 0.12)',
    cardHover: 'hover:border-violet-300',
    plate:
      'bg-gradient-to-b from-violet-50 to-violet-100/60 border-violet-200/90 group-hover/shortcut:border-violet-300 group-hover/shortcut:bg-violet-100/80 shadow-xs',
    icon: 'text-violet-600 group-hover/shortcut:text-violet-700',
    titleHover: 'group-hover/shortcut:text-violet-700',
  },
  cyan: {
    glow: 'rgba(6, 182, 212, 0.12)',
    cardHover: 'hover:border-cyan-300',
    plate:
      'bg-gradient-to-b from-cyan-50 to-cyan-100/60 border-cyan-200/90 group-hover/shortcut:border-cyan-300 group-hover/shortcut:bg-cyan-100/80 shadow-xs',
    icon: 'text-cyan-600 group-hover/shortcut:text-cyan-700',
    titleHover: 'group-hover/shortcut:text-cyan-700',
  },
  amber: {
    glow: 'rgba(245, 158, 11, 0.12)',
    cardHover: 'hover:border-amber-300',
    plate:
      'bg-gradient-to-b from-amber-50 to-amber-100/60 border-amber-200/90 group-hover/shortcut:border-amber-300 group-hover/shortcut:bg-amber-100/80 shadow-xs',
    icon: 'text-amber-600 group-hover/shortcut:text-amber-700',
    titleHover: 'group-hover/shortcut:text-amber-700',
  },
  indigo: {
    glow: 'rgba(99, 102, 241, 0.12)',
    cardHover: 'hover:border-indigo-300',
    plate:
      'bg-gradient-to-b from-indigo-50 to-indigo-100/60 border-indigo-200/90 group-hover/shortcut:border-indigo-300 group-hover/shortcut:bg-indigo-100/80 shadow-xs',
    icon: 'text-indigo-600 group-hover/shortcut:text-indigo-700',
    titleHover: 'group-hover/shortcut:text-indigo-700',
  },
  pink: {
    glow: 'rgba(236, 72, 153, 0.12)',
    cardHover: 'hover:border-pink-300',
    plate:
      'bg-gradient-to-b from-pink-50 to-pink-100/60 border-pink-200/90 group-hover/shortcut:border-pink-300 group-hover/shortcut:bg-pink-100/80 shadow-xs',
    icon: 'text-pink-600 group-hover/shortcut:text-pink-700',
    titleHover: 'group-hover/shortcut:text-pink-700',
  },
  teal: {
    glow: 'rgba(20, 184, 166, 0.12)',
    cardHover: 'hover:border-teal-300',
    plate:
      'bg-gradient-to-b from-teal-50 to-teal-100/60 border-teal-200/90 group-hover/shortcut:border-teal-300 group-hover/shortcut:bg-teal-100/80 shadow-xs',
    icon: 'text-teal-600 group-hover/shortcut:text-teal-700',
    titleHover: 'group-hover/shortcut:text-teal-700',
  },
  rose: {
    glow: 'rgba(244, 63, 94, 0.12)',
    cardHover: 'hover:border-rose-300',
    plate:
      'bg-gradient-to-b from-rose-50 to-rose-100/60 border-rose-200/90 group-hover/shortcut:border-rose-300 group-hover/shortcut:bg-rose-100/80 shadow-xs',
    icon: 'text-rose-600 group-hover/shortcut:text-rose-700',
    titleHover: 'group-hover/shortcut:text-rose-700',
  },
  sky: {
    glow: 'rgba(14, 165, 233, 0.12)',
    cardHover: 'hover:border-sky-300',
    plate:
      'bg-gradient-to-b from-sky-50 to-sky-100/60 border-sky-200/90 group-hover/shortcut:border-sky-300 group-hover/shortcut:bg-sky-100/80 shadow-xs',
    icon: 'text-sky-600 group-hover/shortcut:text-sky-700',
    titleHover: 'group-hover/shortcut:text-sky-700',
  },
  orange: {
    glow: 'rgba(249, 115, 22, 0.12)',
    cardHover: 'hover:border-orange-300',
    plate:
      'bg-gradient-to-b from-orange-50 to-orange-100/60 border-orange-200/90 group-hover/shortcut:border-orange-300 group-hover/shortcut:bg-orange-100/80 shadow-xs',
    icon: 'text-orange-600 group-hover/shortcut:text-orange-700',
    titleHover: 'group-hover/shortcut:text-orange-700',
  },
};

export interface ShortcutAction {
  id: string;
  label: string;
  hindiLabel: string;
  desc: string;
  hindiDesc: string;
  route: string;
  icon: LucideIcon;
  accent: ShortcutAccent;
}

const FIXED_SHORTCUTS: ShortcutAction[] = [
  {
    id: 'students',
    label: 'Students',
    hindiLabel: 'स्टूडेंट डायरेक्टरी',
    desc: 'Directory & Profiles',
    hindiDesc: 'डॉक्यूमेंट्स & प्रोफाइल्स',
    route: '/students',
    icon: GraduationCap,
    accent: 'blue',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    hindiLabel: 'डेली अटेंडेंस',
    desc: 'Roll Call & Biometrics',
    hindiDesc: 'बायोमेट्रिक & रजिस्टर',
    route: '/attendance',
    icon: CalendarCheck,
    accent: 'emerald',
  },
  {
    id: 'timetable',
    label: 'Timetable',
    hindiLabel: 'टाइमटेबल',
    desc: 'Schedules & Periods',
    hindiDesc: 'शेड्यूल्स & पीरियड्स',
    route: '/timetable',
    icon: Calendar,
    accent: 'violet',
  },
  {
    id: 'teachers',
    label: 'Teachers',
    hindiLabel: 'टीचर्स & फैकल्टी',
    desc: 'Faculty & Roster',
    hindiDesc: 'वर्कलोड & रोस्टर',
    route: '/teachers',
    icon: Users,
    accent: 'cyan',
  },
  {
    id: 'academics',
    label: 'Academics',
    hindiLabel: 'अकादमिक्स',
    desc: 'Curriculum & Classes',
    hindiDesc: 'करिकुलम & क्लासेज',
    route: '/academics',
    icon: School,
    accent: 'amber',
  },
  {
    id: 'teaching',
    label: 'Teaching',
    hindiLabel: 'शिक्षण योजना',
    desc: 'Lesson Plans & Pacing',
    hindiDesc: 'पाठ योजना व पेसिंग',
    route: '/teaching',
    icon: BookOpenCheck,
    accent: 'indigo',
  },
  {
    id: 'homework',
    label: 'Homework',
    hindiLabel: 'होमवर्क',
    desc: 'Assignments & Review',
    hindiDesc: 'असाइनमेंट्स & रिव्यू',
    route: '/homework',
    icon: BookMarked,
    accent: 'pink',
  },
  {
    id: 'statistics',
    label: 'Statistics',
    hindiLabel: 'स्टैटिस्टिक्स & एनालिटिक्स',
    desc: 'Analytics & Insights',
    hindiDesc: 'एनालिटिक्स & इनसाइट्स',
    route: '/statistics',
    icon: BarChart3,
    accent: 'teal',
  },
  {
    id: 'complaints',
    label: 'Complaints',
    hindiLabel: 'शिकायत निवारण',
    desc: 'Grievance & Tickets',
    hindiDesc: 'शिकायतें व निवारण',
    route: '/complaints',
    icon: MessageSquareWarning,
    accent: 'rose',
  },
  {
    id: 'surveys',
    label: 'Surveys',
    hindiLabel: 'सर्वेक्षण',
    desc: 'Feedback & Polls',
    hindiDesc: 'फीडबैक व कम्युनिटी पोल',
    route: '/surveys',
    icon: Vote,
    accent: 'indigo',
  },
  {
    id: 'reports',
    label: 'Reports',
    hindiLabel: 'रिपोर्ट्स',
    desc: 'Analytics & Audits',
    hindiDesc: 'एनालिटिक्स & ऑडिट्स',
    route: '/reports',
    icon: FileSpreadsheet,
    accent: 'sky',
  },
  {
    id: 'settings',
    label: 'Settings',
    hindiLabel: 'सेटिंग्स',
    desc: 'System & Branding',
    hindiDesc: 'सिस्टम & ब्रांडिंग',
    route: '/settings',
    icon: Settings,
    accent: 'orange',
  },
];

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

export function DashboardPage() {
  const role = useGlobalStore(s => s.activeMembership?.user_type ?? s.currentUser?.user_type);
  const membership = useGlobalStore(s => s.activeMembership);
  const branch = useGlobalStore(s => s.activeBranchId);
  if (role === 'PARENT' || role === 'STUDENT') return <FamilyDashboard key={membership?.id} />;
  if (role === 'STAFF' || !membership?.school_id) return <WorkspaceDashboard staff={role === 'STAFF'} />;
  return <SchoolDashboard key={`${membership.id}:${branch ?? ''}`} />;
}

function WorkspaceDashboard({ staff }: { staff: boolean }) {
  const { t, lang } = useTranslation();
  const routes = staff
    ? [
        ['/timetable', 'nav.timetable'] as const,
        ['/attendance', 'nav.attendance'] as const,
        ['/teaching', 'nav.teaching'] as const,
        ['/homework', 'nav.homework'] as const,
        ['/tasks', 'nav.tasks'] as const,
        ['/leave', 'nav.leave'] as const,
      ]
    : [
        ['/license', 'nav.license'] as const,
        ['/settings', 'nav.settings'] as const,
        ['/security', 'nav.security'] as const,
        ['/audit', 'nav.audit'] as const,
      ];
  const { currentUser, activeMembership, responsibilities } = useGlobalStore();
  const role = activeMembership?.user_type ?? currentUser?.user_type;
  return (
    <VFPageContainer className="space-y-4">
      <h1 className="text-xl font-bold">
        {staff ? (lang === 'hi' ? 'स्टाफ डैशबोर्ड' : 'Staff dashboard') :
          (lang === 'hi' ? 'प्लेटफ़ॉर्म डैशबोर्ड' : 'Platform dashboard')}
      </h1>
      <div className="grid grid-cols-3 gap-3">
        {routes.filter(([path]) => canAccessRoute(path, role, responsibilities)).map(([path, label]) => (
          <Link key={path} to={path} className="rounded-[4px] border border-border bg-card p-4 font-medium hover:bg-muted">
            {t(label)}
          </Link>
        ))}
      </div>
    </VFPageContainer>
  );
}

function SchoolDashboard() {
  const {
    dashboardKpiOrder,
    dashboardShortcuts,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    schoolProfile,
    activeSession,
    currentUser,
    activeMembership,
    responsibilities,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const navigate = useNavigate();
  const isHindi = lang === 'hi';
  const [isAllNotifsOpen, setIsAllNotifsOpen] = React.useState(false);

  React.useEffect(() => {
    document.title = t('page.dashboard') + ' \u2013 VidyaFloww';
  }, [t]);

  const [logoError, setLogoError] = React.useState(false);
  React.useEffect(() => {
    setLogoError(false);
  }, [schoolProfile.customLogoUrl]);

  // Fixed-height orange hero card with continuous unidirectional right-to-left inner scrolling
  const [activeTopSlide, setActiveTopSlide] = React.useState<'welcome' | 'stats'>('welcome');

  React.useEffect(() => {
    const timer = setInterval(() => {
      setActiveTopSlide((prev) => (prev === 'welcome' ? 'stats' : 'welcome'));
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const renderSchoolLogo = (preset?: string) => {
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
  };

  // KPI order array
  const currentKpis = React.useMemo(() => {
    return dashboardKpiOrder && dashboardKpiOrder.length === 4
      ? dashboardKpiOrder
      : DEFAULT_DASHBOARD_KPIS;
  }, [dashboardKpiOrder]);

  // Live executive command dashboard data from Django backend (/api/v1/analytics/dashboard/)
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
    fetchDashboardKpis();
  }, [fetchDashboardKpis]);

  // Live attendance exceptions mapped from backend response
  const studentExceptions = React.useMemo(() => {
    const rows = dashboardData?.attendance_exceptions ?? [];
    return rows.map((ex) => ({
      student: ex.student,
      class: `Class ${ex.class_section}${ex.roll_number ? ` · Roll #${ex.roll_number}` : ''}`,
      alert: ex.remarks,
      severity: ex.severity,
    }));
  }, [dashboardData]);

  // Pure notifications feed sorted newest first
  const sortedNotifications = React.useMemo(
    () => [...notifications].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [notifications]
  );

  const unreadNotifCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const visibleShortcuts = React.useMemo(() => {
    const activeUserType = activeMembership?.user_type || currentUser?.user_type || null;
    const base =
      !dashboardShortcuts || dashboardShortcuts.length === 0
        ? FIXED_SHORTCUTS
        : (() => {
            const ordered = dashboardShortcuts
              .map((id) => FIXED_SHORTCUTS.find((s) => s.id === id))
              .filter((s): s is ShortcutAction => Boolean(s));
            return ordered.length > 0 ? ordered : FIXED_SHORTCUTS;
          })();
    return base.filter((action) => canAccessRoute(action.route, activeUserType, responsibilities));
  }, [dashboardShortcuts, activeMembership, currentUser, responsibilities]);

  // Render individual KPI Card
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
        title: t('dashboard.totalStudents'),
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
        title: t('dashboard.totalTeachers'),
        value: dashboardData ? `${staffCount}` : '—',
        icon: <GraduationCap className="h-5 w-5" />,
        trend: 'up',
        trendLabel: dashboardData ? `${coverage} faculty` : fallbackLabel,
        accentColor: 'cyan',
      };
    } else if (kpiId === 'attendance') {
      kpiProps = {
        title: t('dashboard.todayAttendance'),
        value: dashboardData?.daily_attendance_pct ?? '—',
        icon: <CalendarCheck className="h-5 w-5" />,
        trend: 'up',
        trendLabel: dashboardData ? `${studentExceptions.length} exceptions logged` : fallbackLabel,
        accentColor: 'emerald',
      };
    } else if (kpiId === 'admissions') {
      kpiProps = {
        title: t('dashboard.newAdmissions'),
        value: dashboardData ? String(dashboardData.pending_admissions) : '—',
        icon: <FileText className="h-5 w-5" />,
        trend: 'neutral',
        trendLabel: dashboardData ? `${dashboardData.open_grievances} open grievances` : fallbackLabel,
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

  const renderNotifIcon = (type: 'success' | 'error' | 'warning' | 'info') => {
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
  };

  return (
    <VFPageContainer>
      {/* ── PERMANENT FIXED-HEIGHT ORANGE CARD WITH CONTINUOUS INNER SCROLLING ── */}
      <div className="w-full relative">
        <div className="w-full relative overflow-hidden rounded-[4px] border border-orange-500/40 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-600 px-4 py-3 shadow-md shadow-orange-950/20 text-white">
          {/* Subtle ambient light glow */}
          <div
            className="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full blur-3xl opacity-25 z-0"
            style={{
              background: 'radial-gradient(circle, rgba(255, 255, 255, 0.5) 0%, transparent 70%)',
            }}
            aria-hidden="true"
          />

          {/* Locked identical height viewport so both slides match pixel-for-pixel */}
          <div className="relative z-10 w-full h-[80px] overflow-hidden">
            <AnimatePresence initial={false}>
              {activeTopSlide === 'welcome' ? (
                <motion.div
                  key="welcome-slide"
                  initial={{ x: '100%' }}
                  animate={{ x: '0%' }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0 w-full h-full flex items-center justify-between gap-3"
                >
                  {/* Left: School Logo, Name & Tagline */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-[4px] bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                      {schoolProfile.customLogoUrl && !logoError ? (
                        <img
                          src={schoolProfile.customLogoUrl}
                          alt={schoolProfile.name}
                          onError={() => setLogoError(true)}
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        renderSchoolLogo(schoolProfile.logoPreset)
                      )}
                    </div>

                    <div className="min-w-0">
                      <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-white tracking-tight leading-snug truncate">
                        {schoolProfile.name}
                      </h1>

                      {schoolProfile.tagline && (
                        <p className="text-xs sm:text-[13px] text-orange-100 font-medium leading-snug truncate mt-0.5">
                          {schoolProfile.tagline}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Academic Date & Live Time */}
                  <LiveClock isHindi={isHindi} />
                </motion.div>
              ) : (
                <motion.div
                  key="stats-slide"
                  initial={{ x: '100%' }}
                  animate={{ x: '0%' }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0 w-full h-full grid grid-cols-4 gap-2.5 sm:gap-3 items-stretch"
                >
                  {currentKpis.map((kpiId) => renderKpiCard(kpiId))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Continuous bottom auto-scroll progress indicator */}
          <motion.div
            key={activeTopSlide}
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 4, ease: 'linear' }}
            style={{ transformOrigin: 'left' }}
            className="absolute bottom-0 inset-x-0 h-[2px] bg-white/70 pointer-events-none"
          />
        </div>

        {/* Slider Dots — centered inside the exact 10px/12px section gap */}
        <div className="absolute inset-x-0 top-full h-2.5 sm:h-3 flex items-center justify-center gap-1.5 z-10">
          <button
            type="button"
            onClick={() => setActiveTopSlide('welcome')}
            aria-label={isHindi ? 'स्कूल वेलकम बैनर दिखाएं' : 'Show school welcome banner'}
            title={isHindi ? 'स्कूल वेलकम बैनर' : 'School Welcome Banner'}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
              activeTopSlide === 'welcome'
                ? 'w-5 bg-primary'
                : 'w-1.5 bg-slate-300 hover:bg-slate-400'
            )}
          />
          <button
            type="button"
            onClick={() => setActiveTopSlide('stats')}
            aria-label={isHindi ? 'लाइव स्टैट्स दिखाएं' : 'Show live KPI stats'}
            title={isHindi ? 'लाइव स्टैट्स' : 'Live KPI Stats'}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
              activeTopSlide === 'stats'
                ? 'w-5 bg-primary'
                : 'w-1.5 bg-slate-300 hover:bg-slate-400'
            )}
          />
        </div>
      </div>

      {/* ── MAIN CONTENT: QUICK ACTIONS (75%) + FIXED 25% NOTIFICATIONS PANEL ── */}
      <div className="flex flex-col lg:flex-row gap-2.5 sm:gap-3 items-stretch">
        {/* LEFT: Quick Actions Hub — 75% width */}
        <div className="w-full lg:w-[75%] flex-[3] min-w-0">
          <VFCard
            title={isHindi ? 'क्विक एक्शंस हब (Quick Actions)' : 'Quick Management Actions'}
            headerClassName="py-2 px-3"
            className="border-border/80 bg-card shadow-xs rounded-[4px]"
            bodyClassName="p-2"
            actions={
              <Link to="/shortcuts">
                <VFButton
                  size="icon"
                  variant="outline"
                  className="h-7 w-7 bg-white hover:bg-slate-50 text-foreground border-border cursor-pointer shadow-xs rounded-[4px]"
                  title={t('action.edit')}
                  aria-label={t('action.edit')}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-foreground" />
                </VFButton>
              </Link>
            }
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
              {visibleShortcuts.map((action) => {
                const Icon = action.icon;
                const style = SHORTCUT_ACCENT_STYLES[action.accent];
                return (
                  <Link
                    key={action.id}
                    to={action.route}
                    className={cn(
                      'aspect-square relative overflow-hidden p-2 rounded-[4px] border border-border bg-white hover:bg-slate-50/90 transition-all duration-200 flex flex-col items-center justify-center gap-2 text-center group/shortcut shadow-xs hover:shadow-md cursor-pointer',
                      style.cardHover
                    )}
                  >
                    <div
                      className="absolute inset-0 pointer-events-none transition-opacity duration-300 opacity-35 group-hover/shortcut:opacity-80"
                      style={{
                        background: `radial-gradient(circle at 50% 38%, ${style.glow} 0%, rgba(255, 255, 255, 0) 68%)`,
                      }}
                    />

                    <div
                      className={cn(
                        'relative z-1 w-11 h-11 sm:w-12 sm:h-12 rounded-[4px] border flex items-center justify-center transition-all duration-200 group-hover/shortcut:-translate-y-0.5 shrink-0',
                        style.plate
                      )}
                    >
                      <Icon className={cn('w-5 h-5 sm:w-6 sm:h-6 transition-colors shrink-0', style.icon)} strokeWidth={2} />
                    </div>

                    <p className={cn('relative z-1 w-full text-xs font-extrabold text-foreground transition-colors leading-tight truncate px-1', style.titleHover)}>
                      {isHindi ? action.hindiLabel : action.label}
                    </p>
                  </Link>
                );
              })}
            </div>
          </VFCard>
        </div>

        {/* RIGHT: Permanent Fixed 25% Notifications Panel */}
        <div className="w-full lg:w-[25%] flex-[1] min-w-0 relative">
          <div className="lg:absolute lg:inset-0 flex flex-col">
            <VFCard
              title={
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate">
                    {isHindi ? 'नोटिफिकेशन्स' : 'Notifications'}
                  </span>
                  {unreadNotifCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-[3px] bg-primary/15 border border-primary/30 text-primary text-[10px] font-bold font-mono leading-none shrink-0">
                      {unreadNotifCount}
                    </span>
                  )}
                </div>
              }
              headerClassName="py-2 px-3"
              className="rounded-[4px] border-border/80 bg-card shadow-xs flex flex-col flex-1 h-full min-h-0 max-h-[500px] lg:max-h-none"
              bodyClassName="p-2 flex flex-col flex-1 min-h-0 overflow-hidden"
              actions={
                <button
                  type="button"
                  onClick={() => setIsAllNotifsOpen(true)}
                  className="h-7 px-2.5 rounded-[4px] bg-white hover:bg-slate-50 border border-border text-[11px] font-bold text-primary hover:text-orange-700 flex items-center justify-center transition-colors cursor-pointer shadow-xs"
                >
                  {isHindi ? 'सभी देखें' : 'View All'}
                </button>
              }
            >
              {/* Scrollable Pure Notifications List */}
              <div
                className="space-y-2 overflow-y-auto flex-1 min-h-0 lg:h-0 max-h-[380px] lg:max-h-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
                {sortedNotifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full py-10 text-center text-xs text-muted-foreground px-2">
                    <Bell className="h-5 w-5 text-primary/60 mb-1.5" />
                    <p className="font-bold text-foreground">
                      {isHindi ? 'कोई नया नोटिफिकेशन नहीं' : 'All Caught Up'}
                    </p>
                  </div>
                ) : (
                  sortedNotifications.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (!item.read) markNotificationRead(item.id);
                        if (item.actionUrl) {
                          navigate({ to: item.actionUrl as '/' });
                        }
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
        </div>
      </div>

      {/* View All Notifications Modal */}
      <VFDialog
        isOpen={isAllNotifsOpen}
        onClose={() => setIsAllNotifsOpen(false)}
        title={isHindi ? 'सभी नोटिफिकेशन्स' : 'All Notifications'}
        className="max-w-lg"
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
              <VFButton
                size="sm"
                className="rounded-[4px]"
                onClick={() => setIsAllNotifsOpen(false)}
              >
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
                    setIsAllNotifsOpen(false);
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
      </VFDialog>
    </VFPageContainer>
  );
}
