import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFLoadingTable,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  UserCheck,
  UserX,
} from 'lucide-react';

export interface FamilyAttendanceLogRow {
  id?: string;
  attendance_date: string;
  status: string;
  check_in_time?: string;
  remarks?: string;
  class_section_label?: string;
}

interface CalendarEventItem {
  id: string;
  title: string;
  category: string;
  start_date: string;
  end_date: string;
  is_holiday?: boolean;
  description?: string;
}

interface Props {
  queryScope: string;
  logs: FamilyAttendanceLogRow[];
  isLoading: boolean;
  isError: boolean;
  isHindi: boolean;
  statusLabel: (status: string) => string;
  overallRate: number;
  mode?: 'all' | 'attendance' | 'holidays';
}

const HOLIDAY_CATEGORIES = new Set(['holiday', 'vacation', 'break']);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(y: number, mZero: number, d: number): string {
  return `${y}-${pad2(mZero + 1)}-${pad2(d)}`;
}

function expandHolidayMap(events: CalendarEventItem[], year: number, monthZero: number): Map<string, CalendarEventItem> {
  const map = new Map<string, CalendarEventItem>();
  const monthStart = toIsoDate(year, monthZero, 1);
  const lastDay = new Date(year, monthZero + 1, 0).getDate();
  const monthEnd = toIsoDate(year, monthZero, lastDay);

  for (const ev of events) {
    const isHol = Boolean(ev.is_holiday) || HOLIDAY_CATEGORIES.has((ev.category || '').trim().toLowerCase());
    if (!isHol) continue;
    const start = ev.start_date > monthStart ? ev.start_date : monthStart;
    const end = ev.end_date < monthEnd ? ev.end_date : monthEnd;
    if (start > end) continue;
    const cursor = new Date(`${start}T00:00:00`);
    const stop = new Date(`${end}T00:00:00`);
    while (cursor <= stop) {
      const iso = toIsoDate(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      if (!map.has(iso)) map.set(iso, ev);
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return map;
}

const STATUS_STYLE: Record<
  string,
  { cell: string; badge: 'success' | 'danger' | 'warning' | 'outline'; badgeClass?: string; short: string; dayText?: string }
> = {
  present: {
    cell: 'bg-emerald-600 border-emerald-700 text-white shadow-2xs',
    badge: 'success',
    badgeClass: 'bg-emerald-600 border-emerald-700 text-white font-bold',
    short: 'P',
    dayText: 'text-emerald-50',
  },
  absent: {
    cell: 'bg-rose-600 border-rose-700 text-white shadow-2xs',
    badge: 'danger',
    badgeClass: 'bg-rose-600 border-rose-700 text-white font-bold',
    short: 'A',
    dayText: 'text-rose-50',
  },
  late: {
    cell: 'bg-amber-400 border-amber-600 text-amber-950 shadow-2xs',
    badge: 'warning',
    badgeClass: 'bg-amber-400 border-amber-600 text-amber-950 font-bold',
    short: 'L',
    dayText: 'text-amber-950',
  },
  half_day: {
    cell: 'bg-amber-400 border-amber-600 text-amber-950 shadow-2xs',
    badge: 'warning',
    badgeClass: 'bg-amber-400 border-amber-600 text-amber-950 font-bold',
    short: 'HD',
    dayText: 'text-amber-950',
  },
  medical_leave: {
    cell: 'bg-indigo-600 border-indigo-700 text-white shadow-2xs',
    badge: 'outline',
    badgeClass: 'border-indigo-700 bg-indigo-600 text-white font-bold',
    short: 'ML',
    dayText: 'text-indigo-50',
  },
  holiday: {
    cell: 'bg-violet-50 border-violet-200 text-violet-800',
    badge: 'outline',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-700 text-[10px]',
    short: 'HOL',
    dayText: 'text-violet-700',
  },
};

export function FamilyAttendanceCalendar({
  queryScope,
  logs,
  isLoading,
  isError,
  isHindi,
  statusLabel,
  overallRate,
  mode = 'all',
}: Props) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const now = new Date();
  const [cursorYear, setCursorYear] = React.useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = React.useState(now.getMonth()); // 0..11
  const [selectedIso, setSelectedIso] = React.useState<string | null>(null);
  const [listFilter, setListFilter] = React.useState<'all' | 'attendance' | 'holidays'>(
    mode === 'holidays' ? 'holidays' : mode === 'attendance' ? 'attendance' : 'all',
  );
  React.useEffect(() => {
    setListFilter(mode === 'holidays' ? 'holidays' : mode === 'attendance' ? 'attendance' : 'all');
  }, [mode]);

  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  const calendarQuery = useQuery({
    queryKey: ['family-calendar-holidays', queryScope, cursorYear],
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ events?: CalendarEventItem[] }>('/operations/calendar/year/', {
        signal,
        params: { year: cursorYear },
      });
      return res.data.events ?? [];
    },
  });

  const shiftMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
    setSelectedIso(null);
  };

  const goToday = () => {
    const t = new Date();
    setCursorYear(t.getFullYear());
    setCursorMonth(t.getMonth());
    setSelectedIso(toIsoDate(t.getFullYear(), t.getMonth(), t.getDate()));
  };

  const monthLabel = new Date(cursorYear, cursorMonth, 1).toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const monthPrefix = `${cursorYear}-${pad2(cursorMonth + 1)}-`;
  const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
  // Monday-first grid offset (0 = Mon ... 6 = Sun)
  const firstWeekday = (new Date(cursorYear, cursorMonth, 1).getDay() + 6) % 7;

  const logsByDate = React.useMemo(() => {
    const map = new Map<string, FamilyAttendanceLogRow>();
    for (const row of logs) {
      if (row.attendance_date.startsWith(monthPrefix)) {
        map.set(row.attendance_date, row);
      }
    }
    return map;
  }, [logs, monthPrefix]);

  const holidaysByDate = React.useMemo(
    () => expandHolidayMap(calendarQuery.data ?? [], cursorYear, cursorMonth),
    [calendarQuery.data, cursorYear, cursorMonth],
  );

  const monthLogs = React.useMemo(
    () => logs.filter((r) => r.attendance_date.startsWith(monthPrefix)),
    [logs, monthPrefix],
  );
  const monthPresent = monthLogs.filter((r) => r.status === 'present').length;
  const monthLateOrLeave = monthLogs.filter((r) =>
    ['late', 'half_day', 'medical_leave'].includes(r.status),
  ).length;
  const monthAbsent = monthLogs.filter((r) => r.status === 'absent').length;
  const monthHolidayCount = holidaysByDate.size;

  const combinedRows = React.useMemo(() => {
    type Entry =
      | { kind: 'attendance'; date: string; row: FamilyAttendanceLogRow }
      | { kind: 'holiday'; date: string; event: CalendarEventItem };

    const entries: Entry[] = [];
    if (listFilter !== 'holidays') {
      for (const row of monthLogs) {
        entries.push({ kind: 'attendance', date: row.attendance_date, row });
      }
    }
    if (listFilter !== 'attendance') {
      for (const [date, event] of holidaysByDate.entries()) {
        entries.push({ kind: 'holiday', date, event });
      }
    }
    entries.sort((a, b) => b.date.localeCompare(a.date));
    return entries;
  }, [monthLogs, holidaysByDate, listFilter]);

  const weekHeaders = isHindi
    ? ['सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि', 'रवि']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const formatDayShort = (iso: string) => {
    const d = new Date(`${iso}T00:00:00`);
    return d.toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      weekday: 'short',
    });
  };

  return (
    <div className="space-y-2">
      {/* Monthly KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <VFStatCard
          title={tr('Attendance Rate', 'उपस्थिति दर')}
          value={`${overallRate}%`}
          description={monthLabel}
          icon={<UserCheck className="h-[18px] w-[18px]" />}
          accentColor="blue"
        />
        <VFStatCard
          title={tr('Present (Month)', 'उपस्थित (माह)')}
          value={String(monthPresent)}
          description={monthLateOrLeave > 0 ? `+${monthLateOrLeave} ${tr('late / leave', 'विलंब / अवकाश')}` : undefined}
          icon={<Check className="h-[18px] w-[18px]" />}
          accentColor="emerald"
        />
        <VFStatCard
          title={tr('Absent (Month)', 'अनुपस्थित (माह)')}
          value={String(monthAbsent)}
          icon={<UserX className="h-[18px] w-[18px]" />}
          accentColor="rose"
        />
        <VFStatCard
          title={tr('Holidays (Month)', 'छुट्टियाँ (माह)')}
          value={String(monthHolidayCount)}
          icon={<Sparkles className="h-[18px] w-[18px]" />}
          accentColor="indigo"
        />
      </div>

      {/* Calendar Box + Attendance & Holidays List Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
        {/* Left: One-Month Calendar Box (bigger cells for bold attendance marks) */}
        <VFCard className="lg:col-span-7 rounded-[4px]" bodyClassName="p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-black text-foreground">{monthLabel}</h2>
            </div>
            <div className="flex items-center gap-1">
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 px-2"
                onClick={() => shiftMonth(-1)}
                aria-label={tr('Previous month', 'पिछला माह')}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </VFButton>
              <VFButton size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={goToday}>
                {tr('Today', 'आज')}
              </VFButton>
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 px-2"
                onClick={() => shiftMonth(1)}
                aria-label={tr('Next month', 'अगला माह')}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </VFButton>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {weekHeaders.map((w, idx) => (
              <div
                key={w}
                className={cn(
                  'text-[10.5px] font-bold uppercase tracking-wider py-1 rounded-[3px]',
                  idx === 6 ? 'text-slate-500 bg-slate-100' : 'text-slate-600',
                )}
              >
                {w}
              </div>
            ))}
          </div>

          {/* Day Boxes */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`pad-${i}`} className="h-[74px] rounded-[4px] bg-muted/20 border border-transparent" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const iso = toIsoDate(cursorYear, cursorMonth, day);
              const weekday = (firstWeekday + i) % 7;
              const isSunday = weekday === 6;
              const isToday = iso === todayIso;
              const isSelected = iso === selectedIso;
              const log = logsByDate.get(iso);
              const holiday = holidaysByDate.get(iso);

              const styleKey = log?.status ? log.status : holiday ? 'holiday' : null;
              const style = styleKey ? STATUS_STYLE[styleKey] : null;
              const isHolidayOnly = !log && Boolean(holiday);
              const titleText = [
                iso,
                log ? `${statusLabel(log.status)}${log.check_in_time ? ` · ${log.check_in_time}` : ''}` : '',
                holiday ? `${tr('Holiday', 'अवकाश')}: ${holiday.title}` : '',
                isSunday && !holiday && !log ? tr('Sunday', 'रविवार') : '',
              ]
                .filter(Boolean)
                .join(' — ');

              return (
                <button
                  key={iso}
                  type="button"
                  title={titleText}
                  onClick={() => setSelectedIso((prev) => (prev === iso ? null : iso))}
                  className={cn(
                    'h-[74px] rounded-[4px] border p-2 flex flex-col justify-between text-left transition-colors cursor-pointer',
                    style
                      ? style.cell
                      : isSunday
                        ? 'bg-slate-100/80 border-slate-200 text-slate-500'
                        : 'bg-card border-border text-foreground hover:border-primary/40',
                    isToday && !log && 'ring-1 ring-primary ring-offset-0',
                    isToday && log && 'ring-2 ring-slate-900 ring-offset-1',
                    isSelected && 'ring-2 ring-slate-900',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'text-xs font-mono font-bold',
                        style?.dayText ? style.dayText : isToday ? 'text-primary' : '',
                      )}
                    >
                      {day}
                    </span>
                    {isToday && (
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-[1px]',
                          log ? 'bg-white' : 'bg-primary',
                        )}
                      />
                    )}
                  </div>
                  <div className="truncate">
                    {log && style ? (
                      <span className="block text-lg font-black tracking-tight leading-none uppercase">
                        {style.short}
                      </span>
                    ) : isHolidayOnly ? (
                      <span className="text-[9px] font-semibold tracking-wide uppercase text-violet-700/90">
                        {tr('Hol', 'अव.')}
                      </span>
                    ) : isSunday ? (
                      <span className="text-[9.5px] font-semibold uppercase text-slate-400">
                        {tr('Sun', 'रवि')}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Color Legend */}
          <div className="pt-2 border-t border-border flex items-center gap-x-3 gap-y-1.5 flex-wrap text-[10.5px] font-semibold text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[2px] bg-emerald-600 border border-emerald-700" />{tr('Present (P)', 'उपस्थित')}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[2px] bg-rose-600 border border-rose-700" />{tr('Absent (A)', 'अनुपस्थित')}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[2px] bg-amber-400 border border-amber-600" />{tr('Late / Half Day', 'विलंब / अर्ध')}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[2px] bg-indigo-600 border border-indigo-700" />{tr('Leave (ML)', 'अवकाश')}</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-violet-100 border border-violet-300" />{tr('Holiday', 'छुट्टी')}</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-slate-200 border border-slate-300" />{tr('Sunday', 'रविवार')}</span>
          </div>
        </VFCard>

        {/* Right: Attendance Log or Monthly Holidays */}
        <VFCard className="lg:col-span-5 rounded-[4px]" bodyClassName="p-0 flex flex-col">
          <div className="px-3 py-2 border-b border-border bg-white flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              {mode === 'holidays' ? (
                <Sparkles className="h-4 w-4 text-violet-700" />
              ) : (
                <Clock className="h-4 w-4 text-primary" />
              )}
              <h2 className="text-sm font-black text-foreground">
                {mode === 'holidays'
                  ? tr('Monthly Holidays', 'मासिक छुट्टियाँ')
                  : mode === 'attendance'
                    ? tr('Attendance Log', 'उपस्थिति लॉग')
                    : tr('Monthly Log & Holidays', 'मासिक लॉग व छुट्टियाँ')}
              </h2>
              <VFBadge variant="outline" className="font-mono text-[10.5px]">
                {combinedRows.length}
              </VFBadge>
            </div>
            {mode === 'all' && (
              <div className="flex items-center gap-1">
                {(['all', 'attendance', 'holidays'] as const).map((f) => (
                  <VFButton
                    key={f}
                    size="sm"
                    className="h-7 px-2 text-xs"
                    variant={listFilter === f ? 'primary' : 'outline'}
                    onClick={() => setListFilter(f)}
                  >
                    {f === 'all'
                      ? tr('All', 'सभी')
                      : f === 'attendance'
                        ? tr('Log', 'उपस्थिति')
                        : tr('Holidays', 'छुट्टियाँ')}
                  </VFButton>
                ))}
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="p-3">
              <VFLoadingTable rows={6} cols={4} />
            </div>
          ) : isError ? (
            <div role="alert" className="m-3 p-3 rounded-[4px] border border-destructive/30 bg-rose-50 text-xs text-rose-800">
              {tr('Could not load attendance records.', 'उपस्थिति लॉग लोड नहीं हो सका।')}
            </div>
          ) : combinedRows.length === 0 ? (
            <div className="p-8">
              <VFEmptyState
                compact
                title={tr('No entries for this month', 'इस माह कोई प्रविष्टि नहीं है')}
                description={tr(
                  'Attendance marks and school holidays for the selected month will appear here.',
                  'चयनित माह की उपस्थिति और छुट्टियाँ यहाँ दिखाई देंगी।',
                )}
              />
            </div>
          ) : (
            <div className="max-h-[430px] overflow-y-auto no-scrollbar">
              <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky>{tr('Date', 'तारीख')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky>{tr('Details', 'विवरण')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {combinedRows.map((entry, idx) => {
                    const isSelected = selectedIso === entry.date;
                    if (entry.kind === 'holiday') {
                      return (
                        <VFTableRow
                          key={`hol-${entry.date}-${idx}`}
                          onClick={() => setSelectedIso(entry.date)}
                          className={cn(
                            'cursor-pointer bg-violet-50/40 hover:bg-violet-50',
                            isSelected && 'ring-1 ring-inset ring-slate-900',
                          )}
                        >
                          <VFTableCell className="py-1.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            {formatDayShort(entry.date)}
                          </VFTableCell>
                          <VFTableCell className="py-1.5">
                            <VFBadge variant="outline" className="rounded-[3px] text-[9.5px] px-1.5 py-0 border-violet-200 bg-violet-50 text-violet-700">
                              {tr('Hol', 'छुट्टी')}
                            </VFBadge>
                          </VFTableCell>
                          <VFTableCell className="py-1.5 text-[11px]">
                            <span className="font-medium text-violet-900">{entry.event.title}</span>
                            {entry.event.category && (
                              <span className="ml-1.5 text-[10.5px] text-violet-700">({entry.event.category})</span>
                            )}
                          </VFTableCell>
                        </VFTableRow>
                      );
                    }
                    const rec = entry.row;
                    const st = STATUS_STYLE[rec.status];
                    return (
                      <VFTableRow
                        key={rec.id ?? `att-${entry.date}-${idx}`}
                        onClick={() => setSelectedIso(entry.date)}
                        className={cn(
                          'cursor-pointer',
                          isSelected && 'bg-muted/50 ring-1 ring-inset ring-slate-900',
                        )}
                      >
                        <VFTableCell className="font-mono text-xs whitespace-nowrap">
                          {formatDayShort(entry.date)}
                        </VFTableCell>
                        <VFTableCell>
                          <VFBadge
                            variant={st?.badge ?? 'outline'}
                            className={cn('rounded-[4px] text-[11px]', st?.badgeClass)}
                          >
                            {statusLabel(rec.status)}
                          </VFBadge>
                        </VFTableCell>
                        <VFTableCell className="text-xs text-muted-foreground">
                          <span className="font-mono text-foreground">{rec.check_in_time || '—'}</span>
                          {rec.remarks ? ` · ${rec.remarks}` : ''}
                        </VFTableCell>
                      </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            </div>
          )}
        </VFCard>
      </div>
    </div>
  );
}
