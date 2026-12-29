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
  ArrowUpRight,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  UserCheck,
  Users,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { splitClassSection } from '@vidyafloww/utils';

interface StudentSummaryItem {
  id?: string;
  admNo?: string;
  name?: string;
  class?: string;
  section?: string;
  roll?: string | number;
  guardian?: string;
  gender?: string;
  status?: string;
  avatarUrl?: string;
}

export function StudentsOverviewView({
  students,
  onOpenRoster,
  canManageStudents = true,
}: {
  students: StudentSummaryItem[];
  onOpenRoster: () => void;
  canManageStudents?: boolean;
}) {
  const navigate = useNavigate();
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'graduated'>('all');

  const total = students.length;
  const activeCount = students.filter((s) => String(s.status || '').toLowerCase() === 'active').length;
  const graduatedCount = students.filter((s) => String(s.status || '').toLowerCase() === 'graduated').length;
  const otherCount = Math.max(0, total - activeCount - graduatedCount);

  const sectionSet = React.useMemo(() => {
    const sset = new Set<string>();
    for (const s of students) {
      if (s.class) sset.add(`${s.class}-${s.section || 'A'}`);
    }
    return sset;
  }, [students]);

  const classBreakdown = React.useMemo(() => {
    const map = new Map<string, { total: number; sections: Map<string, number> }>();
    for (const s of students) {
      const label = s.class ? `Class ${s.class}` : hi ? 'अन्य' : 'Unassigned';
      const sec = s.section || '—';
      const cur = map.get(label) ?? { total: 0, sections: new Map<string, number>() };
      cur.total += 1;
      cur.sections.set(sec, (cur.sections.get(sec) ?? 0) + 1);
      map.set(label, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [students, hi]);

  const visibleStudents = React.useMemo(() => {
    return students.filter((s) => {
      const st = String(s.status || '').toLowerCase();
      if (statusFilter === 'active') return st === 'active';
      if (statusFilter === 'graduated') return st === 'graduated';
      return true;
    });
  }, [students, statusFilter]);

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <VFStatCard title={hi ? 'कुल छात्र' : 'Total Students'} value={String(total)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय छात्र' : 'Active Enrolled'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard
          title={hi ? 'कक्षाएँ / अनुभाग' : 'Classes / Sections'}
          value={`${classBreakdown.length} / ${sectionSet.size}`}
          accentColor="amber"
          icon={<Layers className="h-[18px] w-[18px]" />}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
        {/* Left: Live Student Snapshot with Quick Status Tabs */}
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'छात्र निर्देशिका झलक' : 'Enrolled Student Snapshot'}
          actions={
            <div className="flex items-center gap-1.5">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(['all', 'active', 'graduated'] as const).map((tab) => (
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
                      : `${hi ? 'उत्तीर्ण' : 'Alumni'} (${graduatedCount})`}
                  </button>
                ))}
              </div>
              <VFButton size="sm" onClick={onOpenRoster}>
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
                <VFTableHeaderCell sticky>{hi ? 'छात्र नाम' : 'Student Name'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'पिता / अभिभावक' : 'Father / Guardian'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'सेक्शन' : 'Section'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {visibleStudents.slice(0, 14).map((s) => {
                const parsed = s.section ? { className: s.class || '—', section: s.section } : splitClassSection(s.class);
                return (
                <VFTableRow
                  key={s.id || s.admNo}
                  className="cursor-pointer"
                  onClick={() =>
                    s.id &&
                    navigate({
                      to: '/students/$studentId',
                      params: { studentId: encodeURIComponent(s.id) },
                    })
                  }
                >
                  <VFTableCell align="center">
                    <VFPersonPhoto src={s.avatarUrl} name={s.name || 'Student'} size="sm" />
                  </VFTableCell>
                  <VFTableCell className="text-[13px] font-bold text-slate-950 truncate">{s.name}</VFTableCell>
                  <VFTableCell className="text-xs text-slate-700 truncate">{s.guardian || '—'}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-800">{s.admNo}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-800">{s.roll ?? '—'}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={String(s.status || '').toLowerCase() === 'active' ? 'success' : 'outline'}>
                      {s.status}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        </VFCard>

        {/* Right: Class & Section Breakdown + Enrollment Mix + 2x2 Quick Actions */}
        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2 overflow-hidden">
          <VFCard
            className="flex-1 min-h-0 flex flex-col"
            title={hi ? 'कक्षा एवं अनुभाग वितरण' : 'Class & Section Split'}
            actions={
              canManageStudents ? (
                <VFButton size="sm" variant="outline" onClick={() => navigate({ to: '/students', search: { view: 'classes' } as never })}>
                  {hi ? 'प्रबंधन' : 'Manage'}
                </VFButton>
              ) : undefined
            }
            bodyClassName="p-2 flex-1 min-h-0 flex flex-col gap-2 overflow-hidden"
          >
            {classBreakdown.length > 0 && (
              <div className="flex-1 min-h-[140px] w-full">
                <VFBarChart
                  data={classBreakdown.map(([cls, info]) => ({
                    cls: cls.replace(/^Class\s+/i, 'C'),
                    students: info.total,
                  }))}
                  xKey="cls"
                  dataKeys={[
                    { key: 'students', name: hi ? 'छात्र' : 'Students', color: '#2563eb' },
                  ]}
                  height="100%"
                />
              </div>
            )}
            <div className="space-y-1 max-h-[110px] overflow-y-auto no-scrollbar shrink-0">
              {classBreakdown.map(([cls, info]) => {
                const secEntries = Array.from(info.sections.entries()).sort((a, b) => a[0].localeCompare(b[0]));
                return (
                  <div key={cls} className="flex flex-wrap items-center justify-between gap-1 text-xs border-t border-slate-100 pt-1">
                    <span className="font-bold text-slate-900">{cls}</span>
                    <div className="flex flex-wrap gap-1">
                      {secEntries.map(([secName, secCount]) => (
                        <button
                          key={secName}
                          type="button"
                          disabled={!canManageStudents}
                          onClick={() => canManageStudents && navigate({ to: '/students', search: { view: 'classes' } as never })}
                          className={cn(
                            'px-1.5 py-0.5 rounded-[3px] border border-border bg-white text-[10px] font-mono font-bold text-slate-800 transition-colors',
                            canManageStudents ? 'hover:bg-primary hover:text-white cursor-pointer' : 'cursor-default'
                          )}
                        >
                          {secName}: {secCount}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'नामांकन अनुपात' : 'Enrollment Mix'} bodyClassName="p-2">
            <div className="flex items-center gap-3">
              <div className="w-[104px] shrink-0">
                <VFPieChart
                  data={[
                    { name: hi ? 'सक्रिय' : 'Active', value: activeCount, color: '#059669' },
                    { name: hi ? 'उत्तीर्ण' : 'Grad.', value: graduatedCount, color: '#4f46e5' },
                    { name: hi ? 'अन्य' : 'Other', value: otherCount, color: '#d97706' },
                  ]}
                  height={104}
                  innerRadius={30}
                  outerRadius={46}
                  centerValue={total}
                  centerLabel={hi ? 'छात्र' : 'Students'}
                />
              </div>
              <div className="flex-1 min-w-0 divide-y divide-slate-200 text-xs">
                <div className="py-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <span className="h-2 w-2 rounded-[2px] bg-emerald-600" />
                    {hi ? 'सक्रिय' : 'Active'}
                  </span>
                  <span className="font-mono font-bold">{activeCount} ({pct(activeCount)}%)</span>
                </div>
                <div className="py-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-800">
                    <span className="h-2 w-2 rounded-[2px] bg-indigo-600" />
                    {hi ? 'उत्तीर्ण' : 'Grad.'}
                  </span>
                  <span className="font-mono font-bold">{graduatedCount} ({pct(graduatedCount)}%)</span>
                </div>
                <div className="py-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                    <span className="h-2 w-2 rounded-[2px] bg-amber-500" />
                    {hi ? 'अन्य' : 'Other'}
                  </span>
                  <span className="font-mono font-bold">{otherCount} ({pct(otherCount)}%)</span>
                </div>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={onOpenRoster}>
              <span>{hi ? 'प्रोफ़ाइल' : 'Profiles'}</span>
              <Users className="h-3.5 w-3.5" />
            </VFButton>
            {canManageStudents && (
              <>
                <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/students', search: { view: 'classes' } as never })}>
                  <span>{hi ? 'कक्षाएँ' : 'Classes'}</span>
                  <Layers className="h-3.5 w-3.5" />
                </VFButton>
                <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/students', search: { view: 'promotion' } as never })}>
                  <span>{hi ? 'पदोन्नति' : 'Promotion'}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </VFButton>
                <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/students', search: { view: 'reports' } as never })}>
                  <span>{hi ? 'रिपोर्ट' : 'Reports'}</span>
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                </VFButton>
              </>
            )}
          </VFCard>
        </div>
      </div>
    </div>
  );
}
