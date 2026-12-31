import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';
import { hasTeacherTask, useTeacherTasks } from '../hooks/useTeacherTasks';
import { useGlobalStore } from '../stores/globalStore';

const YEAR_URL = '/api/v1/operations/calendar/year/';
const EVENTS_URL = '/api/v1/operations/calendar/events/';

interface CalendarEventItem {
  id: string;
  title: string;
  category: string;
  start_date: string;
  end_date: string;
  venue: string;
  audience: string;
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

interface SessionMetadata {
  code: string;
  name: string;
  start_date: string;
  end_date: string;
}

interface YearlyCalendarResponse {
  year: number;
  session?: SessionMetadata;
  can_manage: boolean;
  summary: {
    total_events: number;
    holiday_days: number;
    exam_windows: number;
  };
  events: CalendarEventItem[];
  exam_cycles: ExamCycleItem[];
}

interface DayEntry {
  id: string;
  kind: 'holiday' | 'event' | 'exam';
  title: string;
  detail: string;
  startDate: string;
  endDate: string;
  rawEvent?: CalendarEventItem;
}

interface HoveredDayState {
  key: string;
  left: number;
  top: number;
  bottom: number;
  entries: DayEntry[];
}

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_HI = [
  'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
  'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
];
const WEEKDAY_INITIALS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_INITIALS_HI = ['र', 'सो', 'मं', 'बु', 'गु', 'शु', 'श'];

const CATEGORIES = ['Holiday', 'Vacation', 'Academic', 'Cultural', 'Sports', 'Exam'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function formatReadableDate(iso: string, hi: boolean): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatReadableFullDate(iso: string, hi: boolean): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateRange(start: string, end: string, hi: boolean): string {
  if (!end || start === end) return formatReadableDate(start, hi);
  return `${formatReadableDate(start, hi)} – ${formatReadableDate(end, hi)}`;
}

function getFallbackSession(): SessionMetadata {
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    code: `${startYear}-${startYear + 1}`,
    name: `Academic Session ${startYear}-${startYear + 1}`,
    start_date: `${startYear}-04-01`,
    end_date: `${startYear + 1}-03-31`,
  };
}

function getSessionMonths(startDate: string, endDate: string): Array<{ year: number; monthIdx: number }> {
  const [sy, sm] = startDate.split('-').map(Number);
  const [ey, em] = endDate.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];
  const months: Array<{ year: number; monthIdx: number }> = [];
  let y = sy;
  let m = sm - 1;
  const endTotal = ey * 12 + (em - 1);
  while (y * 12 + m <= endTotal && months.length < 18) {
    months.push({ year: y, monthIdx: m });
    m += 1;
    if (m >= 12) {
      m = 0;
      y += 1;
    }
  }
  return months;
}

