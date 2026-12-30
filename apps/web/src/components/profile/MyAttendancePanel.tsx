import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { CalendarOff, Clock, UserCheck, UserX } from 'lucide-react';

interface MyAttendancePayload {
  staff_linked: boolean;
  summary: {
    total: number;
    present: number;
    late: number;
    half_day: number;
    leave: number;
    absent: number;
  };
  records: Array<{
    id: string;
    attendance_date: string;
    status: string;
    check_in_time: string;
    check_out_time: string;
    remarks: string;
  }>;
}

export function MyAttendancePanel({ lang }: { lang: string }) {
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);

  const query = useQuery({
    queryKey: ['profile-my-staff-attendance'],
    queryFn: async () => {
      const res = await apiClient.get<MyAttendancePayload>('/api/v1/staff/my-attendance/');
      return res.data;
    },
  });

  const s = query.data?.summary;
  const presentTotal = (s?.present ?? 0) + (s?.late ?? 0) + (s?.half_day ?? 0);
  const records = query.data?.records ?? [];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <VFStatCard
          title={tr('Present Days', 'उपस्थित दिन')}
          value={String(presentTotal)}
          icon={<UserCheck className="h-[18px] w-[18px]" />}
          accentColor="emerald"
          isLoading={query.isPending}
        />
        <VFStatCard
          title={tr('Late Arrivals', 'देर से आगमन')}
          value={String(s?.late ?? 0)}
          icon={<Clock className="h-[18px] w-[18px]" />}
          accentColor="amber"
          isLoading={query.isPending}
        />
        <VFStatCard
          title={tr('On Leave', 'अवकाश')}
          value={String(s?.leave ?? 0)}
          icon={<CalendarOff className="h-[18px] w-[18px]" />}
          accentColor="blue"
          isLoading={query.isPending}
        />
        <VFStatCard
          title={tr('Absent Days', 'अनुपस्थित दिन')}
          value={String(s?.absent ?? 0)}
          icon={<UserX className="h-[18px] w-[18px]" />}
          accentColor="rose"
          isLoading={query.isPending}
        />
      </div>

      <VFTable>
        <VFTableHead>
          <VFTableRow>
            <VFTableHeaderCell sticky>{tr('Date', 'तिथि')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{tr('Check In', 'आगमन')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{tr('Check Out', 'प्रस्थान')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{tr('Remarks', 'टिप्पणी')}</VFTableHeaderCell>
          </VFTableRow>
        </VFTableHead>
        <VFTableBody>
          {query.isPending ? (
            <VFTableRow>
              <VFTableCell colSpan={5} className="p-3">
                <div className="h-7 rounded-[4px] bg-slate-100 animate-pulse" />
              </VFTableCell>
            </VFTableRow>
          ) : records.length === 0 ? (
            <VFTableRow>
              <VFTableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                {tr('No personal attendance records logged yet.', 'अभी कोई व्यक्तिगत उपस्थिति दर्ज नहीं है।')}
              </VFTableCell>
            </VFTableRow>
          ) : (
            records.map((rec) => (
              <VFTableRow key={rec.id}>
                <VFTableCell className="font-mono text-xs font-semibold">{rec.attendance_date}</VFTableCell>
                <VFTableCell align="center">
                  <VFBadge
                    variant={
                      rec.status === 'PRESENT'
                        ? 'success'
                        : rec.status === 'LATE' || rec.status === 'HALF_DAY'
                          ? 'warning'
                          : rec.status === 'LEAVE'
                            ? 'info'
                            : 'danger'
                    }
                  >
                    {rec.status}
                  </VFBadge>
                </VFTableCell>
                <VFTableCell align="center" className="font-mono text-xs">{rec.check_in_time || '—'}</VFTableCell>
                <VFTableCell align="center" className="font-mono text-xs">{rec.check_out_time || '—'}</VFTableCell>
                <VFTableCell className="text-xs text-muted-foreground">{rec.remarks || '—'}</VFTableCell>
              </VFTableRow>
            ))
          )}
        </VFTableBody>
      </VFTable>
    </div>
  );
}
