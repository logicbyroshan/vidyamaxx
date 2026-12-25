import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFButton,
  VFSelect,
  VFDatePicker,
  VFBadge,
  VFStatCard,
  VFDataTable,
  VFDrawer,
  VFConfirmDialog,
  cn,
} from '@vidyafloww/ui';
import {
  CheckSquare,
  UserCheck,
  UserX,
  FileCheck,
  Check,
  X,
  Clock,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Printer,
  CheckCircle2,
  CalendarDays,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient } from '@vidyafloww/api';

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
}

const attendanceStatuses = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  half_day: 'Half Day',
  medical_leave: 'Leave',
} as const;
type SavedStatus = keyof typeof attendanceStatuses;
type AttendanceStatus = (typeof attendanceStatuses)[SavedStatus] | 'Unmarked';

type AttendanceDay = {
  attendance_date: string;
  status: SavedStatus;
  check_in_time: string;
  remarks: string;
};
type RosterRow = {
  id: string;
  admission_number: string;
  student_name: string;
  roll_number: string;
  class_section_label: string;
  status: SavedStatus | null;
  check_in_time: string;
  can_mark: boolean;
};
type StudentAttendanceRecord = {
  id: string;
  admNo: string;
  name: string;
  rollNo: string;
  class: string;
  status: AttendanceStatus;
  punchTime: string;
  canMark: boolean;
};
type DayActivityBox = {
  dayNumber: number;
  dateStr: string;
  dayName: string;
  status: AttendanceStatus;
  punchIn?: string;
  note?: string;
};

