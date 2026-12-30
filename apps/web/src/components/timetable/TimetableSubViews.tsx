import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Sun,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
} from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';

export type TimetableView =
  | 'overview'
  | 'session'
  | 'auto-build'
  | 'subjects'
  | 'teachers'
  | 'load'
  | 'grid'
  | 'reports';

interface CalendarEventItem {
  id: string;
  title: string;
  category: string;
  start_date: string;
  end_date: string;
  venue: string;
  is_holiday: boolean;
  description: string;
}

interface ExamCycleItem {
  id: string;
  name: string;
  code: string;
  term_label: string;
  start_date: string;
  end_date: string;
  status: string;
}

interface YearlyCalendarResponse {
  year: number;
  session?: {
    code: string;
    name: string;
    start_date: string;
    end_date: string;
  };
  events: CalendarEventItem[];
  exam_cycles: ExamCycleItem[];
}

interface ClassSubjectRow {
  id: string;
  grade_class: string;
  subject: string;
  code: string;
  name: string;
  type: string;
  weekly_periods: number;
  theory_marks: number;
  internal_marks: number;
  teacher_in_charge: string;
  status: string;
}

interface GradeClassRow {
  id: string;
  code: string;
  name: string;
  numeric_grade?: number;
  class_mentor_name?: string;
  subjects?: ClassSubjectRow[];
}

interface TimetableEntryRow {
  id: string;
  class_section_label: string;
  day_of_week: string;
  period_number: number;
  time_label: string;
  subject_code: string;
  subject_name: string;
  teacher_name: string;
  room_label: string;
  entry_type: string;
}

