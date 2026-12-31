import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import {
  AttendanceOverviewView,
  ParentNotificationsView,
  StudentLeaveView,
  type AttendanceView,
} from '../components/attendance/AttendanceSubViews';
import { FamilyAttendanceCalendar } from '../components/attendance/FamilyAttendanceCalendar';
import { FamilyLeaveApplicationsPanel } from '../components/attendance/FamilyLeaveApplicationsPanel';
import {
  confirmAction as confirmModalAction,
  showCompletionModal,
  showErrorModal,
  showRejectionModal,
} from '../lib/actionModal';
import { showToast } from '../layouts/ToastContainer';
import {
  VFPageContainer,
  VFPageToolbar,
  VFPersonPhoto,
  VFSearchBar,
  VFButton,
  VFSelect,
  VFDatePicker,
  VFBadge,
  VFStatCard,
  VFDataTable,
  VFDrawer,
  VFDialog,
  VFConfirmDialog,
  VFTabs,
  VFCard,
  VFInput,
  VFTable,
  VFTableHead,
  VFTableBody,
  VFTableRow,
  VFTableHeaderCell,
  VFTableCell,
  VFEmptyState,
  VFLoadingTable,
  cn,
} from '@vidyafloww/ui';
import {
  CheckSquare,
  UserCheck,
  UserX,
  FileCheck,
  Check,
  X,
  Eye,
  ChevronLeft,
  ChevronRight,
  Printer,
  CheckCircle2,
  CalendarDays,
  History,
  Download,
  Clock,
  CalendarOff,
  Send,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { apiClient } from '@vidyafloww/api';
import { splitClassSection } from '@vidyafloww/utils';

export const Route = createFileRoute('/attendance')({
  component: AttendancePage,
});

interface AttendanceLeave {
  id: string;
  leave_type: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  from_date: string;
  to_date: string;
  days_count?: number;
  decision_remarks?: string;
}

interface CorrectionLogEntry {
  id: string;
  record_id: string;
  student_id: string | null;
  admission_number: string;
  student_name: string;
  class_section_label: string;
  attendance_date: string;
  previous_status: RawAttendanceStatus;
  new_status: RawAttendanceStatus;
  reason: string;
  corrected_by_name: string;
  created_at: string;
}

interface FamilyStudentSummary {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
  attendance_pct: string;
}

const attendanceStatuses = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  half_day: 'Half Day',
  medical_leave: 'Leave',
} as const;
type SavedStatus = keyof typeof attendanceStatuses;
type RawAttendanceStatus = SavedStatus;
type AttendanceStatus = (typeof attendanceStatuses)[SavedStatus] | 'Unmarked';

function normalizeSavedStatus(raw: string | null | undefined): SavedStatus | null {
  if (!raw) return null;
  if (raw in attendanceStatuses) return raw as SavedStatus;
  return null;
}

type AttendanceDay = {
  id?: string;
  admission_number?: string;
  student_name?: string;
  class_section_label?: string;
  attendance_date: string;
  status: RawAttendanceStatus;
  check_in_time: string;
  remarks: string;
};

type RosterRow = {
  id: string;
  admission_number: string;
  student_name: string;
  roll_number: string;
  class_section_label: string;
  status: RawAttendanceStatus | null;
  check_in_time: string;
  remarks?: string;
  can_mark: boolean;
  on_leave?: boolean;
  leave_status?: string | null;
  leave_type?: string | null;
  correction_count?: number;
  latest_correction_reason?: string;
};

interface AttendanceSubmissionSummary {
  id?: string;
  is_submitted: boolean;
  status?: string;
  submitted_at: string;
  submitted_by_name: string;
  total_students: number;
  present_count: number;
  absent_count: number;
  late_count: number;
  half_day_count: number;
  leave_count: number;
  in_app_sent_count: number;
  whatsapp_sent_count: number;
  blocked_count: number;
  notifications_dispatched_at: string | null;
}

type AlertChannelOption = 'in_app' | 'whatsapp' | 'both';

function channelOptionLabel(channel: AlertChannelOption, isHindi: boolean): string {
  if (channel === 'in_app') return 'In-App';
  if (channel === 'whatsapp') return 'WhatsApp';
  return isHindi ? 'दोनों (In-App + WhatsApp)' : 'Both (In-App + WhatsApp)';
}

function channelOptionToList(channel: AlertChannelOption): Array<'in_app' | 'whatsapp'> {
  if (channel === 'in_app') return ['in_app'];
  if (channel === 'whatsapp') return ['whatsapp'];
  return ['in_app', 'whatsapp'];
}

interface NotifyParentsSummary {
  channel: string;
  students_targeted: number;
  recipients_targeted: number;
  delivered: number;
  sent: number;
  in_app_sent: number;
  whatsapp_sent: number;
  blocked: number;
  failed: number;
}

interface SubmitAttendanceResponse {
  success: boolean;
  submission: AttendanceSubmissionSummary;
  notification_summary: {
    in_app_sent: number;
    whatsapp_sent: number;
    blocked: number;
    recipients_targeted: number;
  };
}

type StudentAttendanceRecord = {
  id: string;
  admNo: string;
  name: string;
  rollNo: string;
  class: string;
  rawStatus: SavedStatus | null;
  status: AttendanceStatus;
  punchTime: string;
  remarks: string;
  canMark: boolean;
  onLeave: boolean;
  leaveType: string | null;
  correctionCount: number;
  latestCorrectionReason: string;
  isDraftDirty?: boolean;
};

type DayActivityBox = {
  dayNumber: number;
  dateStr: string;
  dayName: string;
  status: AttendanceStatus;
  punchIn?: string;
  note?: string;
};

function computeWeightedRate(records: { status: string }[]): number {
  if (records.length === 0) return 0;
  let weighted = 0;
  for (const item of records) {
    if (item.status === 'present' || item.status === 'late') weighted += 1;
    else if (item.status === 'half_day') weighted += 0.5;
  }
  return Math.round((weighted / records.length) * 100);
}

function toRegisterDay(records: AttendanceDay[], month: string, hi: boolean) {
  const [year, monthNum] = month.split('-').map(Number);
  const first = new Date(year, monthNum - 1, 1);
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const rows = new Map(records.map((item) => [item.attendance_date, item]));
  const presentDays = records.filter((item) => item.status === 'present' || item.status === 'late').length;
  const halfDays = records.filter((item) => item.status === 'half_day').length;
  const leaveDays = records.filter((item) => item.status === 'medical_leave').length;
  const absentDays = records.filter((item) => item.status === 'absent').length;
  const days: DayActivityBox[] = Array.from({ length: daysInMonth }, (_, index) => {
    const dayNumber = index + 1;
    const dateStr = `${month}-${String(dayNumber).padStart(2, '0')}`;
    const recorded = rows.get(dateStr);
    const normalized = normalizeSavedStatus(recorded?.status);
    const dayDate = new Date(year, monthNum - 1, dayNumber);
    return {
      dayNumber,
      dateStr,
      dayName: dayDate.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { weekday: 'short' }),
      status: normalized ? attendanceStatuses[normalized] : 'Unmarked',
      punchIn: recorded?.check_in_time || undefined,
      note: recorded?.remarks,
    };
  });
  return {
    year,
    monthName: first.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { month: 'long' }),
    startOffset: (first.getDay() + 6) % 7,
    totalSchoolDays: records.length,
    presentDays,
    halfDays,
    leaveDays,
    absentDays,
    rate: computeWeightedRate(records),
    days,
  };
}

function localDateString() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((piece) => String(piece).padStart(2, '0'))
    .join('-');
}

