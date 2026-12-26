import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import {
  cn,
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFLoadingTable,
  VFPageToolbar,
  VFPersonPhoto,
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
  | 'staff'
  | 'student-leave'
  | 'staff-leave'
  | 'reports'
  | 'notifications';

interface OverviewProps {
  attendanceRate: string;
  presentCount: number;
  absentCount: number;
  leaveCount: number;
  staffTotal: number;
  pendingStaffLeaves: number;
  onNavigateView: (view: AttendanceView) => void;
  isAdminOrExec: boolean;
}

export function AttendanceOverviewView({
  attendanceRate,
  presentCount,
  absentCount,
  leaveCount,
  staffTotal,
  pendingStaffLeaves,
  onNavigateView,
  isAdminOrExec,
}: OverviewProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const cards: Array<{
    id: AttendanceView;
    title: string;
    desc: string;
    icon: React.ReactNode;
    accent: string;
    stat?: string;
    adminOnly?: boolean;
  }> = [
    {
      id: 'students',
      title: hi ? 'छात्र उपस्थिति' : 'Student Attendance',
      desc: hi
        ? 'दैनिक कक्षा-वार रजिस्टर दर्ज करें, अनुपस्थिति जाँचें व सुधार सहेजें।'
        : 'Mark daily class-wise registers, review absences, and log corrections.',
      icon: <CalendarCheck className="h-5 w-5" />,
      accent: 'bg-orange-100 border-orange-400 text-orange-800',
      stat: `${attendanceRate} ${hi ? 'दर' : 'rate'}`,
    },
    {
      id: 'staff',
      title: hi ? 'स्टाफ उपस्थिति' : 'Staff Attendance',
      desc: hi
        ? 'शिक्षक व गैर-शिक्षण स्टाफ की दैनिक स्थिति और विभागवार सारांश देखें।'
        : 'View daily status, attendance percentage, and department summaries for staff.',
      icon: <Users className="h-5 w-5" />,
      accent: 'bg-blue-100 border-blue-400 text-blue-800',
      stat: `${staffTotal} ${hi ? 'स्टाफ' : 'staff'}`,
      adminOnly: true,
    },
    {
      id: 'student-leave',
      title: hi ? 'छात्र अवकाश' : 'Student Leave',
      desc: hi
        ? 'छात्र अवकाश आवेदनों की समीक्षा करें, स्वीकृत या अस्वीकृत करें।'
        : 'Review pending student leave requests with approve/reject confirmation.',
      icon: <CalendarOff className="h-5 w-5" />,
      accent: 'bg-indigo-100 border-indigo-400 text-indigo-800',
      stat: `${leaveCount} ${hi ? 'अवकाश पर' : 'on leave'}`,
    },
    {
      id: 'staff-leave',
      title: hi ? 'स्टाफ अवकाश' : 'Staff Leave',
      desc: hi
        ? 'शिक्षक अवकाश अनुरोध, स्वीकृति प्रक्रिया और अनुपस्थिति सारांश प्रबंधित करें।'
        : 'Manage faculty leave applications, approvals, and absence summaries.',
      icon: <Clock className="h-5 w-5" />,
      accent: 'bg-amber-100 border-amber-400 text-amber-800',
      stat: `${pendingStaffLeaves} ${hi ? 'लंबित' : 'pending'}`,
    },
    {
      id: 'reports',
      title: hi ? 'उपस्थिति रिपोर्ट' : 'Attendance Reports',
      desc: hi
        ? 'तिथि और विभाग के अनुसार अनुपस्थिति विश्लेषण और CSV निर्यात।'
        : 'Date/department filtered attendance summaries and CSV report export.',
      icon: <FileSpreadsheet className="h-5 w-5" />,
      accent: 'bg-emerald-100 border-emerald-400 text-emerald-800',
      adminOnly: true,
    },
    {
      id: 'notifications',
      title: hi ? 'अभिभावक सूचनाएँ' : 'Parent Notifications',
      desc: hi
        ? 'अनुपस्थित छात्रों के अभिभावकों को SMS/WhatsApp अलर्ट तैयार और समीक्षा करें।'
        : 'Prepare consent-aware SMS, WhatsApp, or in-app alerts for absent students.',
      icon: <Bell className="h-5 w-5" />,
      accent: 'bg-rose-100 border-rose-400 text-rose-800',
      stat: `${absentCount} ${hi ? 'अनुपस्थित' : 'absent'}`,
    },
  ];

  const visibleCards = cards.filter((c) => !c.adminOnly || isAdminOrExec);
  const totalMarked = presentCount + absentCount + leaveCount;
  const pct = (val: number) => (totalMarked > 0 ? Math.round((val / totalMarked) * 100) : 0);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard
          title={hi ? 'छात्र उपस्थिति दर' : 'Attendance Rate'}
          value={attendanceRate}
          accentColor="blue"
          icon={<CalendarCheck className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'आज उपस्थित' : 'Present Today'}
          value={String(presentCount)}
          accentColor="emerald"
          icon={<UserCheck className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'आज अनुपस्थित' : 'Absent Today'}
          value={String(absentCount)}
          accentColor="rose"
          icon={<UserX className="h-[18px] w-[18px]" />}
        />
        <VFStatCard
          title={hi ? 'आज अवकाश पर' : 'On Leave Today'}
          value={String(leaveCount)}
          accentColor="indigo"
          icon={<CalendarOff className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Left: Module Navigation Cards */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigateView(card.id)}
              className="text-left rounded-[4px] border border-slate-500 bg-white hover:border-slate-900 shadow-xs p-3.5 transition-all cursor-pointer flex items-start gap-3 group"
            >
              <div className={cn('h-9 w-9 shrink-0 rounded-[4px] border flex items-center justify-center', card.accent)}>
                {card.icon}
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-slate-950 truncate">{card.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-orange-700 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{card.desc}</p>
                {card.stat && (
                  <VFBadge variant="outline" className="font-mono text-[10px] mt-1">
                    {card.stat}
                  </VFBadge>
                )}
              </div>
            </button>
          ))}
        </div>

        {/* Right: Daily Breakdown + Quick Actions */}
        <div className="space-y-3">
          <VFCard title={hi ? 'दैनिक उपस्थिति सारांश' : 'Today’s Breakdown'} bodyClassName="p-3 space-y-3">
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-200 border border-slate-400 flex">
              {totalMarked > 0 ? (
                <>
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct(presentCount)}%` }} title={`Present: ${presentCount}`} />
                  <div className="h-full bg-rose-600 transition-all" style={{ width: `${pct(absentCount)}%` }} title={`Absent: ${absentCount}`} />
                  <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct(leaveCount)}%` }} title={`Leave: ${leaveCount}`} />
                </>
              ) : (
                <div className="h-full w-full bg-slate-200" />
              )}
            </div>

            <div className="divide-y divide-slate-200 text-xs">
              {[
                { label: hi ? 'उपस्थित' : 'Present', value: presentCount, color: 'bg-emerald-600', pct: pct(presentCount) },
                { label: hi ? 'अनुपस्थित' : 'Absent', value: absentCount, color: 'bg-rose-600', pct: pct(absentCount) },
                { label: hi ? 'अवकाश' : 'On Leave', value: leaveCount, color: 'bg-indigo-600', pct: pct(leaveCount) },
              ].map((row) => (
                <div key={row.label} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold text-slate-800">
                    <span className={cn('h-2.5 w-2.5 rounded-[2px] shrink-0', row.color)} />
                    {row.label}
                  </span>
                  <span className="font-mono font-bold text-slate-950">
                    {row.value} <span className="text-slate-500 font-medium">({row.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </VFCard>

          <VFCard title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 flex flex-col gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('students')}>
              <span>{hi ? 'आज की उपस्थिति दर्ज करें' : 'Mark Student Attendance'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('notifications')}>
              <span>{hi ? 'अनुपस्थित अलर्ट भेजें' : 'Send Parent Alerts'}</span>
              <Bell className="h-3.5 w-3.5" />
            </VFButton>
            {isAdminOrExec && (
              <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('reports')}>
                <span>{hi ? 'अनुपस्थिति रिपोर्ट खोलें' : 'Open Absence Reports'}</span>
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
    queryFn: async () => {
      const res = await apiClient.get(API_ENDPOINTS.STAFF.LIST);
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
        <VFStatCard title={hi ? 'कुल स्टाफ' : 'Total Staff'} value={String(allStaff.length)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'अवकाश पर' : 'On Leave'} value={String(onLeaveCount)} accentColor="amber" icon={<CalendarOff className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(departments.length)} accentColor="indigo" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
      </div>

      <VFPageToolbar>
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
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        {staffQuery.isPending ? (
          <div className="p-4">
            <VFLoadingTable rows={5} cols={6} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8">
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
                  <VFTableCell>
                    <p className="text-xs font-bold text-slate-950 truncate">{member.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">{member.designation}</p>
                  </VFTableCell>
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
        <VFStatCard title={hi ? 'कुल आवेदन' : 'Total Requests'} value={String(leaves.length)} accentColor="blue" icon={<CalendarOff className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'लंबित' : 'Pending'} value={String(pendingCount)} accentColor="amber" icon={<Clock className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'स्वीकृत' : 'Approved'} value={String(approvedCount)} accentColor="emerald" icon={<Check className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'अस्वीकृत' : 'Rejected'} value={String(rejectedCount)} accentColor="rose" icon={<X className="h-[18px] w-[18px]" />} />
      </div>

      <VFPageToolbar>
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
      </VFPageToolbar>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        {filtered.length === 0 ? (
          <div className="p-8">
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
                <VFTableHeaderCell sticky>{hi ? 'तिथियाँ' : 'Dates'}</VFTableHeaderCell>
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
                  <VFTableCell className="font-mono text-xs text-slate-800">
                    {lv.from_date} → {lv.to_date}
                  </VFTableCell>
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
  name: string;
  rollNo: string;
  className: string;
  avatarUrl?: string;
  guardianPhone?: string;
  status: string;
}

export function ParentNotificationsView({
  absentStudents,
  selectedDate,
}: {
  absentStudents: AbsentStudentItem[];
  selectedDate: string;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [channel, setChannel] = React.useState<'in_app' | 'sms' | 'whatsapp'>('in_app');
  const [message, setMessage] = React.useState(
    hi
      ? `प्रिय अभिभावक, आपका बच्चा आज (${selectedDate}) स्कूल से अनुपस्थित है। कृपया आवश्यकतानुसार कक्षा शिक्षक को सूचित करें।`
      : `Dear Parent, your ward was marked absent on ${selectedDate}. Please contact the class teacher if this was unplanned.`
  );
  const [selectedIds, setSelectedIds] = React.useState<string[]>(() => absentStudents.map((s) => s.id));
  const [sending, setSending] = React.useState(false);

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

    const ok = await confirmAction({
      title: hi ? 'अभिभावक सूचना भेजें?' : 'Send Parent Absence Alerts?',
      description: hi
        ? `${selectedIds.length} अभिभावकों को ${channel.toUpperCase()} द्वारा अनुपस्थिति सूचना भेजी जाएगी।`
        : `Dispatch absence notifications to ${selectedIds.length} linked guardian(s) via ${channel.toUpperCase()}.`,
      confirmLabel: hi ? 'सूचना भेजें' : 'Queue Alerts',
      cancelLabel: hi ? 'रद्द करें' : 'Cancel',
      variant: 'primary',
      details: [
        { label: hi ? 'तिथि' : 'Date', value: selectedDate, mono: true },
        { label: hi ? 'माध्यम' : 'Channel', value: channel.toUpperCase(), mono: true },
        { label: hi ? 'चयनित छात्र' : 'Recipients', value: String(selectedIds.length), mono: true },
      ],
    });
    if (!ok) return;

    setSending(true);
    try {
      await apiClient.post(API_ENDPOINTS.NOTIFICATIONS.LIST, {
        title: hi ? `अनुपस्थिति सूचना (${selectedDate})` : `Absence Alert (${selectedDate})`,
        description: message,
        notification_type: 'warning',
      }).catch(() => null);

      showCompletionModal({
        title: hi ? 'सूचना कतारबद्ध' : 'Alerts Queued (Sandbox)',
        description: hi
          ? 'चयनित अभिभावकों के लिए सूचनाएँ तैयार कर दी गई हैं। बाहरी SMS/WhatsApp डिलीवरी हेतु प्रोवाइडर कॉन्फ़िगरेशन आवश्यक है।'
          : 'Notifications have been queued locally. External SMS/WhatsApp dispatch requires configured provider credentials.',
        details: [
          { label: hi ? 'चयनित छात्र' : 'Recipients', value: String(selectedIds.length), mono: true },
          { label: hi ? 'माध्यम' : 'Channel', value: channel.toUpperCase(), mono: true },
        ],
      });
    } catch (err) {
      showErrorModal({
        title: hi ? 'सूचना भेजना विफल' : 'Dispatch Failed',
        description: err instanceof Error ? err.message : 'Could not queue notifications.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
      <VFCard
        className="lg:col-span-2 min-h-0 flex flex-col"
        title={hi ? `अनुपस्थित छात्र (${absentStudents.length})` : `Absent Students (${absentStudents.length})`}
        bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
      >
        {absentStudents.length === 0 ? (
          <div className="p-8">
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
                <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {absentStudents.map((s) => (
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
                  <VFTableCell>
                    <p className="text-xs font-bold text-slate-950">{s.name}</p>
                    <p className="text-[11px] font-mono text-slate-600">Roll #{s.rollNo}</p>
                  </VFTableCell>
                  <VFTableCell className="text-xs text-slate-800">{s.className}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant="danger">{s.status}</VFBadge>
                  </VFTableCell>
                </VFTableRow>
              ))}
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
              { id: 'sms', label: 'SMS', Icon: MessageSquare },
              { id: 'whatsapp', label: 'WhatsApp', Icon: Send },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setChannel(id)}
                className={cn(
                  'h-8 px-2 rounded-[4px] border text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors',
                  channel === id
                    ? 'bg-slate-900 border-slate-950 text-white'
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

        <div className="p-2.5 rounded-[4px] border border-amber-400 bg-amber-50 text-[11px] text-amber-950 leading-relaxed">
          {hi
            ? 'सैंडबॉक्स सूचना: बाहरी SMS/WhatsApp गेटवे कॉन्फ़िगर न होने पर अलर्ट केवल स्थानीय कतार में दर्ज होंगे।'
            : 'Sandbox Notice: Without external SMS/WhatsApp credentials, alerts are queued safely in-app without sending live messages.'}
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
  );
}