interface StaffOptionRow {
  id: string;
  full_name: string;
  designation?: string;
  department?: string;
  status?: string;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES_HI = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नवं', 'दिस'];

function parseIsoDate(raw?: string): Date | null {
  if (!raw) return null;
  const parts = raw.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function isoKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function computeSessionCalendarMetrics(
  cal: YearlyCalendarResponse | undefined,
  includeSaturdayOff = false
) {
  const startDate = parseIsoDate(cal?.session?.start_date);
  const endDate = parseIsoDate(cal?.session?.end_date);
  const events = cal?.events ?? [];
  const exams = cal?.exam_cycles ?? [];

  if (!startDate || !endDate || endDate < startDate) {
    return {
      totalDays: 0,
      weekendDays: 0,
      holidayWeekdays: 0,
      examWeekdays: 0,
      workingDays: 0,
      months: [] as Array<{ label: string; monthIdx: number; year: number; total: number; weekends: number; holidays: number; working: number }>,
    };
  }

  const holidayDates = new Set<string>();
  for (const ev of events) {
    if (!ev.is_holiday && ev.category !== 'Holiday' && ev.category !== 'Vacation') continue;
    const s = parseIsoDate(ev.start_date);
    const e = parseIsoDate(ev.end_date || ev.start_date);
    if (!s || !e) continue;
    const cur = new Date(s);
    while (cur <= e) {
      holidayDates.add(isoKey(cur));
      cur.setDate(cur.getDate() + 1);
    }
  }

  const examDates = new Set<string>();
  for (const ex of exams) {
    const s = parseIsoDate(ex.start_date);
    const e = parseIsoDate(ex.end_date || ex.start_date);
    if (!s || !e) continue;
    const cur = new Date(s);
    while (cur <= e) {
      examDates.add(isoKey(cur));
      cur.setDate(cur.getDate() + 1);
    }
  }

  let totalDays = 0;
  let weekendDays = 0;
  let holidayWeekdays = 0;
  let examWeekdays = 0;

  const monthMap = new Map<string, { monthIdx: number; year: number; total: number; weekends: number; holidays: number; working: number }>();

  const cur = new Date(startDate);
  while (cur <= endDate) {
    totalDays += 1;
    const k = isoKey(cur);
    const mKey = `${cur.getFullYear()}-${String(cur.getMonth()).padStart(2, '0')}`;
    const mEntry = monthMap.get(mKey) ?? {
      monthIdx: cur.getMonth(),
      year: cur.getFullYear(),
      total: 0,
      weekends: 0,
      holidays: 0,
      working: 0,
    };
    mEntry.total += 1;

    const dow = cur.getDay();
    const isWeekend = dow === 0 || (includeSaturdayOff && dow === 6);
    if (isWeekend) {
      weekendDays += 1;
      mEntry.weekends += 1;
    } else if (holidayDates.has(k)) {
      holidayWeekdays += 1;
      mEntry.holidays += 1;
    } else {
      mEntry.working += 1;
      if (examDates.has(k)) examWeekdays += 1;
    }

    monthMap.set(mKey, mEntry);
    cur.setDate(cur.getDate() + 1);
  }

  const workingDays = Math.max(0, totalDays - weekendDays - holidayWeekdays);
  const months = Array.from(monthMap.values()).map((m) => ({
    ...m,
    label: `${MONTH_NAMES_EN[m.monthIdx]} ${String(m.year).slice(-2)}`,
  }));

  return { totalDays, weekendDays, holidayWeekdays, examWeekdays, workingDays, months };
}

function useTimetableModuleData() {
  const schoolId = useGlobalStore((s) => s.activeMembership?.school_id);
  const branchId = useGlobalStore((s) => s.activeBranchId);
  const scopeKey = [schoolId, branchId];

  const calendarQuery = useQuery({
    queryKey: ['tt-yearly-calendar', ...scopeKey],
    enabled: Boolean(schoolId),
    queryFn: async () => {
      const resp = await apiClient.get<{ data?: YearlyCalendarResponse } | YearlyCalendarResponse>(
        '/api/v1/operations/calendar/year/'
      );
      return ((resp.data as { data?: YearlyCalendarResponse })?.data ?? resp.data) as YearlyCalendarResponse;
    },
  });

  const classesQuery = useQuery({
    queryKey: ['tt-classes-subjects', ...scopeKey],
    enabled: Boolean(schoolId),
    queryFn: async () => extractApiList<GradeClassRow>(await apiClient.get(API_ENDPOINTS.ACADEMICS.CLASSES)),
  });

  const entriesQuery = useQuery({
    queryKey: ['tt-all-entries', ...scopeKey],
    enabled: Boolean(schoolId),
    queryFn: async () => extractApiList<TimetableEntryRow>(await apiClient.get(API_ENDPOINTS.TIMETABLE.ENTRIES)),
  });

  const staffQuery = useQuery({
    queryKey: ['tt-staff-options', ...scopeKey],
    enabled: Boolean(schoolId),
    queryFn: async () => extractApiList<StaffOptionRow>(await apiClient.get(API_ENDPOINTS.STAFF.LIST)),
  });

  return { calendarQuery, classesQuery, entriesQuery, staffQuery };
}

// 1. Timetable Overview
export function TimetableOverviewView({
  onNavigateView,
}: {
  onNavigateView: (view: TimetableView) => void;
}) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const { calendarQuery, classesQuery, entriesQuery } = useTimetableModuleData();

  const metrics = computeSessionCalendarMetrics(calendarQuery.data, false);
  const classes = classesQuery.data ?? [];
  const entries = entriesQuery.data ?? [];
  const totalSubjectMappings = classes.reduce((s, c) => s + (c.subjects?.length ?? 0), 0);
  const uniqueTeachers = new Set(entries.map((e) => e.teacher_name).filter(Boolean)).size;
  const uniqueClassesScheduled = new Set(entries.map((e) => e.class_section_label).filter(Boolean)).size;

  const classPeriodSummary = React.useMemo(() => {
    const map = new Map<string, { periods: number; subjects: Set<string>; teachers: Set<string> }>();
    for (const e of entries) {
      const label = e.class_section_label || 'Unassigned';
      const cur = map.get(label) ?? { periods: 0, subjects: new Set<string>(), teachers: new Set<string>() };
      cur.periods += 1;
      if (e.subject_name) cur.subjects.add(e.subject_name);
      if (e.teacher_name) cur.teachers.add(e.teacher_name);
      map.set(label, cur);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [entries]);

  const pctWorking = metrics.totalDays > 0 ? Math.round((metrics.workingDays / metrics.totalDays) * 100) : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard
          title={hi ? 'वार्षिक कार्यदिवस' : 'Working Days / Yr'}
          value={metrics.totalDays > 0 ? `${metrics.workingDays} / ${metrics.totalDays}` : '—'}
          accentColor="blue"
          icon={<CalendarDays className="h-[18px] w-[18px]" />}
          isLoading={calendarQuery.isPending}
        />
        <VFStatCard
          title={hi ? 'अवकाश दिन' : 'Holidays & Leaves'}
          value={String(metrics.holidayWeekdays + metrics.weekendDays)}
          accentColor="amber"
          icon={<Sun className="h-[18px] w-[18px]" />}
          isLoading={calendarQuery.isPending}
        />
        <VFStatCard
          title={hi ? 'कक्षा-विषय मैपिंग' : 'Class Subjects'}
          value={String(totalSubjectMappings)}
          accentColor="indigo"
          icon={<BookOpen className="h-[18px] w-[18px]" />}
          isLoading={classesQuery.isPending}
        />
        <VFStatCard
          title={hi ? 'निर्धारित पीरियड' : 'Weekly Periods'}
          value={`${entries.length} (${uniqueTeachers} ${hi ? 'शिक्षक' : 'staff'})`}
          accentColor="emerald"
          icon={<Clock className="h-[18px] w-[18px]" />}
          isLoading={entriesQuery.isPending}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'कक्षा-वार समय-सारणी कवरेज' : 'Class Timetable Coverage'}
          actions={
            <VFButton size="sm" onClick={() => onNavigateView('grid')}>
              {hi ? 'कक्षा ग्रिड खोलें' : 'Open Class Grid'}
            </VFButton>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {classPeriodSummary.length === 0 ? (
            <div className="p-3.5 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<Calendar className="h-5 w-5" />}
                title={hi ? 'अभी कोई पीरियड निर्धारित नहीं' : 'No timetable periods scheduled yet'}
                description={hi ? 'Class Subjects व Teacher Map सेट करें या Auto Build चलाएँ।' : 'Configure class subjects and teachers, or run Auto Build to generate timetables.'}
                primaryAction={{ label: hi ? 'ऑटो बिल्ड खोलें' : 'Open Auto Build', onClick: () => navigate({ to: '/timetable', search: { view: 'auto-build' } as never }) }}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'कक्षा / अनुभाग' : 'Class / Section'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'विषय' : 'Subjects'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'शिक्षक' : 'Teachers'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'साप्ताहिक पीरियड' : 'Weekly Periods'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {classPeriodSummary.map(([cls, info]) => (
                  <VFTableRow key={cls} className="cursor-pointer" onClick={() => onNavigateView('grid')}>
                    <VFTableCell className="font-bold text-slate-950">{cls}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{info.subjects.size}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{info.teachers.size}</VFTableCell>
                    <VFTableCell align="center" className="font-mono font-bold text-slate-900">{info.periods}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={info.periods >= 25 ? 'success' : 'warning'}>
                        {info.periods >= 25 ? (hi ? 'पूर्ण' : 'Ready') : hi ? 'आंशिक' : 'Partial'}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="flex-1 min-h-0 flex flex-col" title={hi ? 'समय-सारणी सेटअप क्रम' : 'Timetable Setup Workflow'} bodyClassName="p-3 space-y-2 overflow-y-auto no-scrollbar">
            {[
              { step: '1', label: hi ? 'सत्र एवं कार्यदिवस' : 'Academic Year & Leaves', view: 'session' as TimetableView, badge: `${metrics.workingDays}d` },
              { step: '2', label: hi ? 'कक्षा में विषय जोड़ें' : 'Subjects per Class', view: 'subjects' as TimetableView, badge: `${totalSubjectMappings}` },
              { step: '3', label: hi ? 'विषयवार शिक्षक' : 'Assign Teachers', view: 'teachers' as TimetableView, badge: `${uniqueTeachers}` },
              { step: '4', label: hi ? 'शिक्षक कार्यभार' : 'Periods per Teacher', view: 'load' as TimetableView, badge: hi ? 'लोड' : 'Load' },
              { step: '5', label: hi ? 'कक्षा समय-सारणी' : 'Class Timetable Grid', view: 'grid' as TimetableView, badge: `${uniqueClassesScheduled} cls` },
            ].map((item) => (
              <button
                key={item.step}
                type="button"
                onClick={() => onNavigateView(item.view)}
                className="w-full px-2.5 py-2 rounded-[4px] border border-border bg-white hover:bg-muted/40 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-5 w-5 rounded-[3px] bg-primary text-white font-mono text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <span className="text-xs font-bold text-slate-950 truncate">{item.label}</span>
                </span>
                <VFBadge variant="outline" className="font-mono text-[10px] shrink-0">{item.badge}</VFBadge>
              </button>
            ))}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'सत्र कार्यदिवस अनुपात' : 'Session Day Split'} bodyClassName="p-3 space-y-2">
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-100 border border-border flex">
              {metrics.totalDays > 0 && (
                <>
                  <div className="h-full bg-emerald-600" style={{ width: `${pctWorking}%` }} />
                  <div className="h-full bg-amber-500" style={{ width: `${Math.round((metrics.holidayWeekdays / metrics.totalDays) * 100)}%` }} />
                  <div className="h-full bg-slate-400" style={{ width: `${Math.round((metrics.weekendDays / metrics.totalDays) * 100)}%` }} />
                </>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              <div className="px-1.5 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-bold text-emerald-800">{hi ? 'कार्य' : 'Work'}</span>
                <span className="font-mono font-bold">{metrics.workingDays}</span>
              </div>
              <div className="px-1.5 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-bold text-amber-800">{hi ? 'छुट्टी' : 'Hol.'}</span>
                <span className="font-mono font-bold">{metrics.holidayWeekdays}</span>
              </div>
              <div className="px-1.5 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-bold text-slate-700">{hi ? 'रवि' : 'Sun'}</span>
                <span className="font-mono font-bold">{metrics.weekendDays}</span>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('grid')}>
              <span>{hi ? 'कक्षा ग्रिड' : 'Class Grid'}</span>
              <Calendar className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/timetable', search: { view: 'auto-build' } as never })}>
              <span>{hi ? 'ऑटो बिल्ड' : 'Auto Build'}</span>
              <CalendarRange className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('subjects')}>
              <span>{hi ? 'विषय' : 'Subjects'}</span>
              <BookOpen className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('reports')}>
              <span>{hi ? 'रिपोर्ट' : 'Reports'}</span>
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}

// 2. Academic Year / Session Working Days & Leaves Breakdown
export function TimetableSessionView() {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [fiveDayWeek, setFiveDayWeek] = React.useState(false);
  const { calendarQuery } = useTimetableModuleData();

  const cal = calendarQuery.data;
  const metrics = computeSessionCalendarMetrics(cal, fiveDayWeek);
  const holidays = (cal?.events ?? []).filter(
    (e) => e.is_holiday || e.category === 'Holiday' || e.category === 'Vacation'
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल दिन' : 'Total Session Days'} value={String(metrics.totalDays)} accentColor="blue" icon={<CalendarDays className="h-[18px] w-[18px]" />} isLoading={calendarQuery.isPending} />
        <VFStatCard title={hi ? 'कुल कार्यदिवस' : 'Working Days'} value={String(metrics.workingDays)} accentColor="emerald" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} isLoading={calendarQuery.isPending} />
        <VFStatCard title={hi ? 'साप्ताहिक अवकाश' : 'Weekly Offs'} value={String(metrics.weekendDays)} accentColor="purple" icon={<Clock className="h-[18px] w-[18px]" />} isLoading={calendarQuery.isPending} />
        <VFStatCard title={hi ? 'छुट्टियाँ / अवकाश' : 'Holidays & Breaks'} value={String(metrics.holidayWeekdays)} accentColor="amber" icon={<Sun className="h-[18px] w-[18px]" />} isLoading={calendarQuery.isPending} />
        <VFStatCard title={hi ? 'परीक्षा दिवस' : 'Exam Days'} value={String(metrics.examWeekdays)} accentColor="indigo" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} isLoading={calendarQuery.isPending} />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-7 min-h-0 flex flex-col"
          title={
            cal?.session
              ? `${hi ? 'मासिक कार्यदिवस विवरण' : 'Monthly Working Days'} — ${cal.session.name}`
              : hi
              ? 'मासिक कार्यदिवस विवरण'
              : 'Monthly Working Days Breakdown'
          }
          actions={
            <div className="flex items-center gap-1.5">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => setFiveDayWeek(false)}
                  className={cn(
                    'h-full px-2.5 text-[11px] font-bold border-r border-border cursor-pointer',
                    !fiveDayWeek ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted'
                  )}
                >
                  {hi ? '6-दिन सप्ताह' : '6-Day Week'}
                </button>
                <button
                  type="button"
                  onClick={() => setFiveDayWeek(true)}
                  className={cn(
                    'h-full px-2.5 text-[11px] font-bold cursor-pointer',
                    fiveDayWeek ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted'
                  )}
                >
                  {hi ? '5-दिन सप्ताह' : '5-Day Week'}
                </button>
              </div>
              <VFButton size="sm" variant="outline" leftIcon={<ExternalLink className="h-3 w-3" />} onClick={() => navigate({ to: '/timetable', search: { view: 'calendar' } as never })}>
                {hi ? 'कैलेंडर खोलें' : 'Edit Calendar'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {calendarQuery.isPending ? (
            <div className="p-2.5"><VFLoadingTable rows={6} cols={5} /></div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'माह' : 'Month'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कुल' : 'Total'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'साप्ताहिक बंद' : 'Weekends'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'अवकाश' : 'Holidays'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कार्यदिवस' : 'Working Days'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {metrics.months.map((m) => (
                  <VFTableRow key={m.label}>
                    <VFTableCell className="font-bold text-slate-950">
                      {hi ? `${MONTH_NAMES_HI[m.monthIdx]} ${m.year}` : m.label}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{m.total}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-600">{m.weekends}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-amber-800 font-bold">{m.holidays}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant="success" className="font-mono">{m.working}</VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <VFCard
          className="lg:col-span-5 min-h-0 flex flex-col"
          title={hi ? `सत्र अवकाश एवं छुट्टियाँ (${holidays.length})` : `Session Holidays & Leaves (${holidays.length})`}
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {holidays.length === 0 ? (
            <div className="p-3.5 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<Sun className="h-5 w-5" />}
                title={hi ? 'कोई अवकाश दर्ज नहीं' : 'No holidays logged yet'}
                description={hi ? 'Yearly Calendar में छुट्टियाँ जोड़ें।' : 'Add holidays or vacations in the Yearly Calendar to update working days automatically.'}
                primaryAction={{ label: hi ? 'कैलेंडर खोलें' : 'Open Calendar', onClick: () => navigate({ to: '/timetable', search: { view: 'calendar' } as never }) }}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'अवकाश / पर्व' : 'Holiday'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'तिथियाँ' : 'Dates'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'प्रकार' : 'Type'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {holidays.map((h) => (
                  <VFTableRow key={h.id}>
                    <VFTableCell className="font-bold text-slate-950">{h.title}</VFTableCell>
                    <VFTableCell className="font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {h.start_date === h.end_date || !h.end_date
                        ? h.start_date
                        : `${h.start_date} → ${h.end_date}`}
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant="warning">{h.category}</VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>
    </div>
  );
}

// 3. Class Subjects Mapping (Subjects in which class + weekly periods)
export function TimetableClassSubjectsView({ mode = 'subjects' }: { mode?: 'subjects' | 'teachers' }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const queryClient = useQueryClient();
  const { classesQuery, staffQuery } = useTimetableModuleData();

  const classes = classesQuery.data ?? [];
  const staffList = staffQuery.data ?? [];
  const [selectedClassId, setSelectedClassId] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<{ classId: string; row?: ClassSubjectRow } | null>(null);
  const [subjCode, setSubjCode] = React.useState('');
  const [subjName, setSubjName] = React.useState('');
  const [weeklyPeriods, setWeeklyPeriods] = React.useState('6');
  const [theoryMarks, setTheoryMarks] = React.useState('80');
  const [internalMarks, setInternalMarks] = React.useState('20');
  const [teacherName, setTeacherName] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const flattened = React.useMemo(() => {
    const out: Array<ClassSubjectRow & { className: string; classId: string }> = [];
    for (const cls of classes) {
      for (const s of cls.subjects ?? []) {
        out.push({ ...s, className: cls.name, classId: cls.id });
      }
    }
    return out;
  }, [classes]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return flattened.filter((row) => {
      if (selectedClassId && row.classId !== selectedClassId) return false;
      if (!q) return true;
      return [row.className, row.name, row.code, row.teacher_in_charge].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [flattened, selectedClassId, search]);

  const openEditor = (classId: string, row?: ClassSubjectRow) => {
    setEditing({ classId, row });
    setSubjCode(row?.code || '');
    setSubjName(row?.name || '');
    setWeeklyPeriods(String(row?.weekly_periods ?? 6));
    setTheoryMarks(String(row?.theory_marks ?? 80));
    setInternalMarks(String(row?.internal_marks ?? 20));
    setTeacherName(row?.teacher_in_charge || '');
    setDrawerOpen(true);
  };

  const handleSave = async () => {
    const targetClassId = editing?.classId || selectedClassId || classes[0]?.id;
    if (!targetClassId || !subjName.trim() || !subjCode.trim()) {
      showErrorModal({
        title: hi ? 'जानकारी अधूरी है' : 'Missing Details',
        description: hi ? 'कृपया कक्षा, विषय कोड और विषय नाम दर्ज करें।' : 'Select a class and enter subject code and name.',
      });
      return;
    }
    setSaving(true);
    try {
      await apiClient.post(API_ENDPOINTS.ACADEMICS.CLASS_SUBJECTS, {
        grade_class_id: targetClassId,
        subject_code: subjCode.trim().toUpperCase(),
        subject_name: subjName.trim(),
        weekly_periods: Math.max(1, Number(weeklyPeriods) || 6),
        theory_marks: Math.max(0, Number(theoryMarks) || 80),
        internal_marks: Math.max(0, Number(internalMarks) || 20),
        teacher_in_charge: teacherName.trim(),
      });
      setDrawerOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['tt-classes-subjects'] });
      showCompletionModal({
        title: hi ? 'विषय एवं शिक्षक अपडेट पूर्ण' : 'Saved Successfully',
        description: `${subjName.trim()} (${subjCode.trim().toUpperCase()}) updated.`,
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'सेव विफल' : 'Could Not Save',
        description: err instanceof Error ? err.message : 'Unable to save class subject mapping.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: ClassSubjectRow & { className: string }) => {
    const ok = await confirmAction({
      title: hi ? 'कक्षा से विषय हटाएँ?' : 'Remove Subject from Class?',
      description: `${row.className} — ${row.name} (${row.code})`,
      confirmLabel: hi ? 'हटाएँ' : 'Remove',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiClient.delete(`${API_ENDPOINTS.ACADEMICS.CLASS_SUBJECTS}${row.id}/`);
      await queryClient.invalidateQueries({ queryKey: ['tt-classes-subjects'] });
    } catch (err) {
      showErrorModal({
        title: hi ? 'हटाना विफल' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to remove subject mapping.',
      });
    }
  };

  const assignedTeachersCount = flattened.filter((r) => Boolean(r.teacher_in_charge)).length;
  const unassignedCount = flattened.length - assignedTeachersCount;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल कक्षाएँ' : 'Total Classes'} value={String(classes.length)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'कुल विषय मैपिंग' : 'Class Subjects'} value={String(flattened.length)} accentColor="indigo" icon={<BookOpen className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'शिक्षक नियुक्त' : 'Teachers Assigned'} value={String(assignedTeachersCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'लंबित शिक्षक' : 'Unassigned'} value={String(unassignedCount)} accentColor={unassignedCount > 0 ? 'amber' : 'emerald'} icon={<AlertTriangle className="h-[18px] w-[18px]" />} />
      </div>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <VFSearchBar
              value={search}
              onChange={setSearch}
              onSearch={setSearch}
              placeholder={hi ? 'कक्षा, विषय या शिक्षक खोजें...' : 'Search class, subject, or teacher...'}
              className="w-56 sm:w-64"
            />
            <div className="w-44">
              <VFSelect
                size="sm"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(String(e.target.value))}
                options={[
                  { value: '', label: hi ? 'सभी कक्षाएँ' : 'All Classes' },
                  ...classes.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          </div>
          <VFButton
            size="sm"
            className="h-8"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => openEditor(selectedClassId || classes[0]?.id || '')}
          >
            {hi ? 'विषय जोड़ें' : 'Add Subject'}
          </VFButton>
        </div>

        {classesQuery.isPending ? (
          <div className="p-2.5"><VFLoadingTable rows={6} cols={5} /></div>
        ) : filtered.length === 0 ? (
          <div className="p-3.5 flex-1 flex items-center justify-center">
            <VFEmptyState
              compact
              icon={<BookOpen className="h-5 w-5" />}
              title={hi ? 'कोई विषय मैपिंग नहीं मिली' : 'No class subjects mapped'}
              description={hi ? 'Add Subject दबाकर कक्षा में विषय और शिक्षक नियुक्त करें।' : 'Click Add Subject to assign subjects, weekly periods, and teachers per class.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{mode === 'teachers' ? (hi ? 'नियुक्त शिक्षक' : 'Assigned Teacher') : hi ? 'शिक्षक' : 'Teacher'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'साप्ताहिक पीरियड' : 'Periods / Wk'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'अंक (थ्योरी/प्रै.)' : 'Marks'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="right">{hi ? 'कार्रवाई' : 'Actions'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filtered.map((row) => (
                <VFTableRow key={row.id}>
                  <VFTableCell className="font-bold text-slate-950">{row.className}</VFTableCell>
                  <VFTableCell>
                    <p className="font-bold text-slate-950">{row.name}</p>
                    <p className="font-mono text-[11px] text-slate-600">{row.code}</p>
                  </VFTableCell>
                  <VFTableCell>
                    {row.teacher_in_charge ? (
                      <VFBadge variant="success">{row.teacher_in_charge}</VFBadge>
                    ) : (
                      <VFBadge variant="warning">{hi ? 'नियुक्त नहीं' : 'Unassigned'}</VFBadge>
                    )}
                  </VFTableCell>
                  <VFTableCell align="center" className="font-mono font-bold">{row.weekly_periods}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs">{row.theory_marks} / {row.internal_marks}</VFTableCell>
                  <VFTableCell align="right">
                    <div className="inline-flex items-center gap-1">
                      <VFButton size="sm" variant="outline" leftIcon={<Pencil className="h-3 w-3" />} onClick={() => openEditor(row.classId, row)}>
                        {mode === 'teachers' ? (hi ? 'शिक्षक बदलें' : 'Assign') : hi ? 'संपादित' : 'Edit'}
                      </VFButton>
                      <VFButton size="sm" variant="outline" onClick={() => void handleDelete(row)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-700" />
                      </VFButton>
                    </div>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing?.row ? (hi ? 'विषय एवं शिक्षक संपादित करें' : 'Edit Class Subject & Teacher') : hi ? 'नया विषय जोड़ें' : 'Assign Subject to Class'}
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton size="sm" variant="outline" onClick={() => setDrawerOpen(false)}>
              {hi ? 'रद्द करें' : 'Cancel'}
            </VFButton>
            <VFButton size="sm" isLoading={saving} onClick={() => void handleSave()}>
              {hi ? 'सहेजें' : 'Save Mapping'}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2">
          <VFSelect
            label={hi ? 'कक्षा' : 'Class'}
            value={editing?.classId || ''}
            onChange={(e) => setEditing((prev) => ({ ...(prev ?? {}), classId: String(e.target.value) }))}
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <VFInput label={hi ? 'विषय कोड' : 'Subject Code'} value={subjCode} onChange={(e) => setSubjCode(e.target.value)} placeholder="MATH-10" />
            <VFInput label={hi ? 'साप्ताहिक पीरियड' : 'Periods / Week'} type="number" min={1} max={20} value={weeklyPeriods} onChange={(e) => setWeeklyPeriods(e.target.value)} />
          </div>
          <VFInput label={hi ? 'विषय नाम' : 'Subject Name'} value={subjName} onChange={(e) => setSubjName(e.target.value)} placeholder="Mathematics" />
          <div className="grid grid-cols-2 gap-2.5">
            <VFInput label={hi ? 'थ्योरी अंक' : 'Theory Marks'} type="number" min={0} max={100} value={theoryMarks} onChange={(e) => setTheoryMarks(e.target.value)} />
            <VFInput label={hi ? 'आंतरिक अंक' : 'Internal Marks'} type="number" min={0} max={100} value={internalMarks} onChange={(e) => setInternalMarks(e.target.value)} />
          </div>
          {staffList.length > 0 ? (
            <VFSelect
              label={hi ? 'शिक्षक चुनें' : 'Assigned Teacher'}
              value={teacherName}
              onChange={(e) => setTeacherName(String(e.target.value))}
              options={[
                { value: '', label: hi ? 'कोई नहीं (बाद में चुनें)' : 'Unassigned' },
                ...staffList.map((s) => ({ value: s.full_name, label: `${s.full_name}${s.department ? ` · ${s.department}` : ''}` })),
              ]}
            />
          ) : (
            <VFInput label={hi ? 'शिक्षक का नाम' : 'Assigned Teacher'} value={teacherName} onChange={(e) => setTeacherName(e.target.value)} placeholder="Dr. Rajesh Kumar Verma" />
          )}
        </div>
      </VFDrawer>
    </div>
  );
}

// 4. Teacher Workload / Periods per Teacher (with Clash Detection)
export function TimetableTeacherLoadView() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [weeklyCap, setWeeklyCap] = React.useState('30');
  const { entriesQuery } = useTimetableModuleData();

  const entries = entriesQuery.data ?? [];
  const capNum = Math.max(1, Number(weeklyCap) || 30);

  const { teacherRows, clashCount } = React.useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        total: number;
        byDay: Record<string, number>;
        classes: Set<string>;
        subjects: Set<string>;
        slots: Set<string>;
        clashes: number;
      }
    >();

    for (const e of entries) {
      const name = (e.teacher_name || 'Unassigned').trim();
      const cur = map.get(name) ?? {
        name,
        total: 0,
        byDay: Object.fromEntries(WEEKDAYS.map((d) => [d, 0])),
        classes: new Set<string>(),
        subjects: new Set<string>(),
        slots: new Set<string>(),
        clashes: 0,
      };
      cur.total += 1;
      if (e.day_of_week in cur.byDay) cur.byDay[e.day_of_week] += 1;
      if (e.class_section_label) cur.classes.add(e.class_section_label);
      if (e.subject_name) cur.subjects.add(e.subject_name);
      const slotKey = `${e.day_of_week}|${e.period_number}`;
      if (cur.slots.has(slotKey)) cur.clashes += 1;
      else cur.slots.add(slotKey);
      map.set(name, cur);
    }

    const list = Array.from(map.values()).sort((a, b) => b.total - a.total);
    return { teacherRows: list, clashCount: list.reduce((s, r) => s + r.clashes, 0) };
  }, [entries]);

  const filtered = teacherRows.filter((r) =>
    !search.trim() ||
    r.name.toLowerCase().includes(search.trim().toLowerCase()) ||
    Array.from(r.subjects).some((s) => s.toLowerCase().includes(search.trim().toLowerCase()))
  );

  const avgLoad = teacherRows.length > 0 ? Math.round(entries.length / teacherRows.length) : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'शिक्षक संख्या' : 'Active Teachers'} value={String(teacherRows.length)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'कुल साप्ताहिक पीरियड' : 'Total Periods'} value={String(entries.length)} accentColor="indigo" icon={<Clock className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'औसत / शिक्षक' : 'Avg Load / Teacher'} value={`${avgLoad} / wk`} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard
          title={hi ? 'समय टकराव (Clash)' : 'Schedule Clashes'}
          value={String(clashCount)}
          accentColor={clashCount > 0 ? 'rose' : 'emerald'}
          icon={<AlertTriangle className="h-[18px] w-[18px]" />}
        />
      </div>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <VFSearchBar
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={hi ? 'शिक्षक या विषय खोजें...' : 'Search teacher or subject...'}
            className="w-60 sm:w-72"
          />
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <span>{hi ? 'साप्ताहिक लक्ष्य:' : 'Weekly Cap:'}</span>
            <input
              type="number"
              min={1}
              max={60}
              value={weeklyCap}
              onChange={(e) => setWeeklyCap(e.target.value)}
              className="h-8 w-16 rounded-[4px] border border-input bg-white px-2 text-center font-mono text-xs"
            />
          </div>
        </div>

        {entriesQuery.isPending ? (
          <div className="p-2.5"><VFLoadingTable rows={5} cols={8} /></div>
        ) : filtered.length === 0 ? (
          <div className="p-3.5 flex-1 flex items-center justify-center">
            <VFEmptyState
              compact
              icon={<Clock className="h-5 w-5" />}
              title={hi ? 'कोई पीरियड रिकॉर्ड नहीं' : 'No teacher periods recorded'}
              description={hi ? 'पहले कक्षा समय-सारणी बनाएँ।' : 'Generate or assign timetable entries to track each teacher’s weekly periods.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{hi ? 'शिक्षक' : 'Teacher'}</VFTableHeaderCell>
                {WEEKDAYS.map((d) => (
                  <VFTableHeaderCell key={d} sticky align="center">{d.slice(0, 3)}</VFTableHeaderCell>
                ))}
                <VFTableHeaderCell sticky align="center">{hi ? 'कुल' : 'Total'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'कार्यभार' : 'Utilization'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'टकराव' : 'Clash'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filtered.map((row) => {
                const loadPct = Math.min(100, Math.round((row.total / capNum) * 100));
                return (
                  <VFTableRow key={row.name}>
                    <VFTableCell>
                      <p className="font-bold text-slate-950">{row.name}</p>
                      <p className="text-[11px] text-slate-600 truncate max-w-[200px]">
                        {Array.from(row.subjects).join(', ') || '—'}
                      </p>
                    </VFTableCell>
                    {WEEKDAYS.map((d) => (
                      <VFTableCell key={d} align="center" className="font-mono text-xs">
                        {row.byDay[d] || '—'}
                      </VFTableCell>
                    ))}
                    <VFTableCell align="center" className="font-mono font-bold text-slate-950">
                      {row.total}/{capNum}
                    </VFTableCell>
                    <VFTableCell>
                      <div className="w-24 h-2.5 rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                        <div
                          className={cn(
                            'h-full',
                            row.total > capNum ? 'bg-rose-600' : loadPct >= 80 ? 'bg-amber-500' : 'bg-emerald-600'
                          )}
                          style={{ width: `${Math.max(8, loadPct)}%` }}
                        />
                      </div>
                    </VFTableCell>
                    <VFTableCell align="center">
                      {row.clashes > 0 ? (
                        <VFBadge variant="danger">{row.clashes}</VFBadge>
                      ) : (
                        <VFBadge variant="success">OK</VFBadge>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}

// 5. Timetable Reports
export function TimetableReportsView() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const { entriesQuery, calendarQuery } = useTimetableModuleData();
  const entries = entriesQuery.data ?? [];
  const metrics = computeSessionCalendarMetrics(calendarQuery.data, false);

  const exportCsv = () => {
    const header = ['Class', 'Day', 'Period', 'Time', 'Subject', 'Teacher', 'Room'];
    const rows = entries.map((e) => [
      e.class_section_label,
      e.day_of_week,
      e.period_number,
      e.time_label,
      e.subject_name,
      e.teacher_name,
      e.room_label,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'master-timetable-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Exported',
      description: hi ? `${entries.length} समय-सारणी प्रविष्टियाँ निर्यात हुईं।` : `Exported ${entries.length} timetable entry row(s).`,
    });
  };

  const printReport = () => {
    const rowsHtml = entries
      .map(
        (e) =>
          `<tr><td style="padding:5px;border:1px solid #cbd5e1;font-weight:bold">${escapeHtml(e.class_section_label)}</td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(e.day_of_week)}</td><td style="padding:5px;border:1px solid #cbd5e1;text-align:center">P${e.period_number}</td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(e.subject_name)}</td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(e.teacher_name)}</td><td style="padding:5px;border:1px solid #cbd5e1">${escapeHtml(e.room_label)}</td></tr>`
      )
      .join('');
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px"><h2>Master Timetable Report</h2><p style="font-size:12px;color:#475569">Session Working Days: ${metrics.workingDays} / ${metrics.totalDays} · Total Scheduled Periods: ${entries.length}</p><table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:12px"><thead><tr><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Class</th><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Day</th><th style="padding:5px;border:1px solid #cbd5e1">Period</th><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Subject</th><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Teacher</th><th style="padding:5px;border:1px solid #cbd5e1;text-align:left">Room</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
      'Timetable Report'
    );
  };

  return (
    <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
      <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <span className="text-xs font-bold text-slate-900">
          {hi ? 'मास्टर समय-सारणी रिपोर्ट' : 'Master Timetable Register'} ({entries.length})
        </span>
        <div className="flex items-center gap-2">
          <VFButton size="sm" variant="outline" className="h-8" disabled={entries.length === 0} leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={printReport}>
            {hi ? 'प्रिंट' : 'Print'}
          </VFButton>
          <VFButton size="sm" className="h-8" disabled={entries.length === 0} leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportCsv}>
            {hi ? 'CSV डाउनलोड' : 'Export CSV'}
          </VFButton>
        </div>
      </div>
      {entries.length === 0 ? (
        <div className="p-3.5 flex-1 flex items-center justify-center">
          <VFEmptyState
            compact
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title={hi ? 'कोई समय-सारणी डेटा नहीं' : 'No timetable records to export'}
            description={hi ? 'पहले कक्षा समय-सारणी तैयार करें।' : 'Schedule classes first to print or export the master timetable.'}
          />
        </div>
      ) : (
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'दिन' : 'Day'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'पीरियड' : 'Period'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'शिक्षक' : 'Teacher'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'कक्ष' : 'Room'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {entries.slice(0, 200).map((e) => (
              <VFTableRow key={e.id}>
                <VFTableCell className="font-bold text-slate-950">{e.class_section_label}</VFTableCell>
                <VFTableCell className="text-xs">{e.day_of_week}</VFTableCell>
                <VFTableCell align="center" className="font-mono text-xs font-bold">P{e.period_number}</VFTableCell>
                <VFTableCell className="text-xs font-semibold">{e.subject_name}</VFTableCell>
                <VFTableCell className="text-xs">{e.teacher_name}</VFTableCell>
                <VFTableCell className="font-mono text-xs">{e.room_label || '—'}</VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      )}
    </VFCard>
  );
}
