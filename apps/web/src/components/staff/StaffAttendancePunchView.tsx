import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import {
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { showToast } from '../../layouts/ToastContainer';
import { useTranslation } from '../../hooks/useTranslation';
import type { StaffRecord } from '../../lib/personProfiles';

const BASE = '/api/v1/staff';

interface ShiftMasterOption {
  id: string;
  code: string;
  name: string;
  start_time: string;
  end_time: string;
}

interface ShiftAllotmentRow {
  id: string;
  staff_id: string;
  employee_code: string;
  staff_name: string;
  shift_id: string;
  shift_code: string;
  shift_name: string;
  shift_start: string;
  shift_end: string;
  effective_from: string;
  effective_to: string | null;
  active: boolean;
}

interface PunchLogRow {
  id: string;
  staff_id: string;
  employee_code: string;
  staff_name: string;
  department_name: string;
  attendance_date: string;
  punch_type: 'IN' | 'OUT';
  punched_at: string;
  source: string;
  latitude: string | null;
  longitude: string | null;
  distance_meters: string | null;
  geofence_status: string;
  field_visit_notes: string;
  is_verified: boolean;
  verified_by_name: string;
}

interface RegisterRow {
  id: string;
  staff_id: string;
  employee_code: string;
  staff_name: string;
  department_name: string;
  attendance_date: string;
  status: string;
  shift_id: string | null;
  shift_name: string;
  check_in_time: string | null;
  check_out_time: string | null;
  source: string;
  is_verified: boolean;
  verified_by_name: string;
  remarks: string;
}

interface AttendanceReportRow {
  staff_id: string;
  employee_code: string;
  staff_name: string;
  department_name: string;
  designation_title: string;
  marked_days: number;
  present_days: number;
  absent_days: number;
  late_days: number;
  half_days: number;
  leave_days: number;
  weekly_off_days: number;
  verified_days: number;
  attendance_pct: string;
}

interface AttendanceReportResponse {
  period_year: number;
  period_month: number;
  summary: {
    staff_count: number;
    total_present_days: number;
    total_absent_days: number;
    total_verified_days: number;
  };
  rows: AttendanceReportRow[];
}

export function StaffAttendancePunchView({
  staff = [],
  initialTab = 'register',
}: {
  staff?: StaffRecord[];
  initialTab?: 'register' | 'punch-logs' | 'shift-allotments' | 'report';
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();

  const today = React.useMemo(() => new Date().toISOString().slice(0, 10), []);
  const nowDate = React.useMemo(() => new Date(), []);
  const [tab, setTab] = React.useState(initialTab);
  const [filterDate, setFilterDate] = React.useState(today);
  const [reportYear, setReportYear] = React.useState(String(nowDate.getFullYear()));
  const [reportMonth, setReportMonth] = React.useState(String(nowDate.getMonth() + 1));

  const staffListQuery = useQuery({
    queryKey: ['hr-staff-options'],
    enabled: staff.length === 0,
    queryFn: async () => {
      const res = await apiClient.get<{ data?: Array<{ id: string; employee_code: string; full_name: string }> }>(
        `${BASE}/`,
        { params: { page: 1, page_size: 100 } },
      );
      return extractApiList<{ id: string; employee_code: string; full_name: string }>(res);
    },
  });

  const staffOptions = React.useMemo(() => {
    if (staff.length > 0) {
      return staff.map((s) => ({ id: String(s.id), label: `${s.name} (${s.code})` }));
    }
    return (staffListQuery.data ?? []).map((s) => ({ id: s.id, label: `${s.full_name} (${s.employee_code})` }));
  }, [staff, staffListQuery.data]);

  const shiftsQuery = useQuery({
    queryKey: ['hr-shifts'],
    queryFn: async () => extractApiList<ShiftMasterOption>(await apiClient.get(`${BASE}/masters/shifts/`)),
  });

  const shiftAllotmentsQuery = useQuery({
    queryKey: ['hr-shift-allotments'],
    queryFn: async () => extractApiList<ShiftAllotmentRow>(await apiClient.get(`${BASE}/shift-allotments/`)),
  });

  const punchLogsQuery = useQuery({
    queryKey: ['hr-punch-logs', filterDate],
    queryFn: async () =>
      extractApiList<PunchLogRow>(await apiClient.get(`${BASE}/punch-logs/`, { params: { date: filterDate } })),
  });

  const registerQuery = useQuery({
    queryKey: ['hr-attendance-register', filterDate],
    queryFn: async () =>
      extractApiList<RegisterRow>(await apiClient.get(`${BASE}/attendance-register/`, { params: { date: filterDate } })),
  });

  const reportQuery = useQuery({
    queryKey: ['hr-attendance-report', reportYear, reportMonth],
    queryFn: async () => {
      const res = await apiClient.get<{ data: AttendanceReportResponse }>(`${BASE}/reports/attendance/`, {
        params: { year: reportYear, month: reportMonth },
      });
      return res.data.data;
    },
  });

  // ─── Register Form ───────────────────────────────────────────────────────
  const [regStaffId, setRegStaffId] = React.useState('');
  const [regStatus, setRegStatus] = React.useState('PRESENT');
  const [regInTime, setRegInTime] = React.useState('09:00');
  const [regOutTime, setRegOutTime] = React.useState('');
  const [regRemarks, setRegRemarks] = React.useState('');

  const saveRegister = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/attendance-register/`, {
        staff_id: regStaffId,
        attendance_date: filterDate,
        status: regStatus,
        check_in_time: regInTime ? `${regInTime}:00` : null,
        check_out_time: regOutTime ? `${regOutTime}:00` : null,
        source: 'MANUAL',
        remarks: regRemarks,
      }),
    onSuccess: () => {
      setRegRemarks('');
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-register'] });
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-report'] });
      showToast({ type: 'success', title: tr('Attendance register updated.', 'उपस्थिति रजिस्टर अपडेट हुआ।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to update register.', 'रजिस्टर अपडेट विफल रहा।') }),
  });

  const verifyRegister = useMutation({
    mutationFn: async (id: string) => apiClient.post(`${BASE}/attendance-register/${id}/verify/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-register'] });
      queryClient.invalidateQueries({ queryKey: ['hr-attendance-report'] });
      showToast({ type: 'success', title: tr('Register entry verified.', 'रजिस्टर प्रविष्टि सत्यापित हुई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Verification failed.', 'सत्यापन विफल रहा।') }),
  });

  // ─── Punch Log Form ──────────────────────────────────────────────────────
  const [punchStaffId, setPunchStaffId] = React.useState('');
  const [punchType, setPunchType] = React.useState<'IN' | 'OUT'>('IN');
  const [punchSource, setPunchSource] = React.useState('MOBILE');
  const [punchLat, setPunchLat] = React.useState('28.613900');
  const [punchLng, setPunchLng] = React.useState('77.209000');
  const [punchNotes, setPunchNotes] = React.useState('');

  const createPunch = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/punch-logs/`, {
        ...(punchStaffId ? { staff_id: punchStaffId } : {}),
        attendance_date: filterDate,
        punch_type: punchType,
        source: punchSource,
        latitude: punchLat || null,
        longitude: punchLng || null,
        field_visit_notes: punchNotes,
      }),
    onSuccess: () => {
      setPunchNotes('');
      queryClient.invalidateQueries({ queryKey: ['hr-punch-logs'] });
      showToast({ type: 'success', title: tr('Punch log recorded.', 'पंच लॉग दर्ज हुआ।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to record punch.', 'पंच दर्ज विफल रहा।') }),
  });

  const verifyPunch = useMutation({
    mutationFn: async (id: string) => apiClient.post(`${BASE}/punch-logs/${id}/verify/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-punch-logs'] });
      showToast({ type: 'success', title: tr('Punch log verified.', 'पंच लॉग सत्यापित हुआ।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Verification failed.', 'सत्यापन विफल रहा।') }),
  });

  // ─── Shift Allotment Form ────────────────────────────────────────────────
  const [saStaffId, setSaStaffId] = React.useState('');
  const [saShiftId, setSaShiftId] = React.useState('');
  const [saFrom, setSaFrom] = React.useState(today);
  const [saNotes, setSaNotes] = React.useState('');

  const createShiftAllotment = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/shift-allotments/`, {
        staff_id: saStaffId,
        shift_id: saShiftId,
        effective_from: saFrom,
        active: true,
        notes: saNotes,
      }),
    onSuccess: () => {
      setSaNotes('');
      queryClient.invalidateQueries({ queryKey: ['hr-shift-allotments'] });
      showToast({ type: 'success', title: tr('Shift allotted to staff.', 'स्टाफ को शिफ्ट आवंटित की गई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to allot shift.', 'शिफ्ट आवंटन विफल रहा।') }),
  });

  const handleExportReportCsv = async () => {
    try {
      const res = await apiClient.get<string>(`${BASE}/reports/attendance/`, {
        params: { year: reportYear, month: reportMonth, export: 'csv' },
        responseType: 'text',
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `staff-attendance-${reportYear}-${reportMonth.padStart(2, '0')}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast({ type: 'success', title: tr('Staff attendance CSV downloaded.', 'स्टाफ उपस्थिति CSV डाउनलोड हुई।') });
    } catch (err) {
      showToast({ type: 'error', title: err instanceof Error ? err.message : tr('CSV export failed.', 'CSV निर्यात विफल रहा।') });
    }
  };

  const registerRows = registerQuery.data ?? [];
  const punchRows = punchLogsQuery.data ?? [];
  const shiftAllotments = shiftAllotmentsQuery.data ?? [];
  const reportData = reportQuery.data;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={tr('Register Marked', 'रजिस्टर दर्ज')} value={String(registerRows.length)} accentColor="none" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard
          title={tr('Verified Entries', 'सत्यापित प्रविष्टियाँ')}
          value={String(registerRows.filter((r) => r.is_verified).length)}
          accentColor="none"
          icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
        />
        <VFStatCard title={tr('Punch Logs', 'पंच लॉग')} value={String(punchRows.length)} accentColor="none" icon={<MapPin className="h-[18px] w-[18px]" />} />
        <VFStatCard title={tr('Shift Allotments', 'शिफ्ट आवंटन')} value={String(shiftAllotments.length)} accentColor="none" icon={<Clock className="h-[18px] w-[18px]" />} />
      </div>

      <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap">
        <VFTabs
          variant="pills"
          activeTabId={tab}
          onTabChange={(id) => setTab(id as typeof tab)}
          items={[
            { id: 'register', label: tr('Attendance Register & Verify', 'उपस्थिति रजिस्टर व सत्यापन') },
            { id: 'punch-logs', label: tr('Field Tracking & Punch Log', 'फील्ड ट्रैकिंग व पंच लॉग') },
            { id: 'shift-allotments', label: tr('Shift Allotment', 'शिफ्ट आवंटन') },
            { id: 'report', label: tr('Attendance Report', 'उपस्थिति रिपोर्ट') },
          ]}
        />
        <div className="w-40">
          <VFInput className="h-8" type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        {tab === 'register' && (
          <VFCard title={tr('Staff Attendance Register (Verify)', 'स्टाफ उपस्थिति रजिस्टर')} bodyClassName="p-3 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
              <div className="md:col-span-2">
                <VFSelect
                  size="sm"
                  label={tr('Staff', 'स्टाफ')}
                  value={regStaffId}
                  onChange={(e) => setRegStaffId(String(e.target.value))}
                  options={[{ value: '', label: tr('Select staff...', 'स्टाफ चुनें...') }, ...staffOptions.map((o) => ({ value: o.id, label: o.label }))]}
                />
              </div>
              <VFSelect
                size="sm"
                label={tr('Status', 'स्थिति')}
                value={regStatus}
                onChange={(e) => setRegStatus(String(e.target.value))}
                options={[
                  { value: 'PRESENT', label: 'Present' },
                  { value: 'ABSENT', label: 'Absent' },
                  { value: 'LATE', label: 'Late' },
                  { value: 'HALF_DAY', label: 'Half Day' },
                  { value: 'LEAVE', label: 'On Leave' },
                  { value: 'WEEKLY_OFF', label: 'Weekly Off' },
                ]}
              />
              <VFInput className="h-8" type="time" label={tr('Check In', 'प्रवेश')} value={regInTime} onChange={(e) => setRegInTime(e.target.value)} />
              <VFInput className="h-8" type="time" label={tr('Check Out', 'निकास')} value={regOutTime} onChange={(e) => setRegOutTime(e.target.value)} />
              <VFButton
                size="sm"
                className="h-8"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                disabled={!regStaffId || saveRegister.isPending}
                onClick={() => saveRegister.mutate()}
              >
                {tr('Save Entry', 'सहेजें')}
              </VFButton>
            </div>
            <VFInput className="h-8" label={tr('Remarks', 'टिप्पणी')} value={regRemarks} onChange={(e) => setRegRemarks(e.target.value)} />

            {registerQuery.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{tr('Failed to load attendance register.', 'उपस्थिति रजिस्टर लोड नहीं हो सका।')}</span>
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void registerQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : registerQuery.isLoading ? (
              <VFLoadingTable rows={4} cols={8} />
            ) : registerRows.length === 0 ? (
              <VFEmptyState compact description="" title={tr('No attendance register entries for this date', 'इस तिथि के लिए कोई प्रविष्टि नहीं')} />
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Staff Name', 'नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Shift', 'शिफ्ट')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Check In', 'प्रवेश')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Check Out', 'निकास')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Verification', 'सत्यापन')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {registerRows.map((r) => (
                    <VFTableRow key={r.id}>
                      <VFTableCell className="font-mono text-xs">{r.employee_code}</VFTableCell>
                      <VFTableCell className="font-semibold">{r.staff_name}</VFTableCell>
                      <VFTableCell align="center"><VFBadge variant={r.status === 'PRESENT' ? 'success' : r.status === 'ABSENT' ? 'danger' : 'warning'}>{r.status}</VFBadge></VFTableCell>
                      <VFTableCell align="center" className="text-xs">{r.shift_name || '—'}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs">{r.check_in_time?.slice(0, 5) || '—'}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs">{r.check_out_time?.slice(0, 5) || '—'}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={r.is_verified ? 'success' : 'outline'}>
                          {r.is_verified ? tr('Verified', 'सत्यापित') : tr('Pending', 'लंबित')}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        {!r.is_verified && (
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-7 px-2"
                            leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                            onClick={() => verifyRegister.mutate(r.id)}
                          >
                            {tr('Verify', 'सत्यापित करें')}
                          </VFButton>
                        )}
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}

        {tab === 'punch-logs' && (
          <VFCard title={tr('Field Tracking & Punch Log', 'फील्ड ट्रैकिंग व पंच लॉग')} bodyClassName="p-3 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
              <div className="md:col-span-2">
                <VFSelect
                  size="sm"
                  label={tr('Staff (optional for self)', 'स्टाफ')}
                  value={punchStaffId}
                  onChange={(e) => setPunchStaffId(String(e.target.value))}
                  options={[{ value: '', label: tr('Self / Current User', 'स्वयं') }, ...staffOptions.map((o) => ({ value: o.id, label: o.label }))]}
                />
              </div>
              <VFSelect
                size="sm"
                label={tr('Punch Type', 'पंच प्रकार')}
                value={punchType}
                onChange={(e) => setPunchType(e.target.value as 'IN' | 'OUT')}
                options={[
                  { value: 'IN', label: 'IN' },
                  { value: 'OUT', label: 'OUT' },
                ]}
              />
              <VFSelect
                size="sm"
                label={tr('Source', 'स्रोत')}
                value={punchSource}
                onChange={(e) => setPunchSource(String(e.target.value))}
                options={[
                  { value: 'MOBILE', label: 'Mobile / Geofence' },
                  { value: 'FIELD', label: 'Field Tracking' },
                  { value: 'WEB', label: 'Web' },
                  { value: 'BIOMETRIC', label: 'Biometric' },
                ]}
              />
              <VFInput className="h-8" label={tr('Latitude', 'अक्षांश')} value={punchLat} onChange={(e) => setPunchLat(e.target.value)} />
              <VFInput className="h-8" label={tr('Longitude', 'देशांतर')} value={punchLng} onChange={(e) => setPunchLng(e.target.value)} />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <VFInput className="h-8" label={tr('Field Visit Notes', 'फील्ड विज़िट नोट्स')} value={punchNotes} onChange={(e) => setPunchNotes(e.target.value)} />
              </div>
              <VFButton size="sm" className="h-8" leftIcon={<MapPin className="h-3.5 w-3.5" />} disabled={createPunch.isPending} onClick={() => createPunch.mutate()}>
                {tr('Record Punch', 'पंच दर्ज करें')}
              </VFButton>
            </div>

            {punchLogsQuery.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{tr('Failed to load punch logs.', 'पंच लॉग लोड नहीं हो सके।')}</span>
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void punchLogsQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : punchLogsQuery.isLoading ? (
              <VFLoadingTable rows={4} cols={9} />
            ) : punchRows.length === 0 ? (
              <VFEmptyState compact description="" title={tr('No punch logs for this date', 'इस तिथि के लिए कोई पंच लॉग नहीं')} />
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Staff Name', 'नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Source', 'स्रोत')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Geofence', 'जियोफेंस')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Distance (m)', 'दूरी (m)')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Notes', 'नोट्स')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Verified', 'सत्यापित')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {punchRows.map((p) => (
                    <VFTableRow key={p.id}>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">{p.employee_code}</VFTableCell>
                      <VFTableCell className="font-semibold">{p.staff_name}</VFTableCell>
                      <VFTableCell align="center"><VFBadge variant={p.punch_type === 'IN' ? 'success' : 'info'}>{p.punch_type}</VFBadge></VFTableCell>
                      <VFTableCell align="center" className="text-xs">{p.source}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={p.geofence_status === 'INSIDE' ? 'success' : p.geofence_status === 'OUTSIDE' ? 'danger' : 'outline'}>
                          {p.geofence_status}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right" className="font-mono text-xs">{p.distance_meters ? `${p.distance_meters} m` : '—'}</VFTableCell>
                      <VFTableCell className="text-xs">{p.field_visit_notes || '—'}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={p.is_verified ? 'success' : 'outline'}>{p.is_verified ? tr('Verified', 'सत्यापित') : tr('Pending', 'लंबित')}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        {!p.is_verified && (
                          <VFButton size="sm" variant="outline" className="h-7 px-2" onClick={() => verifyPunch.mutate(p.id)}>
                            {tr('Verify', 'सत्यापित करें')}
                          </VFButton>
                        )}
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}

        {tab === 'shift-allotments' && (
          <VFCard title={tr('Shift Allotment', 'शिफ्ट आवंटन')} bodyClassName="p-3 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
              <VFSelect
                size="sm"
                label={tr('Staff', 'स्टाफ')}
                value={saStaffId}
                onChange={(e) => setSaStaffId(String(e.target.value))}
                options={[{ value: '', label: tr('Select staff...', 'स्टाफ चुनें...') }, ...staffOptions.map((o) => ({ value: o.id, label: o.label }))]}
              />
              <VFSelect
                size="sm"
                label={tr('Shift', 'शिफ्ट')}
                value={saShiftId}
                onChange={(e) => setSaShiftId(String(e.target.value))}
                options={[
                  { value: '', label: tr('Select shift...', 'शिफ्ट चुनें...') },
                  ...(shiftsQuery.data ?? []).map((s) => ({ value: s.id, label: `${s.name} (${s.start_time.slice(0, 5)}-${s.end_time.slice(0, 5)})` })),
                ]}
              />
              <VFInput className="h-8" type="date" label={tr('Effective From', 'प्रभावी तिथि')} value={saFrom} onChange={(e) => setSaFrom(e.target.value)} />
              <VFInput className="h-8" label={tr('Notes', 'नोट्स')} value={saNotes} onChange={(e) => setSaNotes(e.target.value)} />
              <VFButton
                size="sm"
                className="h-8"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                disabled={!saStaffId || !saShiftId || createShiftAllotment.isPending}
                onClick={() => createShiftAllotment.mutate()}
              >
                {tr('Allot Shift', 'शिफ्ट आवंटित करें')}
              </VFButton>
            </div>

            {shiftAllotmentsQuery.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{tr('Failed to load shift allotments.', 'शिफ्ट आवंटन लोड नहीं हो सके।')}</span>
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void shiftAllotmentsQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : shiftAllotmentsQuery.isLoading ? (
              <VFLoadingTable rows={4} cols={6} />
            ) : shiftAllotments.length === 0 ? (
              <VFEmptyState compact description="" title={tr('No shift allotments yet', 'अभी तक कोई शिफ्ट आवंटन नहीं')} />
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Staff Name', 'नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Shift Name', 'शिफ्ट')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Shift Code', 'कोड')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Timing', 'समय')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Effective From', 'प्रभावी तिथि')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {shiftAllotments.map((sa) => (
                    <VFTableRow key={sa.id}>
                      <VFTableCell className="font-mono text-xs">{sa.employee_code}</VFTableCell>
                      <VFTableCell className="font-semibold">{sa.staff_name}</VFTableCell>
                      <VFTableCell>{sa.shift_name}</VFTableCell>
                      <VFTableCell className="font-mono text-xs">{sa.shift_code}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs">{sa.shift_start.slice(0, 5)} – {sa.shift_end.slice(0, 5)}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs">{sa.effective_from}</VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}

        {tab === 'report' && (
          <VFCard
            title={tr('Dedicated Staff Attendance Report', 'स्टाफ उपस्थिति रिपोर्ट')}
            actions={
              <div className="flex items-center gap-2">
                <div className="w-24">
                  <VFInput className="h-8" type="number" value={reportYear} onChange={(e) => setReportYear(e.target.value)} />
                </div>
                <div className="w-24">
                  <VFInput className="h-8" type="number" min={1} max={12} value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} />
                </div>
                <VFButton size="sm" className="h-8" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={handleExportReportCsv}>
                  {tr('Export CSV', 'CSV निर्यात')}
                </VFButton>
              </div>
            }
            bodyClassName="p-0"
          >
            {reportQuery.isError ? (
              <div role="alert" className="m-3 flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{tr('Failed to load attendance report.', 'उपस्थिति रिपोर्ट लोड नहीं हो सकी।')}</span>
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void reportQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : reportQuery.isLoading ? (
              <div className="p-3"><VFLoadingTable rows={4} cols={8} /></div>
            ) : !reportData || reportData.rows.length === 0 ? (
              <div className="p-6"><VFEmptyState compact description="" title={tr('No attendance records for selected month', 'चयनित माह के लिए कोई रिकॉर्ड नहीं')} /></div>
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Staff Name', 'नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Department', 'विभाग')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Present', 'उपस्थित')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Absent', 'अनुपस्थित')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Late', 'विलंब')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Verified', 'सत्यापित')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Attendance %', 'उपस्थिति %')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {reportData.rows.map((r) => (
                    <VFTableRow key={r.staff_id}>
                      <VFTableCell className="font-mono text-xs">{r.employee_code}</VFTableCell>
                      <VFTableCell className="font-semibold">{r.staff_name}</VFTableCell>
                      <VFTableCell className="text-xs">{r.department_name || '—'}</VFTableCell>
                      <VFTableCell align="center">{r.present_days}</VFTableCell>
                      <VFTableCell align="center">{r.absent_days}</VFTableCell>
                      <VFTableCell align="center">{r.late_days}</VFTableCell>
                      <VFTableCell align="center">{r.verified_days}</VFTableCell>
                      <VFTableCell align="right" className="font-mono font-bold">{r.attendance_pct}%</VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}
      </div>
    </div>
  );
}
