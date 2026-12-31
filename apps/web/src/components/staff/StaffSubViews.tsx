import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  VFBadge,
  VFButton,
  VFCard,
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
  VFTabs,
} from '@vidyafloww/ui';
import { StaffAttendancePunchView } from './StaffAttendancePunchView';
import { escapeHtml } from '@vidyafloww/utils';
import {
  Building2,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  Users,
  UserX,
} from 'lucide-react';
import { AccessDelegationDrawer } from '../permissions/AccessDelegationDrawer';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import type { StaffRecord } from '../../lib/personProfiles';
import { showCompletionModal } from '../../lib/actionModal';
import { useGlobalStore } from '../../stores/globalStore';

// 1. Staff Reports
export function StaffReportsView({ staff }: { staff: StaffRecord[] }) {
  const { lang } = useTranslation();
  const { activeSession } = useGlobalStore();
  const hi = lang === 'hi';
  const [deptFilter, setDeptFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [reportTab, setReportTab] = React.useState<'directory' | 'attendance'>('directory');

  const departments = React.useMemo(
    () => Array.from(new Set(staff.map((s) => s.department).filter(Boolean))).sort(),
    [staff]
  );

  const filtered = React.useMemo(
    () =>
      staff.filter((s) => {
        if (deptFilter && s.department !== deptFilter) return false;
        if (statusFilter && String(s.status).toLowerCase() !== statusFilter) return false;
        return true;
      }),
    [staff, deptFilter, statusFilter]
  );

  const activeCount = filtered.filter((s) => String(s.status).toLowerCase() === 'active').length;
  const exitedCount = filtered.filter((s) => ['resigned', 'exited'].includes(String(s.status).toLowerCase())).length;

  const handleExportCsv = () => {
    const header = ['Employee ID', 'Name', 'Designation', 'Department', 'Subject', 'Phone', 'Email', 'Status'];
    const rows = filtered.map((s) => [s.code, s.name, s.designation, s.department, s.subject, s.phone, s.email, s.status]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-report-${activeSession.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Report Downloaded',
      description: hi ? `${filtered.length} स्टाफ़ रिकॉर्ड CSV में निर्यात हो गए।` : `Exported ${filtered.length} staff record(s) to CSV.`,
      details: [{ label: hi ? 'सत्र' : 'Session', value: activeSession, mono: true }],
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="shrink-0">
        <VFTabs
          variant="pills"
          activeTabId={reportTab}
          onTabChange={(id) => setReportTab(id as 'directory' | 'attendance')}
          items={[
            { id: 'directory', label: hi ? 'स्टाफ निर्देशिका रिपोर्ट' : 'Staff Directory Report' },
            { id: 'attendance', label: hi ? 'स्टाफ उपस्थिति रिपोर्ट' : 'Staff Attendance Report' },
          ]}
        />
      </div>

      {reportTab === 'attendance' ? (
        <StaffAttendancePunchView staff={staff} initialTab="report" />
      ) : (
        <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard title={hi ? 'चयनित स्टाफ़' : 'Matched Staff'} value={String(filtered.length)} accentColor="none" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(activeCount)} accentColor="none" icon={<Check className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निकासित' : 'Exited'} value={String(exitedCount)} accentColor="none" icon={<UserX className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(departments.length)} accentColor="none" icon={<Building2 className="h-[18px] w-[18px]" />} />
      </div>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-44">
              <VFSelect
                size="sm"
                value={deptFilter}
                onChange={(e) => setDeptFilter(String(e.target.value))}
                options={[
                  { value: '', label: hi ? 'सभी विभाग' : 'All Departments' },
                  ...departments.map((d) => ({ value: d, label: d })),
                ]}
              />
            </div>
            <div className="w-36">
              <VFSelect
                size="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(String(e.target.value))}
                options={[
                  { value: '', label: hi ? 'सभी स्थिति' : 'All Statuses' },
                  { value: 'active', label: hi ? 'सक्रिय' : 'Active' },
                  { value: 'resigned', label: hi ? 'त्यागपत्र' : 'Resigned' },
                  { value: 'exited', label: hi ? 'निकासित' : 'Exited' },
                ]}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8"
              leftIcon={<Printer className="h-3.5 w-3.5" />}
              onClick={() => {
                const rowsHtml = filtered
                  .map((s) => `<tr><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.code)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.name)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.department)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.designation)}</td><td style="padding:6px;border:1px solid #cbd5e1">${escapeHtml(s.status)}</td></tr>`)
                  .join('');
                printHtmlViaIframe(
                  `<div style="font-family:sans-serif;padding:24px"><h2>Staff Report (${escapeHtml(activeSession)})</h2><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">ID</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Name</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Department</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Role</th><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Status</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
                  'Staff Report'
                );
              }}
            >
              {hi ? 'प्रिंट' : 'Print'}
            </VFButton>
            <VFButton size="sm" className="h-8" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={handleExportCsv}>
              {hi ? 'CSV डाउनलोड' : 'Export CSV'}
            </VFButton>
          </div>
        </div>
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'नाम' : 'Staff Name'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'आईडी' : 'Emp ID'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'विभाग' : 'Department'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky>{hi ? 'पद' : 'Designation'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {filtered.map((s) => (
              <VFTableRow key={s.id}>
                <VFTableCell align="center">
                  <VFPersonPhoto src={s.avatarUrl} name={s.name} size="sm" />
                </VFTableCell>
                <VFTableCell className="font-bold text-slate-950">{s.name}</VFTableCell>
                <VFTableCell className="font-mono text-xs text-slate-800">{s.code}</VFTableCell>
                <VFTableCell className="text-xs text-slate-800">{s.department || '—'}</VFTableCell>
                <VFTableCell className="text-xs text-slate-700">{s.designation || '—'}</VFTableCell>
                <VFTableCell align="center">
                  <VFBadge variant={String(s.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                    {s.status}
                  </VFBadge>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      </VFCard>
        </>
      )}
    </div>
  );
}

// 2. Staff Role Management
export function StaffRoleAccessView({ staff }: { staff: StaffRecord[] }) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [search, setSearch] = React.useState('');
  const [delegationOpen, setDelegationOpen] = React.useState(false);
  const [selectedEmail, setSelectedEmail] = React.useState<string | undefined>(undefined);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  }, [staff, search]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
        <VFStatCard title={hi ? 'कुल स्टाफ खाते' : 'Staff Accounts'} value={String(staff.length)} accentColor="none" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active'} value={String(staff.filter((s) => String(s.status).toLowerCase() === 'active').length)} accentColor="none" icon={<Check className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'पहुँच नियंत्रण' : 'Access Control'} value="RBAC" accentColor="none" icon={<ShieldCheck className="h-[18px] w-[18px]" />} />
      </div>

      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <VFSearchBar
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={hi ? 'स्टाफ नाम, आईडी या विभाग खोजें...' : 'Search staff name, ID, or department...'}
            className="w-60 sm:w-72"
          />
          <div className="flex items-center gap-2">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8"
              leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
              onClick={() => navigate({ to: '/security' })}
            >
              {hi ? 'अनुमति मैट्रिक्स' : 'Permission Matrix'}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8"
              leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
              onClick={() => {
                setSelectedEmail(undefined);
                setDelegationOpen(true);
              }}
            >
              {hi ? 'एक्सेस असाइन करें' : 'Assign Role Access'}
            </VFButton>
          </div>
        </div>
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'स्टाफ सदस्य' : 'Staff Member'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'पद' : 'Designation'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'विभाग' : 'Department'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'ईमेल' : 'Email'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="right">{hi ? 'एक्सेस' : 'Access'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filtered.map((member) => (
                <VFTableRow key={member.id}>
                  <VFTableCell align="center">
                    <VFPersonPhoto src={member.avatarUrl} name={member.name} size="sm" />
                  </VFTableCell>
                  <VFTableCell className="text-xs font-bold text-slate-950">{member.name}</VFTableCell>
                  <VFTableCell className="text-xs text-slate-600">{member.designation || '—'}</VFTableCell>
                <VFTableCell className="text-xs text-slate-800">{member.department || '—'}</VFTableCell>
                <VFTableCell className="font-mono text-xs text-slate-700">{member.email || '—'}</VFTableCell>
                <VFTableCell align="center">
                  <VFBadge variant={String(member.status).toLowerCase() === 'active' ? 'success' : 'outline'}>
                    {member.status}
                  </VFBadge>
                </VFTableCell>
                <VFTableCell align="right">
                  <VFButton
                    size="sm"
                    variant="outline"
                    leftIcon={<ShieldCheck className="h-3.5 w-3.5 text-orange-700" />}
                    onClick={() => {
                      setSelectedEmail(member.email || undefined);
                      setDelegationOpen(true);
                    }}
                  >
                    {hi ? 'प्रबंधित करें' : 'Manage'}
                  </VFButton>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      </VFCard>

      <AccessDelegationDrawer
        isOpen={delegationOpen}
        onClose={() => {
          setDelegationOpen(false);
          setSelectedEmail(undefined);
        }}
        defaultFilter="all"
        initialTargetEmail={selectedEmail}
      />
    </div>
  );
}
