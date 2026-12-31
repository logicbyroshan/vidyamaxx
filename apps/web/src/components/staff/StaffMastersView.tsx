import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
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
  Clock,
  FileSpreadsheet,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  UploadCloud,
  Wallet,
} from 'lucide-react';
import { showToast } from '../../layouts/ToastContainer';
import { useTranslation } from '../../hooks/useTranslation';
import type { StaffRecord } from '../../lib/personProfiles';

const BASE = '/api/v1/staff';

interface LeaveTypeRow {
  id: string;
  code: string;
  name: string;
  is_paid: boolean;
  annual_quota: string;
  carry_forward: boolean;
  max_carry_forward_days: string;
  requires_approval: boolean;
  description: string;
  active: boolean;
}

interface ShiftRow {
  id: string;
  code: string;
  name: string;
  start_time: string;
  end_time: string;
  grace_minutes: number;
  half_day_minutes: number;
  weekly_off_days: string[];
  active: boolean;
}

interface SalaryTypeRow {
  id: string;
  code: string;
  name: string;
  frequency: string;
  basis: string;
  description: string;
  active: boolean;
}

interface GeofencePayload {
  id?: string;
  branch_id?: string | null;
  branch_name?: string;
  office_name: string;
  latitude: string;
  longitude: string;
  radius_meters: number;
  enforce_geofence: boolean;
  allow_field_tracking: boolean;
  active: boolean;
}

interface BulkPreviewRow {
  staff_id: string;
  employee_code?: string;
  staff_name?: string;
  valid: boolean;
  errors?: Record<string, string>;
  changes?: Record<string, { from: string | null; to: string | null }>;
}

interface BulkUpdateResponse {
  mode: 'preview' | 'apply';
  total_rows: number;
  valid_count: number;
  invalid_count: number;
  applied_count: number;
  rows: BulkPreviewRow[];
}

