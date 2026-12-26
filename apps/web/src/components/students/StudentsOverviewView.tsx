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
  ArrowUpRight,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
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

  const total = students.length;
  const activeCount = students.filter((s) => String(s.status || '').toLowerCase() === 'active').length;
  const graduatedCount = students.filter((s) => String(s.status || '').toLowerCase() === 'graduated').length;

  const classMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const label = s.class ? `Class ${s.class}` : hi ? 'अन्य' : 'Unassigned';
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [students, hi]);

  const maxClassCount = Math.max(1, ...classMap.map(([, c]) => c));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल छात्र' : 'Total Students'} value={String(total)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय छात्र' : 'Active Enrolled'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'कक्षाएँ' : 'Classes'} value={String(classMap.length)} accentColor="amber" icon={<ClipboardList className="h-[18px] w-[18px]" />} />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-2.5 overflow-hidden">
        {/* Left: Clean Live Roster Table */}
        <VFCard
          className="lg:col-span-2 min-h-0 h-full flex flex-col"
          title={hi ? 'छात्र निर्देशिका झलक' : 'Enrolled Student Snapshot'}
          actions={
            <VFButton size="sm" onClick={onOpenRoster}>
              {hi ? 'सभी छात्र देखें' : 'View All'}
            </VFButton>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell width="64px" align="center" sticky={false}>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{hi ? 'छात्र' : 'Student'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false}>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                <VFTableHeaderCell sticky={false} align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {students.slice(0, 8).map((s) => (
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
                    <p className="text-xs font-bold text-slate-950 truncate">{s.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">{s.guardian || '—'}</p>
                  </VFTableCell>
                  <VFTableCell className="font-mono text-xs text-slate-800">{s.admNo}</VFTableCell>
                  <VFTableCell align="center" className="text-xs text-slate-800">
                    {s.class}{s.section ? `-${s.section}` : ''}
                  </VFTableCell>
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

        {/* Right: Class Distribution + Quick Actions */}
        <div className="min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="flex-1 min-h-0 flex flex-col" title={hi ? 'कक्षा-वार संख्या' : 'Class Enrollment'} bodyClassName="p-3 space-y-2.5 overflow-y-auto no-scrollbar">
            {classMap.map(([cls, count]) => (
              <div key={cls} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">{cls}</span>
                  <span className="font-mono font-bold text-slate-800">{count}</span>
                </div>
                <div className="h-2.5 w-full rounded-[3px] bg-muted border border-border overflow-hidden">
                  <div
                    className="h-full bg-slate-900"
                    style={{ width: `${Math.max(10, Math.round((count / maxClassCount) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 flex flex-col gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={onOpenRoster}>
              <span>{hi ? 'छात्र प्रोफ़ाइल' : 'Open Profiles'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/students', search: { view: 'promotion' } as never })}>
              <span>{hi ? 'पदोन्नति चलाएँ' : 'Promote Students'}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/students', search: { view: 'reports' } as never })}>
              <span>{hi ? 'CSV निर्यात' : 'Export Reports'}</span>
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}
