import * as React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { motion, AnimatePresence } from 'framer-motion';
import {
  VFPageContainer,
  VFStatCard,
  VFCard,
  VFButton,
  VFBadge,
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
  ListChecks,
  CalendarOff,
  ClipboardCheck,
  MonitorCheck,
  Megaphone,
  Library,
  Wallet,
  ShoppingCart,
  Package,
  Clock,
  ArrowRight,
  Key,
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
  {
    id: 'tasks',
    label: 'Tasks',
    hindiLabel: 'कार्य सूची',
    desc: 'Daily To-Do & Follow-ups',
    hindiDesc: 'दैनिक कार्य व फॉलो-अप',
    route: '/tasks',
    icon: ListChecks,
    accent: 'teal',
  },
  {
    id: 'leave',
    label: 'Leave',
    hindiLabel: 'अवकाश',
    desc: 'Leave Requests & Status',
    hindiDesc: 'अवकाश आवेदन व स्थिति',
    route: '/leave',
    icon: CalendarOff,
    accent: 'amber',
  },
  {
    id: 'examinations',
    label: 'Examinations',
    hindiLabel: 'परीक्षाएं',
    desc: 'Cycles & Marks Entry',
    hindiDesc: 'परीक्षा चक्र व अंक',
    route: '/examinations',
    icon: ClipboardCheck,
    accent: 'violet',
  },
  {
    id: 'online-exams',
    label: 'Online Exams',
    hindiLabel: 'ऑनलाइन परीक्षा',
    desc: 'Tests & Question Bank',
    hindiDesc: 'टेस्ट व प्रश्न बैंक',
    route: '/online-exams',
    icon: MonitorCheck,
    accent: 'cyan',
  },
  {
    id: 'communication',
    label: 'Communication',
    hindiLabel: 'संवाद',
    desc: 'Circulars & Notices',
    hindiDesc: 'परिपत्र व सूचनाएं',
    route: '/communication',
    icon: Megaphone,
    accent: 'blue',
  },
  {
    id: 'library',
    label: 'Library',
    hindiLabel: 'पुस्तकालय',
    desc: 'Books & Circulation',
    hindiDesc: 'पुस्तकें व निर्गम',
    route: '/library',
    icon: Library,
    accent: 'emerald',
  },
  {
    id: 'finance',
    label: 'Finance',
    hindiLabel: 'वित्त एवं शुल्क',
    desc: 'Fees & Receipts',
    hindiDesc: 'शुल्क व रसीदें',
    route: '/finance',
    icon: Wallet,
    accent: 'orange',
  },
  {
    id: 'purchasing',
    label: 'Purchasing',
    hindiLabel: 'खरीद',
    desc: 'Stock & Indents',
    hindiDesc: 'स्टॉक व इंडेंट',
    route: '/purchasing',
    icon: ShoppingCart,
    accent: 'rose',
  },
  {
    id: 'operations',
    label: 'Operations',
    hindiLabel: 'संचालन',
    desc: 'Inventory & Campus Ops',
    hindiDesc: 'इन्वेंटरी व परिसर कार्य',
    route: '/operations',
    icon: Package,
    accent: 'sky',
  },
  {
    id: 'license',
    label: 'License',
    hindiLabel: 'लाइसेंस',
    desc: 'Plan & Billing',
    hindiDesc: 'प्लान व बिलिंग',
    route: '/license',
    icon: Key,
    accent: 'indigo',
  },
  {
    id: 'security',
    label: 'Security',
    hindiLabel: 'सुरक्षा',
    desc: 'Policies & RBAC',
    hindiDesc: 'नीतियाँ व अधिकार',
    route: '/security',
    icon: Shield,
    accent: 'rose',
  },
  {
    id: 'audit',
    label: 'Audit',
    hindiLabel: 'ऑडिट लॉग',
    desc: 'Compliance Events',
    hindiDesc: 'कंप्लायंस इवेंट्स',
    route: '/audit',
    icon: FileText,
    accent: 'sky',
  },
];

