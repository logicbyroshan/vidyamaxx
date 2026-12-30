import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { apiClient } from '@vidyafloww/api';
import { ROLES } from '@vidyafloww/constants';
import {
  VFBadge,
  VFBarChart,
  VFButton,
  VFCard,
  VFPieChart,
  VFStatCard,
} from '@vidyafloww/ui';
import {
  ArrowUpRight,
  FileSpreadsheet,
  GraduationCap,
  Home,
  IdCard,
  Layers,
  ListChecks,
  SlidersHorizontal,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { getEffectiveUserRoles, useGlobalStore } from '../../stores/globalStore';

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
  const activeMembership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const effectiveRoles = getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type);
  const canBulkUpdate =
    effectiveRoles.includes(ROLES.PRINCIPAL) || effectiveRoles.includes(ROLES.DEMO);

  const summaryQuery = useQuery({
    queryKey: ['students-overview-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/students/overview-summary/');
      return (res.data?.data ?? res.data) as OverviewSummaryResponse;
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
  const houses = summary?.houses ?? [];

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  const quickActions = [
    {
      id: 'directory',
      label: hi ? 'छात्र निर्देशिका' : 'Directory',
      icon: Users,
      primary: true,
      onClick: onOpenRoster,
    },
    ...(canManageStudents
      ? [
          {
            id: 'classes',
            label: hi ? 'कक्षाएँ' : 'Classes',
            icon: Layers,
            onClick: () => navigate({ to: '/students', search: { view: 'classes' } as never }),
          },
          {
            id: 'houses',
            label: hi ? 'हाउस' : 'Houses',
            icon: Home,
            onClick: () => navigate({ to: '/students', search: { view: 'houses' } as never }),
          },
          {
            id: 'promotion',
            label: hi ? 'पदोन्नति' : 'Promotion',
            icon: ArrowUpRight,
            onClick: () => navigate({ to: '/students', search: { view: 'promotion' } as never }),
          },
          {
            id: 'transfer',
            label: hi ? 'स्थानांतरण / TC' : 'Transfer / TC',
            icon: UserX,
            onClick: () => navigate({ to: '/students', search: { view: 'transfer' } as never }),
          },
          {
            id: 'roll-numbers',
            label: hi ? 'रोल नंबर' : 'Roll Numbers',
            icon: ListChecks,
            onClick: () => navigate({ to: '/students', search: { view: 'roll-numbers' } as never }),
          },
          {
            id: 'gate-pass',
            label: hi ? 'गेट पास' : 'Gate Pass',
            icon: IdCard,
            onClick: () => navigate({ to: '/students', search: { view: 'gate-pass' } as never }),
          },
          ...(canBulkUpdate
            ? [
                {
                  id: 'bulk-update',
                  label: hi ? 'बल्क अपडेट' : 'Bulk Update',
                  icon: SlidersHorizontal,
                  onClick: () => navigate({ to: '/students', search: { view: 'bulk-update' } as never }),
                },
              ]
            : []),
          {
            id: 'reports',
            label: hi ? 'रिपोर्ट' : 'Reports',
            icon: FileSpreadsheet,
            onClick: () => navigate({ to: '/students', search: { view: 'reports' } as never }),
          },
        ]
      : []),
  ];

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
        {/* Left (Big Place): Class & Section Split Chart + Compact Section Breakdown */}
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{hi ? 'कक्षा एवं अनुभाग वितरण' : 'Class & Section Split'}</span>
              <VFBadge variant="secondary" className="font-mono text-[10px] shrink-0">
                {totalClasses} {hi ? 'कक्षाएँ' : 'classes'} · {totalSections} {hi ? 'सेक्शन' : 'sections'}
              </VFBadge>
            </div>
          }
          actions={
            canManageStudents ? (
              <VFButton
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs"
                onClick={() => navigate({ to: '/students', search: { view: 'classes' } as never })}
              >
                {hi ? 'कक्षा प्रबंधन' : 'Manage Classes'}
              </VFButton>
            ) : undefined
          }
          bodyClassName="p-3 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden"
        >
          {summaryQuery.isPending ? (
            <div className="flex-1 min-h-[240px] rounded-[4px] bg-slate-100 animate-pulse" />
          ) : classBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
              {hi ? 'अभी कोई कक्षा डेटा उपलब्ध नहीं है।' : 'No class breakdown data available yet.'}
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-[220px] w-full">
                <VFBarChart
                  data={classBreakdown.map((c) => ({
                    cls: c.name
                      .replace(/^Class\s+/i, 'C')
                      .replace(/^Nursery$/i, 'Nur'),
                    students: c.total,
                    active: c.active,
                  }))}
                  xKey="cls"
                  dataKeys={[
                    { key: 'students', name: hi ? 'कुल छात्र' : 'Total', color: '#2563eb' },
                    { key: 'active', name: hi ? 'सक्रिय' : 'Active', color: '#059669' },
                  ]}
                  height="100%"
                />
              </div>

              <div className="shrink-0 max-h-[156px] overflow-y-auto border-t border-border pt-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {classBreakdown.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        canManageStudents
                          ? navigate({ to: '/students', search: { view: 'classes' } as never })
                          : onOpenRoster()
                      }
                      className="text-left rounded-[4px] border border-border bg-slate-50/70 hover:bg-orange-50/40 hover:border-primary/50 px-2.5 py-1.5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-slate-950 truncate">{c.name}</span>
                        <span className="font-mono text-xs font-black text-primary shrink-0">
                          {c.total.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-muted-foreground font-mono truncate mt-0.5">
                        {c.sections.length > 0
                          ? c.sections.map((s) => `${s.name}:${s.total}`).join(' · ')
                          : `${hi ? 'सक्रिय' : 'Active'}: ${c.active}`}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </VFCard>

        {/* Right: Quick Actions (expanded) + Enrollment Mix + Houses */}
        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2 overflow-y-auto no-scrollbar">
          <VFCard
            className="shrink-0"
            title={hi ? 'त्वरित कार्य' : 'Quick Actions'}
            bodyClassName="p-2.5 grid grid-cols-2 gap-1.5"
          >
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <VFButton
                  key={action.id}
                  size="sm"
                  variant={action.primary ? 'primary' : 'outline'}
                  className="w-full justify-between h-8 px-2.5 text-xs"
                  onClick={action.onClick}
                >
                  <span className="truncate">{action.label}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                </VFButton>
              );
            })}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'नामांकन अनुपात' : 'Enrollment Mix'} bodyClassName="p-2.5">
            <div className="flex items-center gap-3">
              <div className="w-[112px] shrink-0">
                <VFPieChart
                  data={[
                    { name: hi ? 'सक्रिय' : 'Active', value: activeCount, color: '#059669' },
                    { name: hi ? 'उत्तीर्ण' : 'Grad.', value: graduatedCount, color: '#4f46e5' },
                    { name: hi ? 'अन्य' : 'Other', value: otherCount, color: '#d97706' },
                  ]}
                  height={112}
                  innerRadius={32}
                  outerRadius={50}
                  centerValue={total}
                  centerLabel={hi ? 'छात्र' : 'Students'}
                />
              </div>
              <div className="flex-1 min-w-0 divide-y divide-slate-200 text-xs">
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <span className="h-2 w-2 rounded-[2px] bg-emerald-600" />
                    {hi ? 'सक्रिय' : 'Active'}
                  </span>
                  <span className="font-mono font-bold">{activeCount.toLocaleString('en-IN')} ({pct(activeCount)}%)</span>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-800">
                    <span className="h-2 w-2 rounded-[2px] bg-indigo-600" />
                    {hi ? 'उत्तीर्ण' : 'Grad.'}
                  </span>
                  <span className="font-mono font-bold">{graduatedCount.toLocaleString('en-IN')} ({pct(graduatedCount)}%)</span>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                    <span className="h-2 w-2 rounded-[2px] bg-amber-500" />
                    {hi ? 'अन्य' : 'Other'}
                  </span>
                  <span className="font-mono font-bold">{otherCount.toLocaleString('en-IN')} ({pct(otherCount)}%)</span>
                </div>
              </div>
            </div>
          </VFCard>

          {houses.length > 0 && (
            <VFCard
              className="shrink-0"
              title={hi ? 'हाउस वितरण' : 'House Strength'}
              actions={
                canManageStudents ? (
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => navigate({ to: '/students', search: { view: 'houses' } as never })}
                  >
                    {hi ? 'देखें' : 'View'}
                  </VFButton>
                ) : undefined
              }
              bodyClassName="p-2.5 grid grid-cols-2 gap-1.5"
            >
              {houses.map((h) => (
                <div
                  key={h.name}
                  className="flex items-center justify-between gap-2 rounded-[4px] border border-border bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-semibold text-slate-800 truncate">{h.name}</span>
                  <span className="font-mono font-bold text-slate-950 shrink-0">{h.count.toLocaleString('en-IN')}</span>
                </div>
              ))}
            </VFCard>
          )}
        </div>
      </div>
    </div>
  );
}
