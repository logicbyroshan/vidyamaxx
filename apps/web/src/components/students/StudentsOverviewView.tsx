import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { cn, VFBadge, VFCard, VFStatCard } from '@vidyafloww/ui';
import {
  ArrowRight,
  ArrowUpRight,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  IdCard,
  Layers,
  UserCheck,
  Users,
  UserX,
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
      title: hi ? 'छात्र प्रोफ़ाइल' : 'Student Profile',
      desc: hi ? 'नामांकित छात्रों की खोज, प्रोफ़ाइल और रिकॉर्ड प्रबंधन।' : 'Browse enrolled roster, open full profiles, and edit records.',
      icon: GraduationCap,
      accent: 'bg-orange-100 border-orange-400 text-orange-800',
      action: onOpenRoster,
    },
    {
      title: hi ? 'छात्र पहचान पत्र' : 'Student ID Cards',
      desc: hi ? 'छात्र फ़ोटो सत्यापन और प्रिंट योग्य पहचान पत्र बैच।' : 'Verify student photos and generate printable ID card batches.',
      icon: IdCard,
      accent: 'bg-indigo-100 border-indigo-400 text-indigo-800',
      action: () => navigate({ to: '/id-cards' }),
    },
    {
      title: hi ? 'कक्षा एवं अनुभाग प्रबंधन' : 'Class & Section Management',
      desc: hi ? 'कक्षाओं, अनुभागों और प्रत्येक कक्षा की छात्र संख्या देखें।' : 'Inspect classes, sections, and live student distribution.',
      icon: Layers,
      accent: 'bg-blue-100 border-blue-400 text-blue-800',
      action: () => navigate({ to: '/students', search: { view: 'classes' } as never }),
    },
    {
      title: hi ? 'छात्र पदोन्नति' : 'Student Promotion',
      desc: hi ? 'नए सत्र व कक्षा में बैच पदोन्नति दर्ज करें।' : 'Promote selected active students to the next session and class.',
      icon: ArrowUpRight,
      accent: 'bg-emerald-100 border-emerald-400 text-emerald-800',
      action: () => navigate({ to: '/students', search: { view: 'promotion' } as never }),
    },
    {
      title: hi ? 'स्थानांतरण एवं निकास' : 'Transfer & Withdrawal',
      desc: hi ? 'TC जारी करें, निकास दर्ज करें या पुनः प्रवेश बहाल करें।' : 'Issue Transfer Certificates, withdraw, or re-admit students.',
      icon: UserX,
      accent: 'bg-rose-100 border-rose-400 text-rose-800',
      action: () => navigate({ to: '/students', search: { view: 'transfer' } as never }),
    },
    {
      title: hi ? 'छात्र दस्तावेज़' : 'Student Documents',
      desc: hi ? 'KYC, जन्म प्रमाण पत्र व अन्य दस्तावेज़ अपलोड और डाउनलोड।' : 'Upload, browse, and download stored student dossier files.',
      icon: FileText,
      accent: 'bg-amber-100 border-amber-400 text-amber-800',
      action: () => navigate({ to: '/students', search: { view: 'documents' } as never }),
    },
    {
      title: hi ? 'छात्र रिपोर्ट' : 'Student Reports',
      desc: hi ? 'फ़िल्टर की गई छात्र सूची का CSV निर्यात और प्रिंट।' : 'Filter student rosters, print reports, and export CSV files.',
      icon: FileSpreadsheet,
      accent: 'bg-cyan-100 border-cyan-400 text-cyan-800',
      action: () => navigate({ to: '/students', search: { view: 'reports' } as never }),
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
