import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import {
  CalendarOff,
  Check,
  Clock,
  Download,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  UserX,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { showCompletionModal, showErrorModal, showRejectionModal } from '../lib/actionModal';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { ROLES, getEffectiveRoles, getUserTypeLabel } from '@vidyafloww/constants';

type RequestRow = {
  id: string;
  name: string;
  start: string;
  end: string;
  days_count?: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  remarks: string;
};

type StaffLeaveItem = {
  id: string;
  source: string;
  employee_code: string;
  staff_name: string;
  department_name: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  days_count: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  remarks: string;
};

type StaffAbsenceSummaryRow = {
  staff_id: string | null;
  employee_code: string;
  staff_name: string;
  department_name: string;
  designation_title: string;
  employment_status: string;
  total_leave_days: number;
  approved_count: number;
  pending_count: number;
  rejected_count: number;
  leaves: StaffLeaveItem[];
};

type StaffAbsenceReportPayload = {
  summary: {
    total_staff: number;
    staff_with_absences: number;
    total_leave_days: number;
    approved_count: number;
    pending_count: number;
    rejected_count: number;
    on_leave_today: number;
  };
  departments: string[];
  staff_summary: StaffAbsenceSummaryRow[];
  records: StaffLeaveItem[];
};

type StatusTab = 'all' | 'pending' | 'approved' | 'rejected';

const url = '/api/v1/operations/leave/';

export default function Leave() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const scope = [membership?.id, membership?.school_id, branch, membership?.user_type].join('/');
  return membership?.school_id ? (
    <Requests
      key={scope}
      scope={scope}
      principal={
        effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
        effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE)
      }
      canApply={
        effectiveRoles.includes(ROLES.TEACHER) ||
        effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE)
      }
    />
  ) : null;
}

