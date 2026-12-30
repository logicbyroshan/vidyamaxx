import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDatePicker,
  VFEmptyState,
  VFLoadingTable,
  VFPageToolbar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { CalendarOff, Check, Download, UserCheck, UserX } from 'lucide-react';
import { escapeCsvCell } from '@vidyafloww/utils';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';

interface RosterRow {
  id: string;
  admission_number: string;
  roll_number?: string;
  student_name: string;
  class_section_label: string;
  status: string | null;
  remarks?: string;
}

interface RosterResponse {
  results: RosterRow[];
  classes: string[];
  class_section: string | null;
}

function normalizeStatus(raw: string | null | undefined): 'Present' | 'Absent' | 'Late' | 'Half Day' | 'Leave' | 'Unmarked' {
  const s = (raw || '').trim().toUpperCase();
  if (s === 'PRESENT' || s === 'P') return 'Present';
  if (s === 'ABSENT' || s === 'A') return 'Absent';
  if (s === 'LATE' || s === 'L') return 'Late';
  if (s === 'HALF_DAY' || s === 'HD') return 'Half Day';
  if (s === 'LEAVE' || s === 'LV' || s === 'ON_LEAVE') return 'Leave';
  return 'Unmarked';
}

function statusVariant(status: ReturnType<typeof normalizeStatus>): 'success' | 'danger' | 'warning' | 'info' | 'default' {
  if (status === 'Present') return 'success';
  if (status === 'Absent') return 'danger';
  if (status === 'Late' || status === 'Half Day') return 'warning';
  if (status === 'Leave') return 'info';
  return 'default';
}

export function AttendanceReportsPanel() {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const schoolId = activeMembership?.school_id ?? currentUser?.active_school_id;

  const [selectedDate, setSelectedDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [classFilter, setClassFilter] = React.useState('');

  const roster = useQuery({
    queryKey: ['reports-attendance-roster', schoolId, activeBranchId, selectedDate, classFilter],
    enabled: Boolean(schoolId),
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<RosterResponse>('/attendance/roster/', {
          signal,
          params: { date: selectedDate, class_section: classFilter || undefined },
        })
      ).data,
  });

  const rows = roster.data?.results ?? [];
  const classes = roster.data?.classes ?? [];
  const selectedClass = classFilter || roster.data?.class_section || '';

  const counts = React.useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    let marked = 0;
    for (const r of rows) {
      const st = normalizeStatus(r.status);
      if (st === 'Present' || st === 'Late' || st === 'Half Day') {
        present += 1;
        marked += 1;
      } else if (st === 'Absent') {
        absent += 1;
        marked += 1;
      } else if (st === 'Leave') {
        leave += 1;
        marked += 1;
      }
    }
    const rate = marked > 0 ? Math.round((present / marked) * 100) : 0;
    return { present, absent, leave, marked, rate };
  }, [rows]);

  const handleExportCsv = () => {
    const header = ['Admission No', 'Roll No', 'Student', 'Class', 'Status', 'Remarks'];
    const body = rows.map((r) => [
      escapeCsvCell(r.admission_number),
      escapeCsvCell(r.roll_number ?? ''),
      escapeCsvCell(r.student_name),
      escapeCsvCell(r.class_section_label),
      escapeCsvCell(normalizeStatus(r.status)),
      escapeCsvCell(r.remarks ?? ''),
    ]);
    const csv = [header.join(','), ...body.map((b) => b.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-report-${selectedClass || 'all'}-${selectedDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <VFStatCard
          title={isHindi ? 'उपस्थिति दर' : 'Attendance Rate'}
          value={`${counts.rate}%`}
          icon={<UserCheck className="h-[18px] w-[18px]" />}
          accentColor="blue"
          isLoading={roster.isPending}
        />
        <VFStatCard
          title={isHindi ? 'उपस्थित' : 'Present'}
          value={String(counts.present)}
          icon={<Check className="h-[18px] w-[18px]" />}
          accentColor="emerald"
          isLoading={roster.isPending}
        />
        <VFStatCard
          title={isHindi ? 'अनुपस्थित' : 'Absent'}
          value={String(counts.absent)}
          icon={<UserX className="h-[18px] w-[18px]" />}
          accentColor="rose"
          isLoading={roster.isPending}
        />
        <VFStatCard
          title={isHindi ? 'अवकाश पर' : 'On Leave'}
          value={String(counts.leave)}
          icon={<CalendarOff className="h-[18px] w-[18px]" />}
          accentColor="indigo"
          isLoading={roster.isPending}
        />
      </div>

      <VFPageToolbar className="shrink-0">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <div className="w-[152px] shrink-0">
            <VFDatePicker
              size="sm"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            />
          </div>
          <div className="w-48 shrink-0">
            <VFSelect
              size="sm"
              value={selectedClass}
              placeholder={isHindi ? 'कक्षा चुनें' : 'Select class'}
              disabled={classes.length === 0}
              options={classes.map((label) => ({ value: label, label }))}
              onChange={(e) => setClassFilter(String(e.target.value))}
            />
          </div>
          <VFBadge variant="default" className="text-[11px] font-mono">
            {isHindi ? 'केवल पठन रिपोर्ट' : 'Read-only report'}
          </VFBadge>
        </div>
        <VFButton
          type="button"
          size="sm"
          variant="outline"
          className="h-8 rounded-[4px]"
          disabled={rows.length === 0}
          leftIcon={<Download className="h-3.5 w-3.5" />}
          onClick={handleExportCsv}
        >
          {isHindi ? 'CSV डाउनलोड' : 'Export CSV'}
        </VFButton>
      </VFPageToolbar>

      <VFCard
        className="flex-1 min-h-0 flex flex-col rounded-[4px]"
        bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        {roster.isPending ? (
          <VFLoadingTable rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <VFEmptyState
            compact
            title={isHindi ? 'कोई उपस्थिति रिकॉर्ड नहीं' : 'No Attendance Records'}
            description={
              isHindi
                ? 'चुनी गई कक्षा और तिथि के लिए कोई रिकॉर्ड नहीं मिला।'
                : 'No student attendance records found for the selected class and date.'
            }
          />
        ) : (
          <VFTable containerClassName="flex-1 min-h-0 overflow-y-auto">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{isHindi ? 'रोल नं.' : 'Roll No'}</VFTableHeaderCell>
                <VFTableHeaderCell>{isHindi ? 'प्रवेश नं.' : 'Admission No'}</VFTableHeaderCell>
                <VFTableHeaderCell>{isHindi ? 'छात्र नाम' : 'Student'}</VFTableHeaderCell>
                <VFTableHeaderCell>{isHindi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell align="center">{isHindi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                <VFTableHeaderCell>{isHindi ? 'टिप्पणी' : 'Remarks'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {rows.map((row) => {
                const st = normalizeStatus(row.status);
                return (
                  <VFTableRow key={row.id}>
                    <VFTableCell className="font-mono text-xs">{row.roll_number || '—'}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{row.admission_number || '—'}</VFTableCell>
                    <VFTableCell className="font-semibold text-xs">{row.student_name}</VFTableCell>
                    <VFTableCell className="text-xs">{row.class_section_label}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={statusVariant(st)}>{st}</VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">{row.remarks || '—'}</VFTableCell>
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
