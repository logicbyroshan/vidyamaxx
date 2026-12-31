import { useEffect, useMemo, useState } from 'react';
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
  cn,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  CalendarOff,
  Check,
  Clock,
  Download,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { showCompletionModal, showErrorModal, showRejectionModal } from '../lib/actionModal';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { ROLES, getEffectiveRoles, getUserTypeLabel } from '@vidyafloww/constants';
import { LeaveAllotmentPanel } from '../components/staff/LeaveAllotmentPanel';

type RequestRow = {
  id: string;
  name: string;
  start: string;
  end: string;
  days_count?: number;
  covered_count?: number;
  affected_count?: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  remarks: string;
};

type AffectedSlot = {
  date: string;
  day_of_week: string;
  timetable_entry_id: string | null;
  period_number: number;
  time_label: string;
  class_section_label: string;
  subject_name: string;
  room_label: string;
  assigned_substitution: {
    id: string;
    substitute_staff_id: string | null;
    substitute_teacher_name: string;
    status: string;
  } | null;
};

type CandidateStaff = {
  id: string;
  full_name: string;
  employee_code: string;
  designation_title: string;
  busy_slots: string[];
};

type AffectedClassesPayload = {
  leave_id: string;
  teacher_name: string;
  start: string;
  end: string;
  status: 'pending' | 'approved' | 'rejected';
  slots: AffectedSlot[];
  available_staff: CandidateStaff[];
};

