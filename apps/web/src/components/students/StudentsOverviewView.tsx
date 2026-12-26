import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { cn, VFBadge, VFButton, VFCard, VFPersonPhoto, VFStatCard } from '@vidyafloww/ui';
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
  id?: string;
  admNo?: string;
  name?: string;
  class?: string;
  section?: string;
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

  const modules = [
    {
      title: hi ? 'छात्र प्रोफ़ाइल' : 'Profiles',
      desc: hi ? 'नामांकित सूची, खोज व पूर्ण छात्र प्रोफ़ाइल।' : 'Browse roster and open full student profiles.',
      icon: GraduationCap,
      accent: 'bg-orange-100 border-orange-400 text-orange-800',
      action: onOpenRoster,
    },
    {
      title: hi ? 'पहचान पत्र' : 'ID Cards',
      desc: hi ? 'फ़ोटो सत्यापन व प्रिंट योग्य बैच।' : 'Verify photos and issue ID card batches.',
      icon: IdCard,
      accent: 'bg-indigo-100 border-indigo-400 text-indigo-800',
      action: () => navigate({ to: '/id-cards' }),
    },
    {
      title: hi ? 'कक्षाएँ' : 'Classes',
      desc: hi ? 'कक्षा-अनुभाग संरचना व छात्र संख्या।' : 'Inspect classes, sections, and strength.',
      icon: Layers,
      accent: 'bg-blue-100 border-blue-400 text-blue-800',
      action: () => navigate({ to: '/students', search: { view: 'classes' } as never }),
    },
    {
      title: hi ? 'पदोन्नति' : 'Promotion',
      desc: hi ? 'नए सत्र में बैच पदोन्नति।' : 'Promote active students to the next class.',
      icon: ArrowUpRight,
      accent: 'bg-emerald-100 border-emerald-400 text-emerald-800',
      action: () => navigate({ to: '/students', search: { view: 'promotion' } as never }),
    },
    {
      title: hi ? 'स्थानांतरण' : 'Transfer',
      desc: hi ? 'TC प्रिंट, निकास व पुनः प्रवेश।' : 'Issue TC, withdraw, or re-admit students.',
      icon: UserX,
      accent: 'bg-rose-100 border-rose-400 text-rose-800',
      action: () => navigate({ to: '/students', search: { view: 'transfer' } as never }),
    },
    {
      title: hi ? 'दस्तावेज़' : 'Documents',
      desc: hi ? 'KYC व प्रमाण पत्र अपलोड/डाउनलोड।' : 'Upload and download dossier files.',
      icon: FileText,
      accent: 'bg-amber-100 border-amber-400 text-amber-800',
      action: () => navigate({ to: '/students', search: { view: 'documents' } as never }),
    },
    {
      title: hi ? 'रिपोर्ट' : 'Reports',
      desc: hi ? 'फ़िल्टर की गई सूची, प्रिंट व CSV निर्यात।' : 'Filter rosters, print summaries, and export CSV reports.',
      icon: FileSpreadsheet,
      accent: 'bg-cyan-100 border-cyan-400 text-cyan-800',
      action: () => navigate({ to: '/students', search: { view: 'reports' } as never }),
      wide: true,
    },
  ];

  const featuredStudents = students.slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard title={hi ? 'कुल छात्र' : 'Total Students'} value={String(total)} accentColor="blue" icon={<Users className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'सक्रिय छात्र' : 'Active Enrolled'} value={String(activeCount)} accentColor="emerald" icon={<UserCheck className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'उत्तीर्ण' : 'Graduated'} value={String(graduatedCount)} accentColor="indigo" icon={<GraduationCap className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'कक्षाएँ' : 'Classes'} value={String(classMap.length)} accentColor="amber" icon={<ClipboardList className="h-[18px] w-[18px]" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Left: Balanced Module Launcher + Class Strength Bars */}
        <div className="lg:col-span-2 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {modules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.title}
                  type="button"
                  onClick={mod.action}
                  className={cn(
                    'text-left rounded-[4px] border border-slate-500 bg-white hover:border-slate-900 shadow-xs p-3 transition-all cursor-pointer flex items-start gap-3 group',
                    mod.wide && 'sm:col-span-2'
                  )}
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

          <VFCard title={hi ? 'कक्षा-वार छात्र संख्या' : 'Class Enrollment Distribution'} bodyClassName="p-3 space-y-2">
            {classMap.length === 0 ? (
              <p className="text-xs text-slate-600">{hi ? 'कोई छात्र डेटा नहीं' : 'No student records loaded'}</p>
            ) : (
              classMap.map(([cls, count]) => (
                <div key={cls} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">{cls}</span>
                    <span className="font-mono font-bold text-slate-800">{count}</span>
                  </div>
                  <div className="h-2 w-full rounded-[2px] bg-slate-200 border border-slate-300 overflow-hidden">
                    <div
                      className="h-full bg-blue-700"
                      style={{ width: `${Math.max(8, Math.round((count / maxClassCount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </VFCard>
        </div>

        {/* Right: Quick Actions + Student Profiles Snapshot */}
        <div className="space-y-3">
          <VFCard title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 flex flex-col gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={onOpenRoster}>
              <span>{hi ? 'सभी छात्र प्रोफ़ाइल' : 'Open Student Profiles'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/students', search: { view: 'promotion' } as never })}>
              <span>{hi ? 'छात्र पदोन्नति चलाएँ' : 'Run Student Promotion'}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => navigate({ to: '/students', search: { view: 'reports' } as never })}>
              <span>{hi ? 'छात्र CSV निर्यात' : 'Export Roster CSV'}</span>
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>

          <VFCard title={hi ? 'प्रमुख छात्र' : 'Student Snapshot'} bodyClassName="p-0">
            <div className="divide-y divide-slate-200">
              {featuredStudents.length === 0 ? (
                <p className="p-4 text-xs text-slate-600 text-center">{hi ? 'कोई छात्र नहीं' : 'No students loaded'}</p>
              ) : (
                featuredStudents.map((s) => (
                  <button
                    key={s.id || s.admNo}
                    type="button"
                    onClick={() =>
                      s.id &&
                      navigate({
                        to: '/students/$studentId',
                        params: { studentId: encodeURIComponent(s.id) },
                      })
                    }
                    className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-orange-50/70 transition-colors text-left cursor-pointer"
                  >
                    <VFPersonPhoto src={s.avatarUrl} name={s.name || 'Student'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-950 truncate">{s.name}</p>
                      <p className="text-[11px] font-mono text-slate-600 truncate">
                        {s.admNo} · {s.class}{s.section ? `-${s.section}` : ''}
                      </p>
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
