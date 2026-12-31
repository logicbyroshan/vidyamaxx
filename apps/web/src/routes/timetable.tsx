import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import {
  TimetableClassSubjectsView,
  TimetableOverviewView,
  TimetableReportsView,
  TimetableSessionView,
  TimetableTeacherLoadView,
  type TimetableView,
} from '../components/timetable/TimetableSubViews';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFSelect,
  VFInput,
  VFDrawer,
  VFTabs,
  VFConfirmDialog,
  cn,
} from '@vidyafloww/ui';
import {
  Clock,
  Download,
  Users,
  BookOpen,
  UserCheck,
  CheckCircle2,
  Plus,
  SlidersHorizontal,
  School,
  Check,
  MapPin,
  UserX,
  FileSpreadsheet,
  Pencil,
  RotateCcw,
  Archive,
  Printer,
  Trash2,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeCsvCell, escapeHtml, printHtmlViaIframe } from '@vidyafloww/utils';
import { showToast } from '../layouts/ToastContainer';
import { hasTeacherTask, useTeacherTasks } from '../hooks/useTeacherTasks';
import Scheduler from '../pages/Scheduler';

export const Route = createFileRoute('/timetable')({
  component: TimetablePage,
});

interface PeriodSlot {
  subject: string;
  teacher: string;
  room: string;
  isLab?: boolean;
}

interface PeriodTiming {
  id: string;
  order: number;
  name: string;
  start: string;
  end: string;
  type: 'Class' | 'Break';
  duration: string;
}

interface ProxySubstitution {
  id: string;
  absentTeacher: string;
  proxyTeacher: string;
  period: string;
  subject: string;
  room: string;
  reason: string;
  status: 'Assigned' | 'Confirmed' | 'Completed';
}

interface FacultyLoad {
  id: string;
  name: string;
  department: string;
  assignedPeriods: number;
  maxPeriods: number;
  freePeriodsToday: string;
  status: 'Optimal' | 'Available' | 'Near Capacity';
}

interface RoomLoad {
  id: string;
  name: string;
  type: string;
  capacity?: number;
  assignedPeriods: number;
  utilizationRate: number;
  currentClass: string;
}

interface TimetableEntryRow {
  class_section_label?: string;
  day_of_week: string;
  period_number: number;
  subject_name: string;
  teacher_name: string;
  room_label: string;
  entry_type: string;
}

const DEFAULT_PERIOD_CONFIG: PeriodTiming[] = [
  { id: '1', order: 1, name: 'Period 1', start: '08:00 AM', end: '08:45 AM', type: 'Class', duration: '45m' },
  { id: '2', order: 2, name: 'Period 2', start: '08:45 AM', end: '09:30 AM', type: 'Class', duration: '45m' },
  { id: '3', order: 3, name: 'Period 3', start: '09:30 AM', end: '10:15 AM', type: 'Class', duration: '45m' },
  { id: '4', order: 4, name: 'Morning Break', start: '10:15 AM', end: '10:30 AM', type: 'Break', duration: '15m' },
  { id: '5', order: 5, name: 'Period 4', start: '10:30 AM', end: '11:15 AM', type: 'Class', duration: '45m' },
  { id: '6', order: 6, name: 'Period 5', start: '11:15 AM', end: '12:00 PM', type: 'Class', duration: '45m' },
  { id: '7', order: 7, name: 'Lunch Break', start: '12:00 PM', end: '12:45 PM', type: 'Break', duration: '45m' },
  { id: '8', order: 8, name: 'Period 6', start: '12:45 PM', end: '01:30 PM', type: 'Class', duration: '45m' },
  { id: '9', order: 9, name: 'Period 7', start: '01:30 PM', end: '02:15 PM', type: 'Class', duration: '45m' },
];

const DAY_THEMES: Record<string, { label: string; text: string; bg: string; border: string; bar: string; badgeBg: string }> = {
  Monday: {
    label: 'Monday',
    text: 'text-sky-700',
    bg: 'bg-sky-500/10',
    border: 'border-sky-500/30',
    bar: 'bg-sky-400',
    badgeBg: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  },
  Tuesday: {
    label: 'Tuesday',
    text: 'text-emerald-700',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    bar: 'bg-emerald-400',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  },
  Wednesday: {
    label: 'Wednesday',
    text: 'text-amber-700',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    bar: 'bg-amber-400',
    badgeBg: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  },
  Thursday: {
    label: 'Thursday',
    text: 'text-purple-700',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/30',
    bar: 'bg-purple-400',
    badgeBg: 'bg-purple-500/15 text-purple-700 border-purple-500/30',
  },
  Friday: {
    label: 'Friday',
    text: 'text-rose-700',
    bg: 'bg-rose-500/10',
    border: 'border-rose-500/30',
    bar: 'bg-rose-400',
    badgeBg: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  },
  Saturday: {
    label: 'Saturday',
    text: 'text-cyan-700',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/30',
    bar: 'bg-cyan-400',
    badgeBg: 'bg-cyan-500/15 text-cyan-700 border-cyan-500/30',
  },
  Sunday: {
    label: 'Sunday',
    text: 'text-lime-700',
    bg: 'bg-lime-500/10',
    border: 'border-lime-500/30',
    bar: 'bg-lime-600',
    badgeBg: 'bg-lime-500/15 text-lime-700 border-lime-500/30',
  },
};