function Requests({
  scope,
  principal,
  canApply,
}: {
  scope: string;
  principal: boolean;
  canApply: boolean;
}) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const { currentUser, activeMembership, schoolProfile, branches, activeBranchId } = useGlobalStore();
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;
  const applicantName = currentUser?.full_name || tr('Faculty Member', 'शिक्षक');
  const applicantRole = getUserTypeLabel(activeMembership?.user_type ?? currentUser?.user_type);
  const schoolName = activeMembership?.school_name || schoolProfile.name || 'School';
  const branchLocation = activeBranch
    ? `${activeBranch.name}${activeBranch.city ? `, ${activeBranch.city}` : ''}`
    : schoolProfile.city || '';
  const todayDisplay = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const formatLetterDate = (iso: string) => {
    if (!iso) return tr('[Select Date]', '[तिथि चुनें]');
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };
  const labels = {
    pending: tr('Pending', 'लंबित'),
    approved: tr('Approved', 'स्वीकृत'),
    rejected: tr('Rejected', 'अस्वीकृत'),
  };
  const cache = useQueryClient();
  const queryKey = ['staff-leave', scope];

  const [viewMode, setViewMode] = useState<'requests' | 'absenceReport'>('requests');
  const [activeTab, setActiveTab] = useState<StatusTab>('all');
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [decisionTarget, setDecisionTarget] = useState<{
    row: RequestRow;
    status: 'approved' | 'rejected';
  } | null>(null);

  // Absence Report state
  const [reportStart, setReportStart] = useState('');
  const [reportEnd, setReportEnd] = useState('');
  const [reportDept, setReportDept] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [selectedStaffRow, setSelectedStaffRow] = useState<StaffAbsenceSummaryRow | null>(null);

  const rows = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: RequestRow[] }>(url, { signal })).data.results ?? [],
  });

  const absenceReportQuery = useQuery({
    queryKey: ['staff-absence-report', scope, reportStart, reportEnd, reportDept, reportStatus],
    enabled: principal && viewMode === 'absenceReport',
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ data: StaffAbsenceReportPayload } & StaffAbsenceReportPayload>(
          '/attendance/staff-absences/',
          {
            signal,
            params: {
              start: reportStart || undefined,
              end: reportEnd || undefined,
              department: reportDept || undefined,
              status: reportStatus || undefined,
            },
          }
        )
      ).data,
  });

  const save = useMutation({
    mutationFn: async ({ path, data }: { path: string; data: Record<string, string> }) => {
      await apiClient.post(url + path, data);
    },
    onSuccess: (_d, vars) => {
      if (!vars.path) {
        const appliedStart = start;
        const appliedEnd = end;
        setStart('');
        setEnd('');
        setReason('');
        setIsApplyOpen(false);
        showCompletionModal({
          title: tr('Leave Request Submitted', 'अवकाश आवेदन जमा हो गया'),
          description: tr(
            'Your leave request has been submitted for approval.',
            'आपका अवकाश आवेदन स्वीकृति के लिए भेज दिया गया है।'
          ),
          details: [
            { label: tr('From', 'प्रारंभ'), value: appliedStart, mono: true },
            { label: tr('To', 'समाप्ति'), value: appliedEnd, mono: true },
            { label: tr('Status', 'स्थिति'), value: tr('Pending Review', 'समीक्षा लंबित') },
          ],
        });
      } else {
        const target = decisionTarget;
        setDecisionTarget(null);
        if (target?.status === 'rejected') {
          showRejectionModal({
            title: tr('Leave Request Rejected', 'अवकाश आवेदन अस्वीकृत'),
            description: tr(
              'The leave request has been marked as rejected and recorded.',
              'अवकाश आवेदन अस्वीकृत कर दर्ज कर लिया गया है।'
            ),
            details: [
              { label: tr('Applicant', 'आवेदक'), value: target.row.name || target.row.id.slice(0, 8) },
              { label: tr('Dates', 'तिथियाँ'), value: `${target.row.start} → ${target.row.end}`, mono: true },
            ],
          });
        } else {
          showCompletionModal({
            title: tr('Leave Request Approved', 'अवकाश आवेदन स्वीकृत'),
            description: tr(
              'The leave request has been approved successfully.',
              'अवकाश आवेदन सफलतापूर्वक स्वीकृत हो गया है।'
            ),
            details: target
              ? [
                  { label: tr('Applicant', 'आवेदक'), value: target.row.name || target.row.id.slice(0, 8) },
                  { label: tr('Dates', 'तिथियाँ'), value: `${target.row.start} → ${target.row.end}`, mono: true },
                ]
              : undefined,
          });
        }
      }
    },
    onError: () => {
      setDecisionTarget(null);
      showErrorModal({
        title: principal
          ? tr('Decision Failed', 'निर्णय विफल')
          : tr('Submission Rejected', 'आवेदन अस्वीकृत'),
        description: principal
          ? tr('Decision failed. Check current status.', 'निर्णय विफल। स्थिति जाँचें।')
          : tr(
              'Check reason and dates. Pending/approved leave cannot overlap.',
              'कारण और तिथियाँ जाँचें। लंबित/स्वीकृत अवकाश दोहराए नहीं जा सकते।'
            ),
      });
    },
    onSettled: () => {
      void cache.invalidateQueries({ queryKey });
      void cache.invalidateQueries({ queryKey: ['staff-absence-report', scope] });
    },
  });

  const list = rows.data ?? [];
  const counts = useMemo(
    () => ({
      all: list.length,
      pending: list.filter((r) => r.status === 'pending').length,
      approved: list.filter((r) => r.status === 'approved').length,
      rejected: list.filter((r) => r.status === 'rejected').length,
    }),
    [list]
  );

  const filtered = useMemo(
    () => (activeTab === 'all' ? list : list.filter((r) => r.status === activeTab)),
    [list, activeTab]
  );

  const dayCount = useMemo(() => {
    if (!start || !end) return 0;
    const s = new Date(`${start}T00:00:00`).getTime();
    const e = new Date(`${end}T00:00:00`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
    return Math.round((e - s) / (24 * 60 * 60 * 1000)) + 1;
  }, [start, end]);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!start || !end || !reason.trim()) return;
    save.mutate({
      path: '',
      data: { start, end, reason: reason.trim() },
    });
  };

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    try {
      const response = await apiClient.get<Blob>('/attendance/staff-absences/', {
        params: {
          start: reportStart || undefined,
          end: reportEnd || undefined,
          department: reportDept || undefined,
          status: reportStatus || undefined,
          format: 'csv',
        },
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = `staff-absences-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch {
      toast.error(tr('Could not export CSV.', 'CSV निर्यात विफल रहा।'));
    } finally {
      setIsExportingCsv(false);
    }
  };

  const absenceReport = absenceReportQuery.data?.data ?? absenceReportQuery.data;

  return (
    <VFPageContainer className="overflow-hidden">
      {principal && (
        <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap">
          <VFTabs
            variant="pills"
            activeTabId={viewMode}
            onTabChange={(id) => setViewMode(id as 'requests' | 'absenceReport')}
            items={[
              {
                id: 'requests',
                label: tr('Leave Requests', 'अवकाश अनुरोध'),
                icon: <FileText className="h-3.5 w-3.5" />,
                badge: counts.pending || undefined,
              },
              {
                id: 'absenceReport',
                label: tr('Staff Absence Report', 'स्टाफ अनुपस्थिति रिपोर्ट'),
                icon: <Users className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
      )}

      {principal && viewMode === 'absenceReport' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <VFStatCard
              title={tr('Total Leave Days', 'कुल स्वीकृत अवकाश दिन')}
              value={String(absenceReport?.summary.total_leave_days ?? 0)}
              icon={<CalendarOff className="h-[18px] w-[18px]" />}
              accentColor="indigo"
            />
            <VFStatCard
              title={tr('Approved Requests', 'स्वीकृत आवेदन')}
              value={String(absenceReport?.summary.approved_count ?? 0)}
              icon={<Check className="h-[18px] w-[18px]" />}
              accentColor="emerald"
            />
            <VFStatCard
              title={tr('Pending Requests', 'लंबित आवेदन')}
              value={String(absenceReport?.summary.pending_count ?? 0)}
              icon={<Clock className="h-[18px] w-[18px]" />}
              accentColor="amber"
            />
            <VFStatCard
              title={tr('On Leave Today', 'आज अवकाश पर')}
              value={String(absenceReport?.summary.on_leave_today ?? 0)}
              icon={<UserX className="h-[18px] w-[18px]" />}
              accentColor="rose"
            />
          </div>

          <VFPageToolbar>
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
              <div className="w-[144px] shrink-0">
                <VFDatePicker
                  size="sm"
                  placeholder={tr('Start date', 'आरंभ तिथि')}
                  value={reportStart}
                  onChange={(e) => setReportStart(e.target.value)}
                />
              </div>
              <div className="w-[144px] shrink-0">
                <VFDatePicker
                  size="sm"
                  placeholder={tr('End date', 'अंत तिथि')}
                  value={reportEnd}
                  onChange={(e) => setReportEnd(e.target.value)}
                />
              </div>
              <div className="w-40 shrink-0">
                <VFSelect
                  size="sm"
                  value={reportDept}
                  placeholder={tr('All Departments', 'सभी विभाग')}
                  options={[
                    { value: '', label: tr('All Departments', 'सभी विभाग') },
                    ...(absenceReport?.departments ?? []).map((dept) => ({ value: dept, label: dept })),
                  ]}
                  onChange={(e) => setReportDept(String(e.target.value))}
                />
              </div>
              <div className="w-36 shrink-0">
                <VFSelect
                  size="sm"
                  value={reportStatus}
                  placeholder={tr('All Statuses', 'सभी स्थिति')}
                  options={[
                    { value: '', label: tr('All Statuses', 'सभी स्थिति') },
                    { value: 'approved', label: labels.approved },
                    { value: 'pending', label: labels.pending },
                    { value: 'rejected', label: labels.rejected },
                  ]}
                  onChange={(e) => setReportStatus(String(e.target.value))}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                disabled={absenceReportQuery.isFetching}
                onClick={() => void absenceReportQuery.refetch()}
              >
                {tr('Refresh', 'रीफ़्रेश')}
              </VFButton>
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                isLoading={isExportingCsv}
                onClick={() => void handleExportCsv()}
              >
                {tr('Export CSV', 'CSV डाउनलोड')}
              </VFButton>
            </div>
          </VFPageToolbar>

          <VFCard
            className="flex-1 min-h-0 flex flex-col rounded-[4px] border-border/80 bg-card shadow-xs"
            bodyClassName="p-3 flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {absenceReportQuery.isPending ? (
              <VFLoadingTable rows={5} cols={6} />
            ) : absenceReportQuery.isError ? (
              <div
                role="alert"
                className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
              >
                {tr('Could not load staff absence report.', 'स्टाफ अनुपस्थिति रिपोर्ट लोड नहीं हो सकी।')}
              </div>
            ) : (absenceReport?.staff_summary.length ?? 0) === 0 ? (
              <VFEmptyState
                compact
                title={tr('No absence records', 'कोई अनुपस्थिति रिकॉर्ड नहीं')}
                description={tr('No matching staff leave records found.', 'कोई मिलता-जुलता स्टाफ रिकॉर्ड नहीं मिला।')}
              />
            ) : (
              <VFTable className="flex-1" containerClassName="border-0 rounded-none shadow-none" maxHeight="100%">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Emp Code', 'कोड')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Staff Name', 'स्टाफ नाम')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Department', 'विभाग')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Leave Days', 'अवकाश दिन')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{labels.approved}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{labels.pending}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{labels.rejected}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Details', 'विवरण')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {(absenceReport?.staff_summary ?? []).map((row) => (
                    <VFTableRow key={row.staff_id ?? row.employee_code}>
                      <VFTableCell className="font-mono text-xs">{row.employee_code}</VFTableCell>
                      <VFTableCell>
                        <div className="text-xs font-semibold text-foreground">{row.staff_name}</div>
                        <div className="text-[11px] text-muted-foreground">{row.designation_title}</div>
                      </VFTableCell>
                      <VFTableCell className="text-xs">{row.department_name}</VFTableCell>
                      <VFTableCell align="center" className="font-mono font-bold text-xs">
                        {row.total_leave_days}
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="success" className="rounded-[4px] text-[11px] font-mono">
                          {row.approved_count}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="warning" className="rounded-[4px] text-[11px] font-mono">
                          {row.pending_count}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="danger" className="rounded-[4px] text-[11px] font-mono">
                          {row.rejected_count}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFButton
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-7 w-7 rounded-[4px]"
                          aria-label={tr(`View leave details for ${row.staff_name}`, `${row.staff_name} का विवरण देखें`)}
                          onClick={() => setSelectedStaffRow(row)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </VFButton>
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>

          <VFDrawer
            isOpen={Boolean(selectedStaffRow)}
            onClose={() => setSelectedStaffRow(null)}
            title={selectedStaffRow?.staff_name ?? ''}
            description={
              selectedStaffRow ? `${selectedStaffRow.employee_code} · ${selectedStaffRow.department_name}` : ''
            }
            className="max-w-lg"
            bodyClassName="p-4 space-y-2.5"
          >
            {selectedStaffRow?.leaves.length === 0 ? (
              <VFEmptyState
                compact
                title={tr('No leave records', 'कोई अवकाश नहीं')}
                description={tr('No leaves recorded in this range.', 'इस अवधि में कोई अवकाश दर्ज नहीं है।')}
              />
            ) : (
              selectedStaffRow?.leaves.map((lv) => (
                <div key={lv.id} className="rounded-[4px] border border-border bg-card p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{lv.leave_type}</span>
                    <VFBadge
                      variant={
                        lv.status === 'approved'
                          ? 'success'
                          : lv.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                      }
                      className="rounded-[4px] text-[11px]"
                    >
                      {labels[lv.status]}
                    </VFBadge>
                  </div>
                  <p className="text-[11px] font-mono text-muted-foreground">
                    {lv.from_date} – {lv.to_date} ({lv.days_count} {tr('days', 'दिन')})
                  </p>
                  <p className="text-xs text-foreground">{lv.reason}</p>
                  {lv.remarks && (
                    <p className="text-[11px] text-muted-foreground bg-slate-50 border border-border rounded-[4px] px-2 py-1">
                      {lv.remarks}
                    </p>
                  )}
                </div>
              ))
            )}
          </VFDrawer>
        </div>
      ) : (
        <>
          <VFPageToolbar>
            <VFTabs
              variant="pills"
              activeTabId={activeTab}
              onTabChange={(id) => setActiveTab(id as StatusTab)}
              items={[
                { id: 'all', label: tr('All', 'सभी'), badge: counts.all },
                { id: 'pending', label: labels.pending, badge: counts.pending },
                { id: 'approved', label: labels.approved, badge: counts.approved },
                { id: 'rejected', label: labels.rejected, badge: counts.rejected },
              ]}
            />

            <div className="flex items-center gap-2 shrink-0">
              <VFButton
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                disabled={rows.isFetching}
                onClick={() => void rows.refetch()}
              >
                {tr('Refresh', 'रीफ़्रेश')}
              </VFButton>
              {canApply && (
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px] font-bold"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setIsApplyOpen(true)}
                >
                  {tr('Apply Leave', 'अवकाश आवेदन')}
                </VFButton>
              )}
            </div>
          </VFPageToolbar>

          {/* Scrollable Leave List */}
          <VFCard
            className="flex-1 min-h-0 flex flex-col rounded-[4px] border-border/80 bg-card shadow-xs"
            bodyClassName="p-3 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden"
          >
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2.5">
              {rows.isError ? (
                <div
                  role="alert"
                  className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
                >
                  {tr('Could not load leave requests.', 'आवेदन लोड नहीं हो सके।')}
                </div>
              ) : rows.isPending ? (
                <VFLoadingTable rows={4} cols={3} />
              ) : filtered.length === 0 ? (
                <VFEmptyState
                  compact
                  title={tr('No leave requests', 'कोई अवकाश आवेदन नहीं')}
                  description={
                    principal && !canApply
                      ? tr('No matching staff leave requests right now.', 'अभी कोई मिलता-जुलता आवेदन नहीं है।')
                      : tr('Click Apply Leave to submit a new request.', 'नया आवेदन जमा करने के लिए अवकाश आवेदन दबाएं।')
                  }
                />
              ) : (
                filtered.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-[4px] border border-border bg-white p-3.5 space-y-2.5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-black text-foreground truncate">{row.name}</p>
                        <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                          {row.start} – {row.end}
                          {row.days_count ? ` (${row.days_count} ${tr('days', 'दिन')})` : ''}
                        </p>
                      </div>
                      <VFBadge
                        variant={
                          row.status === 'approved'
                            ? 'success'
                            : row.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                        className="rounded-[4px] text-[11px] font-bold shrink-0"
                      >
                        {labels[row.status]}
                      </VFBadge>
                    </div>

                    <p className="text-xs text-foreground break-words leading-relaxed">{row.reason}</p>

                    {row.remarks && (
                      <p className="text-[11px] text-muted-foreground bg-slate-50 border border-border rounded-[4px] px-2.5 py-1.5 break-words">
                        <strong className="text-foreground">{tr('Note:', 'टिप्पणी:')}</strong> {row.remarks}
                      </p>
                    )}

                    {principal && row.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/70">
                        <div className="flex-1 min-w-[180px]">
                          <VFInput
                            className="h-8 text-xs"
                            placeholder={tr('Optional decision note', 'वैकल्पिक टिप्पणी')}
                            maxLength={255}
                            value={remarksMap[row.id] ?? ''}
                            onChange={(e) =>
                              setRemarksMap((prev) => ({ ...prev, [row.id]: e.target.value }))
                            }
                          />
                        </div>
                        <VFButton
                          size="sm"
                          className="rounded-[4px] font-bold"
                          disabled={save.isPending}
                          onClick={() => setDecisionTarget({ row, status: 'approved' })}
                        >
                          {tr('Approve', 'स्वीकार करें')}
                        </VFButton>
                        <VFButton
                          size="sm"
                          variant="danger"
                          className="rounded-[4px] font-bold"
                          disabled={save.isPending}
                          onClick={() => setDecisionTarget({ row, status: 'rejected' })}
                        >
                          {tr('Reject', 'अस्वीकार करें')}
                        </VFButton>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </VFCard>
        </>
      )}

      {/* Apply Leave Drawer — Clean Authentic Formal Letter */}
      {canApply && (
        <VFDrawer
          isOpen={isApplyOpen}
          onClose={() => {
            if (!save.isPending) setIsApplyOpen(false);
          }}
          title={tr('Leave Application', 'अवकाश आवेदन पत्र')}
          description={tr(
            'Choose your leave dates and write your reason inside the formatted letter below.',
            'अवकाश तिथियाँ चुनें और नीचे पत्र में अपना कारण लिखें।'
          )}
          className="max-w-2xl"
          bodyClassName="p-5 sm:p-6 bg-slate-100/70"
          footerActions={
            <div className="flex items-center justify-between gap-3 w-full">
              <div className="text-xs font-semibold text-slate-700 font-mono">
                {dayCount > 0
                  ? `${dayCount} ${dayCount === 1 ? tr('day', 'दिन') : tr('days', 'दिन')}`
                  : tr('Select valid dates', 'मान्य तिथियाँ चुनें')}
              </div>
              <div className="flex items-center gap-2.5">
                <VFButton
                  variant="outline"
                  size="sm"
                  className="rounded-[4px]"
                  onClick={() => setIsApplyOpen(false)}
                >
                  {tr('Cancel', 'रद्द करें')}
                </VFButton>
                <VFButton
                  size="sm"
                  className="rounded-[4px] font-bold"
                  disabled={!start || !end || !reason.trim() || dayCount <= 0}
                  isLoading={save.isPending}
                  onClick={handleApply}
                >
                  {tr('Submit Application', 'आवेदन जमा करें')}
                </VFButton>
              </div>
            </div>
          }
        >
          <form onSubmit={handleApply}>
            <div className="rounded-[4px] border border-border bg-white px-7 py-7 shadow-sm space-y-6 text-sm leading-7 text-slate-800">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="space-y-0.5 leading-snug">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {tr('To,', 'सेवा में,')}
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {tr('The Principal', 'प्रधानाचार्य महोदय / महोदया')}
                  </p>
                  <p className="text-sm text-slate-700">{schoolName}</p>
                  {branchLocation && <p className="text-xs text-slate-600">{branchLocation}</p>}
                </div>

                <div className="text-right space-y-0.5 shrink-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tr('Date', 'दिनांक')}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 font-mono">{todayDisplay}</p>
                </div>
              </div>

              <div className="border-b border-slate-200 pb-3.5 space-y-3">
                <p className="text-sm text-slate-900 leading-snug">
                  <span className="font-bold">{tr('Subject: ', 'विषय: ')}</span>
                  <span className="font-semibold">
                    {tr(
                      `Application for Leave (${formatLetterDate(start)} – ${formatLetterDate(end)})`,
                      `अवकाश हेतु आवेदन (${formatLetterDate(start)} – ${formatLetterDate(end)})`
                    )}
                  </span>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <VFDatePicker
                    label={tr('From Date', 'आरंभ तिथि')}
                    required
                    placeholder={tr('Select start date', 'आरंभ तिथि चुनें')}
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                  <VFDatePicker
                    label={tr('Through Date', 'अंत तिथि')}
                    required
                    placeholder={tr('Select end date', 'अंत तिथि चुनें')}
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-4">
                <p className="font-semibold text-slate-900">
                  {tr("Respected Sir / Ma'am,", 'महोदय / महोदया,')}
                </p>

                <p className="text-slate-700">
                  {tr(
                    `I, ${applicantName}, would like to formally request leave of absence from `,
                    `सविनय निवेदन है कि मैं, ${applicantName}, `
                  )}
                  <span className="font-semibold text-slate-900 font-mono">{formatLetterDate(start)}</span>
                  {tr(' through ', ' से ')}
                  <span className="font-semibold text-slate-900 font-mono">{formatLetterDate(end)}</span>
                  {dayCount > 0
                    ? tr(` (${dayCount} ${dayCount === 1 ? 'day' : 'days'})`, ` (${dayCount} दिन)`)
                    : ''}
                  {tr(' for the following reason:', ' तक निम्न कारण से अवकाश चाहता/चाहती हूँ:')}
                </p>

                <VFTextarea
                  required
                  maxLength={500}
                  rows={4}
                  className="text-sm leading-relaxed text-slate-900 placeholder:text-slate-400"
                  placeholder={tr(
                    'Write your reason clearly (e.g., attending a family ceremony, medical consultation, urgent personal work)…',
                    'अपना कारण स्पष्ट रूप से लिखें…'
                  )}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />

                <p className="text-slate-700">
                  {tr(
                    'I kindly request you to approve my leave for the specified period. I will ensure that all assigned classes and duties are properly coordinated during my absence.',
                    'अतः आपसे विनम्र अनुरोध है कि उपरोक्त अवधि हेतु मेरा अवकाश स्वीकृत करने की कृपा करें। अनुपस्थिति के दौरान मैं अपनी कक्षाओं एवं दायित्वों का उचित समन्वय सुनिश्चित करूँगा/करूँगी।'
                  )}
                </p>
              </div>

              <div className="pt-5 border-t border-slate-200 space-y-1">
                <p className="text-sm text-slate-600">{tr('Yours sincerely,', 'भवदीय,')}</p>
                <p className="text-base font-black text-slate-900 leading-tight pt-1">{applicantName}</p>
                <p className="text-xs font-medium text-slate-600">
                  {applicantRole} · {schoolName}
                </p>
              </div>
            </div>
          </form>
        </VFDrawer>
      )}

      {/* Principal Decision Confirm Dialog */}
      <VFConfirmDialog
        isOpen={Boolean(decisionTarget)}
        onClose={() => {
          if (!save.isPending) setDecisionTarget(null);
        }}
        onConfirm={() => {
          if (!decisionTarget) return;
          save.mutate({
            path: `${decisionTarget.row.id}/decision/`,
            data: {
              status: decisionTarget.status,
              remarks: (remarksMap[decisionTarget.row.id] ?? '').trim(),
            },
          });
        }}
        variant={decisionTarget?.status === 'rejected' ? 'danger' : 'primary'}
        isLoading={save.isPending}
        title={
          decisionTarget?.status === 'approved'
            ? tr('Approve Leave Request?', 'अवकाश स्वीकार करें?')
            : tr('Reject Leave Request?', 'अवकाश अस्वीकार करें?')
        }
        description={
          decisionTarget
            ? `${decisionTarget.row.name} · ${decisionTarget.row.start} – ${decisionTarget.row.end}`
            : ''
        }
        confirmLabel={
          decisionTarget?.status === 'approved'
            ? tr('Approve', 'स्वीकार करें')
            : tr('Reject', 'अस्वीकार करें')
        }
        cancelLabel={tr('Cancel', 'रद्द करें')}
      />
    </VFPageContainer>
  );
}