function clampDateToSession(dateStr: string, session: SessionMetadata): string {
  if (dateStr >= session.start_date && dateStr <= session.end_date) return dateStr;
  return session.start_date;
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function CalendarPage() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();

  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const scope = [activeMembership?.id, activeMembership?.school_id, activeBranchId].join(':');

  const effectiveRoles = useMemo(
    () => getEffectiveRoles(activeMembership, memberships),
    [activeMembership, memberships],
  );
  const isTeacherOnly =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.some(
      (r) =>
        r === ROLES.PRINCIPAL ||
        r === ROLES.SCHOOL_EXECUTIVE ||
        r === ROLES.SCHOOL_ADMIN ||
        r === ROLES.PLATFORM_ADMIN ||
        r === ROLES.PLATFORM_EXECUTIVE ||
        r === ROLES.DEMO,
    );
  const {
    tasks: teacherTasks,
    isLoading: teacherTasksLoading,
    isKnown: teacherTasksKnown,
  } = useTeacherTasks();
  const canTaskCalendarCreate = hasTeacherTask(teacherTasks, 'academics.calendar', 'create');
  const canTaskCalendarEdit = hasTeacherTask(teacherTasks, 'academics.calendar', 'edit');

  const [focusedMonth, setFocusedMonth] = useState<{ year: number; monthIdx: number } | null>(null);
  const [search, setSearch] = useState('');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<HoveredDayState | null>(null);

  // Add / Edit Event Drawer
  const fallbackSession = useMemo(() => getFallbackSession(), []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEventItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>('Holiday');
  const [formStartDate, setFormStartDate] = useState(fallbackSession.start_date);
  const [formEndDate, setFormEndDate] = useState(fallbackSession.start_date);
  const [formVenue, setFormVenue] = useState('Campus');
  const [formAudience, setFormAudience] = useState('All Classes');
  const [formIsHoliday, setFormIsHoliday] = useState(true);
  const [formDescription, setFormDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEventItem | null>(null);

  useEffect(() => {
    document.title = tr('Yearly Calendar', 'वार्षिक कैलेंडर') + ' – AdarshFlow';
  }, [hi]);

  const calendarQuery = useQuery({
    queryKey: ['yearly-calendar', scope],
    enabled: Boolean(activeMembership?.school_id),
    queryFn: async ({ signal }) =>
      (await apiClient.get<YearlyCalendarResponse>(YEAR_URL, { signal })).data,
  });

  const payload = calendarQuery.data;
  const activeSession = payload?.session ?? fallbackSession;
  const roleCanManage = Boolean(payload?.can_manage);
  const isTeacherTaskReady = !isTeacherOnly || (teacherTasksKnown && !teacherTasksLoading);
  const canCreate = isTeacherOnly
    ? isTeacherTaskReady && canTaskCalendarCreate
    : roleCanManage;
  const canEdit = isTeacherOnly
    ? isTeacherTaskReady && canTaskCalendarEdit
    : roleCanManage;
  const canDelete = isTeacherOnly ? false : roleCanManage;
  const showActionsColumn = canEdit || canDelete;
  const isViewOnlyTeacher = isTeacherOnly && isTeacherTaskReady && !canTaskCalendarCreate && !canTaskCalendarEdit;

  const sessionMonths = useMemo(
    () => getSessionMonths(activeSession.start_date, activeSession.end_date),
    [activeSession.start_date, activeSession.end_date],
  );

  const saveEventMutation = useMutation({
    mutationFn: async () => {
      if (editingEvent ? !canEdit : !canCreate) {
        throw new Error(
          editingEvent
            ? tr('You do not have permission to edit calendar entries.', 'आपको कैलेंडर प्रविष्टि संपादित करने की अनुमति नहीं है।')
            : tr('You do not have permission to add calendar entries.', 'आपको कैलेंडर प्रविष्टि जोड़ने की अनुमति नहीं है।'),
        );
      }
      const body = {
        title: formTitle.trim(),
        category: formCategory,
        start_date: formStartDate,
        end_date: formEndDate,
        venue: formVenue.trim() || 'Campus',
        audience: formAudience.trim() || 'All Classes',
        is_holiday: formIsHoliday,
        description: formDescription.trim(),
      };
      if (editingEvent) {
        return apiClient.patch(`${EVENTS_URL}${editingEvent.id}/`, body);
      }
      return apiClient.post(EVENTS_URL, body);
    },
    onSuccess: async () => {
      showToast({ type: 'success', title: editingEvent
          ? tr('Calendar entry updated.', 'कैलेंडर प्रविष्टि अपडेट हुई।')
          : tr('Calendar entry added.', 'कैलेंडर प्रविष्टि जोड़ी गई।') });
      setDrawerOpen(false);
      setEditingEvent(null);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ['yearly-calendar'] });
    },
    onError: (err) => {
      setFormError(formatApiError(err, tr('Could not save calendar entry.', 'कैलेंडर प्रविष्टि सहेजी नहीं जा सकी।')));
    },
  });

  const deleteEventMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!canDelete) {
        throw new Error(tr('You do not have permission to delete calendar entries.', 'आपको कैलेंडर प्रविष्टि हटाने की अनुमति नहीं है।'));
      }
      return apiClient.delete(`${EVENTS_URL}${id}/`);
    },
    onSuccess: async () => {
      showToast({ type: 'success', title: tr('Calendar entry removed.', 'कैलेंडर प्रविष्टि हटाई गई।') });
      setDeleteTarget(null);
      setSelectedDay(null);
      await queryClient.invalidateQueries({ queryKey: ['yearly-calendar'] });
    },
    onError: (err) => {
      showToast({ type: 'error', title: formatApiError(err, tr('Could not delete calendar entry.', 'कैलेंडर प्रविष्टि हटाई नहीं जा सकी।')) });
      setDeleteTarget(null);
    },
  });

  const openCreateDrawer = (initialDate?: string) => {
    if (!canCreate) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const defaultDate = initialDate || clampDateToSession(todayIso, activeSession);
    setHoveredDay(null);
    setEditingEvent(null);
    setFormTitle('');
    setFormCategory('Holiday');
    setFormStartDate(defaultDate);
    setFormEndDate(defaultDate);
    setFormVenue('Campus');
    setFormAudience('All Classes');
    setFormIsHoliday(true);
    setFormDescription('');
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (ev: CalendarEventItem) => {
    if (!canEdit) return;
    setHoveredDay(null);
    setEditingEvent(ev);
    setFormTitle(ev.title);
    setFormCategory(ev.category);
    setFormStartDate(ev.start_date);
    setFormEndDate(ev.end_date);
    setFormVenue(ev.venue);
    setFormAudience(ev.audience);
    setFormIsHoliday(ev.is_holiday);
    setFormDescription(ev.description || '');
    setFormError(null);
    setDrawerOpen(true);
  };

  // Single unified school calendar entries (Holidays, Events, and Exams) visible identically to all roles
  const allEntries = useMemo<DayEntry[]>(() => {
    if (!payload) return [];
    const list: DayEntry[] = [];
    for (const ev of payload.events) {
      const cat = (ev.category || '').trim().toLowerCase();
      const isHol = ev.is_holiday || ['holiday', 'vacation', 'break'].includes(cat);
      const isExam = !isHol && cat === 'exam';
      const detailParts = [
        ev.category,
        ev.venue && ev.venue !== 'Campus' ? ev.venue : '',
        ev.description ? ev.description.trim() : '',
      ].filter(Boolean);

      list.push({
        id: `ev-${ev.id}`,
        kind: isHol ? 'holiday' : isExam ? 'exam' : 'event',
        title: ev.title,
        detail: detailParts.join(' · '),
        startDate: ev.start_date,
        endDate: ev.end_date,
        rawEvent: ev,
      });
    }
    for (const ex of payload.exam_cycles) {
      list.push({
        id: `ex-${ex.id}`,
        kind: 'exam',
        title: ex.name,
        detail: [ex.code, ex.term_label].filter(Boolean).join(' · '),
        startDate: ex.start_date,
        endDate: ex.end_date,
      });
    }
    list.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title));
    return list;
  }, [payload]);


  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (!q) return true;
      return `${entry.title} ${entry.detail} ${entry.startDate} ${entry.endDate}`.toLowerCase().includes(q);
    });
  }, [allEntries, search]);

  // Day -> entry lookup map across the active academic session
  const dayLookup = useMemo(() => {
    const map = new Map<string, DayEntry[]>();
    if (!payload) return map;
    const rangeStart = activeSession.start_date;
    const rangeEnd = activeSession.end_date;

    const addSpan = (entry: DayEntry) => {
      const start = entry.startDate < rangeStart ? rangeStart : entry.startDate;
      const end = entry.endDate > rangeEnd ? rangeEnd : entry.endDate;
      if (end < start) return;
      const cur = new Date(`${start}T00:00:00Z`);
      const stop = new Date(`${end}T00:00:00Z`);
      while (cur <= stop) {
        const key = cur.toISOString().slice(0, 10);
        const existing = map.get(key) ?? [];
        existing.push(entry);
        map.set(key, existing);
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
    };

    for (const entry of filteredEntries) {
      addSpan(entry);
    }
    return map;
  }, [filteredEntries, payload, activeSession.start_date, activeSession.end_date]);

  const selectedDayEntries = selectedDay ? dayLookup.get(selectedDay) ?? [] : [];

  const kindBadge = (kind: DayEntry['kind']) => {
    if (kind === 'holiday') {
      return <VFBadge variant="danger">{tr('Holiday', 'अवकाश')}</VFBadge>;
    }
    if (kind === 'exam') {
      return <VFBadge variant="info">{tr('Exam', 'परीक्षा')}</VFBadge>;
    }
    return <VFBadge variant="success">{tr('Event', 'कार्यक्रम')}</VFBadge>;
  };

  const monthNames = hi ? MONTHS_HI : MONTHS_EN;
  const weekdayInitials = hi ? WEEKDAY_INITIALS_HI : WEEKDAY_INITIALS_EN;

  const handleDayClick = (dateKey: string, items: DayEntry[]) => {
    setHoveredDay(null);
    if (canCreate && items.length === 0) {
      openCreateDrawer(dateKey);
      return;
    }
    setSelectedDay(dateKey);
  };

  const handleDayHover = (dateKey: string, items: DayEntry[], target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    setHoveredDay({
      key: dateKey,
      left: rect.left + rect.width / 2,
      top: rect.top,
      bottom: rect.bottom,
      entries: items,
    });
  };

  const hoveredStyle = useMemo(() => {
    if (!hoveredDay || typeof window === 'undefined') return undefined;
    const width = 288;
    const margin = 12;
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    const left = Math.min(Math.max(margin, hoveredDay.left - width / 2), maxLeft);
    const showAbove = window.innerHeight - hoveredDay.bottom < 190 && hoveredDay.top > 190;
    return {
      left: `${left}px`,
      ...(showAbove ? { bottom: `${window.innerHeight - hoveredDay.top + 8}px` } : { top: `${hoveredDay.bottom + 8}px` }),
    };
  }, [hoveredDay]);

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Main Scrollable Content */}
      <div
        className={cn(
          'flex-1 min-h-0',
          focusedMonth
            ? 'flex flex-col gap-2 overflow-hidden'
            : 'overflow-y-auto no-scrollbar space-y-2 pb-2',
        )}
        onScroll={() => {
          if (hoveredDay) setHoveredDay(null);
        }}
      >
        {focusedMonth ? (
          /* ── FULL-PAGE SINGLE MONTH VIEW ── */
          (() => {
            const { year, monthIdx } = focusedMonth;
            const monthName = monthNames[monthIdx];
            const firstWeekday = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
            const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
            const todayStr = new Date().toISOString().slice(0, 10);
            const trailingPads = 42 - (firstWeekday + daysInMonth);
            const focusedIdx = sessionMonths.findIndex(
              (m) => m.year === year && m.monthIdx === monthIdx,
            );
            const prevMonth = focusedIdx > 0 ? sessionMonths[focusedIdx - 1] : null;
            const nextMonth =
              focusedIdx >= 0 && focusedIdx < sessionMonths.length - 1
                ? sessionMonths[focusedIdx + 1]
                : null;

            return (
              <VFCard
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
                bodyClassName="flex-1 min-h-0 flex flex-col p-0 overflow-hidden"
              >
                <div className="px-2.5 py-1.5 border-b border-border bg-white flex items-center justify-between gap-2 shrink-0 flex-wrap">
                  <div className="flex items-center gap-2">
                    <VFButton
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs font-bold"
                      leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setHoveredDay(null);
                        setFocusedMonth(null);
                      }}
                    >
                      {tr('All Months', 'सभी माह')}
                    </VFButton>
                    <h2 className="text-base font-black text-foreground tracking-tight">
                      {monthName}{' '}
                      <span className="font-mono text-muted-foreground font-semibold">{year}</span>
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <VFButton
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2"
                      disabled={!prevMonth}
                      onClick={() => prevMonth && setFocusedMonth(prevMonth)}
                      aria-label={tr('Previous month', 'पिछला माह')}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </VFButton>
                    <VFButton
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2"
                      disabled={!nextMonth}
                      onClick={() => nextMonth && setFocusedMonth(nextMonth)}
                      aria-label={tr('Next month', 'अगला माह')}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </VFButton>
                    {isViewOnlyTeacher && (
                      <VFBadge variant="default" className="ml-1">
                        {tr('View Only', 'केवल देखें')}
                      </VFBadge>
                    )}
                    {canCreate && (
                      <VFButton
                        type="button"
                        variant="primary"
                        size="sm"
                        className="h-8 font-bold ml-1"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() => openCreateDrawer()}
                      >
                        {tr('Add Entry', 'जोड़ें')}
                      </VFButton>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-7 border-b border-border bg-slate-50 shrink-0">
                  {weekdayInitials.map((wd, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        'py-2 text-center text-xs font-black uppercase tracking-wider border-r last:border-r-0 border-slate-200',
                        idx === 0 ? 'text-rose-700 bg-rose-50/70' : 'text-slate-700',
                      )}
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="flex-1 min-h-[420px] grid grid-cols-7 grid-rows-6 gap-1.5 p-2 bg-slate-100/70">
                  {Array.from({ length: firstWeekday }, (_, i) => (
                    <div key={`fm-empty-s-${i}`} className="rounded-[4px] bg-slate-200/40" />
                  ))}
                  {Array.from({ length: daysInMonth }, (_, i) => {
                    const day = i + 1;
                    const key = isoDate(year, monthIdx, day);
                    const items = dayLookup.get(key) ?? [];
                    const hasHol = items.some((x) => x.kind === 'holiday');
                    const hasExam = items.some((x) => x.kind === 'exam');
                    const hasEvent = items.some((x) => x.kind === 'event');
                    const isToday = key === todayStr;
                    const isSunday = (firstWeekday + i) % 7 === 0;

                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleDayClick(key, items)}
                        className={cn(
                          'rounded-[4px] border p-2 text-left flex flex-col justify-between min-h-0 overflow-hidden transition-colors cursor-pointer',
                          hasHol
                            ? 'bg-rose-600 border-rose-700 text-white hover:bg-rose-700'
                            : hasExam
                              ? 'bg-blue-600 border-blue-700 text-white hover:bg-blue-700'
                              : hasEvent
                                ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                                : isSunday
                                  ? 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100/80'
                                  : 'bg-white border-slate-200 text-slate-900 hover:border-slate-400',
                          isToday && 'ring-2 ring-primary ring-offset-1',
                        )}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span
                            className={cn(
                              'text-sm font-mono font-black leading-none',
                              isToday && !hasHol && !hasExam && !hasEvent
                                ? 'px-1.5 py-0.5 rounded-[3px] bg-primary text-white text-xs'
                                : '',
                            )}
                          >
                            {day}
                          </span>
                          {isToday && (
                            <span
                              className={cn(
                                'text-[9.5px] font-black uppercase tracking-wider',
                                hasHol || hasExam || hasEvent ? 'text-white/90' : 'text-primary',
                              )}
                            >
                              {tr('Today', 'आज')}
                            </span>
                          )}
                        </div>
                        <div className="space-y-0.5 min-w-0">
                          {items.slice(0, 2).map((entry) => (
                            <div
                              key={entry.id}
                              className="text-[10.5px] font-bold leading-tight truncate text-white"
                            >
                              {entry.title}
                            </div>
                          ))}
                          {items.length > 2 && (
                            <div className="text-[10px] font-mono text-white/85">
                              +{items.length - 2} {tr('more', 'अन्य')}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {Array.from({ length: Math.max(0, trailingPads) }, (_, i) => (
                    <div key={`fm-empty-e-${i}`} className="rounded-[4px] bg-slate-200/40" />
                  ))}
                </div>
              </VFCard>
            );
          })()
        ) : (
          <>
            {/* Compact Toolbar (No Stats, No Session Badge, No Tabs, No Dropdown, No Legend) */}
            <VFPageToolbar>
              <VFSearchBar
                size="sm"
                showShortcut={false}
                className="w-full sm:w-64"
                value={search}
                onChange={setSearch}
                onSearch={setSearch}
                placeholder={tr('Search events or exams...', 'कार्यक्रम या परीक्षा खोजें...')}
              />

              <div className="flex items-center gap-2 shrink-0">
                {isViewOnlyTeacher && (
                  <VFBadge variant="default">
                    {tr('View Only', 'केवल देखें')}
                  </VFBadge>
                )}
                <VFButton
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[4px]"
                  isLoading={calendarQuery.isFetching || (isTeacherOnly && teacherTasksLoading)}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => void calendarQuery.refetch()}
                >
                  {tr('Refresh', 'रीफ़्रेश')}
                </VFButton>
                {canCreate && (
                  <VFButton
                    type="button"
                    variant="primary"
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => openCreateDrawer()}
                  >
                    {tr('Add Holiday / Event', 'अवकाश / कार्यक्रम जोड़ें')}
                  </VFButton>
                )}
              </div>
            </VFPageToolbar>

            {calendarQuery.isError ? (
              <VFCard>
                <VFEmptyState
                  compact
                  title={tr('Could not load yearly calendar', 'वार्षिक कैलेंडर लोड नहीं हो सका')}
                  description={formatApiError(
                    calendarQuery.error,
                    tr('Check your school selection and permissions.', 'विद्यालय चयन और अनुमतियाँ जाँचें।'),
                  )}
                  primaryAction={{
                    label: tr('Retry', 'पुनः प्रयास करें'),
                    onClick: () => void calendarQuery.refetch(),
                  }}
                />
              </VFCard>
            ) : calendarQuery.isLoading || (isTeacherOnly && teacherTasksLoading) ? (
              <VFLoadingTable rows={6} cols={3} />
            ) : search.trim() ? (
              filteredEntries.length === 0 ? (
                <VFCard>
                  <VFEmptyState
                    compact
                    icon={<CalendarIcon className="h-5 w-5" />}
                    title={tr('No matching calendar entries', 'कोई प्रविष्टि नहीं मिली')}
                    description={tr('Try a different search term.', 'कोई अन्य शब्द खोजें।')}
                  />
                </VFCard>
              ) : (
                <VFTable>
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell sticky={false} className="w-48">
                        {tr('Date', 'तिथि')}
                      </VFTableHeaderCell>
                      <VFTableHeaderCell sticky={false}>
                        {tr('Holiday / Event / Exam', 'अवकाश / कार्यक्रम / परीक्षा')}
                      </VFTableHeaderCell>
                      {showActionsColumn && (
                        <VFTableHeaderCell sticky={false} align="right" className="w-24">
                          {tr('Actions', 'कार्य')}
                        </VFTableHeaderCell>
                      )}
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {filteredEntries.map((entry) => (
                      <VFTableRow key={entry.id}>
                        <VFTableCell className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
                          {formatDateRange(entry.startDate, entry.endDate, hi)}
                        </VFTableCell>
                        <VFTableCell>
                          <div className="flex items-start gap-2.5">
                            <span className="shrink-0 pt-0.5">{kindBadge(entry.kind)}</span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-foreground">{entry.title}</p>
                              {entry.detail && (
                                <p className="text-[11px] text-muted-foreground mt-0.5">{entry.detail}</p>
                              )}
                            </div>
                          </div>
                        </VFTableCell>
                        {showActionsColumn && (
                          <VFTableCell align="right">
                            {entry.rawEvent ? (
                              <div className="inline-flex items-center gap-1">
                                {canEdit && (
                                  <VFButton
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 rounded-[4px]"
                                    aria-label={tr('Edit entry', 'संपादित करें')}
                                    onClick={() => openEditDrawer(entry.rawEvent!)}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </VFButton>
                                )}
                                {canDelete && (
                                  <VFButton
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 rounded-[4px] text-muted-foreground hover:text-destructive"
                                    aria-label={tr('Delete entry', 'हटाएँ')}
                                    onClick={() => setDeleteTarget(entry.rawEvent!)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </VFButton>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">—</span>
                            )}
                          </VFTableCell>
                        )}
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {sessionMonths.map(({ year, monthIdx }) => {
                  const monthName = monthNames[monthIdx];
                  const firstWeekday = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
                  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
                  const todayStr = new Date().toISOString().slice(0, 10);
                  const trailingPads = 42 - (firstWeekday + daysInMonth);

                  let mHol = 0;
                  let mExam = 0;
                  let mEvent = 0;
                  for (let d = 1; d <= daysInMonth; d += 1) {
                    const dItems = dayLookup.get(isoDate(year, monthIdx, d)) ?? [];
                    if (dItems.some((x) => x.kind === 'holiday')) mHol += 1;
                    if (dItems.some((x) => x.kind === 'exam')) mExam += 1;
                    if (dItems.some((x) => x.kind === 'event')) mEvent += 1;
                  }

                  return (
                    <VFCard key={`${year}-${monthIdx}`} bodyClassName="p-0 flex flex-col" className="overflow-hidden border-border shadow-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setHoveredDay(null);
                          setFocusedMonth({ year, monthIdx });
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border-b border-border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                        title={tr('Open full month view', 'पूरा माह देखें')}
                      >
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <h3 className="text-sm font-black tracking-tight text-slate-950 truncate">
                            {monthName}
                          </h3>
                          <span className="text-xs font-mono font-semibold text-muted-foreground">
                            {year}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {mHol > 0 && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-rose-600 text-white text-[10px] font-mono font-bold">
                              {mHol}H
                            </span>
                          )}
                          {mExam > 0 && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-blue-600 text-white text-[10px] font-mono font-bold">
                              {mExam}Ex
                            </span>
                          )}
                          {mEvent > 0 && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-emerald-600 text-white text-[10px] font-mono font-bold">
                              {mEvent}Ev
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="p-2 flex flex-col gap-1">
                        <div className="grid grid-cols-7 gap-1 text-center">
                          {weekdayInitials.map((wd, idx) => (
                            <div
                              key={idx}
                              className={cn(
                                'text-[10.5px] font-bold uppercase py-1 rounded-[3px] select-none',
                                idx === 0 ? 'text-rose-700 bg-rose-50' : 'text-slate-600 bg-slate-50',
                              )}
                            >
                              {wd}
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-7 grid-rows-6 gap-1">
                          {Array.from({ length: firstWeekday }, (_, i) => (
                            <div key={`empty-s-${i}`} className="h-9 rounded-[3px] bg-slate-100/50" />
                          ))}

                          {Array.from({ length: daysInMonth }, (_, i) => {
                            const day = i + 1;
                            const key = isoDate(year, monthIdx, day);
                            const items = dayLookup.get(key) ?? [];
                            const hasHol = items.some((x) => x.kind === 'holiday');
                            const hasExam = items.some((x) => x.kind === 'exam');
                            const hasEvent = items.some((x) => x.kind === 'event');
                            const isToday = key === todayStr;
                            const isSelected = key === selectedDay;
                            const isSunday = (firstWeekday + i) % 7 === 0;

                            return (
                              <button
                                key={key}
                                type="button"
                                aria-label={`${formatReadableDate(key, hi)}${items.length ? `: ${items.map((x) => x.title).join(', ')}` : ''}`}
                                onMouseEnter={(e) => handleDayHover(key, items, e.currentTarget)}
                                onMouseLeave={() => setHoveredDay((prev) => (prev?.key === key ? null : prev))}
                                onFocus={(e) => handleDayHover(key, items, e.currentTarget)}
                                onBlur={() => setHoveredDay((prev) => (prev?.key === key ? null : prev))}
                                onClick={() => handleDayClick(key, items)}
                                className={cn(
                                  'h-9 rounded-[3px] border text-xs font-mono font-bold flex items-center justify-center relative transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                                  isSelected
                                    ? 'border-primary bg-primary text-white font-black'
                                    : hasHol
                                      ? 'border-rose-700 bg-rose-600 text-white hover:bg-rose-700'
                                      : hasExam
                                        ? 'border-blue-700 bg-blue-600 text-white hover:bg-blue-700'
                                        : hasEvent
                                          ? 'border-emerald-700 bg-emerald-600 text-white hover:bg-emerald-700'
                                          : isToday
                                            ? 'border-slate-900 bg-slate-900 text-white font-black'
                                            : isSunday
                                              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                              : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-100',
                                )}
                              >
                                <span className="leading-none">{day}</span>
                              </button>
                            );
                          })}

                          {Array.from({ length: Math.max(0, trailingPads) }, (_, i) => (
                            <div key={`empty-e-${i}`} className="h-9 rounded-[3px] bg-slate-100/50" />
                          ))}
                        </div>
                      </div>
                    </VFCard>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Rich Floating Hover Card for Calendar Date Cells */}
      {hoveredDay && hoveredStyle && (
        <div
          role="tooltip"
          style={hoveredStyle}
          className="fixed z-50 pointer-events-none w-72 rounded-[4px] border border-border bg-white shadow-lg p-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between border-b border-border/70 pb-1.5">
            <span className="text-xs font-black text-foreground">
              {formatReadableFullDate(hoveredDay.key, hi)}
            </span>
            {hoveredDay.entries.length > 0 && (
              <span className="text-[10px] font-mono font-bold text-muted-foreground">
                {hoveredDay.entries.length}
              </span>
            )}
          </div>
          {hoveredDay.entries.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              {canCreate
                ? tr('Regular school day · Click date to add entry', 'सामान्य कार्य दिवस · जोड़ने के लिए क्लिक करें')
                : tr('Regular school day', 'सामान्य कार्य दिवस')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {hoveredDay.entries.slice(0, 4).map((entry) => (
                <div key={entry.id} className="flex items-start gap-2">
                  <span className="shrink-0 mt-0.5">{kindBadge(entry.kind)}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground leading-snug">{entry.title}</p>
                    {entry.detail && (
                      <p className="text-[11px] text-muted-foreground leading-snug truncate">{entry.detail}</p>
                    )}
                  </div>
                </div>
              ))}
              {hoveredDay.entries.length > 4 && (
                <p className="text-[10px] font-semibold text-primary">
                  +{hoveredDay.entries.length - 4} {tr('more items (click date)', 'और प्रविष्टियाँ (क्लिक करें)')}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Selected Day Inspection Drawer */}
      <VFDrawer
        isOpen={Boolean(selectedDay)}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? formatReadableFullDate(selectedDay, hi) : ''}
        description={tr(
          'School holidays, events, and examination schedule on this date',
          'इस तिथि पर विद्यालय अवकाश, कार्यक्रम और परीक्षा विवरण',
        )}
        className="max-w-lg"
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            {canCreate && selectedDay ? (
              <VFButton
                type="button"
                size="sm"
                variant="primary"
                className="h-8 rounded-[4px] font-bold"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  const target = selectedDay;
                  setSelectedDay(null);
                  openCreateDrawer(target);
                }}
              >
                {tr('Add on This Date', 'इस तिथि पर जोड़ें')}
              </VFButton>
            ) : <div />}
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setSelectedDay(null)}>
              {tr('Close', 'बंद करें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-2">
          {selectedDayEntries.length === 0 ? (
            <VFEmptyState
              compact
              icon={<CalendarIcon className="h-5 w-5" />}
              title={tr('No entries on this date', 'इस तिथि पर कोई प्रविष्टि नहीं')}
              description={tr(
                'Regular school day with no recorded holidays, events, or exams.',
                'इस दिन कोई अवकाश, कार्यक्रम या परीक्षा दर्ज नहीं है।',
              )}
              primaryAction={
                canCreate && selectedDay
                  ? {
                      label: tr('Add Holiday / Event', 'अवकाश / कार्यक्रम जोड़ें'),
                      onClick: () => {
                        const target = selectedDay;
                        setSelectedDay(null);
                        openCreateDrawer(target);
                      },
                    }
                  : undefined
              }
            />
          ) : (
            selectedDayEntries.map((entry) => (
              <div
                key={entry.id}
                className="p-3 rounded-[4px] border border-border bg-white space-y-1.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {kindBadge(entry.kind)}
                      <span className="text-xs font-mono text-muted-foreground">
                        {formatDateRange(entry.startDate, entry.endDate, hi)}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-foreground">{entry.title}</p>
                    {entry.detail && <p className="text-xs text-muted-foreground">{entry.detail}</p>}
                  </div>
                  {(canEdit || canDelete) && entry.rawEvent && (
                    <div className="flex items-center gap-1 shrink-0">
                      {canEdit && (
                        <VFButton
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7 rounded-[4px]"
                          aria-label={tr('Edit entry', 'संपादित करें')}
                          onClick={() => {
                            setSelectedDay(null);
                            openEditDrawer(entry.rawEvent!);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </VFButton>
                      )}
                      {canDelete && (
                        <VFButton
                          type="button"
                          variant="danger"
                          size="icon"
                          className="h-7 w-7 rounded-[4px]"
                          aria-label={tr('Delete entry', 'हटाएँ')}
                          onClick={() => setDeleteTarget(entry.rawEvent!)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </VFDrawer>

      {/* Add / Edit Holiday, Event or Exam Drawer */}
      <VFDrawer
        isOpen={drawerOpen && (editingEvent ? canEdit : canCreate)}
        onClose={() => {
          if (!saveEventMutation.isPending) setDrawerOpen(false);
        }}
        title={
          editingEvent
            ? tr('Edit Calendar Entry', 'कैलेंडर प्रविष्टि संपादित करें')
            : tr('Add Holiday, Event or Exam', 'अवकाश, कार्यक्रम या परीक्षा जोड़ें')
        }
        description={tr(
          `Session ${activeSession.code} — visible across all school staff, students, and parents`,
          `सत्र ${activeSession.code} — सभी शिक्षकों, छात्रों और अभिभावकों के लिए दृश्यमान`,
        )}
        className="max-w-lg"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              disabled={saveEventMutation.isPending}
              onClick={() => setDrawerOpen(false)}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="calendar-event-form"
              variant="primary"
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              disabled={editingEvent ? !canEdit : !canCreate}
              isLoading={saveEventMutation.isPending}
            >
              {editingEvent ? tr('Save Changes', 'बदलाव सहेजें') : tr('Save Entry', 'प्रविष्टि सहेजें')}
            </VFButton>
          </div>
        }
      >
        <form
          id="calendar-event-form"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            if (editingEvent ? !canEdit : !canCreate) {
              setFormError(
                editingEvent
                  ? tr('You do not have permission to edit calendar entries.', 'आपको कैलेंडर प्रविष्टि संपादित करने की अनुमति नहीं है।')
                  : tr('You do not have permission to add calendar entries.', 'आपको कैलेंडर प्रविष्टि जोड़ने की अनुमति नहीं है।'),
              );
              return;
            }
            if (!formTitle.trim()) {
              setFormError(tr('Title is required.', 'शीर्षक आवश्यक है।'));
              return;
            }
            if (!formStartDate || !formEndDate) {
              setFormError(tr('Start and end dates are required.', 'प्रारंभ और अंतिम तिथि आवश्यक है।'));
              return;
            }
            if (formEndDate < formStartDate) {
              setFormError(tr('End date cannot precede start date.', 'अंतिम तिथि प्रारंभ तिथि से पहले नहीं हो सकती।'));
              return;
            }
            saveEventMutation.mutate();
          }}
          className="space-y-2"
        >
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-[4px] border border-destructive/30 bg-destructive/10 text-xs text-destructive"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFDatePicker
              required
              label={tr('Start Date', 'प्रारंभ तिथि')}
              value={formStartDate}
              onChange={(e) => {
                const next = e.target.value;
                setFormStartDate(next);
                if (!formEndDate || formEndDate < next) setFormEndDate(next);
              }}
            />
            <VFDatePicker
              required
              label={tr('End Date', 'अंतिम तिथि')}
              value={formEndDate}
              onChange={(e) => setFormEndDate(e.target.value)}
            />
          </div>

          <VFInput
            required
            label={tr('What is on this date? (Title)', 'इस दिन क्या है? (शीर्षक)')}
            placeholder={tr('e.g. Diwali Break / Unit Test / Sports Day', 'जैसे: दिवाली अवकाश / यूनिट टेस्ट / खेल दिवस')}
            maxLength={180}
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFSelect
              label={tr('Category', 'श्रेणी')}
              value={formCategory}
              onChange={(e) => {
                const cat = String(e.target.value);
                setFormCategory(cat);
                if (!editingEvent) {
                  setFormIsHoliday(cat === 'Holiday' || cat === 'Vacation');
                } else if (cat === 'Holiday' || cat === 'Vacation') {
                  setFormIsHoliday(true);
                }
              }}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <VFInput
              label={tr('Venue / Note', 'स्थान')}
              placeholder={tr('e.g. Campus Closed / Main Auditorium', 'जैसे: विद्यालय बंद / मुख्य सभागार')}
              maxLength={120}
              value={formVenue}
              onChange={(e) => setFormVenue(e.target.value)}
            />
          </div>

          <div className="p-3 rounded-[4px] border border-border bg-muted/20">
            <VFCheckbox
              checked={formIsHoliday}
              onChange={(e) => setFormIsHoliday(e.target.checked)}
              label={tr('Official school holiday (non-working day)', 'आधिकारिक विद्यालय अवकाश (गैर-कार्य दिवस)')}
            />
          </div>

          <VFTextarea
            label={tr('Details / Instructions (Optional)', 'विवरण (वैकल्पिक)')}
            rows={3}
            value={formDescription}
            onChange={(e) => setFormDescription(e.target.value)}
            placeholder={tr('Schedule details for teachers, students, and parents...', 'शिक्षकों, छात्रों और अभिभावकों के लिए विवरण...')}
          />
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={canDelete && Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteEventMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (canDelete && deleteTarget) deleteEventMutation.mutate(deleteTarget.id);
        }}
        title={tr('Delete Calendar Entry?', 'कैलेंडर प्रविष्टि हटाएँ?')}
        description={
          deleteTarget
            ? tr(
                `Remove "${deleteTarget.title}" (${formatReadableDate(deleteTarget.start_date, hi)}) from the yearly calendar.`,
                `वार्षिक कैलेंडर से "${deleteTarget.title}" (${formatReadableDate(deleteTarget.start_date, hi)}) हटाएँ।`,
              )
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएँ')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant="danger"
        isLoading={deleteEventMutation.isPending}
      />
    </VFPageContainer>
  );
}