function TimetablePage() {
  const { addNotification, activeSession, schoolProfile, activeMembership, memberships, currentUser, activeBranchId } = useGlobalStore();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTimetableView: TimetableView = React.useMemo(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view') || 'overview';
      if (
        v === 'session' ||
        v === 'auto-build' ||
        v === 'subjects' ||
        v === 'teachers' ||
        v === 'load' ||
        v === 'grid' ||
        v === 'reports'
      ) {
        return v;
      }
      return 'overview';
    } catch {
      return 'overview';
    }
  }, [location.searchStr]);
  const navigateTimetableView = React.useCallback(
    (view: TimetableView) => {
      navigate({ to: '/timetable', search: { view } as never });
    },
    [navigate]
  );
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const fallbackRole = activeMembership?.user_type ?? currentUser?.user_type ?? null;
  const hasAdminOrExec =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);
  const isTeacher =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.TEACHER) && !hasAdminOrExec
      : fallbackRole === ROLES.TEACHER;
  const isFamilyRole =
    effectiveRoles.length > 0
      ? !hasAdminOrExec &&
        !effectiveRoles.includes(ROLES.TEACHER) &&
        (effectiveRoles.includes(ROLES.STUDENT) || effectiveRoles.includes(ROLES.PARENT))
      : fallbackRole === ROLES.STUDENT || fallbackRole === ROLES.PARENT;
  const isFixedTimetableScope = isTeacher || isFamilyRole;
  const canEditTimetable =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.PRINCIPAL) || effectiveRoles.includes(ROLES.SCHOOL_ADMIN)
      : fallbackRole === ROLES.PRINCIPAL || fallbackRole === ROLES.SCHOOL_ADMIN;
  const teacherTasks = useTeacherTasks();
  const hasSubstitutionsTask =
    isTeacher &&
    !teacherTasks.isLoading &&
    !teacherTasks.isError &&
    hasTeacherTask(teacherTasks.tasks, 'timetable.substitutions', 'view');
  const canOpenSubstitutions = canEditTimetable || hasSubstitutionsTask;
  const canCreateProxy =
    canEditTimetable ||
    (hasSubstitutionsTask && hasTeacherTask(teacherTasks.tasks, 'timetable.substitutions', 'create'));
  const canEditProxy =
    canEditTimetable ||
    (hasSubstitutionsTask && hasTeacherTask(teacherTasks.tasks, 'timetable.substitutions', 'edit'));
  const canDeleteProxy = canEditTimetable;
  const [familyClassLabel, setFamilyClassLabel] = React.useState<string>('');
  const [familyClassOptions, setFamilyClassOptions] = React.useState<string[]>([]);
  const [selectedFamilyClass, setSelectedFamilyClass] = React.useState<string>('');
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = React.useCallback((en: string, hi: string) => (isHindi ? hi : en), [isHindi]);
  React.useEffect(() => { document.title = t('page.timetable') + ' \u2013 AdarshFlow'; }, [t]);

  const [classOptions, setClassOptions] = React.useState<
    Array<{ label: string; value: string; mentor: string; room: string }>
  >([]);
  const [selectedClass, setSelectedClass] = React.useState<string>('');
  const [classTeacher, setClassTeacher] = React.useState<string>('');
  const [homeroomLabel, setHomeroomLabel] = React.useState<string>('Homeroom');

  // Working Days Configuration (5-Day vs 6-Day school week)
  const [workingDaysMode, setWorkingDaysMode] = React.useState<'5days' | '6days'>('5days');
  const [periodConfig, setPeriodConfig] = React.useState<PeriodTiming[]>(DEFAULT_PERIOD_CONFIG);
  const [scheduleData, setScheduleData] = React.useState<Record<string, PeriodSlot[]>>({});

  // Configuration Drawers State
  const [isConfigurePeriodsOpen, setIsConfigurePeriodsOpen] = React.useState<boolean>(false);
  const [isConfigureTimetableOpen, setIsConfigureTimetableOpen] = React.useState<boolean>(false);

  // Faculty Workload & Substitutions Drawer State
  const [isWorkloadDrawerOpen, setIsWorkloadDrawerOpen] = React.useState<boolean>(false);
  const [workloadDrawerTab, setWorkloadDrawerTab] = React.useState<'substitutions' | 'faculty' | 'rooms'>('substitutions');
  const [substitutionsList, setSubstitutionsList] = React.useState<ProxySubstitution[]>([]);
  const [scheduleRows, setScheduleRows] = React.useState<TimetableEntryRow[]>([]);

  React.useEffect(() => {
    try {
      const action = new URLSearchParams(location.searchStr || '').get('action');
      if (action === 'proxy' && canOpenSubstitutions) {
        setWorkloadDrawerTab('substitutions');
        setIsWorkloadDrawerOpen(true);
      }
    } catch {
      // ignore malformed query string
    }
  }, [location.searchStr, canOpenSubstitutions]);

  React.useEffect(() => {
    if (isTeacher && workloadDrawerTab !== 'substitutions') {
      setWorkloadDrawerTab('substitutions');
    }
  }, [isTeacher, workloadDrawerTab]);

  // Populate class selector from /api/v1/academics/classes/
  React.useEffect(() => {
    if (isFixedTimetableScope) return;
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES);
        const rows = extractApiList<{
          id: string;
          code: string;
          name: string;
          hindi_name?: string;
          class_mentor_name?: string;
          room_number?: string;
          sections?: Array<{ id?: string; name: string; room_number?: string }>;
        }>(res);
        if (!active) return;
        const opts: Array<{ label: string; value: string; mentor: string; room: string }> = [];
        for (const c of rows) {
          const cleanBase = c.name.replace(/^Class\s+/i, '').trim() || c.code;
          const displayBase = isHindi ? c.hindi_name || c.name : c.name;
          if (c.sections && c.sections.length > 0) {
            for (const sec of c.sections) {
              opts.push({
                label: `${displayBase} - ${sec.name}`,
                value: `${cleanBase}-${sec.name}`,
                mentor: c.class_mentor_name || '',
                room: sec.room_number || c.room_number || 'Homeroom',
              });
            }
          } else {
            opts.push({
              label: displayBase,
              value: cleanBase,
              mentor: c.class_mentor_name || '',
              room: c.room_number || 'Homeroom',
            });
          }
        }
        setClassOptions(opts);
        if (opts.length > 0) {
          setSelectedClass((prev) => {
            if (prev && opts.some((o) => o.value === prev)) return prev;
            const first = opts[0];
            setClassTeacher(first.mentor || '');
            setHomeroomLabel(first.room || 'Homeroom');
            return first.value;
          });
        }
      } catch (err) {
        if (active) {
          setClassOptions([]);
          showToast({
            type: 'error',
            title: tr('Could not load classes', 'कक्षाएं लोड नहीं हो सकीं'),
            description: err instanceof Error ? err.message : tr('Please try again.', 'कृपया पुनः प्रयास करें।'),
          });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isFixedTimetableScope, isHindi, activeBranchId, activeMembership?.id, activeMembership?.school_id]);

  // Sync timetable entries & proxy substitutions from Django backend (/api/v1/timetable/)
  const loadTimetable = React.useCallback(async () => {
    if (!isFixedTimetableScope && !selectedClass) {
      setScheduleData({});
      setScheduleRows([]);
      return;
    }
    try {
      const [entRes, subRes] = await Promise.allSettled([
        apiClient.get(
          API_ENDPOINTS.TIMETABLE.ENTRIES,
          isFixedTimetableScope ? undefined : { params: { class_section: selectedClass.replace(/^Class\s+/i, '') } }
        ),
        !isFixedTimetableScope || hasSubstitutionsTask
          ? apiClient.get(API_ENDPOINTS.TIMETABLE.SUBSTITUTIONS, { params: { page_size: 100 } })
          : Promise.resolve(null),
      ]);
      if (entRes.status === 'fulfilled') {
        const rows = extractApiList<TimetableEntryRow>(entRes.value);
        setScheduleRows(rows);
        const nextSchedule: Record<string, PeriodSlot[]> = {};
        let visibleRows = rows;
        if (isFamilyRole && rows.length > 0) {
          const labels = Array.from(
            new Set(rows.map((r) => r.class_section_label).filter((lbl): lbl is string => Boolean(lbl)))
          );
          setFamilyClassOptions(labels);
          const activeLabel =
            selectedFamilyClass && labels.includes(selectedFamilyClass)
              ? selectedFamilyClass
              : labels[0] || '';
          if (activeLabel && activeLabel !== selectedFamilyClass) {
            setSelectedFamilyClass(activeLabel);
          }
          setFamilyClassLabel(activeLabel || labels.join(', '));
          if (labels.length > 1 && activeLabel) {
            visibleRows = rows.filter((r) => r.class_section_label === activeLabel);
          }
        }
        for (const entry of visibleRows) {
          const day = entry.day_of_week;
          if (!nextSchedule[day]) nextSchedule[day] = [];
          const idx = Math.max(0, entry.period_number - 1);
          nextSchedule[day][idx] = {
            subject: entry.subject_name,
            teacher: isTeacher
              ? entry.class_section_label
                ? `Class ${entry.class_section_label}`
                : entry.teacher_name
              : entry.teacher_name,
            room: entry.room_label,
            isLab: entry.entry_type === 'Lab',
          };
        }
        setScheduleData(nextSchedule);
      } else {
        showToast({
          type: 'error',
          title: tr('Could not load timetable entries', 'टाइमटेबल प्रविष्टियां लोड नहीं हो सकीं'),
          description: entRes.reason instanceof Error ? entRes.reason.message : tr('Please try again.', 'कृपया पुनः प्रयास करें।'),
        });
      }
      if (subRes.status === 'fulfilled' && subRes.value) {
        const subRows = extractApiList<{
          id: string;
          absent_teacher_name: string;
          substitute_teacher_name?: string;
          proxy_teacher_name?: string;
          period_number?: number;
          period_label?: string;
          substitution_date?: string;
          subject_name: string;
          room_label?: string;
          reason: string;
          status: string;
        }>(subRes.value);
        setSubstitutionsList(
          subRows.map((s) => ({
            id: s.id,
            absentTeacher: s.absent_teacher_name,
            proxyTeacher: s.substitute_teacher_name || s.proxy_teacher_name || 'Unassigned',
            period: s.period_label || (s.period_number ? `Period ${s.period_number}` : 'Period 1'),
            subject: s.subject_name,
            room: s.room_label || 'Assigned Room',
            reason: s.reason,
            status: (s.status as ProxySubstitution['status']) || 'Assigned',
          }))
        );
      } else if (subRes.status === 'rejected') {
        showToast({
          type: 'error',
          title: tr('Could not load substitutions', 'प्रॉक्सी प्रतिस्थापन लोड नहीं हो सके'),
          description: subRes.reason instanceof Error ? subRes.reason.message : tr('Please try again.', 'कृपया पुनः प्रयास करें।'),
        });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: tr('Could not load timetable', 'टाइमटेबल लोड नहीं हो सका'),
        description: err instanceof Error ? err.message : tr('Please try again.', 'कृपया पुनः प्रयास करें।'),
      });
    }
  }, [isFixedTimetableScope, hasSubstitutionsTask, isTeacher, isFamilyRole, selectedClass, selectedFamilyClass, activeBranchId, activeMembership?.id, activeMembership?.school_id, tr]);

  React.useEffect(() => {
    loadTimetable();
  }, [loadTimetable]);

  // Export Suite State
  const [isExportModalOpen, setIsExportModalOpen] = React.useState<boolean>(false);
  const [exportFormat, setExportFormat] = React.useState<'bundle' | 'csv' | 'pdf'>(isTeacher ? 'csv' : 'bundle');
  const [isExporting, setIsExporting] = React.useState<boolean>(false);
  const [exportProgressText, setExportProgressText] = React.useState<string>('');

  // New Proxy Form state
  const [isAssigningProxy, setIsAssigningProxy] = React.useState<boolean>(false);
  const [deleteProxyTarget, setDeleteProxyTarget] = React.useState<ProxySubstitution | null>(null);
  const [newAbsentTeacher, setNewAbsentTeacher] = React.useState<string>('Dr. Rajesh Sharma');
  const [newProxyTeacher, setNewProxyTeacher] = React.useState<string>('Mrs. Sunita Verma');
  const [newProxyClassSection, setNewProxyClassSection] = React.useState<string>('');
  const [newProxyPeriod, setNewProxyPeriod] = React.useState<string>('Period 4 (10:30 – 11:15 AM)');
  const [newProxySubject, setNewProxySubject] = React.useState<string>('Mathematics');
  const [newProxyRoom, setNewProxyRoom] = React.useState<string>('Room 101');
  const [newProxyReason, setNewProxyReason] = React.useState<string>('Medical Leave Cover');

  // Interactive Slot Editing Modal State
  const [editingSlot, setEditingSlot] = React.useState<{
    day: string;
    slotIndex: number;
    subject: string;
    teacher: string;
    room: string;
    isLab: boolean;
  } | null>(null);

  // Active Days Array based on working days mode
  const activeDays = workingDaysMode === '6days'
    ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  const classPeriods = periodConfig.filter((p) => p.type === 'Class');
  const totalWeeklySlots = Math.max(1, activeDays.length * classPeriods.length);

  const facultyList = React.useMemo<FacultyLoad[]>(() => {
    const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    const hasTodaySchedule = activeDays.includes(todayName);
    const byTeacher = new Map<
      string,
      { subjects: Set<string>; count: number; busyToday: Set<number> }
    >();
    for (const row of scheduleRows) {
      const name = (row.teacher_name || '').trim();
      if (!name) continue;
      let bucket = byTeacher.get(name);
      if (!bucket) {
        bucket = { subjects: new Set(), count: 0, busyToday: new Set() };
        byTeacher.set(name, bucket);
      }
      bucket.count += 1;
      if (row.subject_name?.trim()) bucket.subjects.add(row.subject_name.trim());
      if (hasTodaySchedule && row.day_of_week === todayName) {
        bucket.busyToday.add(row.period_number);
      }
    }
    return Array.from(byTeacher.entries())
      .map(([name, info]) => {
        const maxPeriods = 28;
        let freePeriodsToday = tr('No classes today', 'आज कोई कक्षा नहीं');
        if (hasTodaySchedule) {
          const free = classPeriods
            .map((_, i) => i + 1)
            .filter((p) => !info.busyToday.has(p));
          freePeriodsToday =
            free.length > 0
              ? `${tr('Periods', 'पीरियड')} ${free.join(', ')}`
              : tr('None', 'कोई नहीं');
        }
        const status: FacultyLoad['status'] =
          info.count >= 25 ? 'Near Capacity' : info.count >= 15 ? 'Optimal' : 'Available';
        return {
          id: name,
          name,
          department: Array.from(info.subjects).join(', ') || tr('Unassigned', 'अनाबंटित'),
          assignedPeriods: info.count,
          maxPeriods,
          freePeriodsToday,
          status,
        };
      })
      .sort((a, b) => b.assignedPeriods - a.assignedPeriods || a.name.localeCompare(b.name));
  }, [scheduleRows, activeDays, classPeriods, tr]);

  const roomList = React.useMemo<RoomLoad[]>(() => {
    const byRoom = new Map<
      string,
      { isLab: boolean; slots: Set<string>; classes: Set<string> }
    >();
    for (const row of scheduleRows) {
      const name = (row.room_label || '').trim();
      if (!name) continue;
      let bucket = byRoom.get(name);
      if (!bucket) {
        bucket = { isLab: false, slots: new Set(), classes: new Set() };
        byRoom.set(name, bucket);
      }
      if (row.entry_type === 'Lab') bucket.isLab = true;
      bucket.slots.add(`${row.day_of_week}-${row.period_number}`);
      const clsLabel = row.class_section_label
        ? `${row.class_section_label}${row.teacher_name ? ` (${row.teacher_name})` : ''}`
        : row.subject_name;
      if (clsLabel) bucket.classes.add(clsLabel);
    }
    return Array.from(byRoom.entries())
      .map(([name, info]) => {
        const assignedPeriods = info.slots.size;
        return {
          id: name,
          name,
          type: info.isLab ? tr('Laboratory', 'प्रयोगशाला') : tr('Classroom', 'कक्षा कक्ष'),
          assignedPeriods,
          utilizationRate: Math.min(100, Math.round((assignedPeriods / totalWeeklySlots) * 100)),
          currentClass: Array.from(info.classes).slice(0, 2).join(', ') || '—',
        };
      })
      .sort((a, b) => b.utilizationRate - a.utilizationRate || a.name.localeCompare(b.name));
  }, [scheduleRows, totalWeeklySlots, tr]);

  const handleClassChange = (newClass: string) => {
    setSelectedClass(newClass);
    const matched = classOptions.find((o) => o.value === newClass);
    if (matched) {
      setClassTeacher(matched.mentor || '');
      setHomeroomLabel(matched.room || 'Homeroom');
    }
    addNotification({
      title: tr('Class Timetable Loaded', 'कक्षा टाइमटेबल लोड हुआ'),
      description: tr(`Viewing weekly academic schedule for ${newClass}.`, `${newClass} का साप्ताहिक शैक्षणिक शेड्यूल दिखाया जा रहा है।`),
      type: 'info',
    });
  };

  const handleOpenSlotEdit = (day: string, slotIndex: number, slot: PeriodSlot) => {
    if (!canEditTimetable) return;
    setEditingSlot({
      day,
      slotIndex,
      subject: slot.subject,
      teacher: slot.teacher,
      room: slot.room,
      isLab: Boolean(slot.isLab),
    });
  };

  const handleSaveSlotEdit = async () => {
    if (!editingSlot) return;
    try {
      await apiClient.post(API_ENDPOINTS.TIMETABLE.ENTRIES, {
        class_section_label: selectedClass.replace('Class ', ''),
        day_of_week: editingSlot.day,
        period_number: editingSlot.slotIndex + 1,
        subject_name: editingSlot.subject,
        teacher_name: editingSlot.teacher,
        room_label: editingSlot.room,
        entry_type: editingSlot.isLab ? 'Lab' : 'Core',
      });
      setScheduleData((prev) => {
        const daySlots = [...(prev[editingSlot.day] || [])];
        daySlots[editingSlot.slotIndex] = {
          subject: editingSlot.subject,
          teacher: editingSlot.teacher,
          room: editingSlot.room,
          isLab: editingSlot.isLab,
        };
        return { ...prev, [editingSlot.day]: daySlots };
      });
      setScheduleRows((prev) => {
        const sectionLabel = selectedClass.replace('Class ', '');
        const entry: TimetableEntryRow = {
          class_section_label: sectionLabel,
          day_of_week: editingSlot.day,
          period_number: editingSlot.slotIndex + 1,
          subject_name: editingSlot.subject,
          teacher_name: editingSlot.teacher,
          room_label: editingSlot.room,
          entry_type: editingSlot.isLab ? 'Lab' : 'Core',
        };
        const idx = prev.findIndex(
          (r) =>
            r.day_of_week === entry.day_of_week &&
            r.period_number === entry.period_number &&
            (r.class_section_label || sectionLabel) === sectionLabel
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = entry;
          return next;
        }
        return [...prev, entry];
      });
      addNotification({
        title: 'Timetable Slot Updated',
        description: `${editingSlot.day} Period ${editingSlot.slotIndex + 1} saved (${editingSlot.subject} · ${editingSlot.teacher}).`,
        type: 'success',
      });
      setEditingSlot(null);
    } catch (err) {
      addNotification({
        title: 'Scheduling Conflict Detected',
        description: err instanceof Error ? err.message : 'Teacher or room conflict detected on this period slot.',
        type: 'error',
      });
    }
  };

  const handleCreateProxy = async () => {
    if (!canCreateProxy || !newAbsentTeacher || !newProxyTeacher) return;
    const periodMatch = String(newProxyPeriod).match(/Period\s+(\d+)/i);
    const periodNum = periodMatch ? parseInt(periodMatch[1], 10) : 1;
    const todayIso = new Date().toISOString().slice(0, 10);
    const classSectionLabel =
      selectedClass.replace(/^Class\s+/i, '').trim() ||
      newProxyClassSection.replace(/^Class\s+/i, '').trim() ||
      scheduleRows.find((r) => r.class_section_label)?.class_section_label ||
      '';
    try {
      await apiClient.post(API_ENDPOINTS.TIMETABLE.SUBSTITUTIONS, {
        substitution_date: todayIso,
        class_section_label: classSectionLabel,
        period_number: periodNum,
        subject_name: newProxySubject,
        absent_teacher_name: newAbsentTeacher,
        substitute_teacher_name: newProxyTeacher,
        room_label: newProxyRoom,
        reason: newProxyReason,
      });
      await loadTimetable();
      setIsAssigningProxy(false);
      setNewProxyClassSection('');
      addNotification({
        title: 'Substitute Teacher Assigned',
        description: `${newProxyTeacher} persisted as proxy for ${newAbsentTeacher}.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: 'Proxy Assignment Failed',
        description: err instanceof Error ? err.message : 'Unable to save proxy substitution.',
        type: 'error',
      });
    }
  };

  const handleExecuteExport = async () => {
    setIsExporting(true);
    setExportProgressText('Preparing timetable dataset...');

    try {
      if (exportFormat === 'csv') {
        setExportProgressText('Generating CSV matrix...');
        const headers = ['Day', 'Period Slot', 'Timing', 'Subject', 'Teacher', 'Room', 'Type'];
        const rows: string[][] = [];

        activeDays.forEach((day) => {
          (scheduleData[day] || []).slice(0, classPeriods.length).forEach((slot, idx) => {
            const periodInfo = classPeriods[idx] || { name: `Period ${idx + 1}`, start: '', end: '' };
            rows.push([
              day,
              periodInfo.name,
              `${periodInfo.start} - ${periodInfo.end}`,
              slot.subject,
              slot.teacher,
              slot.room,
              slot.isLab ? 'Lab / Practical' : 'Theory',
            ]);
          });
        });

        const csvContent =
          `"Academic Timetable Matrix - ${selectedClass.replace(/"/g, '""')}"\n` +
          `"Class Teacher: ${classTeacher.replace(/"/g, '""')}","Academic Year: ${activeSession}","Institution: AdarshFlow"\n\n` +
          [headers.map((h) => escapeCsvCell(h)).join(','), ...rows.map((r) => r.map((cell) => escapeCsvCell(cell)).join(','))].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Timetable_${selectedClass.replace(/\s+/g, '_')}_Matrix.csv`;
        a.click();
        URL.revokeObjectURL(url);

        addNotification({
          title: 'Timetable CSV Exported',
          description: `Spreadsheet schedule for ${selectedClass} successfully saved.`,
          type: 'success',
        });
      } else if (exportFormat === 'pdf') {
        setExportProgressText('Compiling printable schedule view...');
        const html = `
            <!DOCTYPE html>
            <html>
              <head>
                <title>Timetable - ${escapeHtml(selectedClass)}</title>
                <style>
                  body { font-family: 'Anek Devanagari', system-ui, -apple-system, sans-serif; padding: 24px; color: #111; }
                  .header { border-bottom: 2px solid #333; padding-bottom: 12px; margin-bottom: 18px; }
                  .school-name { font-size: 20px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
                  .sub { font-size: 12px; color: #555; margin-top: 4px; }
                  .meta-row { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 13px; font-weight: 600; }
                  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                  th, td { border: 1px solid #ccc; padding: 8px 10px; text-align: left; font-size: 11px; }
                  th { background: #f4f4f5; font-weight: 800; text-transform: uppercase; font-size: 10px; }
                  .subject { font-weight: bold; color: #000; font-size: 12px; }
                  .teacher { color: #555; font-size: 10px; margin-top: 2px; }
                  .room { color: #777; font-size: 9px; font-family: monospace; }
                  .footer { margin-top: 30px; display: flex; justify-content: space-between; font-size: 11px; color: #555; }
                  @media print { body { padding: 0; } }
                </style>
              </head>
              <body>
                <div class="header">
                  <div class="school-name">${escapeHtml(schoolProfile.name || 'AdarshFlow')} — Academic Timetable</div>
                  <div class="sub">Official Weekly Class Timetable · Session ${escapeHtml(activeSession)}</div>
                </div>
                <div class="meta-row">
                  <div><strong>Class Section:</strong> ${escapeHtml(selectedClass)}</div>
                  <div><strong>Class Mentor:</strong> ${escapeHtml(classTeacher)}</div>
                  <div><strong>Generated On:</strong> ${escapeHtml(new Date().toLocaleDateString('en-GB'))}</div>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th style="width: 100px;">Day</th>
                      ${classPeriods.map((p) => `<th>${escapeHtml(p.name)}<br/><span style="font-weight: normal; font-size: 9px;">${escapeHtml(p.start)} - ${escapeHtml(p.end)}</span></th>`).join('')}
                    </tr>
                  </thead>
                  <tbody>
                    ${activeDays.map((day) => `
                      <tr>
                        <td style="font-weight: 800; background: #fafafa;">${escapeHtml(day.toUpperCase())}</td>
                        ${(scheduleData[day] || []).slice(0, classPeriods.length).map((slot) => `
                          <td>
                            <div class="subject">${escapeHtml(slot.subject)}</div>
                            <div class="teacher">${escapeHtml(slot.teacher)}</div>
                            <div class="room">${escapeHtml(slot.room)} ${slot.isLab ? '(Lab)' : ''}</div>
                          </td>
                        `).join('')}
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
                <div class="footer">
                  <div>Academic Dean Signature: __________________</div>
                  <div>Principal Signature: __________________</div>
                  <div>School Seal</div>
                </div>
              </body>
            </html>
          `;
        printHtmlViaIframe(html, `Timetable - ${selectedClass}`);
        addNotification({
          title: 'Timetable Print View Ready',
          description: `Formatted printable sheet compiled for ${selectedClass}.`,
          type: 'success',
        });
      } else if (exportFormat === 'bundle') {
        setExportProgressText('Building ZIP archive package with JSZip...');
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();

        // 1. CSV
        const headers = ['Day', 'Period Slot', 'Timing', 'Subject', 'Teacher', 'Room', 'Type'];
        const rows: string[][] = [];
        activeDays.forEach((day) => {
          (scheduleData[day] || []).slice(0, classPeriods.length).forEach((slot, idx) => {
            const periodInfo = classPeriods[idx] || { name: `Period ${idx + 1}`, start: '', end: '' };
            rows.push([
              day,
              periodInfo.name,
              `${periodInfo.start} - ${periodInfo.end}`,
              slot.subject,
              slot.teacher,
              slot.room,
              slot.isLab ? 'Lab / Practical' : 'Theory',
            ]);
          });
        });
        const csvContent =
          `"Academic Timetable Matrix - ${selectedClass.replace(/"/g, '""')}"\n` +
          `"Class Teacher: ${classTeacher.replace(/"/g, '""')}","Academic Year: ${activeSession}"\n\n` +
          [headers.map((h) => escapeCsvCell(h)).join(','), ...rows.map((r) => r.map((cell) => escapeCsvCell(cell)).join(','))].join('\n');
        zip.file(`Timetable_${selectedClass.replace(/\s+/g, '_')}_Matrix.csv`, csvContent);

        // 2. Schedule JSON
        zip.file(`Class_Schedule_${selectedClass.replace(/\s+/g, '_')}.json`, JSON.stringify({
          institution: schoolProfile.name || 'AdarshFlow',
          academicSession: activeSession,
          classSection: selectedClass,
          classTeacher,
          workingDays: activeDays,
          periods: periodConfig,
          weeklyMatrix: scheduleData,
          exportedAt: new Date().toISOString(),
        }, null, 2));

        // 3. Faculty & Room Allocations JSON
        zip.file(`Faculty_Load_Quotas.json`, JSON.stringify(facultyList, null, 2));
        zip.file(`Room_Utilization_Master.json`, JSON.stringify(roomList, null, 2));

        const content = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Timetable_${selectedClass.replace(/\s+/g, '_')}_Archive.zip`;
        a.click();
        URL.revokeObjectURL(url);

        addNotification({
          title: 'Timetable ZIP Archive Downloaded',
          description: `Full package containing CSV + JSON schedules for ${selectedClass} generated.`,
          type: 'success',
        });
      }

      setIsExportModalOpen(false);
    } catch (err) {
      console.error(err);
      addNotification({
        title: 'Export Failed',
        description: 'Unable to compile export archive. Please try again.',
        type: 'error',
      });
    } finally {
      setIsExporting(false);
      setExportProgressText('');
    }
  };

  if (activeTimetableView === 'auto-build' && !isFixedTimetableScope) {
    return <Scheduler />;
  }

  if (activeTimetableView !== 'grid' && !isFixedTimetableScope) {
    return (
      <VFPageContainer className="overflow-hidden">
        {activeTimetableView === 'overview' ? (
          <TimetableOverviewView onNavigateView={navigateTimetableView} />
        ) : activeTimetableView === 'session' ? (
          <TimetableSessionView />
        ) : activeTimetableView === 'subjects' ? (
          <TimetableClassSubjectsView mode="subjects" />
        ) : activeTimetableView === 'teachers' ? (
          <TimetableClassSubjectsView mode="teachers" />
        ) : activeTimetableView === 'load' ? (
          <TimetableTeacherLoadView />
        ) : (
          <TimetableReportsView />
        )}
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ═══════════════════════════════════════════════════════════════════════
          1. MASTER CLASS SCHEDULE TOOLBAR & ADAPTIVE COLORFUL GRID (FULL HEIGHT)
          ═══════════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-h-0 flex flex-col space-y-2 overflow-hidden">
        {/* Action Toolbar (Hidden for Students/Parents — full page timetable only) */}
        {isFamilyRole && familyClassOptions.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap rounded-[4px] border border-border bg-slate-100/80 p-1.5 shrink-0">
            {familyClassOptions.map((lbl) => {
              const active = (selectedFamilyClass || familyClassOptions[0]) === lbl;
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setSelectedFamilyClass(lbl)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border text-xs transition-colors cursor-pointer',
                    active
                      ? 'bg-primary border-orange-800 text-white font-bold shadow-2xs'
                      : 'bg-white border-border text-foreground hover:border-primary/40 font-semibold',
                  )}
                >
                  <School className="h-3.5 w-3.5" />
                  <span>{tr('Class', 'कक्षा')} {lbl}</span>
                </button>
              );
            })}
          </div>
        )}
        {!isFamilyRole && (
        <VFPageToolbar>
          <div className="flex items-center gap-2 flex-wrap">
            {isTeacher ? (
              <div className="flex items-center gap-2 px-3 h-8 rounded-[4px] bg-orange-50 border border-orange-200 text-xs font-bold text-orange-800">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <span>{isHindi ? 'मेरा टाइमटेबल' : 'My Timetable'}</span>
              </div>
            ) : isFamilyRole ? (
              <div className="flex items-center gap-2 px-3 h-8 rounded-[4px] bg-orange-50 border border-orange-200 text-xs font-bold text-orange-800">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <span>
                  {isHindi ? 'मेरा टाइमटेबल' : 'Class Timetable'}
                  {familyClassLabel ? ` · ${familyClassLabel}` : ''}
                </span>
              </div>
            ) : (
              <VFSelect
                size="sm"
                value={selectedClass}
                onChange={(e) => handleClassChange(String(e.target.value))}
                options={
                  classOptions.length > 0
                    ? classOptions.map((o) => ({ label: o.label, value: o.value }))
                    : [{ label: tr('No classes available', 'कोई कक्षा उपलब्ध नहीं'), value: '' }]
                }
                className="w-48"
              />
            )}
            <div className="flex items-center gap-2 px-3 h-8 rounded-[4px] bg-white border border-slate-200 text-xs">
              <School className="h-4 w-4 text-slate-600 shrink-0" />
              <span className="font-medium text-slate-600">{t('teachers.classTeacher')}:</span>
              <span className="font-bold text-slate-900">{isTeacher ? (currentUser?.full_name || classTeacher || '—') : (classTeacher || '—')}</span>
              <span className="text-slate-600 font-mono">
                ({scheduleData.Monday?.[0]?.room || homeroomLabel})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
            {canEditTimetable && (
              <>
                <VFButton
                  variant="outline"
                  size="sm"
                  leftIcon={<Clock className="h-3.5 w-3.5" />}
                  onClick={() => setIsConfigurePeriodsOpen(true)}
                >
                  {t('action.edit') + ' ' + t('timetable.period')}
                </VFButton>
                <VFButton
                  variant="outline"
                  size="sm"
                  leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                  onClick={() => setIsConfigureTimetableOpen(true)}
                >
                  {t('action.edit') + ' ' + t('nav.timetable')}
                </VFButton>
              </>
            )}
            {canOpenSubstitutions && (
              <VFButton
                variant="outline"
                size="sm"
                leftIcon={<Users className="h-3.5 w-3.5" />}
                onClick={() => {
                  setWorkloadDrawerTab('substitutions');
                  setIsWorkloadDrawerOpen(true);
                }}
              >
                {hasSubstitutionsTask && !canEditTimetable
                  ? tr('Substitutions', 'प्रतिस्थापन')
                  : t('nav.teachers')}
                <span className="ml-1 px-1.5 py-0.5 text-[10px] font-mono font-bold bg-orange-50 text-orange-800 border border-orange-300 rounded">
                  {substitutionsList.length}
                </span>
              </VFButton>
            )}
            <VFButton
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => setIsExportModalOpen(true)}
            >
              {t('action.export')}
            </VFButton>
          </div>
        </VFPageToolbar>
        )}

        {/* Adaptive Full-Width & Full-Height Timetable Grid */}
        <div className="flex-1 min-h-0 border border-border rounded-[4px] bg-white overflow-auto no-scrollbar shadow-xs flex flex-col min-w-[760px]">
          {/* Header Row */}
          <div
            className="grid border-b border-border bg-slate-50 shrink-0"
            style={{ gridTemplateColumns: `120px repeat(${Math.max(1, classPeriods.length)}, minmax(0, 1fr))` }}
          >
            <div className="p-2.5 font-black text-xs text-slate-700 uppercase tracking-wider border-r border-slate-200 select-none flex items-center justify-center text-center">
              {isHindi ? 'डे / टाइम' : 'Day / Time'}
            </div>
            {classPeriods.map((p) => (
              <div
                key={p.id}
                className="p-2.5 font-bold text-xs text-slate-700 border-r last:border-r-0 border-slate-200 select-none flex flex-col justify-center space-y-0.5"
              >
                <span className="text-slate-950 text-xs font-black uppercase tracking-wider truncate">{p.name}</span>
                <span className="text-[11px] text-slate-600 font-mono block font-medium">
                  {p.start} – {p.end}
                </span>
              </div>
            ))}
          </div>

          {/* Body Rows with 100% Equal Height Distribution */}
          <div className={cn(
            'flex-1 min-h-0 grid divide-y divide-slate-200',
            activeDays.length === 6 ? 'grid-rows-6' : 'grid-rows-5'
          )}>
            {activeDays.map((day) => {
              const dayTheme = DAY_THEMES[day] || DAY_THEMES.Monday;
              const subjectPalette = [
                'bg-blue-50 border-blue-200 text-blue-950',
                'bg-emerald-50 border-emerald-200 text-emerald-950',
                'bg-violet-50 border-violet-200 text-violet-950',
                'bg-amber-50 border-amber-200 text-amber-950',
                'bg-rose-50 border-rose-200 text-rose-950',
                'bg-cyan-50 border-cyan-200 text-cyan-950',
                'bg-indigo-50 border-indigo-200 text-indigo-950',
                'bg-orange-50 border-orange-200 text-orange-950',
              ];
              const colorForSubject = (name: string) => {
                let h = 0;
                for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
                return subjectPalette[h % subjectPalette.length];
              };
              return (
                <div
                  key={day}
                  className="grid divide-x divide-slate-200 h-full"
                  style={{ gridTemplateColumns: `120px repeat(${Math.max(1, classPeriods.length)}, minmax(0, 1fr))` }}
                >
                  {/* Day Column - Distinct Vibrant Color Pill Badge */}
                  <div className="p-2 font-bold bg-slate-50 select-none flex items-center justify-center text-center">
                    <span className={cn("block text-xs font-black uppercase tracking-wider px-2.5 py-1 rounded-[4px] border shadow-2xs", dayTheme.badgeBg)}>
                      {t(('timetable.' + day.toLowerCase()) as any) || day}
                    </span>
                  </div>

                  {/* Adaptive Period Slots: EXACT EQUAL HEIGHT & WIDTH */}
                  {classPeriods.map((_, idx) => {
                    const slot = (scheduleData[day] || [])[idx];
                    if (!slot) {
                      return (
                        <div key={idx} className="p-1.5 bg-slate-50/60 flex flex-col min-h-0 h-full">
                          <div
                            onClick={
                              canEditTimetable && selectedClass
                                ? () =>
                                    handleOpenSlotEdit(day, idx, {
                                      subject: 'Mathematics',
                                      teacher: classTeacher || 'Mrs. Sunita Verma',
                                      room: homeroomLabel || 'Room 101',
                                      isLab: false,
                                    })
                                : undefined
                            }
                            className={cn(
                              "h-full w-full p-2 rounded-[4px] border border-dashed border-slate-200 bg-white/60 flex items-center justify-center text-[11px] font-medium text-slate-400 select-none",
                              canEditTimetable && selectedClass && "cursor-pointer hover:border-slate-300 hover:bg-white hover:text-slate-600"
                            )}
                          >
                            {isHindi ? 'फ्री' : 'Free'}
                          </div>
                        </div>
                      );
                    }
                    return (
                    <div key={idx} className="p-1.5 bg-slate-50/60 flex flex-col min-h-0 h-full">
                      <div
                        onClick={canEditTimetable ? () => handleOpenSlotEdit(day, idx, slot) : undefined}
                        className={cn(
                          "h-full w-full p-2.5 rounded-[4px] border flex flex-col justify-between space-y-1 transition-all group shadow-2xs select-none",
                          colorForSubject(slot.subject),
                          canEditTimetable
                            ? "cursor-pointer hover:brightness-95 hover:shadow-sm"
                            : "cursor-default"
                        )}
                        title={canEditTimetable ? `Click to edit or reassign ${slot.subject} (${slot.teacher})` : `${slot.subject} · ${slot.teacher} (${slot.room})`}
                      >
                        {/* Top Row: Subject & Lab */}
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="font-extrabold text-foreground text-[13px] leading-tight tracking-tight truncate group-hover:text-slate-900">
                            {slot.subject}
                          </span>
                          {slot.isLab && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-700 shrink-0">
                              Lab
                            </span>
                          )}
                        </div>

                        {/* Middle Row: Teacher */}
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                          <BookOpen className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                          <span className="truncate group-hover:text-foreground font-semibold">
                            {slot.teacher}
                          </span>
                        </div>

                        {/* Bottom Row: Room Badge & Edit trigger */}
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-xs">
                          <span className="font-mono text-slate-700 bg-slate-100 px-2.5 py-1 rounded-[4px] border border-slate-200 text-[11px] font-semibold flex items-center gap-1.5 shadow-2xs group-hover:border-slate-300 truncate">
                            <MapPin className="h-3 w-3 shrink-0 text-primary" />
                            {slot.room}
                          </span>
                          {canEditTimetable && (
                            <span className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground text-[11px] flex items-center gap-1 font-semibold transition-opacity shrink-0">
                              <Pencil className="h-3 w-3" /> {t('action.edit')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          3. CONFIGURE PERIODS DRAWER (BELL SCHEDULE & TIME SLOTS)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isConfigurePeriodsOpen}
        onClose={() => setIsConfigurePeriodsOpen(false)}
        title={tr('Configure Daily Periods & Bell Schedule', 'दैनिक पीरियड व घंटी समय-सारणी सेट करें')}
        description={tr('Set period start and end times, adjust durations, and configure break intervals', 'पीरियड शुरू और समाप्त होने का समय, अवधि तथा ब्रेक अंतराल निर्धारित करें')}
        className="w-[660px] max-w-[95vw]"
        bodyClassName="p-0 flex flex-col overflow-hidden"
        footerActions={
          <div className="flex items-center justify-between w-full">
            <VFButton
              variant="outline"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => {
                setPeriodConfig(DEFAULT_PERIOD_CONFIG);
                addNotification({
                  title: tr('Period Timings Reset', 'पीरियड समय रीसेट हुआ'),
                  description: tr('Default 7-period + 2-break bell schedule restored.', 'डिफ़ॉल्ट 7-पीरियड + 2-ब्रेक समय-सारणी बहाल हो गई।'),
                  type: 'info',
                });
              }}
            >
              {tr('Reset to Defaults', 'डिफ़ॉल्ट पर रीसेट करें')}
            </VFButton>
            <div className="flex items-center gap-2">
              <VFButton
                variant="outline"
                size="sm"
                onClick={() => setIsConfigurePeriodsOpen(false)}
              >
                {t('action.cancel')}
              </VFButton>
              <VFButton
                size="sm"
                leftIcon={<Check className="h-3.5 w-3.5" />}
                onClick={() => {
                  setIsConfigurePeriodsOpen(false);
                  addNotification({
                    title: tr('Period Schedule Saved', 'पीरियड शेड्यूल सहेजा गया'),
                    description: tr('Daily campus bell timings and period durations updated.', 'दैनिक कैंपस घंटी समय और पीरियड अवधि अपडेट हो गई।'),
                    type: 'success',
                  });
                }}
              >
                {tr('Save Period Schedule', 'पीरियड शेड्यूल सहेजें')}
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="flex-1 min-h-0 flex flex-col p-2 sm:p-2.5 space-y-2 overflow-hidden">
          <div className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-1 shrink-0">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              {tr('Standard Daily Session Structure', 'मानक दैनिक सत्र संरचना')}
            </h4>
            <p className="text-xs text-slate-600 font-medium">
              {tr(
                'Institutional timing runs from 08:00 AM to 02:15 PM. Each class lecture is 45 minutes with morning and lunch breaks.',
                'संस्था का समय सुबह 08:00 से दोपहर 02:15 बजे तक है। प्रत्येक कक्षा 45 मिनट की है जिसमें सुबह और दोपहर का ब्रेक शामिल है।'
              )}
            </p>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2.5 pr-1">
            {periodConfig.map((p, idx) => (
              <div
                key={p.id}
                className="p-3 rounded-[4px] bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="h-7 w-7 rounded bg-slate-50 border border-slate-200 flex items-center justify-center font-mono text-xs font-bold text-slate-900 shrink-0">
                    {idx + 1}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
                    <VFInput
                      type="text"
                      value={p.name}
                      onChange={(e) => {
                        const updated = [...periodConfig];
                        updated[idx] = { ...p, name: e.target.value };
                        setPeriodConfig(updated);
                      }}
                      className="h-8 text-xs font-bold bg-slate-50"
                    />
                    <div className="flex items-center gap-1">
                      <div className="w-20 shrink-0">
                        <VFInput
                          type="text"
                          value={p.start}
                          onChange={(e) => {
                            const updated = [...periodConfig];
                            updated[idx] = { ...p, start: e.target.value };
                            setPeriodConfig(updated);
                          }}
                          className="h-8 px-2 text-xs font-mono text-center bg-slate-50"
                        />
                      </div>
                      <span className="text-slate-500 text-xs">{tr('to', 'से')}</span>
                      <div className="w-20 shrink-0">
                        <VFInput
                          type="text"
                          value={p.end}
                          onChange={(e) => {
                            const updated = [...periodConfig];
                            updated[idx] = { ...p, end: e.target.value };
                            setPeriodConfig(updated);
                          }}
                          className="h-8 px-2 text-xs font-mono text-center bg-slate-50"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 justify-end">
                      <span className="text-[11px] font-mono text-slate-600 bg-slate-50 px-2 py-1 rounded border border-slate-200">
                        {p.duration}
                      </span>
                      <span className={cn(
                        'text-[10px] font-bold px-2 py-1 rounded border uppercase tracking-wide',
                        p.type === 'Break' ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-white text-slate-900 border-slate-200'
                      )}>
                        {p.type === 'Break' ? tr('Break', 'ब्रेक') : tr('Class', 'कक्षा')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </VFDrawer>

      {/* ═══════════════════════════════════════════════════════════════════════
          4. CONFIGURE TIMETABLE DRAWER (5/6 DAYS, CLASS TEACHER, SLOTS)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isConfigureTimetableOpen}
        onClose={() => setIsConfigureTimetableOpen(false)}
        title={tr('Configure Academic Timetable', 'शैक्षणिक टाइमटेबल कॉन्फ़िगर करें')}
        description={tr('Set weekly operating days, assign class mentors, and manage timetable structure', 'साप्ताहिक कार्य दिवस, क्लास मेंटर और टाइमटेबल संरचना निर्धारित करें')}
        className="w-[660px] max-w-[95vw]"
        footerActions={
          <div className="flex items-center justify-between w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsConfigureTimetableOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => {
                setIsConfigureTimetableOpen(false);
                addNotification({
                  title: tr('Timetable Configuration Applied', 'टाइमटेबल कॉन्फ़िगरेशन लागू हुआ'),
                  description:
                    workingDaysMode === '6days'
                      ? tr('Weekly schedule set to 6-Day Week (Mon–Sat).', 'साप्ताहिक शेड्यूल 6-दिवसीय सप्ताह (सोम–शनि) पर सेट हुआ।')
                      : tr('Weekly schedule set to 5-Day Week (Mon–Fri).', 'साप्ताहिक शेड्यूल 5-दिवसीय सप्ताह (सोम–शुक्र) पर सेट हुआ।'),
                  type: 'success',
                });
              }}
            >
              {tr('Apply Settings', 'सेटिंग्स लागू करें')}
            </VFButton>
          </div>
        }
      >
        <div className="p-2.5 sm:p-3 space-y-2.5">
          {/* Operating Working Days Option */}
          <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                {tr('Academic School Operating Week', 'विद्यालय कार्य सप्ताह')}
              </h4>
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                {tr('Toggle between a 5-day week or 6-day week with Saturday academic sessions', '5-दिवसीय या शनिवार सहित 6-दिवसीय शैक्षणिक सप्ताह चुनें')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setWorkingDaysMode('5days')}
                className={cn(
                  'p-3.5 rounded-[4px] border text-left transition-all cursor-pointer flex flex-col justify-between shadow-xs',
                  workingDaysMode === '5days'
                    ? 'bg-slate-100 border-primary text-slate-900 ring-1 ring-primary/40'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-bold text-slate-900">{tr('5-Day Week', '5-दिवसीय सप्ताह')}</span>
                  {workingDaysMode === '5days' && <CheckCircle2 className="h-4 w-4 text-primary" />}
                </div>
                <p className="text-xs text-slate-600">{tr('Monday to Friday (Saturday Off)', 'सोमवार से शुक्रवार (शनिवार अवकाश)')}</p>
              </button>

              <button
                type="button"
                onClick={() => setWorkingDaysMode('6days')}
                className={cn(
                  'p-3.5 rounded-[4px] border text-left transition-all cursor-pointer flex flex-col justify-between shadow-xs',
                  workingDaysMode === '6days'
                    ? 'bg-slate-100 border-primary text-slate-900 ring-1 ring-primary/40'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-bold text-slate-900">{tr('6-Day Week', '6-दिवसीय सप्ताह')}</span>
                  {workingDaysMode === '6days' && <CheckCircle2 className="h-4 w-4 text-primary" />}
                </div>
                <p className="text-xs text-slate-600">{tr('Monday to Saturday (Full Session)', 'सोमवार से शनिवार (पूर्ण सत्र)')}</p>
              </button>
            </div>
          </div>

          {/* Class Teacher & Section Settings */}
          <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              {tr('Class Section & Mentor Assignment', 'कक्षा सेक्शन और मेंटर आवंटन')}
            </h4>
            <div className="space-y-2">
              <VFSelect
                label={tr('Assigned Class Teacher', 'आवंटित क्लास टीचर')}
                value={classTeacher}
                onChange={(e) => setClassTeacher(String(e.target.value))}
                options={[
                  { label: 'Mrs. Sunita Verma (Mathematics)', value: 'Mrs. Sunita Verma' },
                  { label: 'Dr. Rajesh Sharma (Physics)', value: 'Dr. Rajesh Sharma' },
                  { label: 'Ms. Ananya Gupta (English)', value: 'Ms. Ananya Gupta' },
                  { label: 'Dr. Manoj Nair (Chemistry)', value: 'Dr. Manoj Nair' },
                  { label: 'Mr. Vivek Patel (Social Science)', value: 'Mr. Vivek Patel' },
                  { label: 'Mr. Rahul Kumar (Biology)', value: 'Mr. Rahul Kumar' },
                ]}
              />
            </div>
          </div>
        </div>
      </VFDrawer>

      {/* ═══════════════════════════════════════════════════════════════════════
          5. REASSIGN / EDIT PERIOD SLOT MODAL (VFDialog)
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={Boolean(editingSlot)}
        onClose={() => setEditingSlot(null)}
        title={
          editingSlot
            ? tr(
                `Edit Timetable Slot · ${editingSlot.day} (Period ${editingSlot.slotIndex + 1})`,
                `टाइमटेबल स्लॉट संपादित करें · ${editingSlot.day} (पीरियड ${editingSlot.slotIndex + 1})`
              )
            : tr('Edit Timetable Slot', 'टाइमटेबल स्लॉट संपादित करें')
        }
        description={tr(
          `${selectedClass} · Assigned Lecture Period & Faculty Allocation`,
          `${selectedClass} · आवंटित व्याख्यान पीरियड एवं शिक्षक विवरण`
        )}
        className="max-w-lg"
        bodyClassName="p-2.5 sm:p-3 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              size="sm"
              variant="outline"
              onClick={() => setEditingSlot(null)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              size="sm"
              variant="primary"
              className="font-bold shadow-xs"
              leftIcon={<Check className="h-3.5 w-3.5 text-white" />}
              onClick={handleSaveSlotEdit}
            >
              {t('action.saveChanges')}
            </VFButton>
          </div>
        }
      >
        {editingSlot && (
          <div className="p-2.5 sm:p-3 space-y-2.5">
            <div>
              <VFSelect
                label={tr('Subject Name', 'विषय का नाम')}
                value={editingSlot.subject}
                onChange={(e) =>
                  setEditingSlot({ ...editingSlot, subject: String(e.target.value) })
                }
                options={[
                  { label: 'Mathematics', value: 'Mathematics' },
                  { label: 'Physics', value: 'Physics' },
                  { label: 'Chemistry', value: 'Chemistry' },
                  { label: 'Biology', value: 'Biology' },
                  { label: 'English Literature', value: 'English Literature' },
                  { label: 'Social Science', value: 'Social Science' },
                  { label: 'Hindi Literature', value: 'Hindi Literature' },
                  { label: 'Computer Science', value: 'Computer Science' },
                  { label: 'Physical Education', value: 'Physical Education' },
                  { label: 'Fine Arts', value: 'Fine Arts' },
                  { label: 'Music & Drama', value: 'Music & Drama' },
                  { label: 'Library & Reading', value: 'Library & Reading' },
                  { label: 'Club Activity', value: 'Club Activity' },
                  { label: 'Mentorship & House Meeting', value: 'Mentorship & House Meeting' },
                ]}
              />
            </div>

            <div>
              <VFSelect
                label={tr('Faculty Teacher Assigned', 'नियुक्त शिक्षक')}
                value={editingSlot.teacher}
                onChange={(e) =>
                  setEditingSlot({ ...editingSlot, teacher: String(e.target.value) })
                }
                options={[
                  { label: 'Mrs. Sunita Verma (Maths)', value: 'Mrs. Sunita Verma' },
                  { label: 'Dr. Rajesh Sharma (Physics)', value: 'Dr. Rajesh Sharma' },
                  { label: 'Ms. Ananya Gupta (English)', value: 'Ms. Ananya Gupta' },
                  { label: 'Dr. Manoj Nair (Chemistry)', value: 'Dr. Manoj Nair' },
                  { label: 'Mr. Rahul Kumar (Biology)', value: 'Mr. Rahul Kumar' },
                  { label: 'Mr. Vivek Patel (Social Sci)', value: 'Mr. Vivek Patel' },
                  { label: 'Mr. Subhash Das (Computer Sci)', value: 'Mr. Subhash Das' },
                  { label: 'Coach Singh (Physical Ed)', value: 'Coach Singh' },
                  { label: 'Mrs. Joshi (Library)', value: 'Mrs. Joshi' },
                  { label: 'Mr. Mishra (Hindi)', value: 'Mr. Mishra' },
                  { label: 'Ms. Roy (Fine Arts)', value: 'Ms. Roy' },
                  { label: 'Mr. Ali (Music/Drama)', value: 'Mr. Ali' },
                  { label: 'Faculty Squad (Co-Curricular)', value: 'Faculty Squad' },
                ]}
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <VFSelect
                  label={tr('Room / Location', 'कक्ष / स्थान')}
                  value={editingSlot.room}
                  onChange={(e) =>
                    setEditingSlot({ ...editingSlot, room: String(e.target.value) })
                  }
                  options={[
                    { label: 'Room 101 (Home Room)', value: 'Room 101' },
                    { label: 'Room 102', value: 'Room 102' },
                    { label: 'Physics Lab 204', value: 'Lab 204' },
                    { label: 'Chemistry Lab 102', value: 'Lab 102' },
                    { label: 'Computer Lab 3', value: 'Lab 3' },
                    { label: 'Central Library', value: 'Central Library' },
                    { label: 'Fine Arts Studio 1', value: 'Studio 1' },
                    { label: 'Sports Ground', value: 'Sports Ground' },
                    { label: 'Auditorium', value: 'Auditorium' },
                    { label: 'Main Campus', value: 'Main Campus' },
                  ]}
                />
              </div>

              <div>
                <VFSelect
                  label={tr('Facility / Format', 'प्रकार / प्रारूप')}
                  value={editingSlot.isLab ? 'lab' : 'theory'}
                  onChange={(e) =>
                    setEditingSlot({ ...editingSlot, isLab: e.target.value === 'lab' })
                  }
                  options={[
                    { label: tr('Classroom (Theory)', 'कक्षा (थ्योरी)'), value: 'theory' },
                    { label: tr('Laboratory (Practical)', 'प्रयोगशाला (प्रैक्टिकल)'), value: 'lab' },
                  ]}
                />
              </div>
            </div>
          </div>
        )}
      </VFDrawer>

      {/* ═══════════════════════════════════════════════════════════════════════
          6. FACULTY WORKLOAD & SUBSTITUTION MANAGEMENT DRAWER
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isWorkloadDrawerOpen}
        onClose={() => {
          setIsWorkloadDrawerOpen(false);
          setIsAssigningProxy(false);
        }}
        title={tr('Faculty Workload & Substitutions', 'शिक्षक कार्यभार एवं प्रॉक्सी प्रतिस्थापन')}
        description={tr('Real-time proxy teacher allocation, weekly workload balancing, and room usage', 'रियल-टाइम प्रॉक्सी शिक्षक आवंटन, साप्ताहिक कार्यभार संतुलन और कक्ष उपयोग')}
        className="max-w-2xl"
        footerActions={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-slate-600 font-medium">
              {tr(`Academic Session: ${activeSession}`, `शैक्षणिक सत्र: ${activeSession}`)}
            </span>
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => {
                setIsWorkloadDrawerOpen(false);
                setIsAssigningProxy(false);
              }}
            >
              {t('action.cancel')}
            </VFButton>
          </div>
        }
      >
        <div className="p-2.5 sm:p-3 space-y-2.5">
          {/* Drawer Segmented Tab Control (task-only teachers see Substitutions only) */}
          {!isTeacher && (
            <VFTabs
              variant="pills"
              className="w-full"
              activeTabId={workloadDrawerTab}
              onTabChange={(id) => setWorkloadDrawerTab(id as 'substitutions' | 'faculty' | 'rooms')}
              items={[
                {
                  id: 'substitutions',
                  label: tr(`Today's Proxies (${substitutionsList.length})`, `आज के प्रॉक्सी (${substitutionsList.length})`),
                  icon: <UserCheck className="h-3.5 w-3.5" />,
                },
                {
                  id: 'faculty',
                  label: tr(`Faculty Workload (${facultyList.length})`, `शिक्षक कार्यभार (${facultyList.length})`),
                  icon: <Users className="h-3.5 w-3.5" />,
                },
                {
                  id: 'rooms',
                  label: tr(`Lab & Room Load (${roomList.length})`, `प्रयोगशाला व कक्ष भार (${roomList.length})`),
                  icon: <School className="h-3.5 w-3.5" />,
                },
              ]}
            />
          )}

          {/* TAB 1: SUBSTITUTIONS */}
          {workloadDrawerTab === 'substitutions' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between p-3 rounded-[4px] bg-slate-50 border border-slate-200 shadow-xs">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    {tr(`Active Substitution Slips (${substitutionsList.length})`, `सक्रिय प्रॉक्सी पर्चियां (${substitutionsList.length})`)}
                  </h4>
                  <p className="text-xs text-slate-600 font-medium mt-0.5">
                    {tr('Cover absent faculty with available teachers based on free period slots', 'खाली पीरियड स्लॉट के आधार पर अनुपस्थित शिक्षक की जगह उपलब्ध शिक्षक नियुक्त करें')}
                  </p>
                </div>
                {canCreateProxy && (
                  <VFButton
                    size="sm"
                    variant={isAssigningProxy ? 'outline' : 'primary'}
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setIsAssigningProxy(!isAssigningProxy)}
                  >
                    {isAssigningProxy ? t('action.cancel') : tr('Assign Proxy', 'प्रॉक्सी नियुक्त करें')}
                  </VFButton>
                )}
              </div>

              {isAssigningProxy && canCreateProxy && (
                <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-200 shadow-md space-y-2 animate-scale-in">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-slate-900" />
                      <h4 className="text-sm font-bold text-slate-900">
                        {tr('Appoint Substitute Proxy Teacher', 'वैकल्पिक प्रॉक्सी शिक्षक नियुक्त करें')}
                      </h4>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <VFSelect
                        label={tr('Absent Faculty Member', 'अनुपस्थित शिक्षक')}
                        value={newAbsentTeacher}
                        onChange={(e) => setNewAbsentTeacher(String(e.target.value))}
                        options={[
                          { label: 'Dr. Rajesh Sharma (Physics)', value: 'Dr. Rajesh Sharma' },
                          { label: 'Ms. Pooja Rao (English)', value: 'Ms. Pooja Rao' },
                          { label: 'Mr. Arvind Gupta (Social)', value: 'Mr. Arvind Gupta' },
                          { label: 'Mr. Rahul Kumar (Biology)', value: 'Mr. Rahul Kumar' },
                        ]}
                      />
                    </div>
                    <div>
                      <VFSelect
                        label={tr('Assign Proxy Teacher (Free Slot)', 'प्रॉक्सी शिक्षक चुनें (खाली स्लॉट)')}
                        value={newProxyTeacher}
                        onChange={(e) => setNewProxyTeacher(String(e.target.value))}
                        options={[
                          { label: 'Mrs. Sunita Verma (Maths - Free Period 3)', value: 'Mrs. Sunita Verma' },
                          { label: 'Mrs. Joshi (English - Free Period 5)', value: 'Mrs. Joshi' },
                          { label: 'Mr. Vivek Patel (Social - Free Period 6)', value: 'Mr. Vivek Patel' },
                          { label: 'Mr. Subhash Das (Computer - Free Period 4)', value: 'Mr. Subhash Das' },
                        ]}
                      />
                    </div>
                    <div>
                      <VFSelect
                        label={tr('Target Period & Time', 'लक्ष्य पीरियड एवं समय')}
                        value={newProxyPeriod}
                        onChange={(e) => setNewProxyPeriod(String(e.target.value))}
                        options={[
                          { label: 'Period 1 (08:00 – 08:45 AM)', value: 'Period 1 (08:00 – 08:45 AM)' },
                          { label: 'Period 2 (08:45 – 09:30 AM)', value: 'Period 2 (08:45 – 09:30 AM)' },
                          { label: 'Period 3 (09:30 – 10:15 AM)', value: 'Period 3 (09:30 – 10:15 AM)' },
                          { label: 'Period 4 (10:30 – 11:15 AM)', value: 'Period 4 (10:30 – 11:15 AM)' },
                          { label: 'Period 5 (11:15 – 12:00 PM)', value: 'Period 5 (11:15 – 12:00 PM)' },
                          { label: 'Period 6 (12:45 – 01:30 PM)', value: 'Period 6 (12:45 – 01:30 PM)' },
                          { label: 'Period 7 (01:30 – 02:15 PM)', value: 'Period 7 (01:30 – 02:15 PM)' },
                        ]}
                      />
                    </div>
                    <div>
                      <VFInput
                        label={tr('Subject / Topic', 'विषय / टॉपिक')}
                        value={newProxySubject}
                        onChange={(e) => setNewProxySubject(e.target.value)}
                        placeholder="e.g. Mathematics or Physics Lab"
                      />
                    </div>
                    <div>
                      <VFInput
                        label={tr('Room / Lab Assigned', 'आवंटित कक्ष / लैब')}
                        value={newProxyRoom}
                        onChange={(e) => setNewProxyRoom(e.target.value)}
                        placeholder="e.g. Room 101 or Lab 204"
                      />
                    </div>
                    {isTeacher && !selectedClass && (
                      <div>
                        <VFInput
                          label={tr('Class-Section', 'कक्षा-सेक्शन')}
                          value={newProxyClassSection}
                          onChange={(e) => setNewProxyClassSection(e.target.value)}
                          placeholder="e.g. 10-A"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <VFInput
                      label={tr('Reason / Notes for Record', 'रिकॉर्ड के लिए कारण / टिप्पणी')}
                      value={newProxyReason}
                      onChange={(e) => setNewProxyReason(e.target.value)}
                      placeholder="e.g. Approved medical leave coverage"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <VFButton size="sm" variant="outline" onClick={() => setIsAssigningProxy(false)}>
                      {t('action.cancel')}
                    </VFButton>
                    <VFButton size="sm" leftIcon={<Check className="h-3.5 w-3.5" />} onClick={handleCreateProxy}>
                      {tr('Confirm Proxy Assignment', 'प्रॉक्सी नियुक्ति की पुष्टि करें')}
                    </VFButton>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {substitutionsList.length === 0 ? (
                  <div className="p-3.5 rounded-[4px] bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    {tr('No proxy substitutions scheduled today.', 'आज कोई प्रॉक्सी प्रतिस्थापन निर्धारित नहीं है।')}
                  </div>
                ) : (
                  substitutionsList.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                          <UserX className="h-3.5 w-3.5 text-slate-500" />
                          {sub.absentTeacher} ({tr('Absent', 'अनुपस्थित')})
                        </span>
                        <span className="text-xs text-slate-500">➔</span>
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1">
                          <UserCheck className="h-3.5 w-3.5 text-slate-900" />
                          {tr('Assigned', 'नियुक्त')}: {sub.proxyTeacher}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900">
                        {sub.subject} • <span className="text-slate-600 font-mono">{sub.room}</span>
                      </p>
                      <p className="text-xs text-slate-600 font-mono">
                        {sub.period} · {sub.reason}
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {canEditProxy ? (
                        <VFButton
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const nextStatus = sub.status === 'Assigned' ? 'Confirmed' : sub.status === 'Confirmed' ? 'Completed' : 'Assigned';
                            setSubstitutionsList(substitutionsList.map((s) => s.id === sub.id ? { ...s, status: nextStatus } : s));
                            addNotification({
                              title: tr('Proxy Status Updated', 'प्रॉक्सी स्थिति अपडेट हुई'),
                              description: tr(`${sub.proxyTeacher}'s duty status set to ${nextStatus}.`, `${sub.proxyTeacher} की ड्यूटी स्थिति ${nextStatus} सेट की गई।`),
                              type: 'info',
                            });
                          }}
                          className={cn(
                            'h-7 px-2.5 text-xs font-mono font-bold rounded-[4px]',
                            sub.status === 'Confirmed'
                              ? 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100 hover:border-sky-300'
                              : sub.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300'
                              : 'bg-slate-100 text-slate-700 border-slate-200 hover:text-slate-900'
                          )}
                          leftIcon={<Check className="h-3 w-3" />}
                          title={tr('Click to toggle status (Assigned -> Confirmed -> Completed)', 'स्थिति बदलने के लिए क्लिक करें')}
                        >
                          {sub.status}
                        </VFButton>
                      ) : (
                        <span
                          className={cn(
                            'inline-flex items-center h-7 px-2.5 text-xs font-mono font-bold rounded-[4px] border',
                            sub.status === 'Confirmed'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : sub.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          )}
                        >
                          {sub.status}
                        </span>
                      )}

                      {canDeleteProxy && (
                        <VFButton
                          type="button"
                          size="icon"
                          variant="danger"
                          onClick={() => setDeleteProxyTarget(sub)}
                          className="h-7 w-7 rounded-[4px]"
                          title={tr('Remove proxy appointment', 'प्रॉक्सी नियुक्ति हटाएं')}
                          aria-label={tr('Remove proxy appointment', 'प्रॉक्सी नियुक्ति हटाएं')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      )}
                    </div>
                  </div>
                ))
                )}
              </div>
            </div>
          )}

          {/* TAB 2: FACULTY WORKLOAD */}
          {!isTeacher && workloadDrawerTab === 'faculty' && (
            <div className="space-y-2">
              <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    {tr('Weekly Teaching Quotas & Allocation', 'साप्ताहिक शिक्षण कोटा एवं आवंटन')}
                  </h4>
                  <p className="text-xs text-slate-600 font-medium mt-0.5">
                    {tr('Standard departmental limit: 28 Periods / Week', 'मानक विभागीय सीमा: 28 पीरियड / सप्ताह')}
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-600 px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                  {tr('Quota: 28 P/Wk', 'कोटा: 28 पीरियड')}
                </span>
              </div>

              <div className="space-y-2.5">
                {facultyList.length === 0 ? (
                  <div className="p-3.5 rounded-[4px] bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    {tr('No faculty workload data yet. Schedule timetable periods to see live assignments.', 'अभी कोई शिक्षक कार्यभार डेटा नहीं है। लाइव आवंटन देखने के लिए टाइमटेबल पीरियड शेड्यूल करें।')}
                  </div>
                ) : (
                  facultyList.map((f) => {
                    const percentage = Math.min(100, Math.round((f.assignedPeriods / f.maxPeriods) * 100));
                    return (
                      <div
                        key={f.id}
                        className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 shadow-xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{f.name}</p>
                            <p className="text-xs text-slate-600 font-medium">
                              {f.department} · {tr('Available', 'उपलब्ध')}: {f.freePeriodsToday}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-mono font-bold text-slate-900">
                              {f.assignedPeriods} / {f.maxPeriods} {tr('Periods', 'पीरियड')}
                            </span>
                            <span className="text-xs font-mono block mt-0.5 text-slate-600">
                              {f.status}
                            </span>
                          </div>
                        </div>

                        <div className="w-full h-1.5 bg-slate-200 rounded-xs overflow-hidden">
                          <div
                            className="h-full rounded-xs bg-primary transition-all"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ROOM UTILIZATION */}
          {!isTeacher && workloadDrawerTab === 'rooms' && (
            <div className="space-y-2">
              <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    {tr('Infrastructure & Lab Utilization', 'अवसंरचना एवं प्रयोगशाला उपयोग')}
                  </h4>
                  <p className="text-xs text-slate-600 font-medium mt-0.5">
                    {tr('Live schedule occupancy across science laboratories and activity rooms', 'विज्ञान प्रयोगशालाओं व गतिविधि कक्षों की लाइव उपलब्धता')}
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-600 px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                  {roomList.length} {tr('Facilities Monitored', 'कक्ष मॉनिटर')}
                </span>
              </div>

              <div className="space-y-2.5">
                {roomList.length === 0 ? (
                  <div className="p-3.5 rounded-[4px] bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    {tr('No room utilization data yet. Schedule timetable periods to see live occupancy.', 'अभी कोई कक्ष उपयोग डेटा नहीं है। लाइव उपलब्धता देखने के लिए टाइमटेबल पीरियड शेड्यूल करें।')}
                  </div>
                ) : (
                  roomList.map((r) => (
                    <div
                      key={r.id}
                      className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 shadow-xs flex items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-bold text-slate-900">{r.name}</p>
                        <p className="text-xs text-slate-600 font-medium">
                          {r.type} · {r.capacity ? `${tr('Capacity', 'क्षमता')}: ${r.capacity} ${tr('Students', 'छात्र')}` : `${r.assignedPeriods} / ${totalWeeklySlots} ${tr('Slots', 'स्लॉट')}`}
                        </p>
                        <p className="text-xs font-mono text-slate-600 font-semibold truncate">
                          {tr('Active', 'सक्रिय')}: {r.currentClass}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-sm font-bold font-mono block text-slate-900">
                          {r.utilizationRate}% {tr('Utilized', 'उपयोग')}
                        </span>
                        <span className="text-xs font-mono text-slate-600 mt-0.5 block">
                          {tr('Occupied', 'व्यस्त')}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </VFDrawer>

      {/* ═══════════════════════════════════════════════════════════════════════
          6. MULTI-FORMAT EXPORT TIMETABLE MODAL
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title={tr('Export Academic Timetable', 'शैक्षणिक टाइमटेबल एक्सपोर्ट करें')}
        description={tr(
          `Download weekly period schedules, matrix spreadsheets, and archive packages for ${selectedClass}`,
          `${selectedClass} के लिए साप्ताहिक पीरियड शेड्यूल, स्प्रेडशीट व पैकेज डाउनलोड करें`
        )}
        className="max-w-lg"
        bodyClassName="p-2.5 sm:p-3 space-y-2.5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsExportModalOpen(false)}
              disabled={isExporting}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExecuteExport}
              disabled={isExporting}
            >
              {isExporting ? tr('Exporting...', 'एक्सपोर्ट हो रहा है...') : tr('Generate & Download', 'जनरेट व डाउनलोड करें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div className={cn('grid gap-2.5', isTeacher ? 'grid-cols-2' : 'grid-cols-3')}>
            {!isTeacher && (
              <button
                type="button"
                onClick={() => setExportFormat('bundle')}
                className={cn(
                  'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                  exportFormat === 'bundle'
                    ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                )}
              >
                <Archive className="h-5 w-5 mx-auto text-slate-700" />
                <span className="text-xs font-bold block">{tr('Complete ZIP', 'पूर्ण ZIP')}</span>
                <span className="text-[10px] text-slate-500 block">CSV + JSON</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setExportFormat('csv')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'csv'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <FileSpreadsheet className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">Excel / CSV</span>
              <span className="text-[10px] text-slate-500 block">{tr('Spreadsheet', 'स्प्रेडशीट')}</span>
            </button>

            <button
              type="button"
              onClick={() => setExportFormat('pdf')}
              className={cn(
                'p-3 rounded-[4px] border text-center transition-all cursor-pointer space-y-1',
                exportFormat === 'pdf'
                  ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              )}
            >
              <Printer className="h-5 w-5 mx-auto text-slate-700" />
              <span className="text-xs font-bold block">{tr('Printable PDF', 'प्रिंट योग्य PDF')}</span>
              <span className="text-[10px] text-slate-500 block">{tr('Document', 'दस्तावेज़')}</span>
            </button>
          </div>

          {isExporting && (
            <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 flex items-center gap-2">
              <span className="animate-spin text-slate-900">⟳</span>
              <span>{exportProgressText || tr('Processing...', 'प्रक्रिया चल रही है...')}</span>
            </div>
          )}
        </div>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteProxyTarget)}
        onClose={() => setDeleteProxyTarget(null)}
        onConfirm={() => {
          if (deleteProxyTarget) {
            setSubstitutionsList(substitutionsList.filter((s) => s.id !== deleteProxyTarget.id));
            addNotification({
              title: tr('Proxy Appointment Removed', 'प्रॉक्सी नियुक्ति हटाई गई'),
              description: tr(
                `Substitute coverage record for ${deleteProxyTarget.absentTeacher} dismissed.`,
                `${deleteProxyTarget.absentTeacher} के लिए वैकल्पिक प्रॉक्सी रिकॉर्ड हटाया गया।`
              ),
              type: 'info',
            });
            setDeleteProxyTarget(null);
          }
        }}
        variant="danger"
        title={isHindi ? 'प्रॉक्सी नियुक्ति हटाएं?' : 'Remove Proxy Appointment?'}
        description={
          deleteProxyTarget
            ? tr(
                `Are you sure you want to dismiss substitute coverage by ${deleteProxyTarget.proxyTeacher} for ${deleteProxyTarget.absentTeacher}?`,
                `क्या आप वाकई ${deleteProxyTarget.absentTeacher} के स्थान पर ${deleteProxyTarget.proxyTeacher} की प्रॉक्सी नियुक्ति हटाना चाहते हैं?`
              )
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Remove'}
        cancelLabel={t('action.cancel')}
      />
    </VFPageContainer>
  );
}
