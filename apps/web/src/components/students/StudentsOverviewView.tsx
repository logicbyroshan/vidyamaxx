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
}: {
  students: StudentSummaryItem[];
  onOpenRoster: () => void;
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

  const maxClassCount = Math.max(1, ...classBreakdown.map(([, v]) => v.total));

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
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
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

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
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
                        ? 'bg-slate-900 text-white'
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
                <VFTableHeaderCell sticky>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'रोल' : 'Roll'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {visibleStudents.slice(0, 14).map((s) => (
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
                  <VFTableCell>
                    <p className="text-[13px] font-bold text-slate-950 truncate">{s.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">{s.guardian || '—'}</p>
                  </VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-800">{s.admNo}</VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant="outline" className="font-mono">
                      {s.class}{s.section ? `-${s.section}` : ''}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell align="center" className="font-mono text-xs text-slate-800">{s.roll ?? '—'}</VFTableCell>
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

        {/* Right: Class & Section Breakdown + Enrollment Mix + 2x2 Quick Actions */}
        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard
            className="flex-1 min-h-0 flex flex-col"
            title={hi ? 'कक्षा एवं अनुभाग वितरण' : 'Class & Section Split'}
            actions={
              <VFButton size="sm" variant="outline" onClick={() => navigate({ to: '/students', search: { view: 'classes' } as never })}>
                {hi ? 'प्रबंधन' : 'Manage'}
              </VFButton>
            }
            bodyClassName="p-3 space-y-3 overflow-y-auto no-scrollbar"
          >
            {classBreakdown.map(([cls, info]) => {
              const secEntries = Array.from(info.sections.entries()).sort((a, b) => a[0].localeCompare(b[0]));
              return (
                <div key={cls} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-950">{cls}</span>
                    <span className="font-mono font-bold text-slate-800">
                      {info.total} <span className="text-slate-500 font-medium">({pct(info.total)}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                    <div
                      className="h-full bg-slate-900"
                      style={{ width: `${Math.max(8, Math.round((info.total / maxClassCount) * 100))}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {secEntries.map(([secName, secCount]) => (
                      <button
                        key={secName}
                        type="button"
                        onClick={() => navigate({ to: '/students', search: { view: 'classes' } as never })}
                        className="px-1.5 py-0.5 rounded-[3px] border border-border bg-white text-[10px] font-mono font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition-colors"
                      >
                        Sec {secName}: {secCount}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'नामांकन अनुपात' : 'Enrollment Mix'} bodyClassName="p-3 space-y-2">
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-100 border border-border flex">
              {total > 0 && (
                <>
                  <div className="h-full bg-emerald-600" style={{ width: `${pct(activeCount)}%` }} />
                  <div className="h-full bg-indigo-600" style={{ width: `${pct(graduatedCount)}%` }} />
                  <div className="h-full bg-amber-500" style={{ width: `${pct(otherCount)}%` }} />
                </>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-emerald-800">{hi ? 'सक्रिय' : 'Active'}</span>
                <span className="font-mono font-bold">{pct(activeCount)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-indigo-800">{hi ? 'उत्तीर्ण' : 'Grad.'}</span>
                <span className="font-mono font-bold">{pct(graduatedCount)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-amber-800">{hi ? 'अन्य' : 'Other'}</span>
                <span className="font-mono font-bold">{pct(otherCount)}%</span>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={onOpenRoster}>
              <span>{hi ? 'प्रोफ़ाइल' : 'Profiles'}</span>
              <Users className="h-3.5 w-3.5" />
            </VFButton>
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
          </VFCard>
        </div>
      </div>
    </div>
  );
}
