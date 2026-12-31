import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  VFBadge,
  VFBarChart,
  VFButton,
  VFCard,
  VFPersonPhoto,
  VFPieChart,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import {
  Banknote,
  Building2,
  CalendarOff,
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
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'inactive'>('all');

  const total = staff.length;
  const activeCount = staff.filter((s) => String(s.status || '').toLowerCase() === 'active').length;
  const inactiveCount = total - activeCount;

  const deptMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const s of staff) {
      const label = s.department || (hi ? 'अन्य' : 'General');
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [staff, hi]);

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  const visibleStaff = React.useMemo(() => {
    return staff.filter((s) => {
      const isAct = String(s.status || '').toLowerCase() === 'active';
      if (statusFilter === 'active') return isAct;
      if (statusFilter === 'inactive') return !isAct;
      return true;
    });
  }, [staff, statusFilter]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0">
        <VFStatCard title={hi ? 'कुल स्टाफ' : 'Total Staff'} value={String(total)} accentColor="none" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active Staff'} value={String(activeCount)} accentColor="none" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निष्क्रिय / निकास' : 'Inactive / Exited'} value={String(inactiveCount)} accentColor="none" icon={<UserX className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(deptMap.length)} accentColor="none" icon={<Building2 className="h-[18px] w-[18px]" />} />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
        {/* Left: Live Staff Snapshot with Status Filter */}
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'स्टाफ निर्देशिका झलक' : 'Faculty & Staff Snapshot'}
          actions={
            <div className="flex items-center gap-1.5">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(['all', 'active', 'inactive'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={cn(
                      'h-full px-2.5 inline-flex items-center text-[11px] font-bold transition-colors border-r last:border-r-0 border-border whitespace-nowrap',
                      statusFilter === tab
                        ? 'bg-primary text-white'
                        : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab === 'all'
                      ? `${hi ? 'सभी' : 'All'} (${total})`
                      : tab === 'active'
                      ? `${hi ? 'सक्रिय' : 'Active'} (${activeCount})`
                      : `${hi ? 'निष्क्रिय' : 'Exited'} (${inactiveCount})`}
                  </button>
                ))}
              </div>
              <VFButton size="sm" onClick={onOpenDirectory}>
                {hi ? 'सभी देखें' : 'View All'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="64px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'नाम' : 'Staff Member'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'पद' : 'Designation'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'आईडी' : 'Emp ID'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'विभाग' : 'Department'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {visibleStaff.slice(0, 14).map((s) => (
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
                  <VFTableCell className="text-[13px] font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                  <VFTableCell className="text-xs text-slate-600 truncate">{s.designation || '—'}</VFTableCell>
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

        {/* Right: Department Breakdown + Status Mix + 2x2 Quick Actions */}
        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-3.5 overflow-hidden">
          <VFCard
            className="flex-1 min-h-0 flex flex-col"
            title={hi ? 'विभाग-वार वितरण' : 'Department Strength'}
            bodyClassName="p-2 flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {deptMap.length === 0 ? (
              <p className="text-xs text-muted-foreground p-1">
                {hi ? 'विभाग डेटा उपलब्ध नहीं है।' : 'No department data yet.'}
              </p>
            ) : (
              <div className="flex-1 min-h-[160px] w-full">
                <VFBarChart
                  data={deptMap.map(([dept, count]) => ({
                    dept: dept.length > 10 ? `${dept.slice(0, 9)}…` : dept,
                    count,
                  }))}
                  xKey="dept"
                  dataKeys={[
                    { key: 'count', name: hi ? 'स्टाफ' : 'Staff', color: '#c2410c' },
                  ]}
                  height="100%"
                />
              </div>
            )}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'स्टाफ स्थिति अनुपात' : 'Staff Status Mix'} bodyClassName="p-2">
            <div className="flex items-center gap-3">
              <div className="w-[100px] shrink-0">
                <VFPieChart
                  data={[
                    { name: hi ? 'सक्रिय' : 'Active', value: activeCount, color: '#059669' },
                    { name: hi ? 'निष्क्रिय' : 'Exited', value: inactiveCount, color: '#e11d48' },
                  ]}
                  height={100}
                  innerRadius={28}
                  outerRadius={44}
                  centerValue={total}
                  centerLabel={hi ? 'स्टाफ' : 'Staff'}
                />
              </div>
              <div className="flex-1 min-w-0 divide-y divide-slate-200 text-xs">
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <span className="h-2 w-2 rounded-[2px] bg-emerald-600" />
                    {hi ? 'सक्रिय' : 'Active'}
                  </span>
                  <span className="font-mono font-bold">{activeCount} ({pct(activeCount)}%)</span>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-rose-800">
                    <span className="h-2 w-2 rounded-[2px] bg-rose-600" />
                    {hi ? 'निष्क्रिय' : 'Exited'}
                  </span>
                  <span className="font-mono font-bold">{inactiveCount} ({pct(inactiveCount)}%)</span>
                </div>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-3 grid grid-cols-2 gap-2">
            <VFButton size="sm" className="w-full justify-between" onClick={() => navigate({ to: '/teachers', search: { view: 'attendance' } as never })}>
              <span>{hi ? 'स्टाफ उपस्थिति' : 'Attendance'}</span>
              <UserCheck className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/teachers', search: { view: 'leave' } as never })}>
              <span>{hi ? 'स्टाफ अवकाश' : 'Staff Leave'}</span>
              <CalendarOff className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/teachers', search: { view: 'payroll' } as never })}>
              <span>{hi ? 'वेतन' : 'Staff Salary'}</span>
              <Banknote className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/teachers', search: { view: 'roles' } as never })}>
              <span>{hi ? 'भूमिकाएँ' : 'Role Access'}</span>
              <ShieldCheck className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}
