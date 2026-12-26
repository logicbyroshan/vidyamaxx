import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { cn, VFBadge, VFButton, VFCard, VFPersonPhoto, VFStatCard } from '@vidyafloww/ui';
import {
  ArrowRight,
  Banknote,
  Building2,
  CalendarOff,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  UserCheck,
  UserPlus,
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

  const modules = [
    {
      title: hi ? 'स्टाफ पंजीकरण' : 'Registration',
      desc: hi ? 'निर्देशिका देखें, प्रोफ़ाइल खोलें व नए सदस्य जोड़ें।' : 'Browse directory, open profiles, and register staff.',
      icon: UserPlus,
      accent: 'bg-orange-100 border-orange-400 text-orange-800',
      action: onOpenDirectory,
    },
    {
      title: hi ? 'स्टाफ दस्तावेज़' : 'Documents',
      desc: hi ? 'नियुक्ति पत्र, KYC व प्रमाण पत्र अपलोड और डाउनलोड।' : 'Upload and download offer letters, KYC, and files.',
      icon: FileText,
      accent: 'bg-indigo-100 border-indigo-400 text-indigo-800',
      action: () => navigate({ to: '/teachers', search: { view: 'documents' } as never }),
    },
    {
      title: hi ? 'स्टाफ अवकाश' : 'Staff Leave',
      desc: hi ? 'अवकाश आवेदन, स्वीकृति/अस्वीकृति व रिपोर्ट।' : 'Review leave requests, approvals, and absences.',
      icon: CalendarOff,
      accent: 'bg-amber-100 border-amber-400 text-amber-800',
      action: () => navigate({ to: '/leave' }),
    },
    {
      title: hi ? 'स्टाफ वेतन' : 'Staff Salary',
      desc: hi ? 'मासिक वेतन संरचना, कटौतियाँ व भुगतान।' : 'Manage payroll runs, deductions, and salary slips.',
      icon: Banknote,
      accent: 'bg-emerald-100 border-emerald-400 text-emerald-800',
      action: () => navigate({ to: '/payroll' }),
    },
    {
      title: hi ? 'स्टाफ रिपोर्ट' : 'Reports',
      desc: hi ? 'विभाग-वार रिपोर्ट प्रिंट व CSV निर्यात।' : 'Filter records by department, print, and export CSV.',
      icon: FileSpreadsheet,
      accent: 'bg-blue-100 border-blue-400 text-blue-800',
      action: () => navigate({ to: '/teachers', search: { view: 'reports' } as never }),
    },
    {
      title: hi ? 'भूमिकाएँ एवं पहुँच' : 'Role Access',
      desc: hi ? 'एग्ज़ीक्यूटिव व कक्षा-वार मॉड्यूल एक्सेस प्रबंधन।' : 'Assign executive roles, modules, and RBAC matrix.',
      icon: ShieldCheck,
      accent: 'bg-rose-100 border-rose-400 text-rose-800',
      action: () => navigate({ to: '/teachers', search: { view: 'roles' } as never }),
    },
  ];

  const featuredStaff = staff.slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard title={hi ? 'कुल स्टाफ' : 'Total Staff'} value={String(total)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active Staff'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निष्क्रिय / निकास' : 'Inactive / Exited'} value={String(inactiveCount)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(deptMap.length)} accentColor="indigo" icon={<Building2 className="h-[18px] w-[18px]" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Left: Balanced Module Launcher + Department Bars */}
        <div className="lg:col-span-2 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {modules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.title}
                  type="button"
                  onClick={mod.action}
                  className="text-left rounded-[4px] border border-slate-500 bg-white hover:border-slate-900 shadow-xs p-3 transition-all cursor-pointer flex items-start gap-3 group"
                >
                  <div className={cn('h-9 w-9 shrink-0 rounded-[4px] border flex items-center justify-center', mod.accent)}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-slate-950 truncate">{mod.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-orange-700 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{mod.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <VFCard title={hi ? 'विभाग-वार वितरण' : 'Department Strength'} bodyClassName="p-3 space-y-2">
            {deptMap.length === 0 ? (
              <p className="text-xs text-slate-600">{hi ? 'कोई स्टाफ डेटा नहीं' : 'No staff records loaded'}</p>
            ) : (
              deptMap.map(([dept, count]) => (
                <div key={dept} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 truncate">{dept}</span>
                    <span className="font-mono font-bold text-slate-800">{count}</span>
                  </div>
                  <div className="h-2 w-full rounded-[2px] bg-slate-200 border border-slate-300 overflow-hidden">
                    <div
                      className="h-full bg-indigo-700"
                      style={{ width: `${Math.max(10, Math.round((count / maxDeptCount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </VFCard>
        </div>

        {/* Right: Quick Actions + Staff Snapshot */}
        <div className="space-y-3">
          <VFCard title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 flex flex-col gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={onOpenDirectory}>
              <span>{hi ? 'स्टाफ पंजीकरण खोलें' : 'Open Registration'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/payroll' })}>
              <span>{hi ? 'वेतन प्रबंधन' : 'Manage Staff Salary'}</span>
              <Banknote className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/teachers', search: { view: 'roles' } as never })}>
              <span>{hi ? 'भूमिकाएँ एवं पहुँच' : 'Assign Role Access'}</span>
              <ShieldCheck className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>

          <VFCard title={hi ? 'प्रमुख स्टाफ' : 'Faculty Snapshot'} bodyClassName="p-0">
            <div className="divide-y divide-slate-200">
              {featuredStaff.length === 0 ? (
                <p className="p-4 text-xs text-slate-600 text-center">{hi ? 'कोई स्टाफ नहीं' : 'No staff loaded'}</p>
              ) : (
                featuredStaff.map((s) => (
                  <button
                    key={s.id || s.code}
                    type="button"
                    onClick={() =>
                      s.id &&
                      navigate({
                        to: '/teachers/$staffId',
                        params: { staffId: encodeURIComponent(s.id) },
                      })
                    }
                    className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-orange-50/70 transition-colors text-left cursor-pointer"
                  >
                    <VFPersonPhoto src={s.avatarUrl} name={s.name || 'Staff'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-950 truncate">{s.name}</p>
                      <p className="text-[11px] text-slate-600 truncate">{s.designation || s.department}</p>
                    </div>
                    <VFBadge variant={String(s.status || '').toLowerCase() === 'active' ? 'success' : 'outline'} className="shrink-0">
                      {s.status}
                    </VFBadge>
                  </button>
                ))
              )}
            </div>
          </VFCard>
        </div>
      </div>
    </div>
  );
}
