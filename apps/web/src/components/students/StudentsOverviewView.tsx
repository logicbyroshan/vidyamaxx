import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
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
  ChevronLeft,
  ChevronRight,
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

interface OverviewSummaryResponse {
  total: number;
  active: number;
  graduated: number;
  other: number;
  total_classes: number;
  total_sections: number;
  class_breakdown: Array<{
    id: string;
    name: string;
    stage: string;
    numeric_grade: number;
    total: number;
    active: number;
    sections: Array<{ id: string; name: string; total: number; active: number }>;
  }>;
  houses: Array<{ name: string; count: number }>;
}

interface ApiStudentRow {
  id?: string;
  admission_number?: string;
  full_name?: string;
  class_section_label?: string;
  current_roll_number?: string;
  primary_guardian_name?: string;
  gender?: string;
  status?: string;
  avatar_url?: string;
}

const SNAPSHOT_PAGE_SIZE = 20;

export function StudentsOverviewView({
  students: _fallbackStudents,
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
  const [page, setPage] = React.useState<number>(1);

  const summaryQuery = useQuery({
    queryKey: ['students-overview-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/students/overview-summary/');
      return (res.data?.data ?? res.data) as OverviewSummaryResponse;
    },
  });

  const snapshotQuery = useQuery({
    queryKey: ['students-overview-snapshot', statusFilter, page],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page,
        page_size: SNAPSHOT_PAGE_SIZE,
      };
      if (statusFilter !== 'all') {
        params.status = statusFilter;
      }
      const res = await apiClient.get(API_ENDPOINTS.STUDENTS.LIST, { params });
      const rows = extractApiList<ApiStudentRow>(res);
      const payload = res.data as { count?: number; total_pages?: number };
      const count = typeof payload?.count === 'number' ? payload.count : rows.length;
      const totalPages =
        typeof payload?.total_pages === 'number'
          ? payload.total_pages
          : Math.max(1, Math.ceil(count / SNAPSHOT_PAGE_SIZE));
      return { rows, count, totalPages };
    },
  });

  const summary = summaryQuery.data;
  const total = summary?.total ?? 0;
  const activeCount = summary?.active ?? 0;
  const graduatedCount = summary?.graduated ?? 0;
  const otherCount = summary?.other ?? 0;
  const totalClasses = summary?.total_classes ?? 0;
  const totalSections = summary?.total_sections ?? 0;
  const classBreakdown = summary?.class_breakdown ?? [];

  const snapshotRows = snapshotQuery.data?.rows ?? [];
  const snapshotTotal = snapshotQuery.data?.count ?? 0;
  const snapshotTotalPages = snapshotQuery.data?.totalPages ?? 1;
  const startIdx = snapshotTotal === 0 ? 0 : (page - 1) * SNAPSHOT_PAGE_SIZE + 1;
  const endIdx = Math.min(snapshotTotal, page * SNAPSHOT_PAGE_SIZE);

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
        <VFStatCard
          title={hi ? 'कुल छात्र' : 'Total Students'}
          value={total.toLocaleString('en-IN')}
          accentColor="blue"
          icon={<Users className="h-[18px] w-[18px]" />}
          isLoading={summaryQuery.isPending}
        />
        <VFStatCard
          title={hi ? 'सक्रिय छात्र' : 'Active Enrolled'}
          value={activeCount.toLocaleString('en-IN')}
          accentColor="emerald"
          icon={<UserCheck className="h-[18px] w-[18px]" />}
          isLoading={summaryQuery.isPending}
        />
        <VFStatCard
          title={hi ? 'उत्तीर्ण' : 'Graduated'}
          value={graduatedCount.toLocaleString('en-IN')}
          accentColor="indigo"
          icon={<GraduationCap className="h-[18px] w-[18px]" />}
          isLoading={summaryQuery.isPending}
        />
        <VFStatCard
          title={hi ? 'कक्षाएँ / अनुभाग' : 'Classes / Sections'}
          value={`${totalClasses} / ${totalSections}`}
          accentColor="amber"
          icon={<Layers className="h-[18px] w-[18px]" />}
          isLoading={summaryQuery.isPending}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
        {/* Left: Server-Paginated Live Student Snapshot */}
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
                    onClick={() => {
                      setStatusFilter(tab);
                      setPage(1);
                    }}
                    className={cn(
                      'h-full px-2.5 inline-flex items-center text-[11px] font-bold transition-colors border-r last:border-r-0 border-border whitespace-nowrap cursor-pointer',
                      statusFilter === tab
                        ? 'bg-primary text-white'
                        : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab === 'all'
                      ? `${hi ? 'सभी' : 'All'} (${total.toLocaleString('en-IN')})`
                      : tab === 'active'
                      ? `${hi ? 'सक्रिय' : 'Active'} (${activeCount.toLocaleString('en-IN')})`
                      : `${hi ? 'उत्तीर्ण' : 'Alumni'} (${graduatedCount.toLocaleString('en-IN')})`}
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
                <VFTableHeaderCell width="60px" align="center" sticky>{hi ? 'फ़ोटो' : 'Photo'}</VFTableHeaderCell>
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
              {snapshotQuery.isPending ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <VFTableRow key={`sk-${i}`}>
                    <VFTableCell colSpan={8} className="p-2">
                      <div className="h-6 rounded-[4px] bg-slate-100 animate-pulse" />
                    </VFTableCell>
                  </VFTableRow>
                ))
              ) : snapshotRows.length === 0 ? (
                <VFTableRow>
                  <VFTableCell colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                    {hi ? 'कोई छात्र नहीं मिला।' : 'No students match this filter.'}
                  </VFTableCell>
                </VFTableRow>
              ) : (
                snapshotRows.map((s) => {
                  const parsed = splitClassSection(s.class_section_label);
                  const isActive = String(s.status || '').toLowerCase() === 'active';
                  return (
                    <VFTableRow
                      key={s.id || s.admission_number}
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
                        <VFPersonPhoto src={s.avatar_url} name={s.full_name || 'Student'} size="sm" />
                      </VFTableCell>
                      <VFTableCell className="text-[13px] font-bold text-slate-950 truncate">{s.full_name}</VFTableCell>
                      <VFTableCell className="text-xs text-slate-700 truncate">{s.primary_guardian_name || '—'}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-slate-800">{s.admission_number}</VFTableCell>
                      <VFTableCell align="center" className="text-xs font-semibold text-slate-800">{parsed.className}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs text-slate-700">{parsed.section}</VFTableCell>
                      <VFTableCell align="center" className="font-mono text-xs text-slate-800">{s.current_roll_number || '—'}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant={isActive ? 'success' : 'outline'}>
                          {s.status}
                        </VFBadge>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })
              )}
            </VFTableBody>
          </VFTable>

          {/* Real Server-Side Pagination Footer */}
          <div className="shrink-0 px-3 py-1.5 border-t border-border bg-slate-50/80 flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground font-medium">
              {snapshotTotal > 0
                ? hi
                  ? `${startIdx}–${endIdx} / ${snapshotTotal.toLocaleString('en-IN')} छात्र`
                  : `Showing ${startIdx.toLocaleString('en-IN')}–${endIdx.toLocaleString('en-IN')} of ${snapshotTotal.toLocaleString('en-IN')}`
                : hi
                  ? '0 छात्र'
                  : '0 students'}
            </span>
            <div className="flex items-center gap-1.5">
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 px-2"
                disabled={page <= 1 || snapshotQuery.isFetching}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {hi ? 'पिछला' : 'Prev'}
              </VFButton>
              <span className="px-2 font-mono text-[11px] font-bold text-slate-800 whitespace-nowrap">
                {page} / {snapshotTotalPages}
              </span>
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 px-2"
                disabled={page >= snapshotTotalPages || snapshotQuery.isFetching}
                onClick={() => setPage((p) => Math.min(snapshotTotalPages, p + 1))}
              >
                <span className="inline-flex items-center gap-1">
                  {hi ? 'अगला' : 'Next'}
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </VFButton>
            </div>
          </div>
        </VFCard>

        {/* Right: Live Class & Section Breakdown + Enrollment Mix + Quick Actions */}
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
                  data={classBreakdown.map((c) => ({
                    cls: c.name
                      .replace(/^Class\s+/i, 'C')
                      .replace(/^Nursery$/i, 'Nur'),
                    students: c.total,
                  }))}
                  xKey="cls"
                  dataKeys={[
                    { key: 'students', name: hi ? 'छात्र' : 'Students', color: '#2563eb' },
                  ]}
                  height="100%"
                />
              </div>
            )}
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
                  <span className="font-mono font-bold">{activeCount.toLocaleString('en-IN')} ({pct(activeCount)}%)</span>
                </div>
                <div className="py-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-800">
                    <span className="h-2 w-2 rounded-[2px] bg-indigo-600" />
                    {hi ? 'उत्तीर्ण' : 'Grad.'}
                  </span>
                  <span className="font-mono font-bold">{graduatedCount.toLocaleString('en-IN')} ({pct(graduatedCount)}%)</span>
                </div>
                <div className="py-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                    <span className="h-2 w-2 rounded-[2px] bg-amber-500" />
                    {hi ? 'अन्य' : 'Other'}
                  </span>
                  <span className="font-mono font-bold">{otherCount.toLocaleString('en-IN')} ({pct(otherCount)}%)</span>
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
