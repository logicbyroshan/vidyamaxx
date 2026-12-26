import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { cn, VFBadge, VFCard, VFStatCard } from '@vidyafloww/ui';
import {
  ArrowRight,
  Banknote,
  Building2,
  CalendarOff,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface StaffSummaryItem {
  department?: string;
  status?: string;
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
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [staff, hi]);

  const modules = [
    {
      title: hi ? 'स्टाफ निर्देशिका' : 'Staff Directory',
      desc: hi ? 'शिक्षक व कर्मचारियों की प्रोफ़ाइल, योग्यता और विभाग देखें।' : 'Browse faculty profiles, qualifications, schedules, and exit records.',
      icon: Users,
      accent: 'bg-orange-100 border-orange-400 text-orange-800',
      action: onOpenDirectory,
    },
    {
      title: hi ? 'स्टाफ उपस्थिति' : 'Staff Attendance',
      desc: hi ? 'उपस्थिति स्थिति और विभागवार स्टाफ सारांश खोलें।' : 'Open the staff attendance roster inside the Attendance module.',
      icon: UserCheck,
      accent: 'bg-emerald-100 border-emerald-400 text-emerald-800',
      action: () => navigate({ to: '/attendance', search: { view: 'staff' } as never }),
    },
    {
      title: hi ? 'स्टाफ अवकाश' : 'Staff Leave',
      desc: hi ? 'अवकाश आवेदन, स्वीकृति/अस्वीकृति और अनुपस्थिति रिपोर्ट।' : 'Review leave requests, approvals, and staff absence reports.',
      icon: CalendarOff,
      accent: 'bg-amber-100 border-amber-400 text-amber-800',
      action: () => navigate({ to: '/leave' }),
    },
    {
      title: hi ? 'वेतन (Payroll)' : 'Payroll',
      desc: hi ? 'मासिक वेतन संरचना, कटौतियाँ और भुगतान प्रक्रिया।' : 'Manage monthly payroll runs, deductions, and salary slips.',
      icon: Banknote,
      accent: 'bg-blue-100 border-blue-400 text-blue-800',
      action: () => navigate({ to: '/payroll' }),
    },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard title={hi ? 'कुल स्टाफ' : 'Total Staff'} value={String(total)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय' : 'Active Staff'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'निष्क्रिय / निकास' : 'Inactive / Exited'} value={String(inactiveCount)} accentColor="rose" icon={<UserX className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विभाग' : 'Departments'} value={String(deptMap.length)} accentColor="indigo" icon={<Building2 className="h-[18px] w-[18px]" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {modules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.title}
                type="button"
                onClick={mod.action}
                className="text-left rounded-[4px] border border-slate-500 bg-white hover:border-slate-900 shadow-xs p-3.5 transition-all cursor-pointer flex items-start gap-3 group"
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

        <VFCard className="lg:self-start" title={hi ? 'विभाग-वार वितरण' : 'Department Breakdown'} bodyClassName="p-0">
          <div className="divide-y divide-slate-200 max-h-[360px] overflow-y-auto no-scrollbar">
            {deptMap.length === 0 ? (
              <p className="p-4 text-xs text-slate-600 text-center">{hi ? 'कोई स्टाफ डेटा नहीं' : 'No staff records loaded'}</p>
            ) : (
              deptMap.map(([dept, count]) => (
                <div key={dept} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900 truncate">{dept}</span>
                  <VFBadge variant="outline" className="font-mono shrink-0">
                    {count}
                  </VFBadge>
                </div>
              ))
            )}
          </div>
        </VFCard>
      </div>
    </div>
  );
}