function AttendancePage() {
  const { activeMembership, memberships, currentUser, activeBranchId } = useGlobalStore();
  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const isAdminOrExec =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);
  const isTeacherOnly =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.TEACHER) && !isAdminOrExec
      : (activeMembership?.user_type || currentUser?.user_type) === ROLES.TEACHER;
  const isParentRole =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.PARENT) && !effectiveRoles.includes(ROLES.STUDENT)
      : (activeMembership?.user_type || currentUser?.user_type) === ROLES.PARENT;
  const isStudentOrParent =
    effectiveRoles.length > 0
      ? (effectiveRoles.includes(ROLES.STUDENT) || effectiveRoles.includes(ROLES.PARENT)) &&
        !effectiveRoles.includes(ROLES.TEACHER) &&
        !isAdminOrExec
      : [ROLES.STUDENT, ROLES.PARENT].includes(
          (activeMembership?.user_type || currentUser?.user_type || '') as never
        );

  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const location = useLocation();
  const navigate = useNavigate();
  React.useEffect(() => {
    document.title = t('page.attendance') + ' – AdarshFlow';
  }, [t]);

  const activeView = React.useMemo<AttendanceView>(() => {
    try {
      const raw = new URLSearchParams(location.searchStr || '').get('view') || 'overview';
      const valid: AttendanceView[] = [
        'overview',
        'students',
        'student-leave',
        'reports',
        'notifications',
      ];
      return valid.includes(raw as AttendanceView) ? (raw as AttendanceView) : 'overview';
    } catch {
      return 'overview';
    }
  }, [location.searchStr]);

  const setActiveView = React.useCallback(
    (view: AttendanceView) => {
      navigate({ to: '/attendance', search: { view } as never });
    },
    [navigate]
  );

  const [classFilter, setClassFilter] = React.useState('');
  const [selectedDate, setSelectedDate] = React.useState(localDateString);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [draftMarks, setDraftMarks] = React.useState<Record<string, SavedStatus>>({});
  const [isDraftDrawerOpen, setIsDraftDrawerOpen] = React.useState(false);
  const [isSavingBulk, setIsSavingBulk] = React.useState(false);
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = React.useState(false);
  const [submitCorrectionReason, setSubmitCorrectionReason] = React.useState('');
  const [submitChannel, setSubmitChannel] = React.useState<AlertChannelOption>('both');
  const [isAbsentAlertDialogOpen, setIsAbsentAlertDialogOpen] = React.useState(false);
  const [absentAlertChannel, setAbsentAlertChannel] = React.useState<AlertChannelOption>('both');
  const [absentAlertMessage, setAbsentAlertMessage] = React.useState('');
  const [isSendingAbsentAlert, setIsSendingAbsentAlert] = React.useState(false);
  const [confirmAction, setConfirmAction] = React.useState<
    { type: 'markAll' } | { type: 'leave'; id: string; name: string; decision: 'Approved' | 'Rejected' } | null
  >(null);

  // Student Attendance Report export
  const [isExportingCsv, setIsExportingCsv] = React.useState(false);

  // Student / Parent Self-View State
  const [selectedChildAdm, setSelectedChildAdm] = React.useState('');

  const datePickerId = React.useId();
  const classSelectId = React.useId();
  const searchInputId = React.useId();
  const client = useQueryClient();
  const schoolId = activeMembership?.school_id ?? currentUser?.active_school_id;
  const key = ['attendance-register', activeMembership?.id, schoolId, activeBranchId];

  // Staff / Admin Roster Query (never triggered for STUDENT / PARENT)
  const roster = useQuery({
    queryKey: [...key, 'roster', selectedDate, classFilter],
    enabled: !isStudentOrParent,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{
          results: RosterRow[];
          classes: string[];
          class_section: string | null;
          active_leaves?: AttendanceLeave[];
          all_leaves?: AttendanceLeave[];
          submission?: AttendanceSubmissionSummary | null;
        }>('/attendance/roster/', {
          signal,
          params: { date: selectedDate, class_section: classFilter || undefined },
        })
      ).data,
  });

  // Self-Scoped Family / Student Query
  const familyRecords = useQuery({
    queryKey: [...key, 'family-records'],
    enabled: isStudentOrParent,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{
          results: AttendanceDay[];
          leaves?: AttendanceLeave[];
          students?: FamilyStudentSummary[];
        }>('/attendance/records/', { signal })
      ).data,
  });

  const selectedClass = roster.data?.class_section ?? '';
  const submission = roster.data?.submission ?? null;
  const baseRoster: StudentAttendanceRecord[] = React.useMemo(
    () =>
      (roster.data?.results ?? []).map((row) => {
        const normalized = normalizeSavedStatus(row.status);
        return {
          id: row.id,
          admNo: row.admission_number,
          name: row.student_name,
          rollNo: row.roll_number,
          class: row.class_section_label,
          rawStatus: normalized,
          status: normalized ? attendanceStatuses[normalized] : 'Unmarked',
          punchTime: row.check_in_time,
          remarks: row.remarks ?? '',
          canMark: row.can_mark,
          onLeave: Boolean(row.on_leave),
          leaveType: row.leave_type ?? null,
          correctionCount: row.correction_count ?? 0,
          latestCorrectionReason: row.latest_correction_reason ?? '',
        };
      }),
    [roster.data]
  );

  const dirtyEntries = React.useMemo(() => {
    const out: Record<string, SavedStatus> = {};
    for (const s of baseRoster) {
      const draft = draftMarks[s.id];
      if (draft && draft !== s.rawStatus) {
        out[s.id] = draft;
      }
    }
    return out;
  }, [baseRoster, draftMarks]);

  const dirtyCount = React.useMemo(() => Object.keys(dirtyEntries).length, [dirtyEntries]);
  const hasExistingSavedChanges = React.useMemo(
    () =>
      baseRoster.some((s) => {
        const draft = dirtyEntries[s.id];
        return Boolean(draft && s.rawStatus !== null && draft !== s.rawStatus);
      }),
    [baseRoster, dirtyEntries]
  );

  const studentRoster: StudentAttendanceRecord[] = React.useMemo(
    () =>
      baseRoster.map((s) => {
        const effectiveRaw = dirtyEntries[s.id] ?? s.rawStatus;
        return {
          ...s,
          status: effectiveRaw ? attendanceStatuses[effectiveRaw] : 'Unmarked',
          isDraftDirty: Boolean(dirtyEntries[s.id]),
        };
      }),
    [baseRoster, dirtyEntries]
  );
  const isLoadingRoster = roster.isPending;

  // Drawer States
  const [selectedStudentIndex, setSelectedStudentIndex] = React.useState<number | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState<boolean>(false);
  const [drawerActiveTab, setDrawerActiveTab] = React.useState<'heatmap' | 'leaves' | 'corrections'>('heatmap');
  const [inspectedDay, setInspectedDay] = React.useState<DayActivityBox | null>(null);
  const selectedStudent = selectedStudentIndex !== null ? studentRoster[selectedStudentIndex] : undefined;

  const dossier = useQuery({
    queryKey: [...key, 'dossier', selectedStudent?.id],
    enabled: !isStudentOrParent && isDrawerOpen && Boolean(selectedStudent),
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{
          records: AttendanceDay[];
          leaves: AttendanceLeave[];
          corrections?: CorrectionLogEntry[];
        }>(`/attendance/roster/${selectedStudent?.id}/`, { signal })
      ).data,
  });

  const activeStudent = React.useMemo(() => {
    if (!selectedStudent) return undefined;
    const records = dossier.data?.records ?? [];
    const byMonth = new Map<string, AttendanceDay[]>();
    for (const record of records) {
      const month = record.attendance_date.slice(0, 7);
      const days = byMonth.get(month) ?? [];
      days.push(record);
      byMonth.set(month, days);
    }
    const monthlyHeatmap = Array.from(byMonth, ([month, days]) => toRegisterDay(days, month, isHindi));
    const presentDays = monthlyHeatmap.reduce((count, month) => count + month.presentDays, 0);
    const absentDays = monthlyHeatmap.reduce((count, month) => count + month.absentDays, 0);
    const leaveDays = monthlyHeatmap.reduce((count, month) => count + month.leaveDays, 0);
    return {
      ...selectedStudent,
      monthlyHeatmap,
      leaves: dossier.data?.leaves ?? [],
      corrections: dossier.data?.corrections ?? [],
      stats: {
        presentDays,
        absentDays,
        leaveDays,
        attendanceRate: computeWeightedRate(records),
        totalDays: records.length,
      },
    };
  }, [selectedStudent, dossier.data, isHindi]);

  const openStudentDrawer = (student: StudentAttendanceRecord) => {
    const idx = studentRoster.findIndex((s) => s.id === student.id);
    setSelectedStudentIndex(idx >= 0 ? idx : 0);
    setInspectedDay(null);
    setDrawerActiveTab('heatmap');
    setIsDrawerOpen(true);
  };

  const handlePrevStudent = React.useCallback(() => {
    if (selectedStudentIndex !== null && selectedStudentIndex > 0) {
      setSelectedStudentIndex(selectedStudentIndex - 1);
      setInspectedDay(null);
    }
  }, [selectedStudentIndex]);

  const handleNextStudent = React.useCallback(() => {
    if (selectedStudentIndex !== null && selectedStudentIndex < studentRoster.length - 1) {
      setSelectedStudentIndex(selectedStudentIndex + 1);
      setInspectedDay(null);
    }
  }, [selectedStudentIndex, studentRoster.length]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isDrawerOpen || confirmAction || isSubmitDialogOpen) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') handlePrevStudent();
      if (e.key === 'ArrowRight') handleNextStudent();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, confirmAction, isSubmitDialogOpen, handlePrevStudent, handleNextStudent]);

  const handleSubmitAttendance = React.useCallback(async (correctionReasonOverride?: string): Promise<boolean> => {
    const entries = baseRoster
      .filter((student) => student.canMark && (dirtyEntries[student.id] ?? student.rawStatus) !== null)
      .map((student) => {
        const effectiveStatus = (dirtyEntries[student.id] ?? student.rawStatus)!;
        return {
          admission_number: student.admNo,
          student_name: student.name,
          roll_number: student.rollNo,
          status: effectiveStatus,
          check_in_time:
            effectiveStatus === 'absent' || effectiveStatus === 'medical_leave'
              ? ''
              : student.punchTime || '07:50 AM',
          remarks: student.remarks || '',
        };
      });

    if (isSavingBulk || entries.length === 0 || !selectedClass) return false;
    setIsSavingBulk(true);
    try {
      const reason = (correctionReasonOverride ?? submitCorrectionReason).trim();
      const res = await apiClient.post<SubmitAttendanceResponse>(API_ENDPOINTS.ATTENDANCE.SUBMIT, {
        attendance_date: selectedDate,
        class_section_label: selectedClass,
        ...(reason ? { correction_reason: reason } : {}),
        notify_channels: channelOptionToList(submitChannel),
        notify_statuses: ['absent'],
        entries,
      });
      const ns = res.data.notification_summary ?? {
        in_app_sent: 0,
        whatsapp_sent: 0,
        blocked: 0,
        recipients_targeted: 0,
      };
      setDraftMarks({});
      setSubmitCorrectionReason('');
      setIsSubmitDialogOpen(false);
      await client.invalidateQueries({ queryKey: key });
      showToast({
        type: 'success',
        duration: 5000,
        title: isHindi
          ? `${selectedClass} (${selectedDate}) की उपस्थिति सबमिट हो गई`
          : `Attendance submitted — ${selectedClass} (${selectedDate})`,
        description: isHindi
          ? `अभिभावक अलर्ट · In-App: ${ns.in_app_sent} · WhatsApp: ${ns.whatsapp_sent} · अवरुद्ध: ${ns.blocked}`
          : `Parent alerts · In-App: ${ns.in_app_sent} · WhatsApp: ${ns.whatsapp_sent} · Blocked: ${ns.blocked}`,
      });
      return true;
    } catch (err) {
      showToast({
        type: 'error',
        title: isHindi ? 'उपस्थिति सबमिट नहीं हो सकी' : 'Could not submit attendance',
        description: err instanceof Error ? err.message : undefined,
      });
      return false;
    } finally {
      setIsSavingBulk(false);
    }
  }, [
    baseRoster,
    client,
    dirtyEntries,
    isHindi,
    isSavingBulk,
    key,
    selectedClass,
    selectedDate,
    submitChannel,
    submitCorrectionReason,
  ]);

  const handleOpenAbsentAlertDialog = React.useCallback(() => {
    setAbsentAlertMessage(
      isHindi
        ? `प्रिय अभिभावक, आपका बच्चा आज (${selectedDate}) विद्यालय से अनुपस्थित है। कृपया आवश्यकतानुसार कक्षा शिक्षक को सूचित करें।`
        : `Dear Parent, your ward was marked absent on ${selectedDate}. Please contact the class teacher if this was unplanned.`
    );
    setIsAbsentAlertDialogOpen(true);
  }, [isHindi, selectedDate]);

  const handleSendAbsentAlert = React.useCallback(async () => {
    const absentRows = studentRoster.filter((s) => s.status === 'Absent');
    if (isSendingAbsentAlert || absentRows.length === 0) return;
    setIsSendingAbsentAlert(true);
    try {
      const admissionNumbers = absentRows.map((s) => s.admNo.trim()).filter(Boolean);
      const res = await apiClient.post<{ success: boolean; summary: NotifyParentsSummary }>(
        API_ENDPOINTS.ATTENDANCE.NOTIFY_PARENTS,
        {
          attendance_date: selectedDate,
          class_section_label: selectedClass,
          channel: absentAlertChannel,
          ...(admissionNumbers.length === absentRows.length && admissionNumbers.length > 0
            ? { admission_numbers: admissionNumbers }
            : { student_ids: absentRows.map((s) => s.id) }),
          title: isHindi ? `अनुपस्थिति सूचना (${selectedDate})` : `Absence Alert (${selectedDate})`,
          message_body: absentAlertMessage.trim(),
        }
      );
      const s = res.data.summary;
      setIsAbsentAlertDialogOpen(false);
      await client.invalidateQueries({ queryKey: ['attendance-parent-alert-logs'] });
      showToast({
        type: 'success',
        duration: 5000,
        title: isHindi
          ? `अनुपस्थित अलर्ट भेजे गए (${channelOptionLabel(absentAlertChannel, true)})`
          : `Absent alerts sent (${channelOptionLabel(absentAlertChannel, false)})`,
        description: isHindi
          ? `In-App: ${s?.in_app_sent ?? 0} · WhatsApp: ${s?.whatsapp_sent ?? 0} · अवरुद्ध: ${s?.blocked ?? 0}`
          : `In-App: ${s?.in_app_sent ?? 0} · WhatsApp: ${s?.whatsapp_sent ?? 0} · Blocked: ${s?.blocked ?? 0}`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: isHindi ? 'अनुपस्थित अलर्ट भेजने में विफल' : 'Could not send absent alerts',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setIsSendingAbsentAlert(false);
    }
  }, [
    absentAlertChannel,
    absentAlertMessage,
    client,
    isHindi,
    isSendingAbsentAlert,
    selectedClass,
    selectedDate,
    studentRoster,
  ]);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: dirtyCount > 0,
    title: isHindi ? 'सबमिट किए बिना बाहर जाएँ?' : 'Leave Without Submitting Attendance?',
    description: isHindi
      ? `आपने ${dirtyCount} छात्र की उपस्थिति ड्राफ़्ट में चिह्नित की है। बिना सबमिट किए बाहर जाने पर यह बदलाव सहेजे या पुष्ट नहीं किए जाएँगे और अभिभावकों को अलर्ट नहीं भेजा जाएगा।`
      : `You have ${dirtyCount} marked attendance change${dirtyCount > 1 ? 's' : ''} in draft. Leaving without submitting means these marks will NOT be saved or confirmed, and absent parent alerts will not be sent.`,
    onDiscard: () => setDraftMarks({}),
    onSaveAndLeave: () => handleSubmitAttendance(),
  });

  const handleSetActiveView = React.useCallback(
    (view: AttendanceView) => {
      unsavedGuard.confirmAction(() => setActiveView(view));
    },
    [unsavedGuard, setActiveView]
  );

  const handleStatusToggle = (id: string, state: SavedStatus) => {
    const target = baseRoster.find((student) => student.id === id && student.canMark);
    if (!target) return;
    setDraftMarks((prev) => {
      const next = { ...prev };
      if (state === target.rawStatus) {
        delete next[id];
      } else {
        next[id] = state;
      }
      return next;
    });
  };

  const handleMarkAllPresent = () => {
    setDraftMarks((prev) => {
      const next = { ...prev };
      for (const student of baseRoster) {
        const effectiveRaw = prev[student.id] ?? student.rawStatus;
        if (!student.canMark || effectiveRaw === 'medical_leave') continue;
        if (student.rawStatus === 'present') {
          delete next[student.id];
        } else {
          next[student.id] = 'present';
        }
      }
      return next;
    });
    setConfirmAction(null);
  };

  const saveLeaveDecision = async (id: string, decision: 'Approved' | 'Rejected') => {
    setIsSavingBulk(true);
    try {
      await apiClient.post(API_ENDPOINTS.ATTENDANCE.LEAVE_DECIDE(id), { status: decision });
      await client.invalidateQueries({ queryKey: key });
      showToast({
        type: 'success',
        title: isHindi ? 'अवकाश का निर्णय सहेजा गया' : 'Leave decision saved',
      });
      setConfirmAction(null);
    } catch {
      showToast({
        type: 'error',
        title: isHindi ? 'अवकाश का निर्णय सहेजा नहीं जा सका' : 'Could not save the leave decision',
      });
      setConfirmAction(null);
    } finally {
      setIsSavingBulk(false);
    }
  };

  const handleExportStudentReportCsv = () => {
    setIsExportingCsv(true);
    try {
      const headers = ['Admission No', 'Roll No', 'Student Name', 'Class', 'Status', 'Check-in', 'Remarks'];
      const rows = studentRoster.map((s) => [
        s.admNo,
        s.rollNo,
        s.name,
        s.class,
        s.status,
        s.punchTime || '',
        s.remarks || '',
      ]);
      const csv = [headers, ...rows]
        .map((line) => line.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = `student-attendance-${selectedClass || 'all'}-${selectedDate}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
    } finally {
      setIsExportingCsv(false);
    }
  };

  const statusLabel = (status: AttendanceStatus | RawAttendanceStatus) => {
    if (status === 'Present' || status === 'present') return t('attendance.present');
    if (status === 'Absent' || status === 'absent') return t('attendance.absent');
    if (status === 'Late' || status === 'late') return t('attendance.late');
    if (status === 'Leave' || status === 'medical_leave') return isHindi ? 'अवकाश' : 'On Leave';
    if (status === 'Half Day' || status === 'half_day') return isHindi ? 'आधा दिन' : 'Half Day';
    return isHindi ? 'दर्ज नहीं' : 'Unmarked';
  };

  const filteredRoster = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studentRoster;
    return studentRoster.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.rollNo.toLowerCase().includes(q) ||
        s.admNo.toLowerCase().includes(q) ||
        s.class.toLowerCase().includes(q)
    );
  }, [studentRoster, searchQuery]);

  const presentCount = studentRoster.filter((s) => s.status === 'Present' || s.status === 'Late').length;
  const halfDayCount = studentRoster.filter((s) => s.status === 'Half Day').length;
  const absentCount = studentRoster.filter((s) => s.status === 'Absent').length;
  const onLeaveCount = studentRoster.filter((s) => s.status === 'Leave' || s.onLeave).length;
  const attendanceRate =
    studentRoster.length > 0
      ? (((presentCount + 0.5 * halfDayCount) / studentRoster.length) * 100).toFixed(1)
      : '0.0';

  // ═══════════════════════════════════════════════════════════════════════════
  // READ-ONLY STUDENT / PARENT SELF-SCOPED VIEW (driven by Sidebar dropdown)
  // ═══════════════════════════════════════════════════════════════════════════
  const familySubTab = React.useMemo<'family' | 'leaves'>(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view');
      if (v === 'leaves' || v === 'family') return v;
    } catch {
      // ignore
    }
    return 'family';
  }, [location.searchStr]);
  const familyStudents = familyRecords.data?.students ?? [];
  const activeFamilyChild =
    familyStudents.find((c) => c.admission_number === selectedChildAdm) ?? familyStudents[0];
  const familyAttendanceLogs = React.useMemo(() => {
    const all = familyRecords.data?.results ?? [];
    if (!activeFamilyChild) return all;
    return all.filter((r) => !r.admission_number || r.admission_number === activeFamilyChild.admission_number);
  }, [familyRecords.data, activeFamilyChild]);
  const familyLeaves = familyRecords.data?.leaves ?? [];

  if (isStudentOrParent) {
    const famRate =
      familyAttendanceLogs.length > 0
        ? computeWeightedRate(familyAttendanceLogs)
        : activeFamilyChild
        ? Math.round(Number(activeFamilyChild.attendance_pct || 0))
        : 0;

    return (
      <VFPageContainer className="overflow-hidden">
        {familyStudents.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {familyStudents.map((c) => {
              const selected = activeFamilyChild?.admission_number === c.admission_number;
              return (
                <button
                  key={c.admission_number}
                  type="button"
                  onClick={() => setSelectedChildAdm(c.admission_number)}
                  className={cn(
                    'inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] border text-xs transition-colors cursor-pointer',
                    selected
                      ? 'bg-primary border-orange-800 text-white shadow-2xs font-bold'
                      : 'bg-card border-border text-foreground hover:border-primary/40',
                  )}
                >
                  <span>{c.full_name}</span>
                  <span className={cn('text-[10px] font-mono', selected ? 'text-orange-100' : 'text-muted-foreground')}>
                    {c.class_section_label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div
          className={cn(
            'flex-1 min-h-0',
            familySubTab === 'family'
              ? 'flex flex-col overflow-hidden'
              : 'overflow-y-auto no-scrollbar space-y-2 pb-2',
          )}
        >
          {familySubTab === 'family' ? (
            <FamilyAttendanceCalendar
              queryScope={`${key.join(':')}:${activeFamilyChild?.admission_number ?? ''}`}
              logs={familyAttendanceLogs}
              isLoading={familyRecords.isPending}
              isError={familyRecords.isError}
              isHindi={isHindi}
              statusLabel={(s) => statusLabel(s as Parameters<typeof statusLabel>[0])}
              overallRate={famRate}
              mode="attendance"
            />
          ) : (
            <FamilyLeaveApplicationsPanel
              leaves={familyLeaves}
              studentName={activeFamilyChild?.full_name || ''}
              studentClass={activeFamilyChild?.class_section_label || ''}
              admissionNumber={activeFamilyChild?.admission_number || ''}
              isHindi={isHindi}
              isParent={isParentRole}
              onSubmitted={() => void familyRecords.refetch()}
            />
          )}
        </div>
      </VFPageContainer>
    );
  }

  // Standard person-table rule: Photo -> Name -> ID/Roll No. -> Class -> Status -> Action
  const attendanceColumns = [
    {
      header: isHindi ? 'फोटो' : 'Photo',
      accessorKey: 'photo',
      width: '64px',
      align: 'center',
      sortable: false,
      cell: (r: StudentAttendanceRecord) => (
        <button
          type="button"
          className="rounded-[4px] inline-block cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
          onClick={() => openStudentDrawer(r)}
          aria-label={isHindi ? `${r.name} की अटेंडेंस प्रोफाइल देखें` : `View attendance dossier for ${r.name}`}
          title={isHindi ? 'स्टूडेंट अटेंडेंस प्रोफाइल देखें' : 'View Student Attendance Dossier'}
        >
          <VFPersonPhoto
            src={(r as StudentAttendanceRecord & { avatarUrl?: string }).avatarUrl}
            name={r.name}
            size="sm"
            className="group-hover:border-slate-600 transition-colors"
          />
        </button>
      ),
    },
    {
      header: isHindi ? 'स्टूडेंट का नाम' : 'Student Name',
      accessorKey: 'name',
      cell: (r: StudentAttendanceRecord) => (
        <button
          type="button"
          onClick={() => openStudentDrawer(r)}
          className="text-left text-xs font-semibold text-slate-900 hover:underline cursor-pointer max-w-[220px] truncate block rounded-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
          title={r.name}
        >
          {r.name}
        </button>
      ),
    },
    {
      header: t('col.roll'),
      accessorKey: 'rollNo',
      align: 'center',
      cell: (r: StudentAttendanceRecord) => (
        <span className="font-mono text-xs text-slate-700">{r.rollNo}</span>
      ),
    },
    {
      header: isHindi ? 'कक्षा' : 'Class',
      accessorKey: 'class',
      align: 'center',
      cell: (r: StudentAttendanceRecord) => (
        <span className="text-xs font-medium text-slate-800">{splitClassSection(r.class).className}</span>
      ),
    },
    {
      header: isHindi ? 'सेक्शन' : 'Section',
      accessorKey: 'section',
      align: 'center',
      cell: (r: StudentAttendanceRecord) => (
        <span className="text-xs text-slate-700">{splitClassSection(r.class).section}</span>
      ),
    },
    {
      header: t('attendance.todayStatus'),
      accessorKey: 'status',
      minWidth: '310px',
      cell: (r: StudentAttendanceRecord) => {
        const showOnLeave = r.canMark || r.status === 'Leave' || r.onLeave;
        return (
          <div
            role="group"
            aria-label={`${r.name} — ${t('attendance.todayStatus')}`}
            className="flex items-center gap-1.5 select-none flex-wrap"
          >
            <div className="inline-flex items-center h-7 p-0.5 rounded-[4px] bg-slate-100 border border-border gap-0.5 shrink-0">
              <button
                type="button"
                aria-pressed={r.status === 'Present'}
                disabled={!r.canMark || isSavingBulk}
                onClick={() => handleStatusToggle(r.id, 'present')}
                className={cn(
                  'h-full rounded-[3px] px-2.5 text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                  r.status === 'Present'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                )}
                title={t('action.markPresent')}
              >
                <Check className={cn('h-3 w-3 shrink-0', r.status === 'Present' ? 'text-white stroke-[3]' : 'text-emerald-700')} />
                <span>{t('attendance.present')}</span>
              </button>

              <button
                type="button"
                aria-pressed={r.status === 'Absent'}
                disabled={!r.canMark || isSavingBulk}
                onClick={() => handleStatusToggle(r.id, 'absent')}
                className={cn(
                  'h-full rounded-[3px] px-2.5 text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                  r.status === 'Absent'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                )}
                title={t('action.markAbsent')}
              >
                <X className={cn('h-3 w-3 shrink-0', r.status === 'Absent' ? 'text-white stroke-[3]' : 'text-rose-700')} />
                <span>{t('attendance.absent')}</span>
              </button>

              {showOnLeave && (
                <button
                  type="button"
                  aria-pressed={r.status === 'Leave'}
                  disabled={!r.canMark || isSavingBulk}
                  onClick={() => handleStatusToggle(r.id, 'medical_leave')}
                  className={cn(
                    'h-full rounded-[3px] px-2.5 text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                    r.status === 'Leave'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white'
                  )}
                  title={isHindi ? 'अवकाश दर्ज करें' : 'Mark on leave'}
                >
                  <FileCheck className={cn('h-3 w-3 shrink-0', r.status === 'Leave' ? 'text-white' : 'text-indigo-700')} />
                  <span>{isHindi ? 'छुट्टी' : 'Leave'}</span>
                </button>
              )}
            </div>

            {!r.canMark && (
              <>
                {r.status === 'Late' && (
                  <VFBadge variant="warning" className="rounded-[4px] text-[11px]">
                    {t('attendance.late')}
                  </VFBadge>
                )}
                {r.status === 'Half Day' && (
                  <VFBadge variant="outline" className="rounded-[4px] text-[11px]">
                    {isHindi ? 'आधा दिन' : 'Half Day'}
                  </VFBadge>
                )}
              </>
            )}
          </div>
        );
      },
    },
    {
      header: t('col.action'),
      accessorKey: 'action',
      align: 'center',
      sortable: false,
      width: '72px',
      cell: (r: StudentAttendanceRecord) => (
        <VFButton
          type="button"
          size="icon"
          variant="outline"
          className="h-7 w-7 rounded-[4px]"
          title={isHindi ? 'अटेंडेंस विवरण देखें' : 'View attendance dossier'}
          aria-label={isHindi ? `${r.name} की अटेंडेंस प्रोफाइल देखें` : `View attendance dossier for ${r.name}`}
          onClick={() => openStudentDrawer(r)}
        >
          <Eye className="h-3.5 w-3.5" />
        </VFButton>
      ),
    },
  ];

  const studentLeavesList = (roster.data?.all_leaves ?? roster.data?.active_leaves ?? []).map((lv) => ({
    ...lv,
    days_count: lv.days_count,
  }));

  const handleStudentLeaveDecide = async (
    id: string,
    decision: 'Approved' | 'Rejected',
    label: string
  ) => {
    const confirmed = await confirmModalAction({
      title:
        decision === 'Approved'
          ? isHindi ? 'छात्र अवकाश स्वीकृत करें?' : 'Approve Student Leave?'
          : isHindi ? 'छात्र अवकाश अस्वीकृत करें?' : 'Reject Student Leave?',
      description: `${label} · ${decision}`,
      confirmLabel: decision === 'Approved' ? (isHindi ? 'स्वीकृत करें' : 'Approve') : (isHindi ? 'अस्वीकृत करें' : 'Reject'),
      cancelLabel: isHindi ? 'रद्द करें' : 'Cancel',
      variant: decision === 'Approved' ? 'success' : 'danger',
    });
    if (!confirmed) return;
    try {
      await apiClient.post(API_ENDPOINTS.ATTENDANCE.LEAVE_DECIDE(id), { status: decision });
      await client.invalidateQueries({ queryKey: key });
      if (decision === 'Approved') {
        showCompletionModal({
          title: isHindi ? 'अवकाश स्वीकृत' : 'Leave Approved',
          description: isHindi ? 'छात्र अवकाश आवेदन स्वीकृत कर दिया गया है।' : 'The student leave request has been approved.',
        });
      } else {
        showRejectionModal({
          title: isHindi ? 'अवकाश अस्वीकृत' : 'Leave Rejected',
          description: isHindi ? 'छात्र अवकाश आवेदन अस्वीकृत कर दिया गया है।' : 'The student leave request has been rejected.',
        });
      }
    } catch (err) {
      showErrorModal({
        title: isHindi ? 'निर्णय विफल' : 'Decision Failed',
        description: err instanceof Error ? err.message : 'Could not save leave decision.',
      });
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      {activeView === 'overview' ? (
        <AttendanceOverviewView
          attendanceRate={`${attendanceRate}%`}
          presentCount={presentCount}
          absentCount={absentCount}
          leaveCount={onLeaveCount}
          recentStudents={studentRoster.map((s) => ({
            id: s.id,
            name: s.name,
            rollNo: s.rollNo,
            className: s.class,
            status: s.status,
          }))}
          onNavigateView={handleSetActiveView}
          isAdminOrExec={isAdminOrExec}
        />
      ) : activeView === 'student-leave' ? (
        <StudentLeaveView
          leaves={studentLeavesList}
          onDecide={handleStudentLeaveDecide}
          isAdminOrExec={isAdminOrExec}
        />
      ) : activeView === 'notifications' ? (
        <ParentNotificationsView
          selectedDate={selectedDate}
          classSectionLabel={selectedClass}
          absentStudents={studentRoster
            .filter((s) => s.status === 'Absent')
            .map((s) => ({
              id: s.id,
              admNo: s.admNo,
              name: s.name,
              rollNo: s.rollNo,
              className: s.class,
              status: s.status,
            }))}
        />
      ) : (
      <>
      {activeView === 'reports' && isAdminOrExec ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0">
            <VFStatCard
              title={isHindi ? 'उपस्थिति दर' : 'Attendance Rate'}
              value={`${attendanceRate}%`}
              icon={<UserCheck className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={t('attendance.present')}
              value={String(presentCount)}
              icon={<Check className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={t('attendance.absent')}
              value={String(absentCount)}
              icon={<UserX className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={isHindi ? 'अवकाश पर' : 'On Leave'}
              value={String(onLeaveCount)}
              icon={<CalendarOff className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
          </div>

          <VFPageToolbar>
            <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
              <div className="w-[152px] shrink-0">
                <VFDatePicker
                  size="sm"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                />
              </div>
              <div className="w-44 shrink-0">
                <VFSelect
                  size="sm"
                  value={selectedClass}
                  placeholder={isHindi ? 'कक्षा चुनें' : 'Select class'}
                  disabled={!roster.data?.classes.length}
                  options={(roster.data?.classes ?? []).map((label) => ({ value: label, label }))}
                  onChange={(e) => setClassFilter(String(e.target.value))}
                />
              </div>
            </div>
            <VFButton
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px]"
              isLoading={isExportingCsv}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportStudentReportCsv}
            >
              {isHindi ? 'CSV डाउनलोड' : 'Export CSV'}
            </VFButton>
          </VFPageToolbar>

          <VFCard
            className="flex-1 min-h-0 flex flex-col rounded-[4px]"
            bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {isLoadingRoster ? (
              <VFLoadingTable rows={6} cols={5} />
            ) : studentRoster.length === 0 ? (
              <VFEmptyState
                compact
                title={t('attendance.noRecords')}
                description={isHindi ? 'चुनी गई कक्षा या तिथि के लिए कोई उपस्थिति रिकॉर्ड नहीं मिला।' : 'No student attendance records found for the selected class and date.'}
              />
            ) : (
              <VFTable className="flex-1" containerClassName="border-0 rounded-none shadow-none" maxHeight="100%">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{isHindi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{isHindi ? 'प्रवेश संख्या' : 'Admission No'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{isHindi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{isHindi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{isHindi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{isHindi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{isHindi ? 'आगमन समय' : 'Check-in'}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {studentRoster.map((row) => {
                    const cs = splitClassSection(row.class);
                    return (
                    <VFTableRow key={row.id}>
                      <VFTableCell className="font-mono text-xs">{row.rollNo}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">{row.admNo}</VFTableCell>
                      <VFTableCell className="text-xs font-semibold text-foreground">{row.name}</VFTableCell>
                      <VFTableCell align="center" className="text-xs font-medium">{cs.className}</VFTableCell>
                      <VFTableCell align="center" className="text-xs text-muted-foreground">{cs.section}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge
                          variant={
                            row.status === 'Present'
                              ? 'success'
                              : row.status === 'Absent'
                              ? 'danger'
                              : row.status === 'Leave'
                              ? 'warning'
                              : 'outline'
                          }
                        >
                          {statusLabel(row.status)}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">{row.punchTime || '—'}</VFTableCell>
                    </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        </div>
      ) : (
        <>
          {/* 4 Attendance KPI Stat Cards: Rate, Present, Absent, On Leave */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <VFStatCard
              title={isHindi ? 'अटेंडेंस रेट' : 'Attendance Rate'}
              value={`${attendanceRate}%`}
              icon={<UserCheck className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={t('attendance.present')}
              value={String(presentCount)}
              icon={<Check className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={t('attendance.absent')}
              value={String(absentCount)}
              icon={<UserX className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={isHindi ? 'छुट्टी पर' : 'On Leave'}
              value={String(onLeaveCount)}
              icon={<FileCheck className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
          </div>

          {/* Unified Class / Date / Search / Bulk Action Toolbar */}
          <VFPageToolbar>
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
              <div className="w-[148px] shrink-0">
                <label htmlFor={datePickerId} className="sr-only">
                  {isHindi ? 'अटेंडेंस की तारीख' : 'Attendance Date'}
                </label>
                <VFDatePicker
                  id={datePickerId}
                  size="sm"
                  placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
                  value={selectedDate}
                  disabled={isSavingBulk}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    if (!nextDate || nextDate === selectedDate) return;
                    unsavedGuard.confirmAction(() => {
                      setSelectedDate(nextDate);
                      setDraftMarks({});
                      setIsDrawerOpen(false);
                      setSelectedStudentIndex(null);
                    });
                  }}
                />
              </div>
              <div className="w-40 shrink-0">
                <label htmlFor={classSelectId} className="sr-only">
                  {isHindi ? 'कक्षा / सेक्शन' : 'Class / section'}
                </label>
                <VFSelect
                  id={classSelectId}
                  size="sm"
                  value={selectedClass}
                  placeholder={isHindi ? 'कक्षा चुनें' : 'Select class'}
                  disabled={isSavingBulk || !roster.data?.classes.length}
                  options={(roster.data?.classes ?? []).map((label) => ({ value: label, label }))}
                  onChange={(event) => {
                    const nextClass = String(event.target.value);
                    if (nextClass === selectedClass) return;
                    unsavedGuard.confirmAction(() => {
                      setClassFilter(nextClass);
                      setDraftMarks({});
                      setIsDrawerOpen(false);
                      setSelectedStudentIndex(null);
                    });
                  }}
                />
              </div>
              <div className="flex-1 min-w-[180px] max-w-xs">
                <label htmlFor={searchInputId} className="sr-only">
                  {isHindi ? 'स्टूडेंट नाम या रोल नंबर से खोजें' : 'Search by student name or roll number'}
                </label>
                <VFSearchBar
                  id={searchInputId}
                  size="sm"
                  value={searchQuery}
                  onSearch={setSearchQuery}
                  aria-label={isHindi ? 'नाम या रोल नंबर से खोजें' : 'Search by student name or roll no'}
                  placeholder={isHindi ? 'नाम या रोल नंबर से खोजें...' : 'Search by student name or roll no...'}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <VFButton
                type="button"
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px]"
                disabled={!studentRoster.some((student) => student.canMark && student.status !== 'Leave') || isSavingBulk}
                onClick={() => setConfirmAction({ type: 'markAll' })}
                leftIcon={<CheckSquare className="h-3.5 w-3.5 text-emerald-700" />}
              >
                {t('attendance.markAll')}
              </VFButton>
              {dirtyCount > 0 && (
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px] border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                  disabled={isSavingBulk}
                  onClick={() => setIsDraftDrawerOpen(true)}
                  leftIcon={<Clock className="h-3.5 w-3.5 text-amber-700" />}
                >
                  {isHindi ? `${dirtyCount} ड्राफ़्ट` : `${dirtyCount} Draft`}
                </VFButton>
              )}
              {absentCount > 0 && (
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px] border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 font-bold"
                  disabled={isSavingBulk || isSendingAbsentAlert}
                  onClick={handleOpenAbsentAlertDialog}
                  leftIcon={<Send className="h-3.5 w-3.5 text-rose-700" />}
                >
                  {isHindi ? `अनुपस्थित अलर्ट (${absentCount})` : `Send Absent Alert (${absentCount})`}
                </VFButton>
              )}
              <VFButton
                type="button"
                size="sm"
                variant={submission?.is_submitted && dirtyCount === 0 ? 'success' : 'primary'}
                className={cn(
                  'h-8 rounded-[4px]',
                  submission?.is_submitted && dirtyCount === 0 && 'disabled:opacity-100'
                )}
                disabled={
                  isSavingBulk ||
                  !selectedClass ||
                  (dirtyCount === 0 &&
                    (Boolean(submission?.is_submitted) ||
                      !studentRoster.some((s) => s.canMark && s.status !== 'Unmarked')))
                }
                isLoading={isSavingBulk}
                title={
                  submission?.is_submitted && dirtyCount === 0
                    ? `${submission.submitted_by_name ? `${submission.submitted_by_name} · ` : ''}${
                        submission.submitted_at
                          ? new Date(submission.submitted_at).toLocaleString(isHindi ? 'hi-IN' : 'en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : ''
                      } · In-App: ${submission.in_app_sent_count ?? 0} · WhatsApp: ${submission.whatsapp_sent_count ?? 0} · ${isHindi ? 'अवरुद्ध' : 'Blocked'}: ${submission.blocked_count ?? 0}`
                    : undefined
                }
                onClick={() => {
                  setSubmitCorrectionReason('');
                  setIsSubmitDialogOpen(true);
                }}
                leftIcon={
                  submission?.is_submitted && dirtyCount === 0 ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )
                }
              >
                {submission?.is_submitted && dirtyCount === 0
                  ? isHindi
                    ? 'सबमिट हो गया'
                    : 'Submitted'
                  : isHindi
                    ? 'उपस्थिति सबमिट करें'
                    : 'Submit Attendance'}
                {dirtyCount > 0 && (
                  <span className="ml-1 inline-flex items-center justify-center rounded-[3px] bg-white/20 px-1.5 py-0.5 text-[10px] font-bold leading-[1.2]">
                    {dirtyCount}
                  </span>
                )}
              </VFButton>
            </div>
          </VFPageToolbar>

          <VFDrawer
            isOpen={isDraftDrawerOpen && dirtyCount > 0}
            onClose={() => setIsDraftDrawerOpen(false)}
            title={isHindi ? `असबमिट उपस्थिति ड्राफ़्ट (${dirtyCount})` : `Unsaved Attendance Draft (${dirtyCount})`}
            description={
              isHindi
                ? 'सबमिट करने से पहले ड्राफ़्ट बदलावों की समीक्षा करें।'
                : 'Review draft marks before submitting attendance and alerting parents.'
            }
            bodyClassName="p-3 space-y-2"
            footerActions={
              <div className="flex items-center justify-between gap-2 w-full">
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  onClick={() => {
                    setDraftMarks({});
                    setIsDraftDrawerOpen(false);
                  }}
                >
                  {isHindi ? 'ड्राफ़्ट रद्द करें' : 'Discard Draft'}
                </VFButton>
                <VFButton
                  type="button"
                  size="sm"
                  variant="primary"
                  className="h-8 rounded-[4px]"
                  onClick={() => {
                    setIsDraftDrawerOpen(false);
                    setSubmitCorrectionReason('');
                    setIsSubmitDialogOpen(true);
                  }}
                >
                  {isHindi ? 'उपस्थिति सबमिट करें' : 'Submit Attendance'}
                </VFButton>
              </div>
            }
          >
            <div className="divide-y divide-border rounded-[4px] border border-border bg-white">
              {studentRoster
                .filter((s) => s.isDraftDirty)
                .map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">{s.name}</p>
                      <p className="text-[11px] font-mono text-muted-foreground">{s.admNo} · {s.class}</p>
                    </div>
                    <VFBadge variant="warning" className="shrink-0 rounded-[4px]">
                      {statusLabel(s.status)}
                    </VFBadge>
                  </div>
                ))}
            </div>
          </VFDrawer>

          {roster.isError && (
            <div role="alert" className="flex shrink-0 items-center justify-between gap-2 rounded-[4px] border border-border bg-card p-3 text-sm">
              {isHindi ? 'उपस्थिति रजिस्टर लोड नहीं हो सका।' : 'Could not load the attendance register.'}
              <VFButton variant="outline" size="sm" onClick={() => void roster.refetch()}>
                {isHindi ? 'फिर कोशिश करें' : 'Retry'}
              </VFButton>
            </div>
          )}

          {/* Main Attendance Table */}
          <VFDataTable
            columns={attendanceColumns}
            data={filteredRoster}
            isLoading={isLoadingRoster}
            showSearch={false}
            showColumnToggle={false}
            emptyTitle={
              searchQuery.trim()
                ? isHindi
                  ? 'कोई मिलान नहीं मिला'
                  : 'No matching students'
                : t('attendance.noRecords')
            }
            emptyDescription={
              searchQuery.trim()
                ? isHindi
                  ? `"${searchQuery}" के लिए कोई छात्र नहीं मिला। खोज साफ़ करें या दूसरी क्लास चुनें।`
                  : `No students matched "${searchQuery}" in ${selectedClass}. Clear your search or switch class.`
                : isHindi
                ? `${selectedClass} (${selectedDate}) के लिए अभी कोई उपस्थिति रोस्टर उपलब्ध नहीं है।`
                : `No attendance roster is loaded for ${selectedClass} on ${selectedDate}.`
            }
          />
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          STUDENT ATTENDANCE, LEAVES & CORRECTION LOG 360° DRAWER
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setInspectedDay(null);
          setIsDrawerOpen(false);
        }}
        hideHeader={true}
        title={activeStudent ? activeStudent.name : isHindi ? 'उपस्थिति रिकॉर्ड' : 'Attendance Record'}
        className="w-[1040px] max-w-[98vw] sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl"
        bodyClassName="p-2.5 space-y-2"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-[4px] border border-border">
              <button
                type="button"
                onClick={handlePrevStudent}
                disabled={selectedStudentIndex === 0}
                aria-label={isHindi ? 'पिछला स्टूडेंट' : 'Previous Student'}
                className="p-1.5 rounded-[4px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-muted cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title={isHindi ? 'पिछला स्टूडेंट (←)' : 'Previous Student (←)'}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-mono font-bold px-3 text-foreground select-none">
                {selectedStudentIndex !== null ? selectedStudentIndex + 1 : 1} {isHindi ? 'में से' : 'of'}{' '}
                {studentRoster.length}
              </span>
              <button
                type="button"
                onClick={handleNextStudent}
                disabled={selectedStudentIndex === studentRoster.length - 1}
                aria-label={isHindi ? 'अगला स्टूडेंट' : 'Next Student'}
                className="p-1.5 rounded-[4px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-muted cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title={isHindi ? 'अगला स्टूडेंट (→)' : 'Next Student (→)'}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                onClick={() => setIsDrawerOpen(false)}
              >
                {t('action.cancel')}
              </VFButton>
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<Printer className="h-4 w-4" />}
                onClick={() => window.print()}
              >
                {t('action.print')}
              </VFButton>
            </div>
          </div>
        }
      >
        {activeStudent && (
          <div className="space-y-2.5">
            {dossier.isPending && (
              <p role="status" className="text-sm text-muted-foreground">
                {isHindi ? 'रिकॉर्ड लोड हो रहे हैं…' : 'Loading history…'}
              </p>
            )}
            {dossier.isError && (
              <div role="alert" className="flex items-center justify-between rounded-[4px] border border-border p-3 text-sm">
                {isHindi ? 'रिकॉर्ड लोड नहीं हो सके।' : 'Could not load attendance history.'}
                <VFButton size="sm" variant="outline" onClick={() => void dossier.refetch()}>
                  {isHindi ? 'फिर कोशिश करें' : 'Retry'}
                </VFButton>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-[4px] bg-card border border-border shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="h-20 w-16 rounded-[4px] border border-border/90 shadow-xs overflow-hidden bg-muted shrink-0 flex items-center justify-center">
                  <span className="flex h-full w-full items-center justify-center bg-primary/10 text-lg font-bold text-primary">
                    {activeStudent.name.slice(0, 2).toUpperCase()}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-black text-foreground tracking-tight">{activeStudent.name}</h2>
                    <VFBadge
                      variant={
                        activeStudent.status === 'Present'
                          ? 'success'
                          : activeStudent.status === 'Absent'
                          ? 'danger'
                          : activeStudent.status === 'Late'
                          ? 'warning'
                          : 'outline'
                      }
                      className={cn(
                        'text-xs px-2.5 py-0.5 rounded-[4px]',
                        activeStudent.status === 'Leave' && 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      )}
                    >
                      {selectedDate}: {statusLabel(activeStudent.status)}
                    </VFBadge>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-muted-foreground mt-1 flex-wrap">
                    <span>
                      {t('col.roll')} {activeStudent.rollNo}
                    </span>
                    <span>•</span>
                    <span>{activeStudent.admNo}</span>
                    <span>•</span>
                    <span className="text-foreground">{activeStudent.class}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center flex-wrap">
                {!isTeacherOnly && activeStudent.status === 'Leave' && (
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    leftIcon={<FileCheck className="h-3.5 w-3.5" />}
                    onClick={() => setDrawerActiveTab('leaves')}
                  >
                    {isHindi ? 'अवकाश पर्चियाँ देखें' : 'View Leave Slips'}
                  </VFButton>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-[4px] bg-muted/40 border border-border">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  {isHindi ? 'अटेंडेंस रेट' : 'Attendance Rate'}
                </span>
                <span className="text-xl font-black text-emerald-700 mt-1 block">
                  {activeStudent.stats.attendanceRate}%
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5 block font-medium">
                  {isHindi
                    ? `${activeStudent.stats.totalDays} में से ${activeStudent.stats.presentDays} दिन उपस्थित`
                    : `${activeStudent.stats.presentDays} of ${activeStudent.stats.totalDays} Days Present`}
                </span>
              </div>
              <div className="p-3.5 rounded-[4px] bg-muted/40 border border-border">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  {isHindi ? 'उपस्थित दिन' : 'Days Present'}
                </span>
                <span className="text-xl font-black text-emerald-700 mt-1 block">
                  {isHindi
                    ? `${activeStudent.stats.presentDays} दिन`
                    : `${activeStudent.stats.presentDays} Days`}
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5 block font-medium">
                  {isHindi ? 'हाल के रिकॉर्ड' : 'Recent records'}
                </span>
              </div>
              <div className="p-3.5 rounded-[4px] bg-muted/40 border border-border">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  {isHindi ? 'कुल अनुपस्थिति' : 'Total Absences'}
                </span>
                <span
                  className={cn(
                    'text-xl font-black mt-1 block',
                    activeStudent.stats.absentDays > 3 ? 'text-rose-700' : 'text-foreground'
                  )}
                >
                  {isHindi
                    ? `${activeStudent.stats.absentDays} दिन`
                    : `${activeStudent.stats.absentDays} Days`}
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5 block font-medium">
                  {isHindi
                    ? `${activeStudent.stats.leaveDays} अवकाश`
                    : `${activeStudent.stats.leaveDays} on leave`}
                </span>
              </div>
            </div>

            <VFTabs
              variant="pills"
              activeTabId={drawerActiveTab}
              onTabChange={(id) => setDrawerActiveTab(id as 'heatmap' | 'leaves' | 'corrections')}
              items={[
                {
                  id: 'heatmap',
                  label: t('attendance.monthly'),
                  icon: <CalendarDays className="h-3.5 w-3.5" />,
                },
                ...(!isTeacherOnly
                  ? [
                      {
                        id: 'leaves',
                        label: isHindi
                          ? `अवकाश अनुरोध (${activeStudent.leaves.length})`
                          : `Leave Requests & Notes (${activeStudent.leaves.length})`,
                        icon: <FileCheck className="h-3.5 w-3.5" />,
                      },
                    ]
                  : []),
                {
                  id: 'corrections',
                  label: isHindi
                    ? `सुधार इतिहास (${activeStudent.corrections.length})`
                    : `Correction History (${activeStudent.corrections.length})`,
                  icon: <History className="h-3.5 w-3.5" />,
                },
              ]}
            />

            {drawerActiveTab === 'heatmap' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between p-2.5 rounded-[4px] bg-card border border-border shadow-xs flex-wrap gap-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mr-1">
                      {isHindi ? 'संकेत:' : 'Legend:'}
                    </span>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-emerald-500" />
                      <span>{t('attendance.present')}</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-rose-500/10 border border-rose-500/25 text-rose-700 font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-rose-500" />
                      <span>{t('attendance.absent')}</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-amber-500/10 border border-amber-500/25 text-amber-700 font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-amber-500" />
                      <span>{t('attendance.late')}</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-sky-500/10 border border-sky-500/25 text-sky-700 font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-sky-500" />
                      <span>{isHindi ? 'आधा दिन' : 'Half Day'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-indigo-500/10 border border-indigo-500/25 text-indigo-700 font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-indigo-500" />
                      <span>{isHindi ? 'अवकाश' : 'On Leave'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-muted/50 border border-border text-muted-foreground font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-muted border border-border" />
                      <span>{isHindi ? 'दर्ज नहीं' : 'Unmarked'}</span>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono text-muted-foreground">
                    {isHindi
                      ? 'विवरण देखने के लिए किसी भी दिन पर क्लिक करें'
                      : 'Click any day box for punch details'}
                  </span>
                </div>

                {inspectedDay && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 rounded-[4px] bg-card border border-border shadow-xs flex items-center justify-between gap-3 animate-fade-in"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          'h-3.5 w-3.5 rounded-[2px] shrink-0',
                          inspectedDay.status === 'Present' && 'bg-emerald-500',
                          inspectedDay.status === 'Absent' && 'bg-rose-500',
                          inspectedDay.status === 'Late' && 'bg-amber-500',
                          inspectedDay.status === 'Half Day' && 'bg-sky-500',
                          inspectedDay.status === 'Leave' && 'bg-indigo-500',
                          inspectedDay.status === 'Unmarked' && 'bg-muted border border-border'
                        )}
                      />
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          {inspectedDay.dateStr} ({inspectedDay.dayName}) —{' '}
                          <span
                            className={cn(
                              inspectedDay.status === 'Present'
                                ? 'text-emerald-700 font-extrabold'
                                : inspectedDay.status === 'Absent'
                                ? 'text-rose-700 font-extrabold'
                                : inspectedDay.status === 'Late'
                                ? 'text-amber-700 font-extrabold'
                                : inspectedDay.status === 'Half Day'
                                ? 'text-sky-700 font-extrabold'
                                : inspectedDay.status === 'Leave'
                                ? 'text-indigo-700 font-extrabold'
                                : 'text-muted-foreground'
                            )}
                          >
                            {statusLabel(inspectedDay.status)}
                          </span>
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                          {inspectedDay.punchIn
                            ? `${isHindi ? 'आगमन' : 'Check-in'}: ${inspectedDay.punchIn}`
                            : inspectedDay.note}
                          {inspectedDay.note && inspectedDay.punchIn ? ` • ${inspectedDay.note}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedDay(null)}
                      aria-label={isHindi ? 'विवरण बंद करें' : 'Dismiss day details'}
                      className="h-6 w-6 rounded-[4px] hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      title={isHindi ? 'बंद करें' : 'Dismiss'}
                    >
                      ✕
                    </button>
                  </div>
                )}

                {dossier.isPending || dossier.isError ? null : activeStudent.monthlyHeatmap.length === 0 ? (
                  <div className="p-3.5 rounded-[4px] bg-muted/20 border border-dashed border-border text-center text-xs text-muted-foreground">
                    {isHindi
                      ? 'इस छात्र के लिए मासिक कैलेंडर इतिहास अभी उपलब्ध नहीं है।'
                      : 'Monthly calendar attendance history is not yet available for this student.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {activeStudent.monthlyHeatmap.map((month) => (
                      <div
                        key={`${month.year}-${month.monthName}`}
                        className="rounded-[4px] bg-card border border-border shadow-xs flex flex-col justify-between overflow-hidden"
                      >
                        <div className="px-3 py-2 bg-muted/20 border-b border-border flex items-center justify-between">
                          <div>
                            <h4 className="text-sm font-extrabold text-foreground tracking-tight">
                              {month.monthName} {month.year}
                            </h4>
                            <p className="text-[11px] text-muted-foreground font-medium mt-0.5">
                              {isHindi
                                ? `${month.totalSchoolDays} में से ${month.presentDays} दिन उपस्थित`
                                : `${month.presentDays} of ${month.totalSchoolDays} Days Present`}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border select-none',
                              month.rate >= 90
                                ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30'
                                : month.rate >= 75
                                ? 'bg-amber-500/15 text-amber-700 border-amber-500/30'
                                : 'bg-rose-500/15 text-rose-700 border-rose-500/30'
                            )}
                          >
                            {month.rate}%
                          </span>
                        </div>

                        <div className="p-2.5 space-y-2">
                          <div className="grid grid-cols-7 gap-1.5 text-center select-none mb-1">
                            {(isHindi ? ['सो', 'मं', 'बु', 'गु', 'शु', 'श', 'र'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map(
                              (dayHeader, idx) => (
                                <span
                                  key={idx}
                                  className={cn(
                                    'text-[10px] font-bold uppercase py-0.5',
                                    idx === 6 ? 'text-rose-600' : idx === 5 ? 'text-amber-600' : 'text-muted-foreground'
                                  )}
                                >
                                  {dayHeader}
                                </span>
                              )
                            )}
                          </div>

                          <div className="grid grid-cols-7 gap-1.5">
                            {Array.from({ length: month.startOffset }).map((_, emptyIdx) => (
                              <div key={`empty-${emptyIdx}`} className="aspect-square w-full opacity-0 pointer-events-none" />
                            ))}

                            {month.days.map((day) => {
                              const isSelected = inspectedDay?.dateStr === day.dateStr;
                              return (
                                <button
                                  key={day.dayNumber}
                                  type="button"
                                  aria-pressed={isSelected}
                                  aria-label={`${day.dateStr} (${day.dayName}): ${day.status}`}
                                  onClick={() => setInspectedDay(day)}
                                  title={`${day.dateStr} (${day.dayName}): ${statusLabel(day.status)}${day.punchIn ? ` (${day.punchIn})` : ''}`}
                                  className={cn(
                                    'aspect-square w-full rounded-[3px] flex items-center justify-center font-mono text-[10.5px] font-bold transition-all cursor-pointer relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                                    day.status === 'Present' &&
                                      'bg-emerald-500 text-white hover:bg-emerald-400 hover:scale-105 shadow-2xs',
                                    day.status === 'Absent' &&
                                      'bg-rose-500 text-white hover:bg-rose-400 hover:scale-105 shadow-2xs',
                                    day.status === 'Late' &&
                                      'bg-amber-500 text-white hover:bg-amber-400 hover:scale-105 shadow-2xs',
                                    day.status === 'Half Day' &&
                                      'bg-sky-500 text-white hover:bg-sky-400 hover:scale-105 shadow-2xs',
                                    day.status === 'Leave' &&
                                      'bg-indigo-500 text-white hover:bg-indigo-400 hover:scale-105 shadow-2xs',
                                    day.status === 'Unmarked' &&
                                      'bg-muted/20 text-muted-foreground/30 border border-dashed border-border/40',
                                    isSelected && 'ring-2 ring-foreground ring-offset-2 ring-offset-background scale-105 z-10 shadow-sm'
                                  )}
                                >
                                  {day.dayNumber}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="px-3 py-2 bg-muted/20 border-t border-border flex items-center justify-between text-[11px] font-mono">
                          <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                            <span className="h-1.5 w-1.5 rounded-[2px] bg-emerald-500" />
                            <span>{month.presentDays}P</span>
                          </div>
                          {month.leaveDays > 0 && (
                            <div className="flex items-center gap-1.5 text-indigo-700 font-bold">
                              <span className="h-1.5 w-1.5 rounded-[2px] bg-indigo-500" />
                              <span>{month.leaveDays}L</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 text-rose-700 font-bold">
                            <span className="h-1.5 w-1.5 rounded-[2px] bg-rose-500" />
                            <span>{month.absentDays}A</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!isTeacherOnly && drawerActiveTab === 'leaves' && (
              <div className="space-y-2">
                {dossier.isSuccess && activeStudent.leaves.length === 0 && (
                  <p className="rounded-[4px] border border-border bg-card p-3 text-sm text-muted-foreground">
                    {isHindi ? 'कोई अवकाश आवेदन दर्ज नहीं है।' : 'No leave applications recorded.'}
                  </p>
                )}
                {activeStudent.leaves.map((leave) => (
                  <div key={leave.id} className="flex items-start justify-between gap-3 rounded-[4px] border border-border bg-card p-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{leave.leave_type}</span>
                        <VFBadge
                          variant={
                            leave.status === 'Approved'
                              ? 'success'
                              : leave.status === 'Rejected'
                              ? 'danger'
                              : 'warning'
                          }
                          className="rounded-[4px]"
                        >
                          {isHindi
                            ? { Approved: 'स्वीकृत', Rejected: 'अस्वीकृत', Pending: 'लंबित' }[leave.status]
                            : leave.status}
                        </VFBadge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {leave.from_date} – {leave.to_date}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-sm">{leave.reason}</p>
                    </div>
                    {leave.status === 'Pending' && (
                      <div className="flex shrink-0 items-center gap-2">
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="rounded-[4px]"
                          disabled={isSavingBulk}
                          onClick={() =>
                            setConfirmAction({ type: 'leave', id: leave.id, name: activeStudent.name, decision: 'Approved' })
                          }
                        >
                          {isHindi ? 'स्वीकृत करें' : 'Approve'}
                        </VFButton>
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="rounded-[4px]"
                          disabled={isSavingBulk}
                          onClick={() =>
                            setConfirmAction({ type: 'leave', id: leave.id, name: activeStudent.name, decision: 'Rejected' })
                          }
                        >
                          {t('action.reject')}
                        </VFButton>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {drawerActiveTab === 'corrections' && (
              <div className="space-y-2.5">
                {dossier.isSuccess && activeStudent.corrections.length === 0 ? (
                  <p className="rounded-[4px] border border-border bg-card p-3 text-sm text-muted-foreground">
                    {isHindi ? 'अभी कोई उपस्थिति सुधार दर्ज नहीं है।' : 'No attendance corrections logged for this student.'}
                  </p>
                ) : (
                  activeStudent.corrections.map((log) => (
                    <div key={log.id} className="rounded-[4px] border border-border bg-card p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-foreground">{log.attendance_date}</span>
                        <div className="flex items-center gap-1.5 text-xs">
                          <VFBadge variant="outline" className="rounded-[4px] text-[11px]">
                            {statusLabel(log.previous_status)}
                          </VFBadge>
                          <span className="text-muted-foreground">→</span>
                          <VFBadge variant="info" className="rounded-[4px] text-[11px]">
                            {statusLabel(log.new_status)}
                          </VFBadge>
                        </div>
                      </div>
                      <p className="text-xs text-foreground">{log.reason}</p>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        {log.corrected_by_name ? `${log.corrected_by_name} • ` : ''}
                        {new Date(log.created_at).toLocaleString(isHindi ? 'hi-IN' : 'en-IN')}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </VFDrawer>

      {/* Submit Attendance Confirmation Dialog */}
      <VFDialog
        isOpen={isSubmitDialogOpen}
        onClose={() => {
          if (!isSavingBulk) setIsSubmitDialogOpen(false);
        }}
        title={isHindi ? 'उपस्थिति सबमिट करें?' : 'Submit Class Attendance?'}
        description={`${selectedClass} · ${selectedDate}`}
        className="max-w-md"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={isSavingBulk}
              onClick={() => setIsSubmitDialogOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              variant="primary"
              size="sm"
              className="rounded-[4px]"
              isLoading={isSavingBulk}
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={() => void handleSubmitAttendance(submitCorrectionReason)}
            >
              {isHindi ? 'पुष्टि व सबमिट करें' : 'Confirm & Submit'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[4px] border border-emerald-200 bg-emerald-50 px-2.5 py-2">
              <div className="text-[11px] font-bold text-emerald-800">{t('attendance.present')}</div>
              <div className="text-lg font-mono font-black text-emerald-900">{presentCount}</div>
            </div>
            <div className="rounded-[4px] border border-rose-200 bg-rose-50 px-2.5 py-2">
              <div className="text-[11px] font-bold text-rose-800">{t('attendance.absent')}</div>
              <div className="text-lg font-mono font-black text-rose-900">{absentCount}</div>
            </div>
            <div className="rounded-[4px] border border-indigo-200 bg-indigo-50 px-2.5 py-2">
              <div className="text-[11px] font-bold text-indigo-800">{isHindi ? 'अवकाश' : 'On Leave'}</div>
              <div className="text-lg font-mono font-black text-indigo-900">{onLeaveCount}</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {isHindi ? 'अभिभावक अलर्ट चैनल चुनें' : 'Alert Channel'}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'in_app', label: 'In-App' },
                { id: 'whatsapp', label: 'WhatsApp' },
                { id: 'both', label: isHindi ? 'दोनों' : 'Both' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSubmitChannel(opt.id)}
                  className={cn(
                    'h-8 px-2 rounded-[4px] border text-xs font-bold cursor-pointer transition-colors',
                    submitChannel === opt.id
                      ? 'bg-primary border-orange-800/70 text-white'
                      : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-[4px] border border-cyan-300 bg-cyan-50/70 px-3 py-2 text-xs text-cyan-950 leading-relaxed">
            {isHindi
              ? `सबमिट करने पर अनुपस्थित छात्रों के लिंक अभिभावकों को सहमति-आधारित ${channelOptionLabel(submitChannel, true)} अलर्ट भेजे जाएँगे।`
              : `Submitting will automatically send consent-gated ${channelOptionLabel(submitChannel, false)} alerts to linked parents of absent students.`}
          </div>

          {hasExistingSavedChanges && (
            <VFInput
              label={isHindi ? 'सुधार का कारण (वैकल्पिक)' : 'Correction Reason (Optional)'}
              placeholder={
                isHindi
                  ? 'उदा. देर से बस आने की पुष्टि हुई...'
                  : 'e.g. Late bus arrival verified...'
              }
              maxLength={255}
              value={submitCorrectionReason}
              onChange={(e) => setSubmitCorrectionReason(e.target.value)}
            />
          )}
        </div>
      </VFDialog>

      {/* Send Absent Alert Dialog (In-App, WhatsApp, or Both — no SMS) */}
      <VFDialog
        isOpen={isAbsentAlertDialogOpen}
        onClose={() => {
          if (!isSendingAbsentAlert) setIsAbsentAlertDialogOpen(false);
        }}
        title={isHindi ? 'अनुपस्थित छात्रों के अभिभावकों को अलर्ट भेजें' : 'Send Absent Alert to Parents'}
        description={`${selectedClass} · ${selectedDate} · ${absentCount} ${isHindi ? 'अनुपस्थित छात्र' : 'absent student' + (absentCount > 1 ? 's' : '')}`}
        className="max-w-md"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              disabled={isSendingAbsentAlert}
              onClick={() => setIsAbsentAlertDialogOpen(false)}
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              variant="primary"
              size="sm"
              className="rounded-[4px]"
              isLoading={isSendingAbsentAlert}
              disabled={absentCount === 0}
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={() => void handleSendAbsentAlert()}
            >
              {isHindi ? `अलर्ट भेजें (${absentCount})` : `Send Alert (${absentCount})`}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {isHindi ? 'चैनल चुनें (केवल 3 विकल्प)' : 'Notification Channel'}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'in_app', label: 'In-App' },
                { id: 'whatsapp', label: 'WhatsApp' },
                { id: 'both', label: isHindi ? 'दोनों' : 'Both' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAbsentAlertChannel(opt.id)}
                  className={cn(
                    'h-8 px-2 rounded-[4px] border text-xs font-bold cursor-pointer transition-colors',
                    absentAlertChannel === opt.id
                      ? 'bg-primary border-orange-800/70 text-white'
                      : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-slate-200'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="absent-alert-msg" className="text-xs font-bold text-foreground">
              {isHindi ? 'संदेश' : 'Message'}
            </label>
            <textarea
              id="absent-alert-msg"
              rows={4}
              value={absentAlertMessage}
              onChange={(e) => setAbsentAlertMessage(e.target.value)}
              className="w-full rounded-[4px] border border-border bg-white px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="rounded-[4px] border border-orange-300 bg-orange-50/70 px-3 py-2 text-[11px] text-orange-950 leading-relaxed">
            {isHindi
              ? `चयनित माध्यम: ${channelOptionLabel(absentAlertChannel, true)} · केवल उन्हीं अभिभावकों को डिलीवरी होगी जिन्होंने सहमति (opt-in) दी है।`
              : `Selected channel: ${channelOptionLabel(absentAlertChannel, false)} · Consent-gated delivery applies to linked guardians.`}
          </div>
        </div>
      </VFDialog>

      <VFConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => {
          if (!isSavingBulk) setConfirmAction(null);
        }}
        isLoading={isSavingBulk}
        variant="warning"
        title={
          confirmAction?.type === 'markAll'
            ? isHindi
              ? 'सभी को उपस्थित ड्राफ़्ट करें?'
              : 'Mark eligible students present?'
            : isHindi
            ? 'अवकाश निर्णय की पुष्टि करें?'
            : 'Confirm leave decision?'
        }
        description={
          confirmAction?.type === 'markAll'
            ? isHindi
              ? `${selectedClass} (${selectedDate}) के पात्र छात्रों को ड्राफ़्ट में उपस्थित चिह्नित किया जाएगा। सहेजने के लिए "उपस्थिति सबमिट करें" पर क्लिक करें।`
              : `Eligible students in ${selectedClass} will be marked Present in draft for ${selectedDate}. Existing leave marks stay unchanged. Click "Submit Attendance" to save.`
            : confirmAction?.type === 'leave'
            ? `${confirmAction.name} · ${
                isHindi
                  ? confirmAction.decision === 'Approved'
                    ? 'स्वीकृत'
                    : 'अस्वीकृत'
                  : confirmAction.decision
              }`
            : ''
        }
        confirmLabel={confirmAction?.type === 'markAll' ? t('attendance.markAll') : t('action.confirm')}
        cancelLabel={t('action.cancel')}
        onConfirm={() => {
          if (confirmAction?.type === 'markAll') handleMarkAllPresent();
          if (confirmAction?.type === 'leave') void saveLeaveDecision(confirmAction.id, confirmAction.decision);
        }}
      />
      </>
      )}
      <UnsavedChangesDialog
        guard={unsavedGuard}
        saveLabel={isHindi ? 'सबमिट कर जाएँ' : 'Submit & Leave'}
      />
    </VFPageContainer>
  );
}