type ManualCoverDraft = {
  key: string;
  date: string;
  class_section_label: string;
  period_number: string;
  subject_name: string;
  substitute_staff_id: string;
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
const slotKey = (slot: AffectedSlot) =>
  `${slot.date}:${slot.timetable_entry_id ?? `${slot.class_section_label}:${slot.period_number}`}`;

export default function Leave() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const hasDivisionAccess = useGlobalStore((s) => s.hasDivisionAccess);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const isExec = effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE);
  const hasHrAccess =
    hasDivisionAccess('hr', 'view') ||
    hasDivisionAccess('staff_hr', 'view') ||
    hasDivisionAccess('hr', 'approve') ||
    hasDivisionAccess('staff_hr', 'approve');
  const scope = [membership?.id, membership?.school_id, branch, membership?.user_type].join('/');
  return membership?.school_id ? (
    <Requests
      key={scope}
      scope={scope}
      principal={
        effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
        effectiveRoles.includes(ROLES.PRINCIPAL) ||
        (isExec && hasHrAccess)
      }
      canApply={
        effectiveRoles.includes(ROLES.TEACHER) ||
        isExec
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

  const [viewMode, setViewMode] = useState<'requests' | 'absenceReport' | 'allotments' | 'myAttendance'>('requests');
  const [activeTab, setActiveTab] = useState<StatusTab>('all');

  const myAttQuery = useQuery({
    queryKey: ['my-staff-attendance', scope],
    enabled: !principal && canApply,
    queryFn: async () => {
      const res = await apiClient.get<{
        staff_linked: boolean;
        summary: { total: number; present: number; late: number; half_day: number; leave: number; absent: number };
        records: Array<{ id: string; attendance_date: string; status: string; check_in_time: string; check_out_time: string; remarks: string }>;
      }>('/api/v1/staff/my-attendance/');
      return res.data;
    },
  });
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [decisionTarget, setDecisionTarget] = useState<{
    row: RequestRow;
    status: 'approved' | 'rejected';
  } | null>(null);

  // Class Cover / Substitute Teacher Drawer state
  const [coverLeaveRow, setCoverLeaveRow] = useState<RequestRow | null>(null);
  const [coverSelections, setCoverSelections] = useState<Record<string, string>>({});
  const [bulkSubstituteId, setBulkSubstituteId] = useState('');
  const [manualCovers, setManualCovers] = useState<ManualCoverDraft[]>([]);
  const [coverRemarks, setCoverRemarks] = useState('');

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

  const affectedQuery = useQuery({
    queryKey: ['staff-leave-affected', scope, coverLeaveRow?.id],
    enabled: Boolean(coverLeaveRow?.id),
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<AffectedClassesPayload>(
          `${url}${coverLeaveRow!.id}/affected-classes/`,
          { signal }
        )
      ).data,
  });

  // Seed existing cover selections when affected classes load
  useEffect(() => {
    if (!affectedQuery.data) return;
    const next: Record<string, string> = {};
    for (const slot of affectedQuery.data.slots) {
      if (slot.assigned_substitution?.substitute_staff_id) {
        next[slotKey(slot)] = slot.assigned_substitution.substitute_staff_id;
      }
    }
    setCoverSelections(next);
  }, [affectedQuery.data]);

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

  const openCoverDrawer = (row: RequestRow) => {
    setCoverLeaveRow(row);
    setCoverSelections({});
    setBulkSubstituteId('');
    setManualCovers([]);
    setCoverRemarks(remarksMap[row.id] ?? '');
  };

  const closeCoverDrawer = () => {
    if (save.isPending || assignCoverMutation.isPending) return;
    setCoverLeaveRow(null);
    setManualCovers([]);
    setBulkSubstituteId('');
  };

  const buildAssignmentsPayload = () => {
    const slots = affectedQuery.data?.slots ?? [];
    const fromSlots = slots
      .filter((s) => Boolean(coverSelections[slotKey(s)]))
      .map((s) => ({
        date: s.date,
        timetable_entry_id: s.timetable_entry_id,
        class_section_label: s.class_section_label,
        period_number: s.period_number,
        subject_name: s.subject_name,
        substitute_staff_id: coverSelections[slotKey(s)],
      }));

    const fromManual = manualCovers
      .filter((m) => m.date && m.class_section_label.trim() && m.substitute_staff_id)
      .map((m) => ({
        date: m.date,
        timetable_entry_id: null,
        class_section_label: m.class_section_label.trim(),
        period_number: Number(m.period_number) || 1,
        subject_name: m.subject_name.trim() || 'Class Cover',
        substitute_staff_id: m.substitute_staff_id,
      }));

    return [...fromSlots, ...fromManual];
  };

  const save = useMutation({
    mutationFn: async ({ path, data }: { path: string; data: Record<string, unknown> }) => {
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
        const target = decisionTarget ?? (coverLeaveRow ? { row: coverLeaveRow, status: 'approved' as const } : null);
        const subsCount = Array.isArray(vars.data.substitutions) ? vars.data.substitutions.length : 0;
        setDecisionTarget(null);
        setCoverLeaveRow(null);
        setManualCovers([]);
        setBulkSubstituteId('');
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
            description:
              subsCount > 0
                ? tr(
                    `Leave approved and ${subsCount} class cover slip(s) assigned in Timetable.`,
                    `अवकाश स्वीकृत हुआ और ${subsCount} कक्षा प्रतिस्थापन सहेजे गए।`
                  )
                : tr(
                    'The leave request has been approved successfully.',
                    'अवकाश आवेदन सफलतापूर्वक स्वीकृत हो गया है।'
                  ),
            details: target
              ? [
                  { label: tr('Applicant', 'आवेदक'), value: target.row.name || target.row.id.slice(0, 8) },
                  { label: tr('Dates', 'तिथियाँ'), value: `${target.row.start} → ${target.row.end}`, mono: true },
                  ...(subsCount > 0
                    ? [{ label: tr('Classes Handed Over', 'सौंपी गई कक्षाएँ'), value: String(subsCount), mono: true }]
                    : []),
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
      void cache.invalidateQueries({ queryKey: ['staff-leave-affected', scope] });
    },
  });

  const assignCoverMutation = useMutation({
    mutationFn: async ({
      leaveId,
      assignments,
    }: {
      leaveId: string;
      assignments: ReturnType<typeof buildAssignmentsPayload>;
    }) => {
      return (
        await apiClient.post<{ assigned_count: number }>(`${url}${leaveId}/assign-cover/`, {
          assignments,
        })
      ).data;
    },
    onSuccess: (res) => {
      showToast({ type: 'success', title: tr(
          `${res.assigned_count} class cover assignment(s) saved.`,
          `${res.assigned_count} कक्षा प्रतिस्थापन सहेजे गए।`
        ) });
      setManualCovers([]);
      void cache.invalidateQueries({ queryKey });
      void cache.invalidateQueries({ queryKey: ['staff-leave-affected', scope] });
      setCoverLeaveRow(null);
    },
    onError: (err) => {
      showToast({ type: 'error', title: err instanceof Error
          ? err.message
          : tr('Could not save class cover assignments.', 'कक्षा प्रतिस्थापन सहेजा नहीं जा सका।') });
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

  const handleApplyBulkSubstitute = () => {
    if (!bulkSubstituteId || !affectedQuery.data) return;
    const next: Record<string, string> = { ...coverSelections };
    for (const slot of affectedQuery.data.slots) {
      next[slotKey(slot)] = bulkSubstituteId;
    }
    setCoverSelections(next);
  };

  const handleAddManualCover = () => {
    if (!coverLeaveRow) return;
    setManualCovers((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${prev.length}`,
        date: coverLeaveRow.start,
        class_section_label: '',
        period_number: '1',
        subject_name: '',
        substitute_staff_id: bulkSubstituteId || '',
      },
    ]);
  };

  const handleSaveCoverOnly = () => {
    if (!coverLeaveRow) return;
    const assignments = buildAssignmentsPayload();
    if (assignments.length === 0) {
      showToast({ type: 'error', title: tr('Select at least one substitute teacher.', 'कम से कम एक वैकल्पिक शिक्षक चुनें।') });
      return;
    }
    assignCoverMutation.mutate({ leaveId: coverLeaveRow.id, assignments });
  };

  const handleApproveWithCover = () => {
    if (!coverLeaveRow) return;
    const assignments = buildAssignmentsPayload();
    save.mutate({
      path: `${coverLeaveRow.id}/decision/`,
      data: {
        status: 'approved',
        remarks: coverRemarks.trim(),
        substitutions: assignments,
      },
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
      showToast({ type: 'error', title: tr('Could not export CSV.', 'CSV निर्यात विफल रहा।') });
    } finally {
      setIsExportingCsv(false);
    }
  };

  const absenceReport = absenceReportQuery.data?.data ?? absenceReportQuery.data;
  const affectedSlots = affectedQuery.data?.slots ?? [];
  const candidateStaff = affectedQuery.data?.available_staff ?? [];
  const assignedInDrawerCount = buildAssignmentsPayload().length;

  return (
    <VFPageContainer className="overflow-hidden">
      {principal && (
        <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap">
          <VFTabs
            variant="pills"
            activeTabId={viewMode}
            onTabChange={(id) => setViewMode(id as 'requests' | 'absenceReport' | 'allotments')}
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
              {
                id: 'allotments',
                label: tr('Leave Allotments', 'अवकाश आवंटन'),
                icon: <CalendarOff className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
      )}

      {!principal && canApply && (
        <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap">
          <VFTabs
            variant="pills"
            activeTabId={viewMode === 'myAttendance' ? 'myAttendance' : 'requests'}
            onTabChange={(id) => setViewMode(id as 'requests' | 'myAttendance')}
            items={[
              {
                id: 'requests',
                label: tr('My Leave Applications', 'मेरे अवकाश आवेदन'),
                icon: <CalendarOff className="h-3.5 w-3.5" />,
                badge: counts.pending || undefined,
              },
              {
                id: 'myAttendance',
                label: tr('My Attendance Log', 'मेरी उपस्थिति'),
                icon: <UserCheck className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
      )}

      {!principal && canApply && viewMode === 'myAttendance' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
            <VFStatCard
              title={tr('Present Days', 'उपस्थित दिन')}
              value={String((myAttQuery.data?.summary.present ?? 0) + (myAttQuery.data?.summary.late ?? 0) + (myAttQuery.data?.summary.half_day ?? 0))}
              icon={<UserCheck className="h-[18px] w-[18px]" />}
              accentColor="none"
              isLoading={myAttQuery.isPending}
            />
            <VFStatCard
              title={tr('Late Arrivals', 'देर से आगमन')}
              value={String(myAttQuery.data?.summary.late ?? 0)}
              icon={<Clock className="h-[18px] w-[18px]" />}
              accentColor="none"
              isLoading={myAttQuery.isPending}
            />
            <VFStatCard
              title={tr('On Leave', 'अवकाश')}
              value={String(myAttQuery.data?.summary.leave ?? 0)}
              icon={<CalendarOff className="h-[18px] w-[18px]" />}
              accentColor="none"
              isLoading={myAttQuery.isPending}
            />
            <VFStatCard
              title={tr('Absent Days', 'अनुपस्थित दिन')}
              value={String(myAttQuery.data?.summary.absent ?? 0)}
              icon={<UserX className="h-[18px] w-[18px]" />}
              accentColor="none"
              isLoading={myAttQuery.isPending}
            />
          </div>
          <VFTable containerClassName="flex-1 min-h-0">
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
              {(myAttQuery.data?.records ?? []).length === 0 ? (
                <VFTableRow>
                  <VFTableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                    {tr('No personal attendance records logged yet.', 'अभी कोई व्यक्तिगत उपस्थिति दर्ज नहीं है।')}
                  </VFTableCell>
                </VFTableRow>
              ) : (
                (myAttQuery.data?.records ?? []).map((rec) => (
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
      ) : principal && viewMode === 'allotments' ? (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          <LeaveAllotmentPanel />
        </div>
      ) : principal && viewMode === 'absenceReport' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
            <VFStatCard
              title={tr('Total Leave Days', 'कुल स्वीकृत अवकाश दिन')}
              value={String(absenceReport?.summary.total_leave_days ?? 0)}
              icon={<CalendarOff className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={tr('Approved Requests', 'स्वीकृत आवेदन')}
              value={String(absenceReport?.summary.approved_count ?? 0)}
              icon={<Check className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={tr('Pending Requests', 'लंबित आवेदन')}
              value={String(absenceReport?.summary.pending_count ?? 0)}
              icon={<Clock className="h-[18px] w-[18px]" />}
              accentColor="none"
            />
            <VFStatCard
              title={tr('On Leave Today', 'आज अवकाश पर')}
              value={String(absenceReport?.summary.on_leave_today ?? 0)}
              icon={<UserX className="h-[18px] w-[18px]" />}
              accentColor="none"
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
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                disabled={absenceReportQuery.isFetching}
                onClick={() => void absenceReportQuery.refetch()}
              >
                {tr('Refresh', 'रीफ़्रेश')}
              </VFButton>
              <VFButton
                variant="outline"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                isLoading={isExportingCsv}
                onClick={() => void handleExportCsv()}
              >
                {tr('Export CSV', 'CSV डाउनलोड')}
              </VFButton>
            </div>
          </VFPageToolbar>

          <VFCard
            className="flex-1 min-h-0 flex flex-col rounded-[4px] border-border bg-card shadow-xs"
            bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {absenceReportQuery.isPending ? (
              <div className="p-2"><VFLoadingTable rows={5} cols={6} /></div>
            ) : absenceReportQuery.isError ? (
              <div
                role="alert"
                className="m-2 flex items-center justify-between gap-2 rounded-[4px] border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
              >
                <span>{tr('Could not load staff absence report.', 'स्टाफ अनुपस्थिति रिपोर्ट लोड नहीं हो सकी।')}</span>
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs bg-white"
                  leftIcon={<RefreshCw className="h-3 w-3" />}
                  onClick={() => void absenceReportQuery.refetch()}
                >
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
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
                    <VFTableHeaderCell>{tr('Designation', 'पद')}</VFTableHeaderCell>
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
                      <VFTableCell className="text-xs font-semibold text-foreground">{row.staff_name}</VFTableCell>
                      <VFTableCell className="text-xs text-muted-foreground">{row.designation_title || '—'}</VFTableCell>
                      <VFTableCell className="text-xs">{row.department_name}</VFTableCell>
                      <VFTableCell align="center" className="font-mono font-bold text-xs">
                        {row.total_leave_days}
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="success" className="font-mono">{row.approved_count}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="warning" className="font-mono">{row.pending_count}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="danger" className="font-mono">{row.rejected_count}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFButton
                          type="button"
                          size="icon"
                          variant="outline"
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
            bodyClassName="p-2 space-y-2"
          >
            {selectedStaffRow?.leaves.length === 0 ? (
              <VFEmptyState
                compact
                title={tr('No leave records', 'कोई अवकाश नहीं')}
                description={tr('No leaves recorded in this range.', 'इस अवधि में कोई अवकाश दर्ज नहीं है।')}
              />
            ) : (
              selectedStaffRow?.leaves.map((lv) => (
                <div key={lv.id} className="rounded-[4px] border border-border bg-card p-2 space-y-1">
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
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Connected Folder-Tab Bar + Actions */}
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border shrink-0">
            <div role="tablist" aria-label={tr('Leave Request Status', 'अवकाश स्थिति')} className="flex items-end gap-1">
              {(
                [
                  { id: 'all', label: tr('All', 'सभी'), count: counts.all },
                  { id: 'pending', label: labels.pending, count: counts.pending },
                  { id: 'approved', label: labels.approved, count: counts.approved },
                  { id: 'rejected', label: labels.rejected, count: counts.rejected },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'relative -mb-px flex items-center gap-1.5 h-8 px-3 rounded-t-[4px] border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer',
                      active
                        ? 'bg-white border-border border-b-white text-slate-950'
                        : 'bg-slate-100/80 border-transparent text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] leading-none border',
                        active
                          ? 'bg-orange-50 text-orange-900 border-orange-300'
                          : 'bg-white text-slate-600 border-slate-300'
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pb-1 shrink-0">
              <VFButton
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                disabled={rows.isFetching}
                onClick={() => void rows.refetch()}
              >
                {tr('Refresh', 'रीफ़्रेश')}
              </VFButton>
              {canApply && (
                <VFButton
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setIsApplyOpen(true)}
                >
                  {tr('Apply Leave', 'अवकाश आवेदन')}
                </VFButton>
              )}
            </div>
          </div>

          {/* Connected Scrollable Leave Requests Panel */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar bg-white border border-t-0 border-border rounded-b-[4px] p-2 space-y-2">
            {rows.isError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-[4px] border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
              >
                <span>{tr('Could not load leave requests.', 'आवेदन लोड नहीं हो सके।')}</span>
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs bg-white"
                  leftIcon={<RefreshCw className="h-3 w-3" />}
                  onClick={() => void rows.refetch()}
                >
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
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
              filtered.map((row) => {
                const affectedCount = row.affected_count ?? 0;
                const coveredCount = row.covered_count ?? 0;
                const needsCover = row.status !== 'rejected' && affectedCount > 0 && coveredCount < affectedCount;

                return (
                  <div
                    key={row.id}
                    className="rounded-[4px] border border-border bg-slate-50/40 p-2 space-y-2 hover:border-slate-400 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <p className="text-sm font-extrabold text-slate-950 truncate">{row.name}</p>
                        <VFBadge variant="outline" className="font-mono">
                          {row.start} – {row.end}
                          {row.days_count ? ` · ${row.days_count}d` : ''}
                        </VFBadge>
                        {row.status !== 'rejected' && (affectedCount > 0 || coveredCount > 0) && (
                          <VFBadge variant={needsCover ? 'warning' : 'success'} className="font-mono gap-1">
                            <UserCheck className="h-3 w-3" />
                            {affectedCount > 0
                              ? tr(
                                  `${coveredCount}/${affectedCount} Classes Covered`,
                                  `${coveredCount}/${affectedCount} कक्षाएँ सौंपीं`
                                )
                              : tr(`${coveredCount} Cover Assigned`, `${coveredCount} प्रतिस्थापन तय`)}
                          </VFBadge>
                        )}
                      </div>

                      <VFBadge
                        variant={
                          row.status === 'approved'
                            ? 'success'
                            : row.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                        className="shrink-0"
                      >
                        {labels[row.status]}
                      </VFBadge>
                    </div>

                    <p className="text-xs text-slate-800 break-words leading-relaxed bg-white border border-border/70 rounded-[4px] p-2">
                      {row.reason}
                    </p>

                    {row.remarks && (
                      <p className="text-[11px] text-slate-700 bg-white border border-dashed border-slate-300 rounded-[4px] px-2 py-1 break-words">
                        <strong className="text-slate-950">{tr('Note:', 'टिप्पणी:')}</strong> {row.remarks}
                      </p>
                    )}

                    {/* Action Bar for Principal / Executive */}
                    {principal && row.status !== 'rejected' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/70">
                        {row.status === 'pending' && (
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
                        )}
                        <VFButton
                          size="sm"
                          variant="outline"
                          leftIcon={<UserCheck className="h-3.5 w-3.5 text-primary" />}
                          onClick={() => openCoverDrawer(row)}
                          className={row.status === 'approved' ? 'ml-auto' : undefined}
                        >
                          {row.status === 'pending'
                            ? tr('Assign Class Cover', 'कक्षा दूसरे को सौंपें')
                            : tr('Manage Class Cover', 'कक्षा प्रतिस्थापन प्रबंधित करें')}
                        </VFButton>
                        {row.status === 'pending' && (
                          <>
                            <VFButton
                              size="sm"
                              disabled={save.isPending}
                              onClick={() => openCoverDrawer(row)}
                            >
                              {tr('Approve', 'स्वीकार करें')}
                            </VFButton>
                            <VFButton
                              size="sm"
                              variant="danger"
                              disabled={save.isPending}
                              onClick={() => setDecisionTarget({ row, status: 'rejected' })}
                            >
                              {tr('Reject', 'अस्वीकार करें')}
                            </VFButton>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Assign Class Cover / Approve with Substitute Teacher Drawer */}
      <VFDrawer
        isOpen={Boolean(coverLeaveRow)}
        onClose={closeCoverDrawer}
        title={
          coverLeaveRow?.status === 'pending'
            ? tr('Approve Leave & Assign Class Cover', 'अवकाश स्वीकृति व कक्षा प्रतिस्थापन')
            : tr('Assign Substitute Teachers', 'वैकल्पिक शिक्षक नियुक्त करें')
        }
        description={
          coverLeaveRow
            ? `${coverLeaveRow.name} · ${coverLeaveRow.start} – ${coverLeaveRow.end}`
            : ''
        }
        className="max-w-2xl"
        bodyClassName="p-2 space-y-2 bg-slate-50/70"
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full flex-wrap">
            <span className="text-[11px] font-mono font-bold text-slate-700">
              {tr(`${assignedInDrawerCount} class cover(s) selected`, `${assignedInDrawerCount} कक्षा प्रतिस्थापन चयनित`)}
            </span>
            <div className="flex items-center gap-2">
              <VFButton
                variant="outline"
                size="sm"
                disabled={save.isPending || assignCoverMutation.isPending}
                onClick={closeCoverDrawer}
              >
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              {coverLeaveRow?.status === 'approved' ? (
                <VFButton
                  size="sm"
                  isLoading={assignCoverMutation.isPending}
                  onClick={handleSaveCoverOnly}
                  leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                >
                  {tr('Save Class Cover', 'प्रतिस्थापन सहेजें')}
                </VFButton>
              ) : (
                <>
                  {assignedInDrawerCount > 0 && (
                    <VFButton
                      variant="outline"
                      size="sm"
                      isLoading={assignCoverMutation.isPending}
                      onClick={handleSaveCoverOnly}
                    >
                      {tr('Save Cover Only', 'केवल प्रतिस्थापन सहेजें')}
                    </VFButton>
                  )}
                  <VFButton
                    size="sm"
                    isLoading={save.isPending}
                    onClick={handleApproveWithCover}
                    leftIcon={<Check className="h-3.5 w-3.5" />}
                  >
                    {assignedInDrawerCount > 0
                      ? tr('Approve & Assign Cover', 'स्वीकार कर कक्षा सौंपें')
                      : tr('Approve Leave', 'अवकाश स्वीकार करें')}
                  </VFButton>
                </>
              )}
            </div>
          </div>
        }
      >
        {/* Quick Bulk Substitute Bar */}
        {candidateStaff.length > 0 && (
          <div className="rounded-[4px] border border-border bg-white p-2 flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[200px]">
              <VFSelect
                size="sm"
                label={tr('Quick Assign All Classes To', 'सभी कक्षाएँ एक साथ सौंपें')}
                placeholder={tr('Choose substitute teacher...', 'वैकल्पिक शिक्षक चुनें...')}
                value={bulkSubstituteId}
                onChange={(e) => setBulkSubstituteId(String(e.target.value))}
                options={candidateStaff.map((s) => ({
                  value: s.id,
                  label: `${s.full_name} (${s.employee_code})${s.designation_title ? ` · ${s.designation_title}` : ''}`,
                }))}
              />
            </div>
            <VFButton
              size="sm"
              variant="outline"
              disabled={!bulkSubstituteId || affectedSlots.length === 0}
              onClick={handleApplyBulkSubstitute}
            >
              {tr('Apply to All', 'सभी पर लागू करें')}
            </VFButton>
            <VFButton
              size="sm"
              variant="outline"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={handleAddManualCover}
            >
              {tr('Add Class', 'कक्षा जोड़ें')}
            </VFButton>
          </div>
        )}

        {/* Scheduled Affected Classes from Timetable */}
        <div className="rounded-[4px] border border-border bg-white overflow-hidden">
          <div className="p-2 bg-slate-100 border-b border-border flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
              {tr('Scheduled Classes During Leave', 'अवकाश अवधि की निर्धारित कक्षाएँ')}
            </span>
            <VFBadge variant="outline" className="font-mono">
              {affectedSlots.length} {tr('slots', 'पीरियड')}
            </VFBadge>
          </div>

          {affectedQuery.isPending ? (
            <div className="p-2">
              <VFLoadingTable rows={3} cols={3} />
            </div>
          ) : affectedQuery.isError ? (
            <div className="p-2 flex items-center justify-between gap-2 text-xs text-destructive">
              <span>{tr('Could not load affected timetable classes.', 'प्रभावित कक्षाएँ लोड नहीं हुईं।')}</span>
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs bg-white"
                leftIcon={<RefreshCw className="h-3 w-3" />}
                onClick={() => void affectedQuery.refetch()}
              >
                {tr('Retry', 'पुनः प्रयास')}
              </VFButton>
            </div>
          ) : affectedSlots.length === 0 ? (
            <div className="p-3 text-center space-y-1">
              <p className="text-xs font-bold text-slate-800">
                {tr('No scheduled timetable periods found for these dates.', 'इन तिथियों पर कोई निर्धारित कक्षा नहीं मिली।')}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {tr(
                  'You can still approve the leave or click "Add Class" to assign manual cover.',
                  'आप सीधे अवकाश स्वीकार कर सकते हैं या "कक्षा जोड़ें" से मैन्युअल प्रतिस्थापन बना सकते हैं।'
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {affectedSlots.map((slot) => {
                const key = slotKey(slot);
                const selectedId = coverSelections[key] ?? '';
                const conflictToken = `${slot.date}:${slot.period_number}`;
                const chosenStaff = candidateStaff.find((s) => s.id === selectedId);
                const hasConflict = Boolean(chosenStaff?.busy_slots.includes(conflictToken));

                return (
                  <div key={key} className="p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] font-bold text-slate-950">
                          {slot.date} ({slot.day_of_week.slice(0, 3)})
                        </span>
                        <VFBadge variant="outline" className="font-mono">
                          P{slot.period_number}
                        </VFBadge>
                        <VFBadge variant="primary">
                          {slot.class_section_label}
                        </VFBadge>
                      </div>
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {slot.subject_name}
                        {slot.time_label ? ` · ${slot.time_label}` : ''}
                      </p>
                      {hasConflict && (
                        <p className="text-[10.5px] font-semibold text-amber-800 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          {tr(
                            'Selected teacher already has another class in this period.',
                            'चयनित शिक्षक की इस पीरियड में पहले से दूसरी कक्षा है।'
                          )}
                        </p>
                      )}
                    </div>

                    <div className="w-full sm:w-64 shrink-0">
                      <VFSelect
                        size="sm"
                        placeholder={tr('Select substitute...', 'वैकल्पिक शिक्षक...')}
                        value={selectedId}
                        onChange={(e) =>
                          setCoverSelections((prev) => ({
                            ...prev,
                            [key]: String(e.target.value),
                          }))
                        }
                        options={[
                          { value: '', label: tr('— Leave Unassigned —', '— अनिर्धारित छोड़ें —') },
                          ...candidateStaff.map((s) => {
                            const busy = s.busy_slots.includes(conflictToken);
                            return {
                              value: s.id,
                              label: `${s.full_name}${busy ? ' (Busy)' : ' (Free)'}`,
                            };
                          }),
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Manual Additional Class Cover Rows */}
        {manualCovers.length > 0 && (
          <div className="rounded-[4px] border border-border bg-white overflow-hidden">
            <div className="p-2 bg-slate-100 border-b border-border flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800">
                {tr('Additional Manual Class Covers', 'अतिरिक्त मैन्युअल कक्षा प्रतिस्थापन')}
              </span>
            </div>
            <div className="p-2 space-y-2">
              {manualCovers.map((draft, idx) => (
                <div
                  key={draft.key}
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end pb-2 border-b border-dashed border-border last:border-0 last:pb-0"
                >
                  <VFDatePicker
                    size="sm"
                    label={tr('Date', 'तिथि')}
                    value={draft.date}
                    onChange={(e) =>
                      setManualCovers((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, date: e.target.value } : m))
                      )
                    }
                  />
                  <VFInput
                    label={tr('Class', 'कक्षा')}
                    placeholder="e.g. 10-A"
                    value={draft.class_section_label}
                    onChange={(e) =>
                      setManualCovers((prev) =>
                        prev.map((m, i) =>
                          i === idx ? { ...m, class_section_label: e.target.value } : m
                        )
                      )
                    }
                  />
                  <VFInput
                    label={tr('Period', 'पीरियड')}
                    type="number"
                    min={1}
                    max={12}
                    value={draft.period_number}
                    onChange={(e) =>
                      setManualCovers((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, period_number: e.target.value } : m))
                      )
                    }
                  />
                  <VFInput
                    label={tr('Subject', 'विषय')}
                    placeholder="Maths"
                    value={draft.subject_name}
                    onChange={(e) =>
                      setManualCovers((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, subject_name: e.target.value } : m))
                      )
                    }
                  />
                  <VFSelect
                    size="sm"
                    label={tr('Substitute', 'शिक्षक')}
                    value={draft.substitute_staff_id}
                    placeholder={tr('Pick...', 'चुनें...')}
                    onChange={(e) =>
                      setManualCovers((prev) =>
                        prev.map((m, i) =>
                          i === idx ? { ...m, substitute_staff_id: String(e.target.value) } : m
                        )
                      )
                    }
                    options={candidateStaff.map((s) => ({
                      value: s.id,
                      label: s.full_name,
                    }))}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Optional Approval Note */}
        {coverLeaveRow?.status === 'pending' && (
          <div className="rounded-[4px] border border-border bg-white p-2">
            <VFTextarea
              label={tr('Decision Note (optional)', 'निर्णय टिप्पणी (वैकल्पिक)')}
              maxLength={255}
              rows={2}
              value={coverRemarks}
              onChange={(e) => setCoverRemarks(e.target.value)}
              placeholder={tr('e.g. Approved. Science P2 covered by Dr. Verma.', 'जैसे: स्वीकृत। विज्ञान पीरियड दूसरे शिक्षक को सौंपा।')}
            />
          </div>
        )}
      </VFDrawer>

      {/* Apply Leave Drawer — Clean Authentic Formal Letter */}
      {canApply && (
        <VFDrawer
          isOpen={isApplyOpen}
          onClose={() => {
            if (!save.isPending) setIsApplyOpen(false);
          }}
          title={tr('Leave Application', 'अवकाश आवेदन पत्र')}
          description={tr(
            'Choose your leave dates and write your reason inside the letter below.',
            'अवकाश तिथियाँ चुनें और नीचे पत्र में अपना कारण लिखें।'
          )}
          className="max-w-2xl"
          bodyClassName="p-2 bg-slate-100/70"
          footerActions={
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="text-xs font-semibold text-slate-700 font-mono">
                {dayCount > 0
                  ? `${dayCount} ${dayCount === 1 ? tr('day', 'दिन') : tr('days', 'दिन')}`
                  : tr('Select valid dates', 'मान्य तिथियाँ चुनें')}
              </div>
              <div className="flex items-center gap-2">
                <VFButton variant="outline" size="sm" onClick={() => setIsApplyOpen(false)}>
                  {tr('Cancel', 'रद्द करें')}
                </VFButton>
                <VFButton
                  size="sm"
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
            <div className="rounded-[4px] border border-border bg-white p-4 shadow-sm space-y-3 text-sm leading-6 text-slate-800">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-2">
                <div className="space-y-0.5 leading-snug">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {tr('To,', 'सेवा में,')}
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {tr('The Principal', 'प्रधानाचार्य महोदय / महोदया')}
                  </p>
                  <p className="text-xs text-slate-700">{schoolName}</p>
                  {branchLocation && <p className="text-xs text-slate-600">{branchLocation}</p>}
                </div>

                <div className="text-right space-y-0.5 shrink-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    {tr('Date', 'दिनांक')}
                  </p>
                  <p className="text-xs font-semibold text-slate-900 font-mono">{todayDisplay}</p>
                </div>
              </div>

              <div className="border-b border-slate-200 pb-2 space-y-2">
                <p className="text-xs text-slate-900 leading-snug">
                  <span className="font-bold">{tr('Subject: ', 'विषय: ')}</span>
                  <span className="font-semibold">
                    {tr(
                      `Application for Leave (${formatLetterDate(start)} – ${formatLetterDate(end)})`,
                      `अवकाश हेतु आवेदन (${formatLetterDate(start)} – ${formatLetterDate(end)})`
                    )}
                  </span>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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

              <div className="space-y-2">
                <p className="font-semibold text-xs text-slate-900">
                  {tr("Respected Sir / Ma'am,", 'महोदय / महोदया,')}
                </p>

                <p className="text-xs text-slate-700">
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
                  className="text-xs leading-relaxed text-slate-900 placeholder:text-slate-400"
                  placeholder={tr(
                    'Write your reason and suggested teacher for class handover (optional)…',
                    'अपना कारण और कक्षा प्रतिस्थापन सुझाव लिखें…'
                  )}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-0.5">
                <p className="text-xs text-slate-600">{tr('Yours sincerely,', 'भवदीय,')}</p>
                <p className="text-sm font-black text-slate-900 leading-tight">{applicantName}</p>
                <p className="text-[11px] font-medium text-slate-600">
                  {applicantRole} · {schoolName}
                </p>
              </div>
            </div>
          </form>
        </VFDrawer>
      )}

      {/* Principal Reject Confirm Dialog */}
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