const STAFF_DEFAULT_SHORTCUT_IDS = [
  'timetable',
  'attendance',
  'teaching',
  'homework',
  'tasks',
  'leave',
  'students',
  'academics',
  'surveys',
  'examinations',
  'online-exams',
  'communication',
  'library',
  'finance',
  'purchasing',
  'operations',
];

const PLATFORM_DEFAULT_SHORTCUT_IDS = [
  'license',
  'settings',
  'security',
  'audit',
  'statistics',
  'reports',
  'shortcuts',
];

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
              onClick={onViewAll}
              className="h-7 px-2.5 rounded-[4px] bg-white hover:bg-slate-50 border border-border text-[11px] font-bold text-primary hover:text-orange-700 flex items-center justify-center transition-colors cursor-pointer shadow-xs"
            >
              {isHindi ? 'सभी देखें' : 'View All'}
            </button>
          }
        >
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
  );
}

interface AllNotificationsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  isHindi: boolean;
}

function AllNotificationsDialog({ isOpen, onClose, isHindi }: AllNotificationsDialogProps) {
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
    <VFDialog
      isOpen={isOpen}
      onClose={onClose}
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
    </VFDialog>
  );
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

export function DashboardPage() {
  const role = useGlobalStore(s => s.activeMembership?.user_type ?? s.currentUser?.user_type);
  const membership = useGlobalStore(s => s.activeMembership);
  const branch = useGlobalStore(s => s.activeBranchId);
  if (role === 'PARENT' || role === 'STUDENT') return <FamilyDashboard key={membership?.id} />;
  if (role === 'STAFF' || !membership?.school_id) {
    return <WorkspaceDashboard key={`${membership?.id ?? 'anon'}:${branch ?? ''}`} staff={role === 'STAFF'} />;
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
  entry_type?: string;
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
  done: boolean;
}

interface StaffLeaveRow {
  id: string;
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

  const [isAllNotifsOpen, setIsAllNotifsOpen] = React.useState(false);
  const [logoError, setLogoError] = React.useState(false);
  const [activeTopSlide, setActiveTopSlide] = React.useState<'welcome' | 'stats'>('welcome');

  React.useEffect(() => {
    document.title = t('page.dashboard') + ' \u2013 VidyaFloww';
  }, [t]);

  React.useEffect(() => {
    setLogoError(false);
  }, [schoolProfile.customLogoUrl]);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setActiveTopSlide((prev) => (prev === 'welcome' ? 'stats' : 'welcome'));
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  // Live backend data for STAFF workspace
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
      await apiClient.patch(`/api/v1/operations/tasks/${task.id}/`, { done: !task.done });
      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? { ...item, done: !task.done } : item))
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

  const todayPeriods = React.useMemo(() => {
    const exact = timetable
      .filter((r) => (r.day_of_week || '').toLowerCase() === todayName.toLowerCase())
      .sort((a, b) => (a.period_number ?? 99) - (b.period_number ?? 99));
    return exact;
  }, [timetable, todayName]);

  const schedulePreview = React.useMemo(() => {
    if (todayPeriods.length > 0) return { rows: todayPeriods.slice(0, 6), isToday: true };
    const sorted = [...timetable].sort((a, b) => (a.period_number ?? 99) - (b.period_number ?? 99));
    return { rows: sorted.slice(0, 6), isToday: false };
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

  const pendingEvaluations = React.useMemo(
    () =>
      homework.reduce(
        (sum, hw) => sum + Math.max(0, (hw.submitted_count ?? 0) - (hw.evaluated_count ?? 0)),
        0
      ),
    [homework]
  );

  const pendingLeavesCount = React.useMemo(
    () => leaves.filter((l) => l.status === 'pending').length,
    [leaves]
  );
  const approvedLeavesCount = React.useMemo(
    () => leaves.filter((l) => l.status === 'approved').length,
    [leaves]
  );

  const visibleShortcuts = React.useMemo(() => {
    const order = staff ? STAFF_DEFAULT_SHORTCUT_IDS : PLATFORM_DEFAULT_SHORTCUT_IDS;
    const mapped = order
      .map((id) => FIXED_SHORTCUTS.find((s) => s.id === id))
      .filter((s): s is ShortcutAction => Boolean(s));
    const extras = FIXED_SHORTCUTS.filter((s) => !order.includes(s.id));
    return [...mapped, ...extras].filter(
      (action) =>
        canAccessRoute(action.route, role, responsibilities) &&
        (ALWAYS_ENABLED_MODULE_IDS.has(action.id) || !disabledModules.includes(action.id))
    );
  }, [staff, role, responsibilities, disabledModules]);

  const unreadNotifCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const kpiCards = staff
    ? [
        {
          id: 'periods',
          title: isHindi ? 'मेरे पीरियड' : 'Scheduled Periods',
          value: loading ? '—' : String(timetable.length),
          icon: <Calendar className="h-5 w-5" />,
          trend: 'up' as const,
          trendLabel: loading
            ? (isHindi ? 'लोड हो रहा है...' : 'Loading...')
            : `${todayPeriods.length} ${isHindi ? 'आज' : 'today'}`,
          accentColor: 'blue' as const,
          route: '/timetable',
        },
        {
          id: 'homework',
          title: isHindi ? 'सक्रिय होमवर्क' : 'Active Homework',
          value: loading ? '—' : String(activeHomework.length),
          icon: <BookMarked className="h-5 w-5" />,
          trend: pendingEvaluations > 0 ? ('neutral' as const) : ('up' as const),
          trendLabel: loading
            ? (isHindi ? 'लोड हो रहा है...' : 'Loading...')
            : `${pendingEvaluations} ${isHindi ? 'समीक्षा बाकी' : 'to evaluate'}`,
          accentColor: 'cyan' as const,
          route: '/homework',
        },
        {
          id: 'tasks',
          title: isHindi ? 'लंबित कार्य' : 'Pending Tasks',
          value: loading ? '—' : String(pendingTasks.length),
          icon: <ListChecks className="h-5 w-5" />,
          trend: pendingTasks.length === 0 ? ('up' as const) : ('neutral' as const),
          trendLabel: loading
            ? (isHindi ? 'लोड हो रहा है...' : 'Loading...')
            : `${completedTasksCount} ${isHindi ? 'पूर्ण' : 'completed'}`,
          accentColor: 'emerald' as const,
          route: '/tasks',
        },
        {
          id: 'leave',
          title: isHindi ? 'अवकाश आवेदन' : 'Leave Requests',
          value: loading ? '—' : String(pendingLeavesCount),
          icon: <CalendarOff className="h-5 w-5" />,
          trend: 'neutral' as const,
          trendLabel: loading
            ? (isHindi ? 'लोड हो रहा है...' : 'Loading...')
            : `${approvedLeavesCount} ${isHindi ? 'स्वीकृत' : 'approved'}`,
          accentColor: 'purple' as const,
          route: '/leave',
        },
      ]
    : [
        {
          id: 'modules',
          title: isHindi ? 'उपलब्ध मॉड्यूल' : 'Available Modules',
          value: String(visibleShortcuts.length),
          icon: <Shield className="h-5 w-5" />,
          trend: 'up' as const,
          trendLabel: roleLabel,
          accentColor: 'blue' as const,
          route: '/settings',
        },
        {
          id: 'notifications',
          title: isHindi ? 'अपठित सूचनाएं' : 'Unread Alerts',
          value: String(unreadNotifCount),
          icon: <Bell className="h-5 w-5" />,
          trend: 'neutral' as const,
          trendLabel: `${notifications.length} ${isHindi ? 'कुल' : 'total'}`,
          accentColor: 'cyan' as const,
          route: '/audit',
        },
        {
          id: 'session',
          title: isHindi ? 'सक्रिय सत्र' : 'Active Session',
          value: activeSession,
          icon: <Calendar className="h-5 w-5" />,
          trend: 'up' as const,
          trendLabel: isHindi ? 'लाइव' : 'Current',
          accentColor: 'emerald' as const,
          route: '/settings',
        },
        {
          id: 'governance',
          title: isHindi ? 'सुरक्षा व ऑडिट' : 'Security & Audit',
          value: isHindi ? 'सक्रिय' : 'Active',
          icon: <Key className="h-5 w-5" />,
          trend: 'up' as const,
          trendLabel: isHindi ? 'मॉनिटरिंग चालू' : 'Monitoring',
          accentColor: 'purple' as const,
          route: '/security',
        },
      ];

  const heroTitle = staff
    ? (schoolProfile.name || (isHindi ? 'शिक्षक कार्यक्षेत्र' : 'Teacher Workspace'))
    : (isHindi ? 'प्लेटफ़ॉर्म डैशबोर्ड' : 'Platform Governance Console');
  const heroSubtitle = currentUser?.full_name
    ? `${currentUser.full_name} · ${roleLabel}${activeMembership?.school_name ? ` · ${activeMembership.school_name}` : ''}`
    : roleLabel;

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ── PERMANENT FIXED-HEIGHT ORANGE HERO CARD WITH CONTINUOUS INNER SCROLLING ── */}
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
              {activeTopSlide === 'welcome' ? (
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
                      {staff && schoolProfile.customLogoUrl && !logoError ? (
                        <img
                          src={schoolProfile.customLogoUrl}
                          alt={heroTitle}
                          onError={() => setLogoError(true)}
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        renderSchoolLogoPreset(staff ? schoolProfile.logoPreset : 'shield')
                      )}
                    </div>

                    <div className="min-w-0">
                      <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-white tracking-tight leading-snug truncate">
                        {heroTitle}
                      </h1>
                      <p className="text-xs sm:text-[13px] text-orange-100 font-medium leading-snug truncate mt-0.5">
                        {heroSubtitle}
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
                  className="absolute inset-0 w-full h-full grid grid-cols-4 gap-2.5 sm:gap-3 items-stretch"
                >
                  {kpiCards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => navigate({ to: card.route as '/' })}
                      className="relative h-full min-w-0 text-left cursor-pointer"
                    >
                      <VFStatCard
                        title={card.title}
                        value={card.value}
                        icon={card.icon}
                        trend={card.trend}
                        trendLabel={card.trendLabel}
                        accentColor={card.accentColor}
                        showTopBar={false}
                        className="h-full bg-white/95 hover:bg-white border-white/80 hover:border-white rounded-[4px] shadow-sm transition-all"
                      />
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <motion.div
            key={activeTopSlide}
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 4.5, ease: 'linear' }}
            style={{ transformOrigin: 'left' }}
            className="absolute bottom-0 inset-x-0 h-[2px] bg-white/70 pointer-events-none"
          />
        </div>

        {/* Slider Dots */}
        <div className="absolute inset-x-0 top-full h-2.5 sm:h-3 flex items-center justify-center gap-1.5 z-10">
          <button
            type="button"
            onClick={() => setActiveTopSlide('welcome')}
            aria-label={isHindi ? 'वेलकम बैनर दिखाएं' : 'Show welcome banner'}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
              activeTopSlide === 'welcome' ? 'w-5 bg-primary' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
            )}
          />
          <button
            type="button"
            onClick={() => setActiveTopSlide('stats')}
            aria-label={isHindi ? 'लाइव स्टैट्स दिखाएं' : 'Show live stats'}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
              activeTopSlide === 'stats' ? 'w-5 bg-primary' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
            )}
          />
        </div>
      </div>

      {/* ── MAIN CONTENT: LEFT (75% QUICK ACTIONS + DAILY SNAPSHOT) + RIGHT (25% NOTIFICATIONS) ── */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 sm:gap-3 items-stretch overflow-hidden">
        {/* LEFT: 75% width — Quick Actions + Today's Schedule / Pending Work (inner scroll only) */}
        <div className="w-full lg:w-[75%] flex-[3] min-w-0 min-h-0 flex flex-col gap-2.5 sm:gap-3 overflow-hidden">
          <VFCard
            title={
              staff
                ? (isHindi ? 'त्वरित शिक्षण कार्य (Quick Actions)' : 'Quick Teaching Actions')
                : (isHindi ? 'प्लेटफ़ॉर्म नियंत्रण (Quick Actions)' : 'Platform Quick Actions')
            }
            headerClassName="py-2 px-3 shrink-0"
            className={cn(
              'border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-0',
              staff ? 'shrink-0 max-h-[46%]' : 'flex-1'
            )}
            bodyClassName="p-2 flex-1 min-h-0 overflow-y-auto no-scrollbar"
            actions={
              canAccessRoute('/shortcuts', role, responsibilities) ? (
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
              ) : undefined
            }
          >
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
              {visibleShortcuts.map((action) => {
                const Icon = action.icon;
                const style = SHORTCUT_ACCENT_STYLES[action.accent];
                return (
                  <Link
                    key={action.id}
                    to={action.route}
                    className={cn(
                      'relative overflow-hidden py-2.5 px-2 rounded-[4px] border border-border bg-white hover:bg-slate-50/90 transition-all duration-200 flex flex-col items-center justify-center gap-1.5 text-center group/shortcut shadow-xs hover:shadow-sm cursor-pointer',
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
                        'relative z-1 w-9 h-9 rounded-[4px] border flex items-center justify-center transition-all duration-200 group-hover/shortcut:-translate-y-0.5 shrink-0',
                        style.plate
                      )}
                    >
                      <Icon className={cn('w-4 h-4 transition-colors shrink-0', style.icon)} strokeWidth={2} />
                    </div>

                    <p className={cn('relative z-1 w-full text-[11px] font-bold text-foreground transition-colors leading-tight truncate px-0.5', style.titleHover)}>
                      {isHindi ? action.hindiLabel : action.label}
                    </p>
                  </Link>
                );
              })}
            </div>
          </VFCard>

          {/* ── TEACHER DAILY SNAPSHOT: SCHEDULE + PENDING WORK (inner scroll inside each card) ── */}
          {staff && (
            <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-2 gap-2.5 sm:gap-3 items-stretch overflow-hidden">
              {/* My Schedule */}
              <VFCard
                title={
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-primary shrink-0" />
                    <span>
                      {schedulePreview.isToday
                        ? (isHindi ? `आज की कक्षाएँ (${todayName})` : `Today's Classes (${todayName})`)
                        : (isHindi ? 'निर्धारित समय-सारणी' : 'Scheduled Classes')}
                    </span>
                  </div>
                }
                headerClassName="py-2 px-3 shrink-0"
                className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-0 h-full"
                bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar"
                actions={
                  <Link
                    to="/timetable"
                    className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1"
                  >
                    {isHindi ? 'टाइमटेबल खोलें' : 'Open Timetable'}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                }
              >
                {loading ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    {isHindi ? 'समय-सारणी लोड हो रही है...' : 'Loading schedule...'}
                  </p>
                ) : schedulePreview.rows.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground space-y-1">
                    <Calendar className="h-5 w-5 text-slate-400 mx-auto" />
                    <p className="font-semibold text-foreground">
                      {isHindi ? 'कोई कक्षा निर्धारित नहीं' : 'No timetable periods assigned yet'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {schedulePreview.rows.map((row) => (
                      <div
                        key={row.id}
                        className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[4px] border border-border bg-slate-50/70 hover:bg-slate-100/70 transition-colors"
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
                              {row.room_label ? ` · Room ${row.room_label}` : ''}
                              {!schedulePreview.isToday && row.day_of_week ? ` · ${row.day_of_week}` : ''}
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
              </VFCard>

              {/* Pending Work & Evaluations */}
              <VFCard
                title={
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-primary shrink-0" />
                    <span>{isHindi ? 'लंबित कार्य एवं समीक्षा' : 'Pending Work & Reviews'}</span>
                  </div>
                }
                headerClassName="py-2 px-3 shrink-0"
                className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col min-h-0 h-full"
                bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto no-scrollbar"
                actions={
                  <Link
                    to="/tasks"
                    className="text-[11px] font-bold text-primary hover:text-orange-700 inline-flex items-center gap-1"
                  >
                    {isHindi ? 'सभी कार्य' : 'All Tasks'}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                }
              >
                {loading ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    {isHindi ? 'कार्य लोड हो रहे हैं...' : 'Loading pending items...'}
                  </p>
                ) : pendingTasks.length === 0 && activeHomework.length === 0 && pendingLeavesCount === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground space-y-1">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 mx-auto" />
                    <p className="font-semibold text-foreground">
                      {isHindi ? 'कोई लंबित कार्य नहीं' : 'You are all caught up'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeHomework.slice(0, 6).map((hw) => {
                      const awaiting = Math.max(0, (hw.submitted_count ?? 0) - (hw.evaluated_count ?? 0));
                      return (
                        <Link
                          key={hw.id}
                          to="/homework"
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border border-border bg-white hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <BookMarked className="h-3.5 w-3.5 text-pink-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-foreground truncate">
                                {hw.title || hw.assignment_code || 'Homework'}
                              </p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {hw.class_section_label ? `Class ${hw.class_section_label}` : ''}
                                {hw.due_date ? ` · Due ${hw.due_date}` : ''}
                              </p>
                            </div>
                          </div>
                          <VFBadge
                            variant={awaiting > 0 ? 'warning' : 'success'}
                            className="rounded-[3px] text-[10px] shrink-0"
                          >
                            {awaiting > 0
                              ? `${awaiting} ${isHindi ? 'समीक्षा' : 'to grade'}`
                              : `${hw.submitted_count ?? 0}/${hw.total_students ?? 0}`}
                          </VFBadge>
                        </Link>
                      );
                    })}

                    {pendingTasks.slice(0, 6).map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border border-border bg-white"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ListChecks className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-foreground truncate">{task.title}</p>
                            <p className="text-[11px] text-muted-foreground font-mono">{task.due_date}</p>
                          </div>
                        </div>
                        <VFButton
                          size="sm"
                          variant="outline"
                          disabled={togglingTaskId === task.id}
                          onClick={() => void handleToggleTask(task)}
                          className="h-6 px-2 text-[10px] rounded-[3px] shrink-0"
                        >
                          {togglingTaskId === task.id
                            ? '...'
                            : (isHindi ? 'पूर्ण' : 'Done')}
                        </VFButton>
                      </div>
                    ))}

                    {pendingLeavesCount > 0 && (
                      <Link
                        to="/leave"
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CalendarOff className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                          <span className="text-xs font-bold text-amber-900 truncate">
                            {isHindi
                              ? `${pendingLeavesCount} अवकाश आवेदन स्वीकृति हेतु लंबित`
                              : `${pendingLeavesCount} leave request${pendingLeavesCount === 1 ? '' : 's'} pending`}
                          </span>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                      </Link>
                    )}
                  </div>
                )}
              </VFCard>
            </div>
          )}
        </div>

        {/* RIGHT: Permanent Fixed 25% Notifications Panel */}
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
    dashboardShortcuts,
    schoolProfile,
    activeSession,
    currentUser,
    activeMembership,
    responsibilities,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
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

  const schoolDisabledModules = useSchoolDisabledModules(activeMembership?.school_id || 'platform');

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
    return base.filter(
      (action) =>
        canAccessRoute(action.route, activeUserType, responsibilities) &&
        (ALWAYS_ENABLED_MODULE_IDS.has(action.id) || !schoolDisabledModules.includes(action.id))
    );
  }, [dashboardShortcuts, activeMembership, currentUser, responsibilities, schoolDisabledModules]);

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

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ── PERMANENT FIXED-HEIGHT ORANGE CARD WITH CONTINUOUS INNER SCROLLING ── */}
      <div className="w-full relative shrink-0">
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
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 sm:gap-3 items-stretch overflow-hidden">
        {/* LEFT: Quick Actions Hub — 75% width */}
        <div className="w-full lg:w-[75%] flex-[3] min-w-0 min-h-0 flex flex-col">
          <VFCard
            title={isHindi ? 'क्विक एक्शंस हब (Quick Actions)' : 'Quick Management Actions'}
            headerClassName="py-2 px-3 shrink-0"
            className="border-border/80 bg-card shadow-xs rounded-[4px] flex flex-col flex-1 min-h-0"
            bodyClassName="p-2 flex-1 min-h-0 overflow-y-auto no-scrollbar"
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