function toRegisterDay(records: AttendanceDay[], month: string, hi: boolean) {
  const [year, monthNum] = month.split('-').map(Number);
  const first = new Date(year, monthNum - 1, 1);
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const rows = new Map(records.map((item) => [item.attendance_date, item]));
  const presentDays = records.filter((item) => item.status === 'present' || item.status === 'late').length;
  const absentDays = records.filter((item) => item.status === 'absent').length;
  const days: DayActivityBox[] = Array.from({ length: daysInMonth }, (_, index) => {
    const dayNumber = index + 1;
    const dateStr = `${month}-${String(dayNumber).padStart(2, '0')}`;
    const recorded = rows.get(dateStr);
    const dayDate = new Date(year, monthNum - 1, dayNumber);
    return {
      dayNumber,
      dateStr,
      dayName: dayDate.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { weekday: 'short' }),
      status: recorded ? attendanceStatuses[recorded.status] : 'Unmarked',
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
    absentDays,
    rate: Math.round((presentDays / records.length) * 100),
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
  const { activeMembership, currentUser, activeBranchId } = useGlobalStore();
  const isTeacher = (activeMembership?.user_type || currentUser?.user_type) === 'STAFF';
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  React.useEffect(() => { document.title = t('page.attendance') + ' – VidyaFloww'; }, [t]);
  const [classFilter, setClassFilter] = React.useState('');
  const [selectedDate, setSelectedDate] = React.useState(localDateString);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isSavingBulk, setIsSavingBulk] = React.useState(false);
  const [statusBanner, setStatusBanner] = React.useState<{ type: 'saved' | 'error'; message: string } | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<
    { type: 'markAll' } | { type: 'leave'; id: string; name: string; decision: 'Approved' | 'Rejected' } | null
  >(null);

  const datePickerId = React.useId();
  const classSelectId = React.useId();
  const searchInputId = React.useId();
  const client = useQueryClient();
  const schoolId = activeMembership?.school_id ?? currentUser?.active_school_id;
  const key = ['attendance-register', activeMembership?.id, schoolId, activeBranchId];
  const roster = useQuery({
    queryKey: [...key, 'roster', selectedDate, classFilter],
    queryFn: async ({ signal }) => (await apiClient.get<{
      results: RosterRow[]; classes: string[]; class_section: string | null;
    }>('/attendance/roster/', {
      signal, params: { date: selectedDate, class_section: classFilter || undefined },
    })).data,
  });
  const selectedClass = roster.data?.class_section ?? '';
  const studentRoster: StudentAttendanceRecord[] = React.useMemo(() =>
    (roster.data?.results ?? []).map((row) => ({
      id: row.id, admNo: row.admission_number, name: row.student_name, rollNo: row.roll_number,
      class: row.class_section_label, status: row.status ? attendanceStatuses[row.status] : 'Unmarked',
      punchTime: row.check_in_time, canMark: row.can_mark,
    })),
  [roster.data]);
  const isLoadingRoster = roster.isPending;

  // Drawer States
  const [selectedStudentIndex, setSelectedStudentIndex] = React.useState<number | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState<boolean>(false);
  const [drawerActiveTab, setDrawerActiveTab] = React.useState<'heatmap' | 'leaves'>('heatmap');
  const [inspectedDay, setInspectedDay] = React.useState<DayActivityBox | null>(null);
  const selectedStudent = selectedStudentIndex !== null ? studentRoster[selectedStudentIndex] : undefined;
  const dossier = useQuery({
    queryKey: [...key, 'dossier', selectedStudent?.id],
    enabled: isDrawerOpen && Boolean(selectedStudent),
    queryFn: async ({ signal }) => (await apiClient.get<{ records: AttendanceDay[]; leaves: AttendanceLeave[] }>(
      `/attendance/roster/${selectedStudent?.id}/`, { signal },
    )).data,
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
    return {
      ...selectedStudent,
      monthlyHeatmap,
      leaves: dossier.data?.leaves ?? [],
      stats: { presentDays, absentDays, attendanceRate: records.length ? Math.round(100 * presentDays / records.length) : 0, totalDays: records.length },
    };
  }, [selectedStudent, dossier.data, isHindi]);

  const openStudentDrawer = (student: StudentAttendanceRecord) => {
    const idx = studentRoster.findIndex((s) => s.id === student.id);
    setSelectedStudentIndex(idx >= 0 ? idx : 0);
    setInspectedDay(null);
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
      if (!isDrawerOpen || confirmAction) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') handlePrevStudent();
      if (e.key === 'ArrowRight') handleNextStudent();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, confirmAction, handlePrevStudent, handleNextStudent]);

  const saveAttendance = async (students: StudentAttendanceRecord[], state: SavedStatus) => {
    if (isSavingBulk || students.length === 0 || !selectedClass) return;
    setIsSavingBulk(true);
    setStatusBanner(null);
    try {
      await apiClient.post(API_ENDPOINTS.ATTENDANCE.MARK_BULK, {
        attendance_date: selectedDate,
        class_section_label: selectedClass,
        entries: students.map((student) => ({
          admission_number: student.admNo,
          student_name: student.name,
          roll_number: student.rollNo,
          status: state,
          check_in_time: state === 'absent' || state === 'medical_leave' ? '' : student.punchTime,
        })),
      });
      await client.invalidateQueries({ queryKey: key });
      setStatusBanner({
        type: 'saved',
        message: isHindi ? 'उपस्थिति सहेजी गई।' : 'Attendance saved.',
      });
    } catch {
      setStatusBanner({
        type: 'error',
        message: isHindi ? 'उपस्थिति सहेजी नहीं जा सकी।' : 'Could not save attendance.',
      });
    } finally {
      setConfirmAction(null);
      setIsSavingBulk(false);
    }
  };
  const handleStatusToggle = (id: string, state: SavedStatus) => {
    const target = studentRoster.find((student) => student.id === id && student.canMark);
    if (target) void saveAttendance([target], state);
  };
  const handleMarkAllPresent = () => {
    const eligible = studentRoster.filter((student) => student.canMark && student.status !== 'Leave');
    void saveAttendance(eligible, 'present');
  };
  const saveLeaveDecision = async (id: string, decision: 'Approved' | 'Rejected') => {
    setIsSavingBulk(true);
    try {
      await apiClient.post(API_ENDPOINTS.ATTENDANCE.LEAVE_DECIDE(id), { status: decision });
      await client.invalidateQueries({ queryKey: key });
      setStatusBanner({ type: 'saved', message: isHindi ? 'अवकाश का निर्णय सहेजा गया।' : 'Leave decision saved.' });
      setConfirmAction(null);
    } catch {
      setStatusBanner({ type: 'error', message: isHindi ? 'अवकाश का निर्णय सहेजा नहीं जा सका।' : 'Could not save the leave decision.' });
      setConfirmAction(null);
    } finally {
      setIsSavingBulk(false);
    }
  };

  const statusLabel = (status: AttendanceStatus) => {
    if (status === 'Present') return t('attendance.present');
    if (status === 'Absent') return t('attendance.absent');
    if (status === 'Late') return t('attendance.late');
    if (status === 'Leave') return isHindi ? 'अवकाश' : 'On leave';
    if (status === 'Half Day') return isHindi ? 'आधा दिन' : 'Half day';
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

  const presentCount = studentRoster.filter((s) => s.status === 'Present').length;
  const absentCount = studentRoster.filter((s) => s.status === 'Absent').length;
  const lateCount = studentRoster.filter((s) => s.status === 'Late').length;
  const onLeaveCount = studentRoster.filter((s) => s.status === 'Leave').length;
  const attendanceRate =
    studentRoster.length > 0 ? (((presentCount + lateCount) / studentRoster.length) * 100).toFixed(1) : '0.0';

  // Standard person-table rule: Photo -> Name -> ID/Roll No. -> Class -> Status
  const attendanceColumns = [
    {
      header: isHindi ? 'फोटो' : 'Photo',
      accessorKey: 'photo',
      headerClassName: 'w-20 text-center',
      className: 'w-20 text-center px-3 py-2.5',
      sortable: false,
      cell: (r: StudentAttendanceRecord) => (
        <div className="flex items-center justify-center">
          <button
            type="button"
            className="h-[60px] w-12 rounded-[4px] overflow-hidden bg-muted border border-border shrink-0 shadow-xs group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            onClick={() => openStudentDrawer(r)}
            aria-label={isHindi ? `${r.name} की अटेंडेंस प्रोफाइल देखें` : `View attendance dossier for ${r.name}`}
            title={isHindi ? 'स्टूडेंट अटेंडेंस प्रोफाइल देखें' : 'View Student Attendance Dossier'}
          >
            <span className="flex h-full w-full items-center justify-center bg-primary/10 font-bold text-primary">
              {r.name.slice(0, 2).toUpperCase()}
            </span>
          </button>
        </div>
      ),
    },
    {
      header: isHindi ? 'स्टूडेंट का नाम' : 'Student Name',
      accessorKey: 'name',
      headerClassName: 'w-[30%] min-w-[200px]',
      className: 'w-[30%] min-w-[200px]',
      cell: (r: StudentAttendanceRecord) => (
        <button
          type="button"
          onClick={() => openStudentDrawer(r)}
          className="text-left font-bold text-foreground hover:text-primary transition-colors cursor-pointer text-sm leading-tight block truncate tracking-tight rounded-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
        >
          {r.name}
        </button>
      ),
    },
    {
      header: t('col.roll'),
      accessorKey: 'rollNo',
      headerClassName: 'w-24 text-center',
      className: 'w-24 text-center px-3',
      cell: (r: StudentAttendanceRecord) => (
        <div className="flex items-center justify-center">
          <span className="h-8 min-w-10 px-2.5 rounded-[4px] border border-border bg-muted/60 text-foreground font-mono font-bold text-xs flex items-center justify-center">
            {r.rollNo}
          </span>
        </div>
      ),
    },
    {
      header: isHindi ? 'क्लास / सेक्शन' : 'Class / Section',
      accessorKey: 'class',
      headerClassName: 'w-32 text-center',
      className: 'w-32 text-center px-3',
      cell: (r: StudentAttendanceRecord) => (
        <VFBadge variant="outline" className="text-xs font-semibold px-2.5 py-0.5 rounded-[4px] whitespace-nowrap">
          {r.class}
        </VFBadge>
      ),
    },
    {
      header: t('attendance.todayStatus'),
      accessorKey: 'status',
      headerClassName: 'w-[34%] min-w-[330px]',
      className: 'w-[34%] min-w-[330px]',
      cell: (r: StudentAttendanceRecord) => {
        const showOnLeave = r.canMark || r.status === 'Leave';
        return (
          <div
            role="group"
            aria-label={`${r.name} — ${t('attendance.todayStatus')}`}
            className="flex items-center gap-2 select-none"
          >
            <div className="inline-flex items-center h-8 p-0.5 rounded-[4px] bg-slate-100 border border-border gap-1 w-[256px] shrink-0">
              {/* 1. Present */}
              <button
                type="button"
                aria-pressed={r.status === 'Present'}
                disabled={!r.canMark || isSavingBulk}
                onClick={() => handleStatusToggle(r.id, 'present')}
                className={cn(
                  'flex-1 h-7 rounded-[3px] px-2 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                  r.status === 'Present'
                    ? 'bg-emerald-600 text-white shadow-xs font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                )}
                title={t('action.markPresent')}
              >
                <Check className={cn('h-3.5 w-3.5', r.status === 'Present' ? 'text-white stroke-[3]' : 'text-emerald-600')} />
                <span>{t('attendance.present')}</span>
              </button>

              {/* 2. Absent */}
              <button
                type="button"
                aria-pressed={r.status === 'Absent'}
                disabled={!r.canMark || isSavingBulk}
                onClick={() => handleStatusToggle(r.id, 'absent')}
                className={cn(
                  'flex-1 h-7 rounded-[3px] px-2 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                  r.status === 'Absent'
                    ? 'bg-rose-600 text-white shadow-xs font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                )}
                title={t('action.markAbsent')}
              >
                <X className={cn('h-3.5 w-3.5', r.status === 'Absent' ? 'text-white stroke-[3]' : 'text-rose-600')} />
                <span>{t('attendance.absent')}</span>
              </button>

              {/* 3. Late */}
              <button
                type="button"
                aria-pressed={r.status === 'Late'}
                disabled={!r.canMark || isSavingBulk}
                onClick={() => handleStatusToggle(r.id, 'late')}
                className={cn(
                  'flex-1 h-7 rounded-[3px] px-2 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                  r.status === 'Late'
                    ? 'bg-amber-600 text-white shadow-xs font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                )}
                title={isHindi ? 'लेट मार्क करें' : 'Mark Late'}
              >
                <Clock className={cn('h-3.5 w-3.5', r.status === 'Late' ? 'text-white stroke-[2.5]' : 'text-amber-600')} />
                <span>{t('attendance.late')}</span>
              </button>
            </div>

            {r.status === 'Half Day' && <VFBadge variant="outline">{isHindi ? 'आधा दिन' : 'Half day'}</VFBadge>}
            {showOnLeave && (
              <button
                type="button"
                aria-pressed={r.status === 'Leave'}
                disabled={!r.canMark || isSavingBulk}
                onClick={() => handleStatusToggle(r.id, 'medical_leave')}
                className={cn(
                  'h-8 px-2.5 rounded-[4px] border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                  r.status === 'Leave'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                )}
                title={isHindi ? 'अवकाश दर्ज करें' : 'Mark on leave'}
              >
                <FileCheck className="h-3.5 w-3.5 shrink-0" />
                <span>{isHindi ? 'छुट्टी पर' : 'On Leave'}</span>
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      {/* 4 Attendance KPI Stat Cards: Rate, Present, Absent, On Leave */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard
          title={isHindi ? 'अटेंडेंस रेट' : 'Attendance Rate'}
          value={`${attendanceRate}%`}
          icon={<UserCheck className="h-5 w-5" />}
          trend="up"
          trendLabel={`${presentCount} / ${studentRoster.length} Present`}
          accentColor="blue"
        />
        <VFStatCard
          title={t('attendance.present')}
          value={String(presentCount)}
          icon={<Check className="h-5 w-5" />}
          trend="up"
          trendLabel={`${presentCount} / ${studentRoster.length}`}
          accentColor="emerald"
        />
        <VFStatCard
          title={t('attendance.absent')}
          value={String(absentCount)}
          icon={<UserX className="h-5 w-5" />}
          trend={absentCount > 0 ? 'down' : 'up'}
          trendLabel={absentCount > 0 ? `${absentCount} Absent` : 'Zero Absentees'}
          accentColor="rose"
        />
        <VFStatCard
          title={isHindi ? 'छुट्टी पर' : 'On Leave'}
          value={String(onLeaveCount)}
          icon={<FileCheck className="h-5 w-5" />}
          trend="neutral"
          trendLabel={onLeaveCount > 0 ? (isHindi ? 'आवेदन के साथ' : 'With Application') : (isHindi ? 'कोई नहीं' : 'Zero On Leave')}
          accentColor="indigo"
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
                if (!e.target.value) return;
                setSelectedDate(e.target.value);
                setStatusBanner(null);
                setIsDrawerOpen(false);
                setSelectedStudentIndex(null);
              }}
            />
          </div>
          <div className="w-40 shrink-0">
            <label htmlFor={classSelectId} className="sr-only">{isHindi ? 'कक्षा / सेक्शन' : 'Class / section'}</label>
            <VFSelect
              id={classSelectId}
              size="sm"
              value={selectedClass}
              placeholder={isHindi ? 'कक्षा चुनें' : 'Select class'}
              disabled={isSavingBulk || !roster.data?.classes.length}
              options={(roster.data?.classes ?? []).map((label) => ({ value: label, label }))}
              onChange={(event) => {
                setClassFilter(String(event.target.value));
                setStatusBanner(null);
                setIsDrawerOpen(false);
                setSelectedStudentIndex(null);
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
          {lateCount > 0 && (
            <VFBadge variant="warning" className="h-8 px-2.5 rounded-[4px] text-xs font-bold">
              {lateCount} {t('attendance.late')}
            </VFBadge>
          )}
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
        </div>
      </VFPageToolbar>

      {roster.isError && (
        <div role="alert" className="flex shrink-0 items-center justify-between gap-2 rounded-[4px] border border-border bg-card p-3 text-sm">
          {isHindi ? 'उपस्थिति रजिस्टर लोड नहीं हो सका।' : 'Could not load the attendance register.'}
          <VFButton variant="outline" size="sm" onClick={() => void roster.refetch()}>{isHindi ? 'फिर कोशिश करें' : 'Retry'}</VFButton>
        </div>
      )}
      {/* Inline Error / Save Status Banner */}
      {statusBanner && (
        <div
          role={statusBanner.type === 'error' ? 'alert' : 'status'}
          aria-live={statusBanner.type === 'error' ? 'assertive' : 'polite'}
          className={cn(
            'shrink-0 flex items-center justify-between gap-3 px-3 py-2 rounded-[4px] border text-xs font-semibold',
            statusBanner.type === 'error'
              ? 'border-destructive/40 bg-rose-50 text-rose-800'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {statusBanner.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            )}
            <span className="truncate">{statusBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label={isHindi ? 'संदेश बंद करें' : 'Dismiss status message'}
            className="h-6 w-6 rounded-[4px] flex items-center justify-center hover:bg-black/5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Attendance Table (Fixed Toolbar/KPIs, Content Scrolls Inside) */}
      <VFDataTable
        columns={attendanceColumns}
        data={filteredRoster}
        isLoading={isLoadingRoster}
        showSearch={false}
        showColumnToggle={false}
        emptyTitle={
          searchQuery.trim()
            ? (isHindi ? 'कोई मिलान नहीं मिला' : 'No matching students')
            : t('attendance.noRecords')
        }
        emptyDescription={
          searchQuery.trim()
            ? (isHindi
                ? `"${searchQuery}" के लिए कोई छात्र नहीं मिला। खोज साफ़ करें या दूसरी क्लास चुनें।`
                : `No students matched "${searchQuery}" in ${selectedClass}. Clear your search or switch class.`)
            : (isHindi
                ? `${selectedClass} (${selectedDate}) के लिए अभी कोई उपस्थिति रोस्टर उपलब्ध नहीं है।`
                : `No attendance roster is loaded for ${selectedClass} on ${selectedDate}.`)
        }
      />

      {/* ═══════════════════════════════════════════════════════════════════════
          STUDENT ATTENDANCE & LEAVES MANAGEMENT 360° DRAWER
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
              setInspectedDay(null);
          setIsDrawerOpen(false);
        }}
        hideHeader={true}
        title={activeStudent ? activeStudent.name : 'Attendance Record'}
        className="w-[1040px] max-w-[98vw] sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl"
        bodyClassName="p-5 sm:p-6 space-y-4"
        footerActions={
          <div className="flex items-center justify-between w-full gap-3 flex-wrap">
            {/* Stepper Navigation */}
            <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-[4px] border border-border">
              <button
                type="button"
                onClick={handlePrevStudent}
                disabled={selectedStudentIndex === 0}
                aria-label={isHindi ? 'पिछला स्टूडेंट' : 'Previous Student'}
                className="p-1.5 rounded-[4px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-muted cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Previous Student (←)"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-mono font-bold px-3 text-foreground select-none">
                {selectedStudentIndex !== null ? selectedStudentIndex + 1 : 1} of {studentRoster.length}
              </span>
              <button
                type="button"
                onClick={handleNextStudent}
                disabled={selectedStudentIndex === studentRoster.length - 1}
                aria-label={isHindi ? 'अगला स्टूडेंट' : 'Next Student'}
                className="p-1.5 rounded-[4px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-muted cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Next Student (→)"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Right Footer Actions */}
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
          <div className="space-y-4">
            {dossier.isPending && <p role="status" className="text-sm text-muted-foreground">{isHindi ? 'रिकॉर्ड लोड हो रहे हैं…' : 'Loading history…'}</p>}
            {dossier.isError && (
              <div role="alert" className="flex items-center justify-between rounded-[4px] border border-border p-3 text-sm">
                {isHindi ? 'रिकॉर्ड लोड नहीं हो सके।' : 'Could not load attendance history.'}
                <VFButton size="sm" variant="outline" onClick={() => void dossier.refetch()}>{isHindi ? 'फिर कोशिश करें' : 'Retry'}</VFButton>
              </div>
            )}
            {/* 1. Profile Header with Photo, Today's Status & Direct WhatsApp Action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[4px] bg-card border border-border shadow-xs">
              <div className="flex items-center gap-4">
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
                        activeStudent.status === 'Present' ? 'success'
                          : activeStudent.status === 'Late' ? 'warning'
                          : activeStudent.status === 'Absent' ? 'danger' : 'outline'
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
                    <span>Roll {activeStudent.rollNo}</span>
                    <span>•</span>
                    <span>{activeStudent.admNo}</span>
                    <span>•</span>
                    <span className="text-foreground">{activeStudent.class}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons in Drawer Header */}
              <div className="flex items-center gap-2 self-end sm:self-center flex-wrap">
                {!isTeacher && activeStudent.status === 'Leave' && (
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    leftIcon={<FileCheck className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setDrawerActiveTab('leaves');
                                    }}
                  >
                    View Leave Slips
                  </VFButton>
                )}
              </div>
            </div>

            {/* 2. Top Metric KPI Cards (Present / Absent only) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-[4px] bg-muted/40 border border-border">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  Attendance Rate
                </span>
                <span className="text-xl font-black text-emerald-700 mt-1 block">
                  {activeStudent.stats.attendanceRate}%
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5 block font-medium">
                  {activeStudent.stats.presentDays} of{' '}
                  {activeStudent.stats.totalDays}{' '}
                  Days Present
                </span>
              </div>
              <div className="p-3.5 rounded-[4px] bg-muted/40 border border-border">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  Days Present
                </span>
                <span className="text-xl font-black text-emerald-700 mt-1 block">
                  {activeStudent.stats.presentDays} Days
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5 block font-medium">{isHindi ? 'हाल के रिकॉर्ड' : 'Recent records'}</span>
              </div>
              <div className="p-3.5 rounded-[4px] bg-muted/40 border border-border">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  Total Absences
                </span>
                <span
                  className={cn(
                    'text-xl font-black mt-1 block',
                    activeStudent.stats.absentDays > 3 ? 'text-rose-700' : 'text-foreground'
                  )}
                >
                  {activeStudent.stats.absentDays} Days
                </span>
                <span className="text-[11px] text-muted-foreground mt-0.5 block font-medium">{isHindi ? 'हाल के रिकॉर्ड' : 'Recent records'}</span>
              </div>
            </div>

            {/* 3. Tab Navigation: Hide Leave Slips management for Teachers (office/admin task) */}
            {!isTeacher && (
              <div
                role="tablist"
                aria-label={isHindi ? 'अटेंडेंस विवरण टैब' : 'Attendance details tabs'}
                className="flex items-center p-1 rounded-[4px] bg-muted/50 border border-border gap-1 my-1 w-fit"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerActiveTab === 'heatmap'}
                  onClick={() => setDrawerActiveTab('heatmap')}
                  className={cn(
                    'h-8 px-3.5 rounded-[3px] text-xs font-bold transition-all cursor-pointer flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    drawerActiveTab === 'heatmap'
                      ? 'bg-card text-foreground border border-border shadow-xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  )}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>{t('attendance.monthly')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerActiveTab === 'leaves'}
                  onClick={() => setDrawerActiveTab('leaves')}
                  className={cn(
                    'h-8 px-3.5 rounded-[3px] text-xs font-bold transition-all cursor-pointer flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    drawerActiveTab === 'leaves'
                      ? 'bg-card text-foreground border border-border shadow-xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  )}
                >
                  <FileCheck className="h-3.5 w-3.5" />
                  <span>Leave Requests & Notes ({activeStudent.leaves.length})</span>
                </button>
              </div>
            )}

            {/* 4. TAB CONTENT 1: 7-DAY CALENDAR GRID PER MONTH (SIDE-BY-SIDE MULTI-COLUMN) */}
            {(isTeacher || drawerActiveTab === 'heatmap') && (
              <div className="space-y-4">
                {/* Visual Legend Bar with Crisp Micro-Badges */}
                <div className="flex items-center justify-between p-2.5 rounded-[4px] bg-card border border-border shadow-xs flex-wrap gap-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mr-1">
                      Legend:
                    </span>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-emerald-500" />
                      <span>Present</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-rose-500/10 border border-rose-500/25 text-rose-700 font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-rose-500" />
                      <span>Absent</span>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-muted/50 border border-border text-muted-foreground font-bold text-[11px]">
                      <span className="h-2 w-2 rounded-[2px] bg-muted border border-border" />
                      <span>{isHindi ? 'दर्ज नहीं' : 'Unmarked'}</span>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono text-muted-foreground">
                    Click any day box for punch details
                  </span>
                </div>

                {/* Day Inspection Callout Banner (if day is clicked) */}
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
                          inspectedDay.status === 'Leave' && 'bg-indigo-500',
                          (inspectedDay.status === 'Unmarked' || inspectedDay.status === 'Half Day') && 'bg-muted border border-border'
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
                      title="Dismiss"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Side-by-Side Monthly Mini-Calendars (7 Days per row: Mon-Sun) */}
                {dossier.isPending || dossier.isError ? null : activeStudent.monthlyHeatmap.length === 0 ? (
                  <div className="p-8 rounded-[4px] bg-muted/20 border border-dashed border-border text-center text-xs text-muted-foreground">
                    {isHindi
                      ? 'इस छात्र के लिए मासिक कैलेंडर इतिहास अभी उपलब्ध नहीं है।'
                      : 'Monthly calendar attendance history is not yet available for this student.'}
                  </div>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {activeStudent.monthlyHeatmap.map((month) => (
                    <div
                      key={`${month.year}-${month.monthName}`}
                      className="rounded-[4px] bg-card border border-border shadow-xs flex flex-col justify-between overflow-hidden"
                    >
                      {/* Full-Width Month Header */}
                      <div className="px-4 py-3 bg-muted/20 border-b border-border flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-extrabold text-foreground tracking-tight">
                            {month.monthName} {month.year}
                          </h4>
                          <p className="text-[11px] text-muted-foreground font-medium mt-0.5">
                            {month.presentDays} of {month.totalSchoolDays} Days Present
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

                      {/* Month Calendar Grid Body */}
                      <div className="p-4 space-y-2">
                        {/* 7-Column Day Header (Mon, Tue, Wed, Thu, Fri, Sat, Sun) */}
                        <div className="grid grid-cols-7 gap-1.5 text-center select-none mb-1">
                          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((dayHeader, idx) => (
                            <span
                              key={idx}
                              className={cn(
                                'text-[10px] font-bold uppercase py-0.5',
                                idx === 6 ? 'text-rose-600' : idx === 5 ? 'text-amber-600' : 'text-muted-foreground'
                              )}
                            >
                              {dayHeader}
                            </span>
                          ))}
                        </div>

                        {/* 7-Column Day Grid with Mon-Sun Start Offset & Uniform Equal Gaps */}
                        <div className="grid grid-cols-7 gap-1.5">
                          {/* Empty offset padding slots before 1st day */}
                          {Array.from({ length: month.startOffset }).map((_, emptyIdx) => (
                            <div key={`empty-${emptyIdx}`} className="aspect-square w-full opacity-0 pointer-events-none" />
                          ))}

                          {/* Days of the month */}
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
                                  (day.status === 'Present' || day.status === 'Late') &&
                                    'bg-emerald-500 text-white hover:bg-emerald-400 hover:scale-105 shadow-2xs',
                                  (day.status === 'Absent' || day.status === 'Leave') &&
                                    'bg-rose-500 text-white hover:bg-rose-400 hover:scale-105 shadow-2xs',
                                  (day.status === 'Unmarked' || day.status === 'Half Day') &&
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

                      {/* Full-Width Month Footer with Clean Stats Bar (Present / Absent only) */}
                      <div className="px-4 py-2.5 bg-muted/20 border-t border-border flex items-center justify-between text-[11px] font-mono">
                        <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                          <span className="h-1.5 w-1.5 rounded-[2px] bg-emerald-500" />
                          <span>{month.presentDays}P</span>
                        </div>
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

            {!isTeacher && drawerActiveTab === 'leaves' && (
              <div className="space-y-3">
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
                        <VFBadge variant={leave.status === 'Approved' ? 'success' : leave.status === 'Rejected' ? 'danger' : 'warning'}>
                          {isHindi ? ({ Approved: 'स्वीकृत', Rejected: 'अस्वीकृत', Pending: 'लंबित' }[leave.status]) : leave.status}
                        </VFBadge>
                      </div>
                      <p className="text-xs text-muted-foreground">{leave.from_date} – {leave.to_date}</p>
                      <p className="whitespace-pre-wrap break-words text-sm">{leave.reason}</p>
                    </div>
                    {leave.status === 'Pending' && (
                      <div className="flex shrink-0 items-center gap-2">
                        <VFButton size="sm" variant="outline" disabled={isSavingBulk} onClick={() =>
                          setConfirmAction({ type: 'leave', id: leave.id, name: activeStudent.name, decision: 'Approved' })}>
                          {isHindi ? 'स्वीकृत करें' : 'Approve'}
                        </VFButton>
                        <VFButton size="sm" variant="outline" disabled={isSavingBulk} onClick={() =>
                          setConfirmAction({ type: 'leave', id: leave.id, name: activeStudent.name, decision: 'Rejected' })}>
                          {t('action.reject')}
                        </VFButton>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </VFDrawer>

      {/* ═══════════════════════════════════════════════════════════════════════
          DOCUMENT PROOF LIGHTBOX DIALOG
          ═══════════════════════════════════════════════════════════════════════ */}
      <VFConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => { if (!isSavingBulk) setConfirmAction(null); }}
        isLoading={isSavingBulk}
        variant="warning"
        title={confirmAction?.type === 'markAll'
          ? (isHindi ? 'सभी को उपस्थित दर्ज करें?' : 'Mark eligible students present?')
          : (isHindi ? 'अवकाश निर्णय की पुष्टि करें?' : 'Confirm leave decision?')}
        description={confirmAction?.type === 'markAll'
          ? (isHindi
            ? `${selectedClass} (${selectedDate}) के पात्र छात्रों को उपस्थित दर्ज किया जाएगा। अवकाश दर्ज छात्र अपरिवर्तित रहेंगे।`
            : `This will mark eligible students in ${selectedClass} as present for ${selectedDate}. Existing leave marks remain unchanged.`)
          : confirmAction?.type === 'leave'
            ? `${confirmAction.name} · ${isHindi ? (confirmAction.decision === 'Approved' ? 'स्वीकृत' : 'अस्वीकृत') : confirmAction.decision}`
            : ''}
        confirmLabel={confirmAction?.type === 'markAll' ? t('attendance.markAll') : t('action.confirm')}
        cancelLabel={t('action.cancel')}
        onConfirm={() => {
          if (confirmAction?.type === 'markAll') handleMarkAllPresent();
          if (confirmAction?.type === 'leave') void saveLeaveDecision(confirmAction.id, confirmAction.decision);
        }}
      />
    </VFPageContainer>
  );
}
