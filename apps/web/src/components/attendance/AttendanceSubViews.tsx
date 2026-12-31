import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { splitClassSection } from '@vidyafloww/utils';
import {
  cn,
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFLoadingTable,
  VFPersonPhoto,
  VFPieChart,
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
} from '@vidyafloww/ui';
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  CalendarOff,
  Check,
  Clock,
  FileSpreadsheet,
  MessageSquare,
  RefreshCw,
  Send,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { mapApiStaffToRecord, type ApiStaffRow } from '../../lib/personProfiles';
import {
  confirmAction,
  showCompletionModal,
  showErrorModal,
  showInfoModal,
} from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';

export type AttendanceView =
  | 'overview'
  | 'students'
  | 'student-leave'
  | 'reports'
  | 'notifications';

interface OverviewStudentItem {
  id: string;
  name: string;
  rollNo: string;
  className: string;
  status: string;
}

interface OverviewProps {
  attendanceRate: string;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  recentStudents?: OverviewStudentItem[];
  onNavigateView: (view: AttendanceView) => void;
  isAdminOrExec: boolean;
}

export function AttendanceOverviewView({
  attendanceRate,
  presentCount,
  absentCount,
  leaveCount,
  recentStudents = [],
  onNavigateView,
  isAdminOrExec,
}: OverviewProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const totalMarked = presentCount + absentCount + leaveCount;
  const pct = (val: number) => (totalMarked > 0 ? Math.round((val / totalMarked) * 100) : 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0">
        <VFStatCard
          title={hi ? 'छात्र उपस्थिति दर' : 'Attendance Rate'}
          value={attendanceRate}
          accentColor="none"
          icon={<CalendarCheck className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'आज उपस्थित' : 'Present Today'}
          value={String(presentCount)}
          accentColor="none"
          icon={<UserCheck className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'आज अनुपस्थित' : 'Absent Today'}
          value={String(absentCount)}
          accentColor="none"
          icon={<UserX className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'आज अवकाश पर' : 'On Leave Today'}
          value={String(leaveCount)}
          accentColor="none"
          icon={<CalendarOff className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
        {/* Left: Live Today's Register Table */}
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'आज का उपस्थिति रजिस्टर' : 'Today’s Register Snapshot'}
          actions={
            <VFButton size="sm" onClick={() => onNavigateView('students')}>
              {hi ? 'पूरा रजिस्टर खोलें' : 'Open Register'}
            </VFButton>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {recentStudents.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                title={hi ? 'आज की कोई प्रविष्टि नहीं' : 'No register entries loaded'}
                description={hi ? 'छात्र उपस्थिति में जाकर आज का रजिस्टर दर्ज करें।' : 'Open Student Attendance to mark today’s class register.'}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell width="64px" align="center" sticky={false}>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{hi ? 'छात्र का नाम' : 'Student Name'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {recentStudents.slice(0, 8).map((s) => {
                  const cs = splitClassSection(s.className);
                  return (
                  <VFTableRow key={s.id}>
                    <VFTableCell align="center">
                      <VFPersonPhoto name={s.name} size="sm" />
                    </VFTableCell>
                    <VFTableCell className="font-bold text-slate-950">{s.name}</VFTableCell>
                    <VFTableCell align="center" className="text-xs font-medium text-slate-800">{cs.className}</VFTableCell>
                    <VFTableCell align="center" className="text-xs text-slate-700">{cs.section}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-800">{s.rollNo}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge
                        variant={
                          s.status === 'Present'
                            ? 'success'
                            : s.status === 'Absent'
                            ? 'danger'
                            : s.status === 'Leave'
                            ? 'warning'
                            : 'outline'
                        }
                      >
                        {s.status}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        {/* Right: Daily Breakdown + Quick Actions */}
        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-3.5 overflow-hidden">
          <VFCard className="shrink-0" title={hi ? 'दैनिक उपस्थिति अनुपात' : 'Daily Breakdown'} bodyClassName="p-3">
            <div className="flex items-center gap-3 w-full">
              <div className="w-[104px] shrink-0">
                <VFPieChart
                  data={[
                    { name: hi ? 'उपस्थित' : 'Present', value: presentCount, color: '#059669' },
                    { name: hi ? 'अनुपस्थित' : 'Absent', value: absentCount, color: '#e11d48' },
                    { name: hi ? 'अवकाश पर' : 'On Leave', value: leaveCount, color: '#2563eb' },
                  ]}
                  height={104}
                  innerRadius={30}
                  outerRadius={46}
                  centerValue={totalMarked}
                  centerLabel={hi ? 'दर्ज' : 'Marked'}
                />
              </div>
              <div className="flex-1 min-w-0 divide-y divide-slate-200 text-xs">
                {[
                  { label: hi ? 'उपस्थित' : 'Present', value: presentCount, color: 'bg-emerald-600', pct: pct(presentCount) },
                  { label: hi ? 'अनुपस्थित' : 'Absent', value: absentCount, color: 'bg-rose-600', pct: pct(absentCount) },
                  { label: hi ? 'अवकाश पर' : 'On Leave', value: leaveCount, color: 'bg-blue-600', pct: pct(leaveCount) },
                ].map((row) => (
                <div key={row.label} className="py-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-2 font-semibold text-slate-800">
                    <span className={cn('h-2.5 w-2.5 rounded-[2px]', row.color)} />
                    {row.label}
                  </span>
                  <span className="font-mono font-bold text-slate-950">
                    {row.value} <span className="text-slate-500 font-medium">({row.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-3 grid grid-cols-2 gap-2">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('students')}>
              <span>{hi ? 'छात्र रजिस्टर' : 'Register'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('student-leave')}>
              <span>{hi ? 'छात्र अवकाश' : 'Student Leave'}</span>
              <CalendarOff className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('notifications')}>
              <span>{hi ? 'अभिभावक अलर्ट' : 'Parent Alerts'}</span>
              <Bell className="h-3.5 w-3.5" />
            </VFButton>
            {isAdminOrExec && (
              <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('reports')}>
                <span>{hi ? 'रिपोर्ट' : 'Reports'}</span>
                <FileSpreadsheet className="h-3.5 w-3.5" />
              </VFButton>
            )}
          </VFCard>
        </div>
      </div>
    </div>
  );
}

export function StaffAttendanceView() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const { activeBranchId, activeMembership } = useGlobalStore();
  const [search, setSearch] = React.useState('');
  const [deptFilter, setDeptFilter] = React.useState('');

  const staffQuery = useQuery({
    queryKey: ['attendance-staff-roster', activeBranchId, activeMembership?.school_id],
    queryFn: async ({ signal }) => {
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST, {
        params: { page_size: 100 },
        signal,
      });
      return extractApiList<ApiStaffRow>(res).map(mapApiStaffToRecord);
    },
  });

  const allStaff = staffQuery.data ?? [];
  const departments = React.useMemo(
    () => Array.from(new Set(allStaff.map((s) => s.department).filter(Boolean))).sort(),
    [allStaff]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStaff.filter((s) => {
      if (deptFilter && s.department !== deptFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      );
    });
  }, [allStaff, search, deptFilter]);

  const activeCount = allStaff.filter((s) => String(s.status).toLowerCase() === 'active').length;
  const onLeaveCount = allStaff.filter((s) => String(s.status).toLowerCase().includes('leave')).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'कुल स्टाफ' : 'Total Staff'} value={String(allStaff.length)} accentColor="none" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="none" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'अवकाश पर' : 'On Leave'} value={String(onLeaveCount)} accentColor="none" icon={<CalendarOff className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(departments.length)} accentColor="none" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
      </div>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <VFSearchBar
              value={search}
              onChange={setSearch}
              onSearch={setSearch}
              placeholder={hi ? 'स्टाफ नाम, आईडी या विभाग खोजें...' : 'Search staff name, ID, or department...'}
              className="w-60 sm:w-72"
            />
            <div className="w-44 shrink-0">
              <VFSelect
                size="sm"
                value={deptFilter}
                placeholder={hi ? 'सभी विभाग' : 'All Departments'}
                options={[
                  { value: '', label: hi ? 'सभी विभाग' : 'All Departments' },
                  ...departments.map((d) => ({ value: d, label: d })),
                ]}
                onChange={(e) => setDeptFilter(String(e.target.value))}
              />
            </div>
          </div>
          <VFBadge variant="outline" className="font-mono text-[11px] shrink-0">
            {filtered.length} {hi ? 'सदस्य' : 'records'}
          </VFBadge>
        </div>
        {staffQuery.isPending ? (
          <div className="p-4">
            <VFLoadingTable rows={5} cols={7} />
          </div>
        ) : staffQuery.isError ? (
          <div role="alert" className="p-4 flex items-center justify-between gap-2 text-xs text-destructive">
            <span>{hi ? 'स्टाफ सूची लोड नहीं हो सकी।' : 'Could not load staff attendance roster.'}</span>
            <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void staffQuery.refetch()}>
              {hi ? 'पुनः प्रयास' : 'Retry'}
            </VFButton>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-3.5">
            <VFEmptyState
              title={hi ? 'कोई स्टाफ रिकॉर्ड नहीं मिला' : 'No staff records found'}
              description={hi ? 'खोज या विभाग फ़िल्टर बदलकर पुनः प्रयास करें।' : 'Try adjusting your search or department filter.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'स्टाफ नाम' : 'Staff Name'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'पद' : 'Designation'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'आईडी' : 'Emp ID'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'विभाग' : 'Department'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'उपस्थिति %' : 'Attendance'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filtered.map((member) => (
                <VFTableRow key={member.id}>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={member.avatarUrl} name={member.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell className="text-xs font-bold text-slate-950 truncate">{member.name}</VFTableCell>
                  <VFTableCell className="text-xs text-slate-600 truncate">{member.designation || '—'}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-800">{member.code}</VFTableCell>
                  <VFTableCell className="text-xs text-slate-800">{member.department || '—'}</VFTableCell>
                  <VFTableCell align="center" className="font-mono font-bold text-emerald-800">
                    {member.attendance || '—'}
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={String(member.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                      {member.status}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}

export interface StudentLeaveRow {
  id: string;
  leave_type: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  from_date: string;
  to_date: string;
  days_count?: number;
  decision_remarks?: string;
}

export function StudentLeaveView({
  leaves,
  onDecide,
  isAdminOrExec,
}: {
  leaves: StudentLeaveRow[];
  onDecide: (id: string, decision: 'Approved' | 'Rejected', reasonLabel: string) => Promise<void>;
  isAdminOrExec: boolean;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'Pending' | 'Approved' | 'Rejected'>('all');

  const filtered = React.useMemo(
    () => (statusFilter === 'all' ? leaves : leaves.filter((l) => l.status === statusFilter)),
    [leaves, statusFilter]
  );

  const pendingCount = leaves.filter((l) => l.status === 'Pending').length;
  const approvedCount = leaves.filter((l) => l.status === 'Approved').length;
  const rejectedCount = leaves.filter((l) => l.status === 'Rejected').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'कुल आवेदन' : 'Total Requests'} value={String(leaves.length)} accentColor="none" icon={<CalendarOff className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'लंबित' : 'Pending'} value={String(pendingCount)} accentColor="none" icon={<Clock className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'स्वीकृत' : 'Approved'} value={String(approvedCount)} accentColor="none" icon={<Check className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'अस्वीकृत' : 'Rejected'} value={String(rejectedCount)} accentColor="none" icon={<X className="h-[18px] w-[18px]" />} />
      </div>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-40">
              <VFSelect
                size="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(String(e.target.value) as typeof statusFilter)}
                options={[
                  { value: 'all', label: hi ? 'सभी स्थिति' : 'All Statuses' },
                  { value: 'Pending', label: hi ? 'लंबित' : 'Pending' },
                  { value: 'Approved', label: hi ? 'स्वीकृत' : 'Approved' },
                  { value: 'Rejected', label: hi ? 'अस्वीकृत' : 'Rejected' },
                ]}
              />
            </div>
          </div>
          <VFBadge variant="outline" className="font-mono text-[11px]">
            {filtered.length} {hi ? 'आवेदन' : 'requests'}
          </VFBadge>
        </div>
        {filtered.length === 0 ? (
          <div className="p-3.5">
            <VFEmptyState
              title={hi ? 'कोई छात्र अवकाश आवेदन नहीं' : 'No student leave requests'}
              description={hi ? 'चुने गए फ़िल्टर या तिथि के लिए कोई लंबित आवेदन नहीं मिला।' : 'No student leave requests found for the active date and filter.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{hi ? 'प्रकार' : 'Type'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'प्रारंभ तिथि' : 'From Date'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'अंतिम तिथि' : 'To Date'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'कारण' : 'Reason'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                {isAdminOrExec && (
                  <VFTableHeaderCell sticky align="right">{hi ? 'कार्रवाई' : 'Actions'}</VFTableHeaderCell>
                )}
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filtered.map((lv) => (
                <VFTableRow key={lv.id}>
                  <VFTableCell className="font-bold text-slate-950">{lv.leave_type}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-800 whitespace-nowrap">{lv.from_date}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-800 whitespace-nowrap">{lv.to_date}</VFTableCell>
                  <VFTableCell className="text-xs text-slate-700 max-w-[300px] truncate">{lv.reason}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge
                      variant={
                        lv.status === 'Approved'
                          ? 'success'
                          : lv.status === 'Rejected'
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {lv.status}
                    </VFBadge>
                  </VFTableCell>
                  {isAdminOrExec && (
                    <VFTableCell align="right">
                      {lv.status === 'Pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <VFButton
                            size="sm"
                            variant="success"
                            leftIcon={<Check className="h-3.5 w-3.5" />}
                            onClick={() => void onDecide(lv.id, 'Approved', lv.leave_type)}
                          >
                            {hi ? 'स्वीकृत' : 'Approve'}
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="danger"
                            leftIcon={<X className="h-3.5 w-3.5" />}
                            onClick={() => void onDecide(lv.id, 'Rejected', lv.leave_type)}
                          >
                            {hi ? 'अस्वीकृत' : 'Reject'}
                          </VFButton>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </VFTableCell>
                  )}
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
    </div>
  );
}

export interface AbsentStudentItem {
  id: string;
  admNo?: string;
  name: string;
  rollNo: string;
  className: string;
  avatarUrl?: string;
  guardianPhone?: string;
  status: string;
}

interface NotifyParentsSummary {
  channel: string;
  students_targeted: number;
  recipients_targeted: number;
  delivered: number;
  sent: number;
  in_app_sent: number;
  whatsapp_sent: number;
  blocked: number;
  failed: number;
}

type ParentAlertChannel = 'in_app' | 'whatsapp' | 'both';

function formatParentChannelLabel(ch: string, hi: boolean): string {
  const k = String(ch || '').toLowerCase();
  if (k === 'both') return hi ? 'दोनों (In-App + WhatsApp)' : 'Both (In-App + WhatsApp)';
  if (k === 'whatsapp') return 'WhatsApp';
  return 'In-App';
}

export function ParentNotificationsView({
  absentStudents,
  selectedDate,
  classSectionLabel,
}: {
  absentStudents: AbsentStudentItem[];
  selectedDate: string;
  classSectionLabel?: string;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [channel, setChannel] = React.useState<ParentAlertChannel>('both');
  const [message, setMessage] = React.useState(
    hi
      ? `प्रिय अभिभावक, आपका बच्चा आज (${selectedDate}) स्कूल से अनुपस्थित है। कृपया आवश्यकतानुसार कक्षा शिक्षक को सूचित करें।`
      : `Dear Parent, your ward was marked absent on ${selectedDate}. Please contact the class teacher if this was unplanned.`
  );
  const [selectedIds, setSelectedIds] = React.useState<string[]>(() => absentStudents.map((s) => s.id));
  const [sending, setSending] = React.useState(false);
  const [logChannelFilter, setLogChannelFilter] = React.useState<string>('');
  const [logStatusFilter, setLogStatusFilter] = React.useState<string>('');
  const [retryingId, setRetryingId] = React.useState<string | null>(null);

  const deliveryLogQuery = useQuery({
    queryKey: ['attendance-parent-alert-logs', logChannelFilter, logStatusFilter],
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = { page_size: '100' };
      if (logChannelFilter) params.channel = logChannelFilter;
      if (logStatusFilter) params.status = logStatusFilter;
      const res = await apiClient.get<{
        results?: Array<{
          id: string;
          recipient_name?: string;
          recipient_email?: string;
          channel: string;
          category?: string;
          subject: string;
          message_body: string;
          status: string;
          attempt_count?: number;
          last_error?: string;
          created_at?: string;
          delivered_at?: string | null;
          can_retry?: boolean;
        }>;
        summary?: {
          total?: number;
          sent?: number;
          delivered?: number;
          failed?: number;
          blocked?: number;
        };
      }>('/api/v1/notifications/deliveries/', { params, signal });
      return res.data;
    },
  });

  const handleRetryLog = async (id: string) => {
    setRetryingId(id);
    try {
      await apiClient.post(`/api/v1/notifications/deliveries/${id}/retry/`, {});
      await deliveryLogQuery.refetch();
    } catch (err) {
      showErrorModal({
        title: hi ? 'पुनः प्रयास विफल' : 'Retry Failed',
        description: err instanceof Error ? err.message : 'Unable to retry delivery.',
      });
    } finally {
      setRetryingId(null);
    }
  };

  React.useEffect(() => {
    setSelectedIds(absentStudents.map((s) => s.id));
  }, [absentStudents]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSend = async () => {
    if (selectedIds.length === 0) {
      showInfoModal({
        title: hi ? 'कोई छात्र नहीं चुना गया' : 'No Recipients Selected',
        description: hi ? 'कृपया सूचना भेजने के लिए कम से कम एक छात्र चुनें।' : 'Please select at least one absent student before sending.',
      });
      return;
    }

    const chLabel = formatParentChannelLabel(channel, hi);
    const ok = await confirmAction({
      title: hi ? 'अभिभावक सूचना भेजें?' : 'Send Parent Absence Alerts?',
      description: hi
        ? `${selectedIds.length} अभिभावकों को ${chLabel} द्वारा अनुपस्थिति सूचना भेजी जाएगी।`
        : `Dispatch absence notifications to ${selectedIds.length} linked guardian(s) via ${chLabel}.`,
      confirmLabel: hi ? 'सूचना भेजें' : 'Send Alerts',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'primary',
      details: [
        { label: hi ? 'तिथि' : 'Date', value: selectedDate, mono: true },
        { label: hi ? 'माध्यम' : 'Channel', value: chLabel, mono: false },
        { label: hi ? 'चयनित छात्र' : 'Recipients', value: String(selectedIds.length), mono: true },
      ],
    });
    if (!ok) return;

    setSending(true);
    try {
      const selectedStudents = absentStudents.filter((s) => selectedIds.includes(s.id));
      const admissionNumbers = selectedStudents
        .map((s) => s.admNo?.trim())
        .filter((v): v is string => Boolean(v));
      const payload: {
        attendance_date: string;
        class_section_label?: string;
        channel: ParentAlertChannel;
        admission_numbers?: string[];
        student_ids?: string[];
        title: string;
        message_body: string;
      } = {
        attendance_date: selectedDate,
        class_section_label: classSectionLabel || selectedStudents[0]?.className || '',
        channel,
        title: hi ? `अनुपस्थिति सूचना (${selectedDate})` : `Absence Alert (${selectedDate})`,
        message_body: message,
      };
      if (admissionNumbers.length === selectedStudents.length && admissionNumbers.length > 0) {
        payload.admission_numbers = admissionNumbers;
      } else {
        payload.student_ids = selectedIds;
      }

      const res = await apiClient.post<{ success: boolean; summary: NotifyParentsSummary }>(
        API_ENDPOINTS.ATTENDANCE.NOTIFY_PARENTS,
        payload
      );
      const summary = res.data.summary;
      const sentCount = summary?.sent ?? summary?.delivered ?? 0;
      const blockedCount = summary?.blocked ?? 0;
      const failedCount = summary?.failed ?? 0;
      const targetedCount = summary?.recipients_targeted ?? 0;

      const modalTitle =
        sentCount > 0 && blockedCount === 0
          ? hi
            ? 'अभिभावक सूचना भेजी गई'
            : 'Parent Alerts Dispatched'
          : sentCount > 0 && blockedCount > 0
          ? hi
            ? 'सूचना आंशिक रूप से भेजी गई'
            : 'Alerts Partially Dispatched'
          : sentCount === 0 && blockedCount > 0
          ? hi
            ? 'सूचना सहमति न होने से अवरुद्ध'
            : 'Alerts Blocked (No Opt-In)'
          : targetedCount === 0
          ? hi
            ? 'कोई लिंक अभिभावक नहीं मिला'
            : 'No Linked Guardians Found'
          : hi
          ? 'सूचना संसाधित'
          : 'Alert Dispatch Complete';

      const modalDescription =
        blockedCount > 0
          ? hi
            ? `${sentCount} अभिभावक को सूचना भेजी गई। ${blockedCount} अभिभावक की चैनल सहमति (opt-in) सक्रिय न होने के कारण सूचना रोकी गई।`
            : `Sent to ${sentCount} guardian(s). ${blockedCount} attempt(s) were blocked because the guardian has not opted in for ${chLabel}.`
          : targetedCount === 0
          ? hi
            ? 'चयनित छात्रों से कोई लिंक अभिभावक खाता नहीं मिला।'
            : 'No linked guardian accounts were found for the selected student(s).'
          : hi
          ? `चयनित अभिभावकों को ${chLabel} द्वारा अनुपस्थिति सूचना सफलतापूर्वक भेज दी गई।`
          : `Absence alerts were dispatched to ${sentCount} linked guardian(s) via ${chLabel}.`;

      const details = [
        { label: hi ? 'माध्यम' : 'Channel', value: formatParentChannelLabel(summary?.channel || channel, hi), mono: false },
        { label: hi ? 'चयनित छात्र' : 'Students', value: String(summary?.students_targeted ?? selectedIds.length), mono: true },
        { label: hi ? 'लक्षित अभिभावक' : 'Recipients', value: String(targetedCount), mono: true },
        { label: 'In-App', value: String(summary?.in_app_sent ?? 0), mono: true },
        { label: 'WhatsApp', value: String(summary?.whatsapp_sent ?? 0), mono: true },
        { label: hi ? 'अवरुद्ध (सहमति नहीं)' : 'Blocked (No Opt-In)', value: String(blockedCount), mono: true },
        ...(failedCount > 0 ? [{ label: hi ? 'विफल' : 'Failed', value: String(failedCount), mono: true }] : []),
      ];

      showCompletionModal({
        title: modalTitle,
        description: modalDescription,
        details,
      });
      await deliveryLogQuery.refetch();
    } catch (err) {
      showErrorModal({
        title: hi ? 'सूचना भेजना विफल' : 'Dispatch Failed',
        description: err instanceof Error ? err.message : hi ? 'अभिभावकों को सूचना नहीं भेजी जा सकी।' : 'Could not dispatch parent notifications.',
      });
    } finally {
      setSending(false);
    }
  };

  const logRows = deliveryLogQuery.data?.results ?? [];
  const logSummary = deliveryLogQuery.data?.summary ?? {};

  const statusBadgeVariant = (st: string): 'success' | 'warning' | 'danger' | 'info' | 'outline' => {
    const k = String(st || '').toLowerCase();
    if (k === 'delivered' || k === 'sent') return 'success';
    if (k === 'blocked') return 'warning';
    if (k === 'failed') return 'danger';
    if (k === 'queued' || k === 'pending') return 'info';
    return 'outline';
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto no-scrollbar pb-2">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 shrink-0">
      <VFCard
        className="lg:col-span-2 min-h-0 flex flex-col"
        title={hi ? `अनुपस्थित छात्र (${absentStudents.length})` : `Absent Students (${absentStudents.length})`}
        bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
      >
        {absentStudents.length === 0 ? (
          <div className="p-3.5">
            <VFEmptyState
              title={hi ? 'आज कोई अनुपस्थित छात्र नहीं' : 'No Absent Students'}
              description={hi ? 'इस तिथि और कक्षा के लिए सभी छात्र उपस्थित हैं।' : 'All students in the selected class/date register are present or on leave.'}
            />
          </div>
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="44px" align="center" sticky>
                  <input
                    type="checkbox"
                    aria-label="Select all absent students"
                    checked={selectedIds.length === absentStudents.length && absentStudents.length > 0}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? absentStudents.map((s) => s.id) : [])
                    }
                    className="h-3.5 w-3.5 rounded-xs border-slate-500"
                  />
                </VFTableHeaderCell>
                <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'छात्र का नाम' : 'Student Name'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {absentStudents.map((s) => {
                const cs = splitClassSection(s.className);
                return (
                <VFTableRow key={s.id}>
                  <VFTableCell align="center">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() => toggleId(s.id)}
                      className="h-3.5 w-3.5 rounded-xs border-slate-500"
                    />
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell className="text-xs font-bold text-slate-950">{s.name}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-mono text-slate-700">{s.rollNo || '—'}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-medium text-slate-800">{cs.className}</VFTableCell>
                  <VFTableCell align="center" className="text-xs text-slate-700">{cs.section}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant="danger">{s.status}</VFBadge>
                  </VFTableCell>
                </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFCard
        className="min-h-0 flex flex-col"
        title={hi ? 'सूचना भेजें' : 'Compose Absence Alert'}
        bodyClassName="p-3 space-y-3 overflow-y-auto no-scrollbar"
      >
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            {hi ? 'चैनल चुनें' : 'Notification Channel'}
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { id: 'in_app', label: 'In-App', Icon: Bell },
              { id: 'whatsapp', label: 'WhatsApp', Icon: MessageSquare },
              { id: 'both', label: hi ? 'दोनों' : 'Both', Icon: Send },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setChannel(id)}
                className={cn(
                  'h-8 px-2 rounded-[4px] border text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors',
                  channel === id
                    ? 'bg-primary border-orange-800/70 text-white'
                    : 'bg-slate-100 border-slate-400 text-slate-900 hover:bg-slate-200'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <VFTextarea
          label={hi ? 'संदेश प्रारूप' : 'Message Preview'}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />

        <div className="p-2.5 rounded-[4px] border border-orange-300 bg-orange-50/70 text-[11px] text-orange-950 leading-relaxed">
          {hi
            ? 'सहमति-आधारित डिलीवरी: सूचना केवल उन्हीं लिंक अभिभावकों को भेजी जाती है जिन्होंने चुने गए चैनल के लिए सहमति (opt-in) दी है।'
            : 'Consent-gated dispatch: Alerts are delivered only to linked guardians who have opted in for the selected channel. Blocked counts are shown in the summary.'}
        </div>

        <VFButton
          className="w-full"
          isLoading={sending}
          leftIcon={<Send className="h-3.5 w-3.5" />}
          onClick={() => void handleSend()}
        >
          {hi ? `चयनित (${selectedIds.length}) को भेजें` : `Send to ${selectedIds.length} Selected`}
        </VFButton>
      </VFCard>
      </div>

      {/* Persisted Parent Alert Delivery Log */}
      <VFCard
        className="flex-1 min-h-[260px] flex flex-col overflow-hidden"
        title={hi ? 'अलर्ट डिलीवरी लॉग एवं इतिहास' : 'Alert Delivery Log & History'}
        actions={
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="w-32">
              <VFSelect
                size="sm"
                value={logChannelFilter}
                onChange={(e) => setLogChannelFilter(String(e.target.value))}
                options={[
                  { value: '', label: hi ? 'सभी माध्यम' : 'All Channels' },
                  { value: 'in_app', label: 'In-App' },
                  { value: 'whatsapp', label: 'WhatsApp' },
                ]}
              />
            </div>
            <div className="w-32">
              <VFSelect
                size="sm"
                value={logStatusFilter}
                onChange={(e) => setLogStatusFilter(String(e.target.value))}
                options={[
                  { value: '', label: hi ? 'सभी स्थिति' : 'All Status' },
                  { value: 'delivered', label: hi ? 'डिलीवर' : 'Delivered' },
                  { value: 'sent', label: hi ? 'भेजा गया' : 'Sent' },
                  { value: 'blocked', label: hi ? 'अवरुद्ध' : 'Blocked' },
                  { value: 'failed', label: hi ? 'विफल' : 'Failed' },
                ]}
              />
            </div>
            <VFButton
              size="sm"
              variant="outline"
              leftIcon={<RefreshCw className={cn('h-3.5 w-3.5', deliveryLogQuery.isFetching && 'animate-spin')} />}
              onClick={() => void deliveryLogQuery.refetch()}
            >
              {hi ? 'रीफ़्रेश' : 'Refresh'}
            </VFButton>
          </div>
        }
        bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <div className="px-3 py-1.5 border-b border-border bg-slate-50 flex items-center gap-2 flex-wrap text-[11px]">
          <VFBadge variant="outline">{hi ? 'कुल' : 'Total'}: {logSummary.total ?? logRows.length}</VFBadge>
          <VFBadge variant="success">{hi ? 'भेजा / डिलीवर' : 'Sent/Delivered'}: {(logSummary.sent ?? 0) + (logSummary.delivered ?? 0)}</VFBadge>
          <VFBadge variant="warning">{hi ? 'अवरुद्ध (Opt-In नहीं)' : 'Blocked'}: {logSummary.blocked ?? 0}</VFBadge>
          <VFBadge variant="danger">{hi ? 'विफल' : 'Failed'}: {logSummary.failed ?? 0}</VFBadge>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          {deliveryLogQuery.isPending ? (
            <div className="p-3"><VFLoadingTable rows={4} cols={9} /></div>
          ) : deliveryLogQuery.isError ? (
            <div role="alert" className="p-4 flex items-center justify-between gap-2 text-xs text-destructive">
              <span>{hi ? 'अलर्ट डिलीवरी लॉग लोड नहीं हो सका।' : 'Could not load alert delivery logs.'}</span>
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void deliveryLogQuery.refetch()}>
                {hi ? 'पुनः प्रयास' : 'Retry'}
              </VFButton>
            </div>
          ) : logRows.length === 0 ? (
            <div className="p-4">
              <VFEmptyState
                compact
                title={hi ? 'अभी कोई अलर्ट लॉग नहीं है' : 'No alert logs yet'}
                description={hi ? 'भेजे गए अभिभावक अलर्ट, चैनल और डिलीवरी स्थिति यहाँ दर्ज होगी।' : 'Dispatched parent alerts, channels, opt-in blocks, and timestamps will appear here.'}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'अभिभावक' : 'Recipient'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'ईमेल' : 'Email'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'माध्यम' : 'Channel'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'विषय' : 'Subject'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'विवरण' : 'Details'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'प्रयास' : 'Tries'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'समय' : 'Timestamp'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'क्रिया' : 'Action'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {logRows.map((row) => (
                  <VFTableRow key={row.id}>
                    <VFTableCell className="text-xs font-bold text-slate-950 truncate">{row.recipient_name || '—'}</VFTableCell>
                    <VFTableCell className="text-[11px] font-mono text-muted-foreground truncate">{row.recipient_email || '—'}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant="outline" className="uppercase font-mono text-[10px]">
                        {String(row.channel || '').replace('_', '-')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-xs font-bold text-slate-900 max-w-[180px] truncate" title={row.subject}>{row.subject}</VFTableCell>
                    <VFTableCell className="text-[11px] text-slate-600 max-w-[220px] truncate" title={row.last_error || row.message_body}>{row.last_error || row.message_body || '—'}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={statusBadgeVariant(row.status)} className="capitalize">
                        {row.status}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs text-slate-700">
                      {row.attempt_count ?? 1}
                    </VFTableCell>
                    <VFTableCell className="font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {row.delivered_at || row.created_at
                        ? new Date(row.delivered_at || row.created_at || '').toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </VFTableCell>
                    <VFTableCell align="right">
                      {row.can_retry ? (
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          isLoading={retryingId === row.id}
                          onClick={() => void handleRetryLog(row.id)}
                        >
                          {hi ? 'पुनः प्रयास' : 'Retry'}
                        </VFButton>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </div>
      </VFCard>
    </div>
  );
}