export function StaffMastersView({
  staff,
  initialTab = 'leave-types',
  onStaffUpdated,
}: {
  staff: StaffRecord[];
  initialTab?: 'leave-types' | 'shifts' | 'salary-types' | 'bulk-updates' | 'geofence';
  onStaffUpdated?: () => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState(initialTab);
  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // ─── Queries ─────────────────────────────────────────────────────────────
  const leaveTypesQuery = useQuery({
    queryKey: ['hr-leave-types'],
    queryFn: async () => extractApiList<LeaveTypeRow>(await apiClient.get(`${BASE}/masters/leave-types/`)),
  });
  const shiftsQuery = useQuery({
    queryKey: ['hr-shifts'],
    queryFn: async () => extractApiList<ShiftRow>(await apiClient.get(`${BASE}/masters/shifts/`)),
  });
  const salaryTypesQuery = useQuery({
    queryKey: ['hr-salary-types'],
    queryFn: async () => extractApiList<SalaryTypeRow>(await apiClient.get(`${BASE}/masters/salary-types/`)),
  });
  const geofenceQuery = useQuery({
    queryKey: ['hr-geofence'],
    queryFn: async () => {
      const res = await apiClient.get<{ data: GeofencePayload | null; results?: GeofencePayload[] }>(`${BASE}/geofence/`);
      return {
        current: res.data?.data ?? null,
        all: Array.isArray(res.data?.results) ? res.data.results : [],
      };
    },
  });

  // ─── 1. Leave Type Master Form ───────────────────────────────────────────
  const [ltCode, setLtCode] = React.useState('');
  const [ltName, setLtName] = React.useState('');
  const [ltQuota, setLtQuota] = React.useState('12');
  const [ltPaid, setLtPaid] = React.useState(true);
  const [ltCarry, setLtCarry] = React.useState(false);

  const createLeaveType = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/masters/leave-types/`, {
        code: ltCode.trim().toUpperCase(),
        name: ltName.trim(),
        annual_quota: ltQuota || '0',
        is_paid: ltPaid,
        carry_forward: ltCarry,
        active: true,
      }),
    onSuccess: () => {
      setLtCode('');
      setLtName('');
      queryClient.invalidateQueries({ queryKey: ['hr-leave-types'] });
      showToast({ type: 'success', title: tr('Leave type saved.', 'अवकाश प्रकार सहेजा गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to save leave type.', 'सहेजना विफल रहा।') }),
  });

  const deleteLeaveType = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/masters/leave-types/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-leave-types'] });
      showToast({ type: 'success', title: tr('Leave type updated.', 'अवकाश प्रकार अपडेट हुआ।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to update leave type.', 'अपडेट विफल रहा।') }),
  });

  // ─── 2. Shift Master Form ────────────────────────────────────────────────
  const [shCode, setShCode] = React.useState('');
  const [shName, setShName] = React.useState('');
  const [shStart, setShStart] = React.useState('08:00');
  const [shEnd, setShEnd] = React.useState('14:30');
  const [shGrace, setShGrace] = React.useState('15');
  const [shWeeklyOff, setShWeeklyOff] = React.useState('Sunday');

  const createShift = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/masters/shifts/`, {
        code: shCode.trim().toUpperCase(),
        name: shName.trim(),
        start_time: `${shStart}:00`,
        end_time: `${shEnd}:00`,
        grace_minutes: Number(shGrace || 15),
        weekly_off_days: shWeeklyOff
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean),
        active: true,
      }),
    onSuccess: () => {
      setShCode('');
      setShName('');
      queryClient.invalidateQueries({ queryKey: ['hr-shifts'] });
      showToast({ type: 'success', title: tr('Shift master saved.', 'शिफ्ट मास्टर सहेजा गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to save shift.', 'शिफ्ट सहेजना विफल रहा।') }),
  });

  const deleteShift = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/masters/shifts/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-shifts'] });
      showToast({ type: 'success', title: tr('Shift updated.', 'शिफ्ट अपडेट हुई।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to update shift.', 'शिफ्ट अपडेट विफल रहा।') }),
  });

  // ─── 3. Salary Type Master Form ──────────────────────────────────────────
  const [stCode, setStCode] = React.useState('');
  const [stName, setStName] = React.useState('');
  const [stFreq, setStFreq] = React.useState('MONTHLY');
  const [stBasis, setStBasis] = React.useState('FIXED');

  const createSalaryType = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/masters/salary-types/`, {
        code: stCode.trim().toUpperCase(),
        name: stName.trim(),
        frequency: stFreq,
        basis: stBasis,
        active: true,
      }),
    onSuccess: () => {
      setStCode('');
      setStName('');
      queryClient.invalidateQueries({ queryKey: ['hr-salary-types'] });
      showToast({ type: 'success', title: tr('Salary type saved.', 'वेतन प्रकार सहेजा गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to save salary type.', 'सहेजना विफल रहा।') }),
  });

  const deleteSalaryType = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/masters/salary-types/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-salary-types'] });
      showToast({ type: 'success', title: tr('Salary type updated.', 'वेतन प्रकार अपडेट हुआ।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to update salary type.', 'अपडेट विफल रहा।') }),
  });

  // ─── 4. Staff Bulk Updates (GOV.UK Check Answers: Select -> Review -> Apply) ─
  const [selectedStaffIds, setSelectedStaffIds] = React.useState<string[]>([]);
  const [bulkDept, setBulkDept] = React.useState('');
  const [bulkDesig, setBulkDesig] = React.useState('');
  const [bulkShiftId, setBulkShiftId] = React.useState('');
  const [bulkSalaryTypeId, setBulkSalaryTypeId] = React.useState('');
  const [bulkStatus, setBulkStatus] = React.useState('');
  const [bulkResult, setBulkResult] = React.useState<BulkUpdateResponse | null>(null);
  const [bulkStep, setBulkStep] = React.useState<'select' | 'review' | 'done'>('select');

  const resetBulkPreview = () => {
    setBulkResult(null);
    setBulkStep('select');
  };

  const toggleStaffSelect = (id: string) => {
    setSelectedStaffIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    resetBulkPreview();
  };

  const hasAnyBulkField = Boolean(
    bulkDept.trim() || bulkDesig.trim() || bulkShiftId || bulkSalaryTypeId || bulkStatus,
  );

  const runBulkUpdate = useMutation({
    mutationFn: async (mode: 'preview' | 'apply') => {
      const updates = selectedStaffIds.map((staff_id) => {
        const row: Record<string, string> = { staff_id };
        if (bulkDept.trim()) row.department_name = bulkDept.trim();
        if (bulkDesig.trim()) row.designation_title = bulkDesig.trim();
        if (bulkShiftId) row.shift_id = bulkShiftId;
        if (bulkSalaryTypeId) row.salary_type_id = bulkSalaryTypeId;
        if (bulkStatus) row.employment_status = bulkStatus;
        return row;
      });
      const res = await apiClient.post<{ data: BulkUpdateResponse }>(`${BASE}/bulk-updates/`, { mode, updates });
      return res.data.data;
    },
    onSuccess: (data) => {
      setBulkResult(data);
      if (data.mode === 'apply') {
        setBulkStep('done');
        showToast({ type: 'success', title: tr(`Applied updates to ${data.applied_count} staff member(s).`, `${data.applied_count} स्टाफ पर बदलाव लागू किए गए।`) });
        onStaffUpdated?.();
      } else {
        setBulkStep('review');
        showToast({ type: 'info', title: tr(`Preview ready: ${data.valid_count} valid, ${data.invalid_count} error(s).`, `पूर्वावलोकन तैयार: ${data.valid_count} मान्य।`) });
      }
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Bulk update failed.', 'बल्क अपडेट विफल रहा।') }),
  });

  // ─── 5. Geofence Settings ────────────────────────────────────────────────
  const [geoForm, setGeoForm] = React.useState<GeofencePayload>({
    branch_name: '',
    office_name: 'Main Campus',
    latitude: '28.613900',
    longitude: '77.209000',
    radius_meters: 200,
    enforce_geofence: false,
    allow_field_tracking: true,
    active: true,
  });

  React.useEffect(() => {
    const currentGeo = geofenceQuery.data?.current;
    if (currentGeo) {
      setGeoForm({
        branch_id: currentGeo.branch_id ?? null,
        branch_name: currentGeo.branch_name || '',
        office_name: currentGeo.office_name || 'Main Campus',
        latitude: String(currentGeo.latitude ?? '28.613900'),
        longitude: String(currentGeo.longitude ?? '77.209000'),
        radius_meters: Number(currentGeo.radius_meters ?? 200),
        enforce_geofence: Boolean(currentGeo.enforce_geofence),
        allow_field_tracking: Boolean(currentGeo.allow_field_tracking),
        active: Boolean(currentGeo.active ?? true),
      });
    }
  }, [geofenceQuery.data]);

  const saveGeofence = useMutation({
    mutationFn: async () => apiClient.put(`${BASE}/geofence/`, geoForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-geofence'] });
      showToast({ type: 'success', title: tr('Geofence settings saved for branch.', 'शाखा के लिए जियोफेंस सेटिंग्स सहेजी गईं।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to save geofence settings.', 'जियोफेंस सहेजना विफल रहा।') }),
  });

  const leaveTypes = leaveTypesQuery.data ?? [];
  const shifts = shiftsQuery.data ?? [];
  const salaryTypes = salaryTypesQuery.data ?? [];

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={tr('Leave Types', 'अवकाश प्रकार')} value={String(leaveTypes.length)} accentColor="none" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
        <VFStatCard title={tr('Shifts', 'शिफ्ट')} value={String(shifts.length)} accentColor="none" icon={<Clock className="h-[18px] w-[18px]" />} />
        <VFStatCard title={tr('Salary Types', 'वेतन प्रकार')} value={String(salaryTypes.length)} accentColor="none" icon={<Wallet className="h-[18px] w-[18px]" />} />
        <VFStatCard
          title={tr('Geofence Radius', 'जियोफेंस दायरा')}
          value={geoForm.enforce_geofence ? `${geoForm.radius_meters} m` : tr('Optional', 'वैकल्पिक')}
          accentColor="none"
          icon={<MapPin className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="shrink-0">
        <VFTabs
          variant="pills"
          activeTabId={tab}
          onTabChange={(id) => setTab(id as typeof tab)}
          items={[
            { id: 'leave-types', label: tr('Leave Type Master', 'अवकाश प्रकार मास्टर') },
            { id: 'shifts', label: tr('Shift Master', 'शिफ्ट मास्टर') },
            { id: 'salary-types', label: tr('Salary Type Master', 'वेतन प्रकार मास्टर') },
            { id: 'bulk-updates', label: tr('Staff Bulk Updates', 'स्टाफ बल्क अपडेट') },
            { id: 'geofence', label: tr('Geofence Settings', 'जियोफेंस सेटिंग्स') },
          ]}
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        {tab === 'leave-types' && (
          <VFCard title={tr('Leave Type Master', 'अवकाश प्रकार मास्टर')} bodyClassName="p-3 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
              <VFInput className="h-8" label={tr('Code', 'कोड')} placeholder="CL" value={ltCode} onChange={(e) => setLtCode(e.target.value)} />
              <div className="md:col-span-2">
                <VFInput className="h-8" label={tr('Leave Name', 'अवकाश नाम')} placeholder="Casual Leave" value={ltName} onChange={(e) => setLtName(e.target.value)} />
              </div>
              <VFInput className="h-8" type="number" label={tr('Annual Quota', 'वार्षिक कोटा')} value={ltQuota} onChange={(e) => setLtQuota(e.target.value)} />
              <div className="flex items-center gap-3 h-8">
                <VFCheckbox label={tr('Paid', 'सवैतनिक')} checked={ltPaid} onChange={(e) => setLtPaid(e.target.checked)} />
                <VFCheckbox label={tr('Carry Fwd', 'कैरी फॉरवर्ड')} checked={ltCarry} onChange={(e) => setLtCarry(e.target.checked)} />
              </div>
              <VFButton
                size="sm"
                className="h-8"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                disabled={!ltCode.trim() || !ltName.trim() || createLeaveType.isPending}
                onClick={() => createLeaveType.mutate()}
              >
                {tr('Add Leave Type', 'जोड़ें')}
              </VFButton>
            </div>

            {leaveTypesQuery.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{tr('Failed to load leave types.', 'अवकाश प्रकार लोड नहीं हो सके।')}</span>
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void leaveTypesQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : leaveTypesQuery.isLoading ? (
              <VFLoadingTable rows={3} cols={6} />
            ) : leaveTypes.length === 0 ? (
              <VFEmptyState compact description="" title={tr('No leave types configured', 'कोई अवकाश प्रकार नहीं')} />
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Annual Quota', 'कोटा')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Paid', 'सवैतनिक')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {leaveTypes.map((row) => (
                    <VFTableRow key={row.id}>
                      <VFTableCell className="font-mono font-bold text-xs">{row.code}</VFTableCell>
                      <VFTableCell className="font-semibold">{row.name}</VFTableCell>
                      <VFTableCell align="center">{row.annual_quota}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={row.is_paid ? 'success' : 'outline'}>{row.is_paid ? tr('Paid', 'हाँ') : tr('Unpaid', 'नहीं')}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={row.active ? 'success' : 'outline'}>{row.active ? tr('Active', 'सक्रिय') : tr('Inactive', 'निष्क्रिय')}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteLeaveType.mutate(row.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}

        {tab === 'shifts' && (
          <VFCard title={tr('Shift Master', 'शिफ्ट मास्टर')} bodyClassName="p-3 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-7 gap-2 items-end">
              <VFInput className="h-8" label={tr('Code', 'कोड')} placeholder="MORN" value={shCode} onChange={(e) => setShCode(e.target.value)} />
              <div className="md:col-span-2">
                <VFInput className="h-8" label={tr('Shift Name', 'शिफ्ट नाम')} placeholder="Morning Shift" value={shName} onChange={(e) => setShName(e.target.value)} />
              </div>
              <VFInput className="h-8" type="time" label={tr('Start', 'प्रारंभ')} value={shStart} onChange={(e) => setShStart(e.target.value)} />
              <VFInput className="h-8" type="time" label={tr('End', 'समाप्ति')} value={shEnd} onChange={(e) => setShEnd(e.target.value)} />
              <VFInput className="h-8" type="number" label={tr('Grace (min)', 'छूट (मिनट)')} value={shGrace} onChange={(e) => setShGrace(e.target.value)} />
              <VFButton
                size="sm"
                className="h-8"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                disabled={!shCode.trim() || !shName.trim() || createShift.isPending}
                onClick={() => createShift.mutate()}
              >
                {tr('Add Shift', 'शिफ्ट जोड़ें')}
              </VFButton>
            </div>
            <div className="max-w-xs">
              <VFInput className="h-8" label={tr('Weekly Off Days (comma separated)', 'साप्ताहिक अवकाश')} value={shWeeklyOff} onChange={(e) => setShWeeklyOff(e.target.value)} />
            </div>

            {shiftsQuery.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{tr('Failed to load shifts.', 'शिफ्ट लोड नहीं हो सकीं।')}</span>
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void shiftsQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : shiftsQuery.isLoading ? (
              <VFLoadingTable rows={3} cols={6} />
            ) : shifts.length === 0 ? (
              <VFEmptyState compact description="" title={tr('No shifts configured', 'कोई शिफ्ट नहीं')} />
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Timing', 'समय')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Grace', 'छूट')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Weekly Off', 'साप्ताहिक अवकाश')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {shifts.map((s) => (
                    <VFTableRow key={s.id}>
                      <VFTableCell className="font-mono font-bold text-xs">{s.code}</VFTableCell>
                      <VFTableCell className="font-semibold">{s.name}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs">{s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}</VFTableCell>
                      <VFTableCell align="center">{s.grace_minutes} min</VFTableCell>
                      <VFTableCell className="text-xs">{(s.weekly_off_days || []).join(', ') || '—'}</VFTableCell>
                      <VFTableCell align="right">
                        <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteShift.mutate(s.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}

        {tab === 'salary-types' && (
          <VFCard title={tr('Salary Type Master', 'वेतन प्रकार मास्टर')} bodyClassName="p-3 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
              <VFInput className="h-8" label={tr('Code', 'कोड')} placeholder="REG_MON" value={stCode} onChange={(e) => setStCode(e.target.value)} />
              <div className="md:col-span-2">
                <VFInput className="h-8" label={tr('Name', 'नाम')} placeholder="Regular Monthly" value={stName} onChange={(e) => setStName(e.target.value)} />
              </div>
              <VFSelect
                size="sm"
                label={tr('Frequency', 'आवृत्ति')}
                value={stFreq}
                onChange={(e) => setStFreq(String(e.target.value))}
                options={[
                  { value: 'MONTHLY', label: 'Monthly' },
                  { value: 'WEEKLY', label: 'Weekly' },
                  { value: 'DAILY', label: 'Daily' },
                  { value: 'HOURLY', label: 'Hourly' },
                ]}
              />
              <VFSelect
                size="sm"
                label={tr('Basis', 'आधार')}
                value={stBasis}
                onChange={(e) => setStBasis(String(e.target.value))}
                options={[
                  { value: 'FIXED', label: 'Fixed' },
                  { value: 'ATTENDANCE', label: 'Attendance Linked' },
                  { value: 'CONTRACT', label: 'Contract' },
                ]}
              />
              <VFButton
                size="sm"
                className="h-8"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                disabled={!stCode.trim() || !stName.trim() || createSalaryType.isPending}
                onClick={() => createSalaryType.mutate()}
              >
                {tr('Add', 'जोड़ें')}
              </VFButton>
            </div>

            {salaryTypesQuery.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span>{tr('Failed to load salary types.', 'वेतन प्रकार लोड नहीं हो सके।')}</span>
                <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void salaryTypesQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            ) : salaryTypesQuery.isLoading ? (
              <VFLoadingTable rows={3} cols={5} />
            ) : salaryTypes.length === 0 ? (
              <VFEmptyState compact description="" title={tr('No salary types configured', 'कोई वेतन प्रकार नहीं')} />
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Frequency', 'आवृत्ति')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Basis', 'आधार')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {salaryTypes.map((st) => (
                    <VFTableRow key={st.id}>
                      <VFTableCell className="font-mono font-bold text-xs">{st.code}</VFTableCell>
                      <VFTableCell className="font-semibold">{st.name}</VFTableCell>
                      <VFTableCell align="center"><VFBadge variant="outline">{st.frequency}</VFBadge></VFTableCell>
                      <VFTableCell align="center"><VFBadge variant="info">{st.basis}</VFBadge></VFTableCell>
                      <VFTableCell align="right">
                        <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteSalaryType.mutate(st.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}

        {tab === 'bulk-updates' && (() => {
          const FIELD_LABELS: Record<string, string> = {
            department_name: tr('Department', 'विभाग'),
            designation_title: tr('Designation', 'पद'),
            shift: tr('Shift', 'शिफ्ट'),
            salary_type: tr('Salary Type', 'वेतन प्रकार'),
            employment_status: tr('Status', 'स्थिति'),
          };
          type DiffRow = {
            key: string;
            staffName: string;
            empCode: string;
            field: string;
            fromVal: string;
            toVal: string;
            status: 'ready' | 'noop' | 'error';
            errorText: string;
          };
          const diffRows: DiffRow[] = (bulkResult?.rows ?? []).flatMap((r): DiffRow[] => {
            if (!r.valid) {
              return [{
                key: `${r.staff_id}-err`,
                staffName: r.staff_name || r.staff_id,
                empCode: r.employee_code || '—',
                field: '—',
                fromVal: '—',
                toVal: '—',
                status: 'error' as const,
                errorText: Object.values(r.errors || {}).join('; '),
              }];
            }
            const entries = Object.entries(r.changes || {});
            if (entries.length === 0) {
              return [{
                key: `${r.staff_id}-noop`,
                staffName: r.staff_name || r.staff_id,
                empCode: r.employee_code || '—',
                field: tr('All Selected Fields', 'सभी चयनित फ़ील्ड'),
                fromVal: tr('Unchanged', 'अपरिवर्तित'),
                toVal: tr('Unchanged', 'अपरिवर्तित'),
                status: 'noop' as const,
                errorText: '',
              }];
            }
            return entries.map(([fieldKey, diff]) => ({
              key: `${r.staff_id}-${fieldKey}`,
              staffName: r.staff_name || r.staff_id,
              empCode: r.employee_code || '—',
              field: FIELD_LABELS[fieldKey] || fieldKey,
              fromVal: diff.from || '—',
              toVal: diff.to || '—',
              status: 'ready' as const,
              errorText: '',
            }));
          });
          const hasActualChanges = diffRows.some((d) => d.status === 'ready');

          return (
            <VFCard
              title={tr('Staff Bulk Updates (Review Before Commit)', 'स्टाफ बल्क अपडेट (समीक्षा व पुष्टि)')}
              actions={
                <div className="flex items-center gap-1.5 text-xs">
                  <VFBadge variant={bulkStep === 'select' ? 'info' : 'outline'}>1. {tr('Select', 'चयन')}</VFBadge>
                  <span className="text-muted-foreground">→</span>
                  <VFBadge variant={bulkStep === 'review' ? 'info' : 'outline'}>2. {tr('Review Diff', 'समीक्षा')}</VFBadge>
                  <span className="text-muted-foreground">→</span>
                  <VFBadge variant={bulkStep === 'done' ? 'success' : 'outline'}>3. {tr('Applied', 'लागू')}</VFBadge>
                </div>
              }
              bodyClassName="p-3 space-y-3"
            >
              {bulkStep === 'select' && (
                <>
                  <div className="rounded-[4px] border border-border bg-muted/20 p-3 space-y-2.5">
                    <div className="text-xs font-semibold text-foreground">
                      {tr('Step 1A: Proposed Field Changes (leave blank to keep unchanged)', 'चरण 1A: प्रस्तावित बदलाव (अपरिवर्तित रखने हेतु खाली छोड़ें)')}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end">
                      <VFInput
                        className="h-8"
                        label={tr('Department', 'विभाग')}
                        placeholder={tr('Leave blank to keep', 'खाली छोड़ें')}
                        value={bulkDept}
                        onChange={(e) => { setBulkDept(e.target.value); resetBulkPreview(); }}
                      />
                      <VFInput
                        className="h-8"
                        label={tr('Designation', 'पद')}
                        placeholder={tr('Leave blank to keep', 'खाली छोड़ें')}
                        value={bulkDesig}
                        onChange={(e) => { setBulkDesig(e.target.value); resetBulkPreview(); }}
                      />
                      <VFSelect
                        size="sm"
                        label={tr('Shift', 'शिफ्ट')}
                        value={bulkShiftId}
                        onChange={(e) => { setBulkShiftId(String(e.target.value)); resetBulkPreview(); }}
                        options={[{ value: '', label: tr('Unchanged', 'अपरिवर्तित') }, ...shifts.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))]}
                      />
                      <VFSelect
                        size="sm"
                        label={tr('Salary Type', 'वेतन प्रकार')}
                        value={bulkSalaryTypeId}
                        onChange={(e) => { setBulkSalaryTypeId(String(e.target.value)); resetBulkPreview(); }}
                        options={[{ value: '', label: tr('Unchanged', 'अपरिवर्तित') }, ...salaryTypes.map((s) => ({ value: s.id, label: s.name }))]}
                      />
                      <VFSelect
                        size="sm"
                        label={tr('Status', 'स्थिति')}
                        value={bulkStatus}
                        onChange={(e) => { setBulkStatus(String(e.target.value)); resetBulkPreview(); }}
                        options={[
                          { value: '', label: tr('Unchanged', 'अपरिवर्तित') },
                          { value: 'ACTIVE', label: 'ACTIVE' },
                          { value: 'ON_LEAVE', label: 'ON_LEAVE' },
                          { value: 'INACTIVE', label: 'INACTIVE' },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs text-muted-foreground">
                      {tr(`Step 1B: Select staff below (${selectedStaffIds.length} selected)`, `चरण 1B: नीचे स्टाफ चुनें (${selectedStaffIds.length} चयनित)`)}
                    </span>
                    <VFButton
                      size="sm"
                      className="h-8"
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                      disabled={selectedStaffIds.length === 0 || !hasAnyBulkField || runBulkUpdate.isPending}
                      onClick={() => runBulkUpdate.mutate('preview')}
                    >
                      {tr('Preview & Review Changes', 'बदलावों की समीक्षा करें')}
                    </VFButton>
                  </div>

                  <VFTable>
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell width="40px" align="center">
                          <VFCheckbox
                            label=""
                            checked={staff.length > 0 && selectedStaffIds.length === staff.length}
                            onChange={(e) => {
                              setSelectedStaffIds(e.target.checked ? staff.map((s) => String(s.id)) : []);
                              resetBulkPreview();
                            }}
                          />
                        </VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Staff Name', 'नाम')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Department', 'विभाग')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Designation', 'पद')}</VFTableHeaderCell>
                        <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {staff.slice(0, 50).map((s) => (
                        <VFTableRow key={s.id}>
                          <VFTableCell align="center">
                            <VFCheckbox
                              label=""
                              checked={selectedStaffIds.includes(String(s.id))}
                              onChange={() => toggleStaffSelect(String(s.id))}
                            />
                          </VFTableCell>
                          <VFTableCell className="font-mono text-xs">{s.code}</VFTableCell>
                          <VFTableCell className="font-semibold">{s.name}</VFTableCell>
                          <VFTableCell className="text-xs">{s.department || '—'}</VFTableCell>
                          <VFTableCell className="text-xs">{s.designation || '—'}</VFTableCell>
                          <VFTableCell align="center"><VFBadge variant="outline">{s.status}</VFBadge></VFTableCell>
                        </VFTableRow>
                      ))}
                    </VFTableBody>
                  </VFTable>
                </>
              )}

              {(bulkStep === 'review' || bulkStep === 'done') && bulkResult && (
                <div className="space-y-3">
                  <div className="rounded-[4px] border border-border bg-muted/20 p-3 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <VFBadge variant={bulkStep === 'done' ? 'success' : 'info'}>
                        {bulkStep === 'done'
                          ? tr(`Committed (${bulkResult.applied_count} staff updated)`, `लागू (${bulkResult.applied_count} स्टाफ अपडेट)`)
                          : tr('Check Answers Before Commit', 'पुष्टि से पहले जाँचें')}
                      </VFBadge>
                      <span>{tr(`Selected: ${bulkResult.total_rows}`, `चयनित: ${bulkResult.total_rows}`)}</span>
                      <span className="text-emerald-700">{tr(`Valid: ${bulkResult.valid_count}`, `मान्य: ${bulkResult.valid_count}`)}</span>
                      {bulkResult.invalid_count > 0 && (
                        <span className="text-destructive">{tr(`Errors: ${bulkResult.invalid_count}`, `त्रुटियाँ: ${bulkResult.invalid_count}`)}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {bulkStep === 'review' ? (
                        <>
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => setBulkStep('select')}
                          >
                            {tr('Back / Edit Selection', 'वापस / संपादित करें')}
                          </VFButton>
                          <VFButton
                            size="sm"
                            className="h-8"
                            leftIcon={<UploadCloud className="h-3.5 w-3.5" />}
                            disabled={bulkResult.invalid_count > 0 || !hasActualChanges || runBulkUpdate.isPending}
                            onClick={() => runBulkUpdate.mutate('apply')}
                          >
                            {tr('Confirm & Apply', 'पुष्टि करें व लागू करें')}
                          </VFButton>
                        </>
                      ) : (
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-8"
                          onClick={() => {
                            setSelectedStaffIds([]);
                            setBulkDept('');
                            setBulkDesig('');
                            setBulkShiftId('');
                            setBulkSalaryTypeId('');
                            setBulkStatus('');
                            resetBulkPreview();
                          }}
                        >
                          {tr('Start New Bulk Update', 'नया बल्क अपडेट शुरू करें')}
                        </VFButton>
                      )}
                    </div>
                  </div>

                  <VFTable>
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Staff Name', 'स्टाफ')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Field', 'फ़ील्ड')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Current Value', 'वर्तमान मान')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Proposed Value', 'प्रस्तावित मान')}</VFTableHeaderCell>
                        <VFTableHeaderCell align="center">{tr('Validation', 'सत्यापन')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {diffRows.map((d) => (
                        <VFTableRow key={d.key}>
                          <VFTableCell className="font-mono text-xs text-muted-foreground">{d.empCode}</VFTableCell>
                          <VFTableCell className="font-semibold">{d.staffName}</VFTableCell>
                          <VFTableCell className="text-xs font-medium">{d.field}</VFTableCell>
                          <VFTableCell className="text-xs text-muted-foreground">{d.fromVal}</VFTableCell>
                          <VFTableCell className="text-xs font-semibold text-emerald-700">{d.toVal}</VFTableCell>
                          <VFTableCell align="center">
                            {d.status === 'ready' ? (
                              <VFBadge variant="success">{bulkStep === 'done' ? tr('Applied', 'लागू') : tr('Ready', 'तैयार')}</VFBadge>
                            ) : d.status === 'noop' ? (
                              <VFBadge variant="outline">{tr('Unchanged', 'अपरिवर्तित')}</VFBadge>
                            ) : (
                              <VFBadge variant="danger">{d.errorText}</VFBadge>
                            )}
                          </VFTableCell>
                        </VFTableRow>
                      ))}
                    </VFTableBody>
                  </VFTable>
                </div>
              )}
            </VFCard>
          );
        })()}

        {tab === 'geofence' && (() => {
          const allGeofences = geofenceQuery.data?.all ?? [];
          return (
            <div className="space-y-3">
              <VFCard
                title={tr('Branch Geofence Attendance Settings', 'शाखा जियोफेंस उपस्थिति सेटिंग्स')}
                actions={
                  <VFBadge variant="info">
                    {tr('Branch:', 'शाखा:')} {geoForm.branch_name || tr('School-wide / Default', 'स्कूल-व्यापी / मुख्य')}
                  </VFBadge>
                }
                bodyClassName="p-3 space-y-3"
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded-[4px] border border-border bg-muted/10 p-3 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <MapPin className="h-3.5 w-3.5 text-primary" />
                      {tr('1. Campus Location & Radius', '1. परिसर स्थान व दायरा')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <VFInput
                        className="h-8"
                        label={tr('Office / Campus Name', 'कार्यालय / परिसर नाम')}
                        value={geoForm.office_name}
                        onChange={(e) => setGeoForm((p) => ({ ...p, office_name: e.target.value }))}
                      />
                      <VFInput
                        className="h-8"
                        type="number"
                        label={tr('Radius (meters)', 'दायरा (मीटर)')}
                        value={String(geoForm.radius_meters)}
                        onChange={(e) => setGeoForm((p) => ({ ...p, radius_meters: Number(e.target.value || 200) }))}
                      />
                      <VFInput
                        className="h-8"
                        label={tr('Latitude', 'अक्षांश')}
                        value={geoForm.latitude}
                        onChange={(e) => setGeoForm((p) => ({ ...p, latitude: e.target.value }))}
                      />
                      <VFInput
                        className="h-8"
                        label={tr('Longitude', 'देशांतर')}
                        value={geoForm.longitude}
                        onChange={(e) => setGeoForm((p) => ({ ...p, longitude: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="rounded-[4px] border border-border bg-muted/10 p-3 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      {tr('2. Enforcement & Field Tracking Policy', '2. जियोफेंस नियम व फील्ड ट्रैकिंग')}
                    </div>
                    <div className="space-y-2 text-xs pt-1">
                      <VFCheckbox
                        label={tr('Enforce Geofence on Punch (flag/validate punches outside radius)', 'पंच पर जियोफेंस लागू करें')}
                        checked={geoForm.enforce_geofence}
                        onChange={(e) => setGeoForm((p) => ({ ...p, enforce_geofence: e.target.checked }))}
                      />
                      <VFCheckbox
                        label={tr('Allow Field Tracking Punches (permit off-site check-ins with notes)', 'फील्ड ट्रैकिंग पंच की अनुमति दें')}
                        checked={geoForm.allow_field_tracking}
                        onChange={(e) => setGeoForm((p) => ({ ...p, allow_field_tracking: e.target.checked }))}
                      />
                      <VFCheckbox
                        label={tr('Active for Selected Branch', 'चयनित शाखा के लिए सक्रिय')}
                        checked={geoForm.active}
                        onChange={(e) => setGeoForm((p) => ({ ...p, active: e.target.checked }))}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <VFButton
                    size="sm"
                    className="h-8"
                    leftIcon={<Save className="h-3.5 w-3.5" />}
                    disabled={saveGeofence.isPending}
                    onClick={() => saveGeofence.mutate()}
                  >
                    {tr('Save Branch Geofence', 'जियोफेंस सहेजें')}
                  </VFButton>
                </div>
              </VFCard>

              {allGeofences.length > 0 && (
                <VFCard title={tr('Configured Branch Geofences', 'कॉन्फ़िगर की गई शाखा जियोफेंस')} bodyClassName="p-0">
                  <VFTable>
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell>{tr('Branch', 'शाखा')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Campus / Office', 'कार्यालय')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Latitude', 'अक्षांश')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Longitude', 'देशांतर')}</VFTableHeaderCell>
                        <VFTableHeaderCell align="center">{tr('Radius', 'दायरा')}</VFTableHeaderCell>
                        <VFTableHeaderCell align="center">{tr('Enforced', 'लागू')}</VFTableHeaderCell>
                        <VFTableHeaderCell align="center">{tr('Field Tracking', 'फील्ड ट्रैकिंग')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {allGeofences.map((g, idx) => (
                        <VFTableRow key={g.id || idx}>
                          <VFTableCell className="font-semibold text-xs">{g.branch_name || tr('Default', 'मुख्य')}</VFTableCell>
                          <VFTableCell className="text-xs">{g.office_name}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{g.latitude}</VFTableCell>
                          <VFTableCell className="font-mono text-xs">{g.longitude}</VFTableCell>
                          <VFTableCell align="center" className="font-mono text-xs">{g.radius_meters} m</VFTableCell>
                          <VFTableCell align="center"><VFBadge variant={g.enforce_geofence ? 'success' : 'outline'}>{g.enforce_geofence ? tr('Yes', 'हाँ') : tr('No', 'नहीं')}</VFBadge></VFTableCell>
                          <VFTableCell align="center"><VFBadge variant={g.allow_field_tracking ? 'info' : 'outline'}>{g.allow_field_tracking ? tr('Allowed', 'अनुमत') : tr('Off', 'बंद')}</VFBadge></VFTableCell>
                        </VFTableRow>
                      ))}
                    </VFTableBody>
                  </VFTable>
                </VFCard>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
