import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { cn, VFBadge, VFCard, VFStatCard } from '@vidyafloww/ui';
import {
  ArrowRight,
  Award,
  ClipboardList,
  Contact,
  GraduationCap,
  IdCard,
  PhoneCall,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface StudentSummaryItem {
  class?: string;
  status?: string;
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
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [students, hi]);

  const modules = [
    {
      title: hi ? 'सभी छात्र सूची' : 'All Students',
      desc: hi ? 'नामांकित छात्रों की खोज, प्रोफ़ाइल और रिकॉर्ड प्रबंधन।' : 'Browse enrolled roster, open profiles, and manage student records.',
      icon: GraduationCap,
      accent: 'bg-orange-100 border-orange-400 text-orange-800',
      action: onOpenRoster,
    },
    {
      title: hi ? 'प्रवेश आवेदन' : 'Admissions',
      desc: hi ? 'नए प्रवेश फ़ॉर्म, स्वीकृति प्रक्रिया और नामांकन।' : 'Review new applications, approve candidates, and enroll students.',
      icon: UserPlus,
      accent: 'bg-blue-100 border-blue-400 text-blue-800',
      action: () => navigate({ to: '/admissions' }),
    },
    {
      title: hi ? 'पूछताछ फ़नल' : 'Enquiries',
      desc: hi ? 'फ़नल चरणों के माध्यम से अभिभावक लीड्स ट्रैक करें।' : 'Track parent leads across the 4-step enquiry funnel.',
      icon: PhoneCall,
      accent: 'bg-amber-100 border-amber-400 text-amber-800',
      action: () => navigate({ to: '/enquiries' }),
    },
    {
      title: hi ? 'प्रमाण पत्र' : 'Certificates',
      desc: hi ? 'बोनाफाइड, चरित्र और TC प्रमाण पत्र जारी करें।' : 'Generate and print official Bonafide, Character, and TC certificates.',
      icon: Award,
      accent: 'bg-emerald-100 border-emerald-400 text-emerald-800',
      action: () => navigate({ to: '/certificates' }),
    },
    {
      title: hi ? 'पहचान पत्र' : 'ID Cards',
      desc: hi ? 'छात्र पहचान पत्र सत्यापन और प्रिंट तैयार करें।' : 'Verify student photos and prepare printable ID card batches.',
      icon: IdCard,
      accent: 'bg-indigo-100 border-indigo-400 text-indigo-800',
      action: () => navigate({ to: '/id-cards' }),
    },
    {
      title: hi ? 'रिपोर्ट कार्ड' : 'Report Cards',
      desc: hi ? 'शैक्षणिक परिणाम संकलन और रिपोर्ट कार्ड जारी करें।' : 'Compile assessment scores and issue student report cards.',
      icon: ClipboardList,
      accent: 'bg-cyan-100 border-cyan-400 text-cyan-800',
      action: () => navigate({ to: '/report-cards' }),
    },
    {
      title: hi ? 'पूर्व छात्र' : 'Alumni',
      desc: hi ? 'उत्तीर्ण छात्रों का नेटवर्क और रिकॉर्ड।' : 'Maintain graduate records and alumni directory access.',
      icon: Contact,
      accent: 'bg-slate-200 border-slate-400 text-slate-800',
      action: () => navigate({ to: '/alumni' }),
    },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard title={hi ? 'कुल छात्र' : 'Total Students'} value={String(total)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय छात्र' : 'Active Enrolled'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'कक्षाएँ' : 'Classes'} value={String(classMap.length)} accentColor="amber" icon={<ClipboardList className="h-[18px] w-[18px]" />} />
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

        <VFCard className="lg:self-start" title={hi ? 'कक्षा-वार वितरण' : 'Class Distribution'} bodyClassName="p-0">
          <div className="divide-y divide-slate-200 max-h-[360px] overflow-y-auto no-scrollbar">
            {classMap.length === 0 ? (
              <p className="p-4 text-xs text-slate-600 text-center">{hi ? 'कोई छात्र डेटा नहीं' : 'No student records loaded'}</p>
            ) : (
              classMap.map(([cls, count]) => (
                <div key={cls} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">{cls}</span>
                  <VFBadge variant="outline" className="font-mono">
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
