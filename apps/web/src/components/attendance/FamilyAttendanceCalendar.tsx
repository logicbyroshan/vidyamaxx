import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  cn,
} from '@vidyafloww/ui';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Sparkles,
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

function isHolidayEvent(ev: CalendarEventItem): boolean {
  return Boolean(ev.is_holiday) || HOLIDAY_CATEGORIES.has((ev.category || '').trim().toLowerCase());
}

function expandHolidayMap(events: CalendarEventItem[], year: number, monthZero: number): Map<string, CalendarEventItem> {
  const map = new Map<string, CalendarEventItem>();
  const monthStart = toIsoDate(year, monthZero, 1);
  const lastDay = new Date(year, monthZero + 1, 0).getDate();
  const monthEnd = toIsoDate(year, monthZero, lastDay);

  for (const ev of events) {
    if (!isHolidayEvent(ev)) continue;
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

function getMonthHolidayEvents(events: CalendarEventItem[], year: number, monthZero: number): CalendarEventItem[] {
  const monthStart = toIsoDate(year, monthZero, 1);
  const lastDay = new Date(year, monthZero + 1, 0).getDate();
  const monthEnd = toIsoDate(year, monthZero, lastDay);
  return events
    .filter((ev) => isHolidayEvent(ev) && ev.start_date <= monthEnd && ev.end_date >= monthStart)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
}

function dayDiffInclusive(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00`).getTime();
  const e = new Date(`${endIso}T00:00:00`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.round((e - s) / 86400000) + 1;
}

const STATUS_STYLE: Record<
  string,
  { cell: string; labelClass: string; short: string; dayText: string }
> = {
  present: {
    cell: 'bg-emerald-50 border-emerald-300 text-emerald-950 hover:bg-emerald-100/80',
    labelClass: 'bg-emerald-600 text-white',
    short: 'Present',
    dayText: 'text-emerald-900',
  },
  absent: {
    cell: 'bg-red-50 border-red-300 text-red-950 hover:bg-red-100/80',
    labelClass: 'bg-red-600 text-white',
    short: 'Absent',
    dayText: 'text-red-900',
  },
  late: {
    cell: 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100/80',
    labelClass: 'bg-amber-500 text-white',
    short: 'Late',
    dayText: 'text-amber-900',
  },
  half_day: {
    cell: 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100/80',
    labelClass: 'bg-amber-500 text-white',
    short: 'Half Day',
    dayText: 'text-amber-900',
  },
  medical_leave: {
    cell: 'bg-indigo-50 border-indigo-300 text-indigo-950 hover:bg-indigo-100/80',
    labelClass: 'bg-indigo-600 text-white',
    short: 'Leave',
    dayText: 'text-indigo-900',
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
  mode = 'attendance',
}: Props) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const now = new Date();
  const [cursorYear, setCursorYear] = React.useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = React.useState(now.getMonth()); // 0..11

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
  };

  const goToday = () => {
    const t = new Date();
    setCursorYear(t.getFullYear());
    setCursorMonth(t.getMonth());
  };

  const monthLabel = new Date(cursorYear, cursorMonth, 1).toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const monthPrefix = `${cursorYear}-${pad2(cursorMonth + 1)}-`;
  const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
  // Monday-first grid offset (0 = Mon ... 6 = Sun)
  const firstWeekday = (new Date(cursorYear, cursorMonth, 1).getDay() + 6) % 7;
  const totalSlots = firstWeekday + daysInMonth;
  const weekRows = Math.ceil(totalSlots / 7);
  const trailingPads = weekRows * 7 - totalSlots;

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

  const monthHolidayList = React.useMemo(
    () => getMonthHolidayEvents(calendarQuery.data ?? [], cursorYear, cursorMonth),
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

  const weekHeaders = isHindi
    ? ['सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार', 'रविवार']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // ── MONTHLY HOLIDAYS LIST ONLY (No Calendar Box) ──
  if (mode === 'holidays') {
    return (
      <div className="space-y-2">
        <div className="rounded-[4px] border border-border bg-white px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-8 w-8 rounded-[4px] bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-foreground leading-tight">{monthLabel}</h2>
              <p className="text-[11px] text-muted-foreground leading-tight">
                {monthHolidayList.length}{' '}
                {tr(
                  monthHolidayList.length === 1 ? 'school holiday this month' : 'school holidays this month',
                  'अवकाश इस माह',
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 px-2"
              onClick={() => shiftMonth(-1)}
              aria-label={tr('Previous month', 'पिछला माह')}
            >
              <ChevronLeft className="h-4 w-4" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="h-8 px-3 text-xs font-bold" onClick={goToday}>
              {tr('This Month', 'यह माह')}
            </VFButton>
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 px-2"
              onClick={() => shiftMonth(1)}
              aria-label={tr('Next month', 'अगला माह')}
            >
              <ChevronRight className="h-4 w-4" />
            </VFButton>
          </div>
        </div>

        {calendarQuery.isPending ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 rounded-[4px] border border-border bg-white animate-pulse" />
            ))}
          </div>
        ) : calendarQuery.isError ? (
          <VFCard bodyClassName="p-2.5">
            <div role="alert" className="text-xs font-medium text-rose-700">
              {tr('Could not load holidays for this month.', 'इस माह की छुट्टियाँ लोड नहीं हो सकीं।')}
            </div>
          </VFCard>
        ) : monthHolidayList.length === 0 ? (
          <VFCard bodyClassName="p-3">
            <VFEmptyState
              compact
              icon={<Sparkles className="h-5 w-5 text-rose-600" />}
              title={tr('No holidays scheduled this month', 'इस माह कोई अवकाश नहीं है')}
              description={tr(
                'Regular school working days and Sundays apply. Check another month above.',
                'इस माह नियमित कार्य दिवस और रविवार लागू होंगे। ऊपर से अन्य माह देखें।',
              )}
            />
          </VFCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {monthHolidayList.map((ev) => {
              const sDate = new Date(`${ev.start_date}T00:00:00`);
              const eDate = new Date(`${ev.end_date}T00:00:00`);
              const dayCount = dayDiffInclusive(ev.start_date, ev.end_date);
              const dayNum = String(sDate.getDate()).padStart(2, '0');
              const monthShort = sDate.toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', { month: 'short' });
              const weekdayStr = sDate.toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', { weekday: 'long' });
              const rangeStr =
                ev.start_date === ev.end_date
                  ? weekdayStr
                  : `${sDate.toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', { day: '2-digit', month: 'short' })} – ${eDate.toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', { day: '2-digit', month: 'short' })}`;

              return (
                <VFCard key={ev.id} className="overflow-hidden rounded-[4px] border border-border bg-white hover:border-slate-300 transition-colors" bodyClassName="p-2.5 flex flex-col gap-2">
                  <div className="flex items-start gap-3">
                    <div className="h-16 w-16 rounded-[4px] border border-rose-300 bg-rose-50 flex flex-col items-center justify-center shrink-0">
                      <span className="text-xl font-black font-mono leading-none text-rose-800">{dayNum}</span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 mt-1">{monthShort}</span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-black text-foreground leading-snug">{ev.title}</h3>
                        <VFBadge variant="outline" className="shrink-0 rounded-[4px] border-rose-200 bg-rose-50 text-rose-800 text-[10px]">
                          {ev.category || tr('Holiday', 'अवकाश')}
                        </VFBadge>
                      </div>
                      <p className="text-xs font-semibold text-muted-foreground">
                        {rangeStr}
                        {dayCount > 1 && (
                          <span className="ml-1.5 font-mono text-rose-700">
                            ({dayCount} {tr('days', 'दिन')})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  {ev.description && (
                    <p className="text-xs text-slate-700 leading-relaxed border-t border-slate-100 pt-2">
                      {ev.description}
                    </p>
                  )}
                </VFCard>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ── FULL-WIDTH & FULL-HEIGHT ATTENDANCE CALENDAR ONLY ──
  return (
    <VFCard className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-[4px] border border-border" bodyClassName="flex-1 min-h-0 flex flex-col p-0 overflow-hidden">
      {/* Defined Calendar Header */}
      <div className="px-3 py-2 bg-white border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-9 w-9 rounded-[4px] bg-orange-50 border border-orange-200 text-primary flex items-center justify-center shrink-0">
            <CalendarDays className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-black text-foreground leading-tight tracking-tight">{monthLabel}</h2>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground flex-wrap">
              <span className="text-blue-700 font-mono">{overallRate}% {tr('Overall', 'कुल')}</span>
              <span>·</span>
              <span className="text-emerald-700 font-mono">{monthPresent}P</span>
              <span className="text-red-700 font-mono">{monthAbsent}A</span>
              {monthLateOrLeave > 0 && <span className="text-amber-700 font-mono">{monthLateOrLeave}L</span>}
              <span className="text-rose-700 font-mono">{holidaysByDate.size}H</span>
            </div>
          </div>
        </div>

        {/* Inline Legend */}
        <div className="hidden xl:flex items-center gap-3 text-[11px] font-semibold text-slate-700">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-600" />{tr('Present', 'उपस्थित')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-red-600" />{tr('Absent', 'अनुपस्थित')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-amber-500" />{tr('Late / Half', 'विलंब')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-indigo-600" />{tr('Leave', 'अवकाश')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-rose-200 border border-rose-300" />{tr('Holiday / Sun', 'अवकाश / रवि')}</span>
        </div>

        {/* Navigation Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 px-2"
            onClick={() => shiftMonth(-1)}
            aria-label={tr('Previous month', 'पिछला माह')}
          >
            <ChevronLeft className="h-4 w-4" />
          </VFButton>
          <VFButton size="sm" variant="outline" className="h-8 px-3 text-xs font-bold" onClick={goToday}>
            {tr('Today', 'आज')}
          </VFButton>
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 px-2"
            onClick={() => shiftMonth(1)}
            aria-label={tr('Next month', 'अगला माह')}
          >
            <ChevronRight className="h-4 w-4" />
          </VFButton>
        </div>
      </div>

      {isError && (
        <div role="alert" className="mx-3 mt-2 px-3 py-2 rounded-[4px] border border-destructive/30 bg-rose-50 text-xs text-rose-800 shrink-0">
          {tr('Could not load attendance records.', 'उपस्थिति लॉग लोड नहीं हो सका।')}
        </div>
      )}

      {/* Weekday Header Row */}
      <div className="grid grid-cols-7 border-b border-border bg-slate-50 shrink-0">
        {weekHeaders.map((w, idx) => (
          <div
            key={w}
            className={cn(
              'py-2 px-2 text-center text-xs font-black uppercase tracking-wider border-r last:border-r-0 border-slate-200',
              idx === 6 ? 'text-rose-700 bg-rose-50/70' : 'text-slate-700',
            )}
          >
            {w}
          </div>
        ))}
      </div>

      {/* Full-Height Calendar Grid */}
      <div
        className={cn(
          'flex-1 min-h-[420px] grid grid-cols-7 gap-1.5 p-2 bg-slate-100/60',
          isLoading && 'opacity-70',
        )}
        style={{ gridTemplateRows: `repeat(${weekRows}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: firstWeekday }).map((_, i) => (
          <div key={`pad-s-${i}`} className="rounded-[4px] bg-slate-200/35 border border-transparent" />
        ))}

        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const iso = toIsoDate(cursorYear, cursorMonth, day);
          const weekday = (firstWeekday + i) % 7;
          const isSunday = weekday === 6;
          const isToday = iso === todayIso;
          const log = logsByDate.get(iso);
          const holiday = holidaysByDate.get(iso);
          const st = log?.status ? STATUS_STYLE[log.status] : null;

          // Similar soft rose color family for Sunday & Holiday
          const cellClass = st
            ? st.cell
            : holiday
              ? 'bg-rose-100 border-rose-300 text-rose-950'
              : isSunday
                ? 'bg-rose-50/90 border-rose-200 text-rose-800'
                : 'bg-white border-slate-200/90 text-slate-900 hover:border-slate-300';

          const titleParts = [
            iso,
            log ? `${statusLabel(log.status)}${log.check_in_time ? ` · ${log.check_in_time}` : ''}` : '',
            holiday ? `${tr('Holiday', 'अवकाश')}: ${holiday.title}` : '',
            isSunday && !holiday ? tr('Sunday', 'रविवार') : '',
          ].filter(Boolean);

          return (
            <div
              key={iso}
              title={titleParts.join(' — ')}
              className={cn(
                'rounded-[4px] border p-2 flex flex-col justify-between min-h-0 overflow-hidden transition-colors',
                cellClass,
                isToday && 'bg-orange-50/50 border-orange-300',
              )}
            >
              <div className="flex items-start justify-between gap-1">
                <span
                  className={cn(
                    'font-mono font-black leading-none',
                    isToday
                      ? 'px-2 py-1 rounded-[4px] bg-primary text-white text-sm'
                      : st
                        ? cn('text-base', st.dayText)
                        : holiday || isSunday
                          ? 'text-base text-rose-800'
                          : 'text-base text-slate-900',
                  )}
                >
                  {day}
                </span>
                {isToday && (
                  <span className="text-[11px] font-extrabold uppercase tracking-wide text-primary hidden sm:inline">
                    {tr('Today', 'आज')}
                  </span>
                )}
              </div>

              <div className="space-y-1 min-w-0">
                {log && st && (
                  <span className={cn('inline-block px-2 py-1 rounded-[4px] text-xs font-bold leading-none', st.labelClass)}>
                    {statusLabel(log.status)}
                  </span>
                )}
                {holiday && (
                  <div className="text-xs font-bold leading-snug text-rose-900 line-clamp-2">
                    {holiday.title}
                  </div>
                )}
                {!log && !holiday && isSunday && (
                  <span className="text-xs font-bold text-rose-700">
                    {tr('Sunday', 'रविवार')}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {Array.from({ length: trailingPads }).map((_, i) => (
          <div key={`pad-e-${i}`} className="rounded-[4px] bg-slate-200/35 border border-transparent" />
        ))}
      </div>

      {/* Compact Mobile Legend */}
      <div className="xl:hidden px-3 py-2 border-t border-border bg-white flex items-center gap-3 flex-wrap text-[10.5px] font-semibold text-slate-700 shrink-0">
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-600" />{tr('Present', 'उपस्थित')}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-red-600" />{tr('Absent', 'अनुपस्थित')}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-amber-500" />{tr('Late / Half', 'विलंब')}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-indigo-600" />{tr('Leave', 'अवकाश')}</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-rose-200 border border-rose-300" />{tr('Holiday / Sun', 'अवकाश / रवि')}</span>
      </div>
    </VFCard>
  );
}
