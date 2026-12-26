import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFPersonPhoto,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import {
  ArrowRight,
  Banknote,
  Building2,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface StaffSummaryItem {
  id?: string;
  code?: string;
  name?: string;
  designation?: string;
  department?: string;
  status?: string;
  avatarUrl?: string;
}

export function StaffOverviewView({
  staff,
  onOpenDirectory,
}: {
  staff: StaffSummaryItem[];
  onOpenDirectory: () => void;
}) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const total = staff.length;
  const activeCount = staff.filter((s) => String(s.status || '').toLowerCase() === 'active').length;
  const inactiveCount = staff.length - activeCount;

  const deptMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const s of staff) {
      const label = s.department || (hi ? 'अन्य' : 'General');
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [staff, hi]);

  const maxDeptCount = Math.max(1, ...deptMap.map(([, c]) => c));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल स्टाफ' : 'Total Staff'} value={String(total)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active Staff'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निष्क्रिय / निकास' : 'Inactive / Exited'} value={String(inactiveCount)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(deptMap.length)} accentColor="indigo" icon={<Building2 className="h-[18px] w-[18px]" />} />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-2.5 overflow-hidden">
        {/* Left: Clean Live Faculty & Staff Roster Table */}
        <VFCard
          className="lg:col-span-2 min-h-0 h-full flex flex-col"
          title={hi ? 'स्टाफ निर्देशिका झलक' : 'Faculty & Staff Snapshot'}
          actions={
            <VFButton size="sm" onClick={onOpenDirectory}>
              {hi ? 'सभी देखें' : 'View All'}
            </VFButton>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="64px" align="center" sticky={false}>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{hi ? 'नाम' : 'Staff Member'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{hi ? 'आईडी' : 'Emp ID'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{hi ? 'विभाग' : 'Department'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {staff.slice(0, 8).map((s) => (
                <VFTableRow
                  key={s.id || s.code}
                  className="cursor-pointer"
                  onClick={() =>
                    s.id &&
                    navigate({
                      to: '/teachers/$staffId',
                      params: { staffId: encodeURIComponent(s.id) },
                    })
                  }
                >
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name || 'Staff'} size="sm" />
                  </VFTableCell>
                  <VFTableCell>
                    <p className="text-xs font-bold text-slate-950 truncate">{s.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">{s.designation || '—'}</p>
                  </VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-800">{s.code}</VFTableCell>
                  <VFTableCell className="text-xs text-slate-800">{s.department || '—'}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={String(s.status || '').toLowerCase() === 'active' ? 'success' : 'outline'}>
                      {s.status}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        </VFCard>

        {/* Right: Department Breakdown + Quick Actions */}
        <div className="min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="flex-1 min-h-0 flex flex-col" title={hi ? 'विभाग-वार वितरण' : 'Department Strength'} bodyClassName="p-3 space-y-2.5 overflow-y-auto no-scrollbar">
            {deptMap.map(([dept, count]) => (
              <div key={dept} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 truncate">{dept}</span>
                  <span className="font-mono font-bold text-slate-800">{count}</span>
                </div>
                <div className="h-2.5 w-full rounded-[3px] bg-muted border border-border overflow-hidden">
                  <div
                    className="h-full bg-slate-900"
                    style={{ width: `${Math.max(12, Math.round((count / maxDeptCount) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 flex flex-col gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={onOpenDirectory}>
              <span>{hi ? 'स्टाफ पंजीकरण' : 'Open Registration'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/payroll' })}>
              <span>{hi ? 'स्टाफ वेतन' : 'Staff Salary'}</span>
              <Banknote className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/teachers', search: { view: 'roles' } as never })}>
              <span>{hi ? 'भूमिकाएँ एवं पहुँच' : 'Role Access'}</span>
              <ShieldCheck className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}
