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
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { showToast } from '../../layouts/ToastContainer';
import { useTranslation } from '../../hooks/useTranslation';

const BASE = '/api/v1/staff';

interface LeaveAllotmentRow {
  id: string;
  staff_id: string;
  employee_code: string;
  staff_name: string;
  leave_type_id: string;
  leave_type_code: string;
  leave_type_name: string;
  session_label: string;
  allocated_days: string;
  carried_forward_days: string;
  used_days: string;
  remaining_days: string;
  notes: string;
}

interface StaffOption {
  id: string;
  employee_code: string;
  full_name: string;
}

interface LeaveTypeOption {
  id: string;
  code: string;
  name: string;
  annual_quota: string;
}

export function LeaveAllotmentPanel({ sessionLabel = '2026-27' }: { sessionLabel?: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();

  const [staffId, setStaffId] = React.useState('');
  const [leaveTypeId, setLeaveTypeId] = React.useState('');
  const [allocatedDays, setAllocatedDays] = React.useState('12');
  const [carriedDays, setCarriedDays] = React.useState('0');
  const [session, setSession] = React.useState(sessionLabel);

  const allotmentsQuery = useQuery({
    queryKey: ['hr-leave-allotments', session],
    queryFn: async () =>
      extractApiList<LeaveAllotmentRow>(await apiClient.get(`${BASE}/leave-allotments/`, { params: { session } })),
  });

  const staffQuery = useQuery({
    queryKey: ['hr-staff-options'],
    queryFn: async () =>
      extractApiList<StaffOption>(await apiClient.get(`${BASE}/`, { params: { page: 1, page_size: 100 } })),
  });

  const leaveTypesQuery = useQuery({
    queryKey: ['hr-leave-types'],
    queryFn: async () => extractApiList<LeaveTypeOption>(await apiClient.get(`${BASE}/masters/leave-types/`)),
  });

  const createAllotment = useMutation({
    mutationFn: async () =>
      apiClient.post(`${BASE}/leave-allotments/`, {
        staff_id: staffId,
        leave_type_id: leaveTypeId,
        session_label: session,
        allocated_days: allocatedDays || '0',
        carried_forward_days: carriedDays || '0',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-leave-allotments'] });
      showToast({ type: 'success', title: tr('Leave allotment saved.', 'अवकाश आवंटन सहेजा गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to save leave allotment.', 'सहेजना विफल रहा।') }),
  });

  const deleteAllotment = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`${BASE}/leave-allotments/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr-leave-allotments'] });
      showToast({ type: 'success', title: tr('Leave allotment removed.', 'अवकाश आवंटन हटाया गया।') });
    },
    onError: (err: Error) => showToast({ type: 'error', title: err.message || tr('Failed to remove leave allotment.', 'हटाना विफल रहा।') }),
  });

  const rows = allotmentsQuery.data ?? [];

  return (
    <VFCard title={tr('Staff Leave Allotment', 'स्टाफ अवकाश आवंटन')} bodyClassName="p-3 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
        <div className="md:col-span-2">
          <VFSelect
            size="sm"
            label={tr('Staff', 'स्टाफ')}
            value={staffId}
            onChange={(e) => setStaffId(String(e.target.value))}
            options={[
              { value: '', label: tr('Select staff...', 'स्टाफ चुनें...') },
              ...(staffQuery.data ?? []).map((s) => ({ value: s.id, label: `${s.full_name} (${s.employee_code})` })),
            ]}
          />
        </div>
        <VFSelect
          size="sm"
          label={tr('Leave Type', 'अवकाश प्रकार')}
          value={leaveTypeId}
          onChange={(e) => {
            const val = String(e.target.value);
            setLeaveTypeId(val);
            const found = (leaveTypesQuery.data ?? []).find((lt) => lt.id === val);
            if (found) setAllocatedDays(found.annual_quota);
          }}
          options={[
            { value: '', label: tr('Select leave type...', 'प्रकार चुनें...') },
            ...(leaveTypesQuery.data ?? []).map((lt) => ({ value: lt.id, label: `${lt.name} (${lt.code})` })),
          ]}
        />
        <VFInput className="h-8" label={tr('Session', 'सत्र')} value={session} onChange={(e) => setSession(e.target.value)} />
        <VFInput className="h-8" type="number" label={tr('Allocated Days', 'आवंटित दिन')} value={allocatedDays} onChange={(e) => setAllocatedDays(e.target.value)} />
        <VFButton
          size="sm"
          className="h-8"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          disabled={!staffId || !leaveTypeId || createAllotment.isPending}
          onClick={() => createAllotment.mutate()}
        >
          {tr('Allot Leave', 'आवंटित करें')}
        </VFButton>
      </div>
      <div className="max-w-xs">
        <VFInput className="h-8" type="number" label={tr('Carried Forward Days', 'कैरी फॉरवर्ड दिन')} value={carriedDays} onChange={(e) => setCarriedDays(e.target.value)} />
      </div>

      {allotmentsQuery.isError ? (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span>{tr('Failed to load leave allotments.', 'अवकाश आवंटन लोड नहीं हो सके।')}</span>
          <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs bg-white" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void allotmentsQuery.refetch()}>
            {tr('Retry', 'पुनः प्रयास')}
          </VFButton>
        </div>
      ) : allotmentsQuery.isLoading ? (
        <VFLoadingTable rows={4} cols={9} />
      ) : rows.length === 0 ? (
        <VFEmptyState compact description="" title={tr('No leave allotments configured', 'कोई अवकाश आवंटन नहीं')} />
      ) : (
        <VFTable>
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell>{tr('Emp Code', 'आईडी')}</VFTableHeaderCell>
              <VFTableHeaderCell>{tr('Staff Name', 'स्टाफ नाम')}</VFTableHeaderCell>
              <VFTableHeaderCell>{tr('Leave Type', 'अवकाश प्रकार')}</VFTableHeaderCell>
              <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
              <VFTableHeaderCell align="center">{tr('Session', 'सत्र')}</VFTableHeaderCell>
              <VFTableHeaderCell align="center">{tr('Allocated', 'आवंटित')}</VFTableHeaderCell>
              <VFTableHeaderCell align="center">{tr('Carry Fwd', 'कैरी फॉरवर्ड')}</VFTableHeaderCell>
              <VFTableHeaderCell align="center">{tr('Used', 'उपयोग')}</VFTableHeaderCell>
              <VFTableHeaderCell align="center">{tr('Remaining', 'शेष')}</VFTableHeaderCell>
              <VFTableHeaderCell align="right">{tr('Actions', 'कार्रवाई')}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {rows.map((r) => (
              <VFTableRow key={r.id}>
                <VFTableCell className="font-mono text-xs text-muted-foreground">{r.employee_code}</VFTableCell>
                <VFTableCell className="font-semibold">{r.staff_name}</VFTableCell>
                <VFTableCell>{r.leave_type_name}</VFTableCell>
                <VFTableCell className="font-mono text-xs">{r.leave_type_code}</VFTableCell>
                <VFTableCell align="center" className="font-mono text-xs">{r.session_label}</VFTableCell>
                <VFTableCell align="center" className="font-mono">{r.allocated_days}</VFTableCell>
                <VFTableCell align="center" className="font-mono text-muted-foreground">{r.carried_forward_days}</VFTableCell>
                <VFTableCell align="center" className="font-mono">{r.used_days}</VFTableCell>
                <VFTableCell align="center">
                  <VFBadge variant={Number(r.remaining_days) > 0 ? 'success' : 'warning'}>{r.remaining_days}</VFBadge>
                </VFTableCell>
                <VFTableCell align="right">
                  <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteAllotment.mutate(r.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </VFButton>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      )}
    </VFCard>
  );
}
