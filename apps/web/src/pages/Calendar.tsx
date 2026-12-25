import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTextarea,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  BookOpen,
  Calendar as CalendarIcon,
  CalendarDays,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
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

interface CalendarLeaveItem {
  id: string;
  kind: 'staff_leave' | 'student_leave';
  person_name: string;
  role_label: string;
  leave_type: string;
  status: string;
  start_date: string;
  end_date: string;
}

interface YearlyCalendarResponse {
  year: number;
  can_manage: boolean;
  summary: {
    total_events: number;
    holiday_days: number;
    approved_leaves: number;
    exam_windows: number;
  };
  events: CalendarEventItem[];
  exam_cycles: ExamCycleItem[];
  leaves: CalendarLeaveItem[];
}

interface DayEntry {
  id: string;
  kind: 'holiday' | 'event' | 'leave' | 'exam';
  title: string;
  subtitle: string;
  dateRange: string;
  rawEvent?: CalendarEventItem;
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
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const scope = [activeMembership?.id, activeMembership?.school_id, activeBranchId].join(':');

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<number>(currentYear);
  const [viewMode, setViewMode] = useState<'year' | 'agenda'>('year');
  const [filterKind, setFilterKind] = useState<'all' | 'holiday' | 'event' | 'leave' | 'exam'>('all');
  const [search, setSearch] = useState('');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Add / Edit Event Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEventItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>('Holiday');
  const [formStartDate, setFormStartDate] = useState(`${currentYear}-01-01`);
  const [formEndDate, setFormEndDate] = useState(`${currentYear}-01-01`);
  const [formVenue, setFormVenue] = useState('Campus');
  const [formAudience, setFormAudience] = useState('All Classes');
  const [formIsHoliday, setFormIsHoliday] = useState(true);
  const [formDescription, setFormDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEventItem | null>(null);

  useEffect(() => {
    document.title = tr('Yearly Calendar', 'वार्षिक कैलेंडर') + ' – VidyaFloww';
  }, [hi]);

  const calendarQuery = useQuery({
    queryKey: ['yearly-calendar', scope, year],
    enabled: Boolean(activeMembership?.school_id),
    queryFn: async ({ signal }) =>
      (await apiClient.get<YearlyCalendarResponse>(`${YEAR_URL}?year=${year}`, { signal })).data,
  });

  const payload = calendarQuery.data;
  const canManage = Boolean(payload?.can_manage);

  const saveEventMutation = useMutation({
    mutationFn: async () => {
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
      toast.success(
        editingEvent
          ? tr('Calendar entry updated.', 'कैलेंडर प्रविष्टि अपडेट हुई।')
          : tr('Calendar entry added.', 'कैलेंडर प्रविष्टि जोड़ी गई।'),
      );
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
    mutationFn: async (id: string) => apiClient.delete(`${EVENTS_URL}${id}/`),
    onSuccess: async () => {
      toast.success(tr('Calendar entry removed.', 'कैलेंडर प्रविष्टि हटाई गई।'));
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['yearly-calendar'] });
    },
    onError: (err) => {
      toast.error(formatApiError(err, tr('Could not delete calendar entry.', 'कैलेंडर प्रविष्टि हटाई नहीं जा सकी।')));
      setDeleteTarget(null);
    },
  });

  const openCreateDrawer = (initialDate?: string) => {
    const d = initialDate || `${year}-01-26`;
    setEditingEvent(null);
    setFormTitle('');
    setFormCategory('Holiday');
    setFormStartDate(d);
    setFormEndDate(d);
    setFormVenue('Campus');
    setFormAudience('All Classes');
    setFormIsHoliday(true);
    setFormDescription('');
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (ev: CalendarEventItem) => {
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

  // Unified normalized entries across events, holidays, exam windows, and leaves
  const allEntries = useMemo<DayEntry[]>(() => {
    if (!payload) return [];
    const list: DayEntry[] = [];
    for (const ev of payload.events) {
      const isHol =
        ev.is_holiday || ['holiday', 'vacation', 'break'].includes((ev.category || '').toLowerCase());
      list.push({
        id: `ev-${ev.id}`,
        kind: isHol ? 'holiday' : 'event',
        title: ev.title,
        subtitle: `${ev.category}${ev.venue ? ` · ${ev.venue}` : ''}`,
        dateRange: ev.start_date === ev.end_date ? ev.start_date : `${ev.start_date} → ${ev.end_date}`,
        rawEvent: ev,
      });
    }
    for (const ex of payload.exam_cycles) {
      list.push({
        id: `ex-${ex.id}`,
        kind: 'exam',
        title: `${ex.name} (${ex.code})`,
        subtitle: `${ex.term_label} · ${ex.status}`,
        dateRange: ex.start_date === ex.end_date ? ex.start_date : `${ex.start_date} → ${ex.end_date}`,
      });
    }
    for (const lv of payload.leaves) {
      list.push({
        id: `lv-${lv.id}`,
        kind: 'leave',
        title: `${lv.person_name} — ${lv.leave_type}`,
        subtitle: `${lv.role_label} · ${lv.status}`,
        dateRange: lv.start_date === lv.end_date ? lv.start_date : `${lv.start_date} → ${lv.end_date}`,
      });
    }
    return list;
  }, [payload]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (filterKind !== 'all' && entry.kind !== filterKind) return false;
      if (!q) return true;
      return `${entry.title} ${entry.subtitle} ${entry.dateRange}`.toLowerCase().includes(q);
    });
  }, [allEntries, filterKind, search]);

  // Day -> entry lookup map for the 12-month grid
  const dayLookup = useMemo(() => {
    const map = new Map<string, DayEntry[]>();
    if (!payload) return map;
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;

    const addSpan = (startStr: string, endStr: string, entry: DayEntry) => {
      const start = startStr < yearStart ? yearStart : startStr;
      const end = endStr > yearEnd ? yearEnd : endStr;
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
      const [s, e] = entry.dateRange.includes(' → ')
        ? entry.dateRange.split(' → ')
        : [entry.dateRange, entry.dateRange];
      addSpan(s, e, entry);
    }
    return map;
  }, [filteredEntries, payload, year]);

  const selectedDayEntries = selectedDay ? dayLookup.get(selectedDay) ?? [] : [];

  const kindBadge = (kind: DayEntry['kind']) => {
    if (kind === 'holiday') {
      return <VFBadge variant="danger">{tr('Holiday', 'अवकाश')}</VFBadge>;
    }
    if (kind === 'leave') {
      return <VFBadge variant="warning">{tr('Leave', 'छुट्टी')}</VFBadge>;
    }
    if (kind === 'exam') {
      return <VFBadge variant="info">{tr('Exam', 'परीक्षा')}</VFBadge>;
    }
    return <VFBadge variant="success">{tr('Event', 'कार्यक्रम')}</VFBadge>;
  };

  const monthNames = hi ? MONTHS_HI : MONTHS_EN;
  const weekdayInitials = hi ? WEEKDAY_INITIALS_HI : WEEKDAY_INITIALS_EN;

  const yearOptions = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map((y) => ({
    value: String(y),
    label: String(y),
  }));

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Pinned Toolbar */}
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <div className="inline-flex items-center gap-1">
            <VFButton
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-[4px]"
              aria-label={tr('Previous year', 'पिछला वर्ष')}
              onClick={() => setYear((y) => Math.max(2000, y - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </VFButton>
            <VFSelect
              size="sm"
              wrapperClassName="w-24"
              aria-label={tr('Calendar year', 'कैलेंडर वर्ष')}
              value={String(year)}
              onChange={(e) => {
                setYear(Number(e.target.value));
                setSelectedDay(null);
              }}
              options={yearOptions}
            />
            <VFButton
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-[4px]"
              aria-label={tr('Next year', 'अगला वर्ष')}
              onClick={() => setYear((y) => Math.min(2100, y + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </VFButton>
          </div>

          <VFTabs
            variant="pills"
            activeTabId={viewMode}
            onTabChange={(id) => setViewMode(id as 'year' | 'agenda')}
            items={[
              { id: 'year', label: tr('Year View', 'वार्षिक दृश्य'), icon: <LayoutGrid /> },
              { id: 'agenda', label: tr('List & Leaves', 'सूची व अवकाश'), icon: <List /> },
            ]}
          />

          <VFSelect
            size="sm"
            wrapperClassName="w-36"
            aria-label={tr('Filter by type', 'प्रकार फ़िल्टर')}
            value={filterKind}
            onChange={(e) => setFilterKind(String(e.target.value) as typeof filterKind)}
            options={[
              { value: 'all', label: tr('All Entries', 'सभी प्रविष्टियाँ') },
              { value: 'holiday', label: tr('Holidays', 'सार्वजनिक अवकाश') },
              { value: 'leave', label: tr('Leaves', 'छुट्टियाँ') },
              { value: 'exam', label: tr('Exam Windows', 'परीक्षा तिथियाँ') },
              { value: 'event', label: tr('School Events', 'स्कूल कार्यक्रम') },
            ]}
          />

          <VFSearchBar
            size="sm"
            showShortcut={false}
            className="w-48 sm:w-56"
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={tr('Search holidays, leaves...', 'अवकाश या कार्यक्रम खोजें...')}
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            isLoading={calendarQuery.isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void calendarQuery.refetch()}
          >
            {tr('Refresh', 'रीफ़्रेश')}
          </VFButton>
          {canManage && (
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

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <VFStatCard
            title={tr('Holiday Days', 'अवकाश दिवस')}
            value={payload?.summary.holiday_days ?? 0}
            icon={<Sun />}
            accentColor="rose"
            isLoading={calendarQuery.isLoading}
          />
          <VFStatCard
            title={tr('Leaves Recorded', 'दर्ज अवकाश')}
            value={payload?.summary.approved_leaves ?? 0}
            icon={<CalendarOff />}
            accentColor="amber"
            isLoading={calendarQuery.isLoading}
          />
          <VFStatCard
            title={tr('Exam Windows', 'परीक्षा अवधि')}
            value={payload?.summary.exam_windows ?? 0}
            icon={<BookOpen />}
            accentColor="blue"
            isLoading={calendarQuery.isLoading}
          />
          <VFStatCard
            title={tr('Events & Holidays', 'कुल कार्यक्रम')}
            value={payload?.summary.total_events ?? 0}
            icon={<CalendarDays />}
            accentColor="emerald"
            isLoading={calendarQuery.isLoading}
          />
        </div>

        {/* Color Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[4px] border border-border bg-white text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-rose-500 inline-block" />
              {tr('Holiday / Vacation', 'सार्वजनिक अवकाश')}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-amber-500 inline-block" />
              {tr('Leave (Scoped)', 'छुट्टी (अनुमति अनुसार)')}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-blue-500 inline-block" />
              {tr('Examination Window', 'परीक्षा अवधि')}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500 inline-block" />
              {tr('School Event', 'स्कूल कार्यक्रम')}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            {tr(
              'Click any date to inspect entries or add a holiday.',
              'प्रविष्टियाँ देखने या अवकाश जोड़ने के लिए किसी भी तिथि पर क्लिक करें।',
            )}
          </span>
        </div>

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
        ) : calendarQuery.isLoading ? (
          <VFLoadingTable rows={6} cols={4} />
        ) : viewMode === 'year' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
            {monthNames.map((monthName, monthIdx) => {
              const firstWeekday = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
              const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
              const todayStr = new Date().toISOString().slice(0, 10);

              return (
                <VFCard key={monthName} className="p-3 space-y-2">
                  <div className="flex items-center justify-between border-b border-border/70 pb-1.5">
                    <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
                      {monthName} {year}
                    </h3>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {pad2(monthIdx + 1)}/{year}
                    </span>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center">
                    {weekdayInitials.map((wd, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          'text-[10px] font-bold py-0.5 select-none',
                          idx === 0 ? 'text-rose-600' : 'text-muted-foreground',
                        )}
                      >
                        {wd}
                      </div>
                    ))}

                    {Array.from({ length: firstWeekday }, (_, i) => (
                      <div key={`empty-${i}`} className="h-7" />
                    ))}

                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const day = i + 1;
                      const key = isoDate(year, monthIdx, day);
                      const items = dayLookup.get(key) ?? [];
                      const hasHol = items.some((x) => x.kind === 'holiday');
                      const hasLeave = items.some((x) => x.kind === 'leave');
                      const hasExam = items.some((x) => x.kind === 'exam');
                      const hasEvent = items.some((x) => x.kind === 'event');
                      const isToday = key === todayStr;
                      const isSelected = key === selectedDay;
                      const isSunday = (firstWeekday + i) % 7 === 0;

                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedDay(key)}
                          title={items.map((x) => x.title).join('\n') || key}
                          className={cn(
                            'h-7 rounded-[3px] border text-[11px] font-semibold flex flex-col items-center justify-center relative transition-colors cursor-pointer select-none',
                            isSelected
                              ? 'border-primary bg-orange-50 text-primary font-black'
                              : hasHol
                              ? 'border-rose-200 bg-rose-50 text-rose-700 font-bold'
                              : hasExam
                              ? 'border-blue-200 bg-blue-50 text-blue-700 font-bold'
                              : hasLeave
                              ? 'border-amber-200 bg-amber-50 text-amber-800 font-bold'
                              : hasEvent
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 font-bold'
                              : isToday
                              ? 'border-foreground/50 bg-slate-100 text-foreground font-black'
                              : isSunday
                              ? 'border-transparent text-rose-600/80 hover:bg-slate-100'
                              : 'border-transparent text-foreground hover:bg-slate-100',
                          )}
                        >
                          <span className="leading-none">{day}</span>
                          {items.length > 0 && (
                            <span className="flex items-center gap-0.5 mt-0.5">
                              {hasHol && <span className="h-1 w-1 rounded-[1px] bg-rose-500" />}
                              {hasLeave && <span className="h-1 w-1 rounded-[1px] bg-amber-500" />}
                              {hasExam && <span className="h-1 w-1 rounded-[1px] bg-blue-500" />}
                              {hasEvent && <span className="h-1 w-1 rounded-[1px] bg-emerald-500" />}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </VFCard>
              );
            })}
          </div>
        ) : filteredEntries.length === 0 ? (
          <VFCard>
            <VFEmptyState
              compact
              icon={<CalendarIcon className="h-5 w-5" />}
              title={tr('No calendar entries found', 'कोई कैलेंडर प्रविष्टि नहीं मिली')}
              description={tr(
                `No holidays, leaves, exams, or events match your filters for ${year}.`,
                `${year} के लिए वर्तमान फ़िल्टर से कोई प्रविष्टि मेल नहीं खाती।`,
              )}
              primaryAction={
                canManage
                  ? {
                      label: tr('Add Holiday / Event', 'अवकाश / कार्यक्रम जोड़ें'),
                      onClick: () => openCreateDrawer(),
                    }
                  : undefined
              }
            />
          </VFCard>
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky={false}>{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{tr('Title / Person', 'शीर्षक / नाम')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{tr('Details', 'विवरण')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{tr('Dates', 'तिथियाँ')}</VFTableHeaderCell>
                {canManage && (
                  <VFTableHeaderCell sticky={false} align="right">
                    {tr('Actions', 'कार्य')}
                  </VFTableHeaderCell>
                )}
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filteredEntries.map((entry) => (
                <VFTableRow key={entry.id}>
                  <VFTableCell>{kindBadge(entry.kind)}</VFTableCell>
                  <VFTableCell className="font-semibold text-foreground">{entry.title}</VFTableCell>
                  <VFTableCell className="text-xs text-muted-foreground">{entry.subtitle}</VFTableCell>
                  <VFTableCell className="font-mono text-xs">{entry.dateRange}</VFTableCell>
                  {canManage && (
                    <VFTableCell align="right">
                      {entry.rawEvent ? (
                        <div className="inline-flex items-center gap-1">
                          <VFButton
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label={tr('Edit entry', 'संपादित करें')}
                            onClick={() => openEditDrawer(entry.rawEvent!)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </VFButton>
                          <VFButton
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            aria-label={tr('Delete entry', 'हटाएँ')}
                            onClick={() => setDeleteTarget(entry.rawEvent!)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </VFButton>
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
        )}
      </div>

      {/* Selected Day Inspection Drawer */}
      <VFDrawer
        isOpen={Boolean(selectedDay)}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? `${tr('Schedule for', 'दिनांक')} ${selectedDay}` : ''}
        description={tr(
          'Holidays, approved leaves, exam windows, and events on this date',
          'इस तिथि पर अवकाश, स्वीकृत छुट्टियाँ, परीक्षा अवधि और कार्यक्रम',
        )}
        className="max-w-lg"
        headerActions={
          canManage && selectedDay ? (
            <VFButton
              type="button"
              size="sm"
              variant="primary"
              className="h-7 rounded-[4px] text-xs font-bold"
              leftIcon={<Plus className="h-3 w-3" />}
              onClick={() => {
                const target = selectedDay;
                setSelectedDay(null);
                openCreateDrawer(target);
              }}
            >
              {tr('Add', 'जोड़ें')}
            </VFButton>
          ) : undefined
        }
        footerActions={
          <VFButton variant="outline" size="sm" onClick={() => setSelectedDay(null)}>
            {tr('Close', 'बंद करें')}
          </VFButton>
        }
      >
        <div className="p-4 sm:p-5 space-y-3">
          {selectedDayEntries.length === 0 ? (
            <VFEmptyState
              compact
              icon={<CalendarIcon className="h-5 w-5" />}
              title={tr('No entries on this date', 'इस तिथि पर कोई प्रविष्टि नहीं')}
              description={tr(
                'Regular working day with no recorded holidays, leaves, or events.',
                'इस दिन कोई अवकाश, छुट्टी या कार्यक्रम दर्ज नहीं है।',
              )}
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
                      <span className="text-xs font-mono text-muted-foreground">{entry.dateRange}</span>
                    </div>
                    <p className="text-sm font-bold text-foreground">{entry.title}</p>
                    <p className="text-xs text-muted-foreground">{entry.subtitle}</p>
                    {entry.rawEvent?.description && (
                      <p className="text-xs text-foreground/80 pt-1">{entry.rawEvent.description}</p>
                    )}
                  </div>
                  {canManage && entry.rawEvent && (
                    <div className="flex items-center gap-1 shrink-0">
                      <VFButton
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={tr('Edit entry', 'संपादित करें')}
                        onClick={() => {
                          setSelectedDay(null);
                          openEditDrawer(entry.rawEvent!);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </VFButton>
                      <VFButton
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        aria-label={tr('Delete entry', 'हटाएँ')}
                        onClick={() => setDeleteTarget(entry.rawEvent!)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </VFDrawer>

      {/* Add / Edit Holiday or Event Drawer */}
      <VFDrawer
        isOpen={drawerOpen}
        onClose={() => {
          if (!saveEventMutation.isPending) setDrawerOpen(false);
        }}
        title={
          editingEvent
            ? tr('Edit Calendar Entry', 'कैलेंडर प्रविष्टि संपादित करें')
            : tr('Add Holiday or Event', 'अवकाश या कार्यक्रम जोड़ें')
        }
        description={tr(
          'Publish school-wide holidays, vacations, and academic calendar events',
          'पूरे विद्यालय के लिए अवकाश और शैक्षणिक कार्यक्रम प्रकाशित करें',
        )}
        className="max-w-lg"
        bodyClassName="p-4 sm:p-5 bg-slate-50/40"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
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
            if (!formTitle.trim()) {
              setFormError(tr('Title is required.', 'शीर्षक आवश्यक है।'));
              return;
            }
            if (formEndDate < formStartDate) {
              setFormError(tr('End date cannot precede start date.', 'अंतिम तिथि प्रारंभ तिथि से पहले नहीं हो सकती।'));
              return;
            }
            saveEventMutation.mutate();
          }}
          className="space-y-3"
        >
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-[4px] border border-destructive/30 bg-destructive/10 text-xs text-destructive"
            >
              {formError}
            </div>
          )}

          <VFInput
            required
            label={tr('Title', 'शीर्षक')}
            placeholder={tr('e.g. Diwali Break / Annual Sports Day', 'जैसे: दिवाली अवकाश / वार्षिक खेल दिवस')}
            maxLength={180}
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFSelect
              size="sm"
              label={tr('Category', 'श्रेणी')}
              value={formCategory}
              onChange={(e) => {
                const cat = String(e.target.value);
                setFormCategory(cat);
                if (cat === 'Holiday' || cat === 'Vacation') setFormIsHoliday(true);
              }}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <VFInput
              label={tr('Audience', 'लक्षित वर्ग')}
              placeholder="All Classes"
              maxLength={80}
              value={formAudience}
              onChange={(e) => setFormAudience(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFInput
              type="date"
              required
              label={tr('Start Date', 'प्रारंभ तिथि')}
              value={formStartDate}
              onChange={(e) => {
                setFormStartDate(e.target.value);
                if (formEndDate < e.target.value) setFormEndDate(e.target.value);
              }}
            />
            <VFInput
              type="date"
              required
              label={tr('End Date', 'अंतिम तिथि')}
              value={formEndDate}
              onChange={(e) => setFormEndDate(e.target.value)}
            />
          </div>

          <VFInput
            label={tr('Venue / Note', 'स्थान')}
            placeholder={tr('e.g. Campus Closed / Main Auditorium', 'जैसे: विद्यालय बंद / मुख्य सभागार')}
            maxLength={120}
            value={formVenue}
            onChange={(e) => setFormVenue(e.target.value)}
          />

          <div className="p-3 rounded-[4px] border border-border bg-white">
            <VFCheckbox
              checked={formIsHoliday}
              onChange={(e) => setFormIsHoliday(e.target.checked)}
              label={tr('Mark as official school holiday (non-working day)', 'आधिकारिक विद्यालय अवकाश (गैर-कार्य दिवस) चिह्नित करें')}
            />
          </div>

          <VFTextarea
            label={tr('Description (Optional)', 'विवरण (वैकल्पिक)')}
            rows={3}
            value={formDescription}
            onChange={(e) => setFormDescription(e.target.value)}
            placeholder={tr('Additional details for staff and families...', 'स्टाफ और अभिभावकों के लिए अतिरिक्त जानकारी...')}
          />
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteEventMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) deleteEventMutation.mutate(deleteTarget.id);
        }}
        title={tr('Delete Calendar Entry?', 'कैलेंडर प्रविष्टि हटाएँ?')}
        description={
          deleteTarget
            ? tr(
                `Remove "${deleteTarget.title}" (${deleteTarget.start_date}) from the yearly calendar.`,
                `वार्षिक कैलेंडर से "${deleteTarget.title}" (${deleteTarget.start_date}) हटाएँ।`,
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
