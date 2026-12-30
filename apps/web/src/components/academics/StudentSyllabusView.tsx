import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFPageContainer,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Layers,
  UserCheck,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface SyllabusChapter {
  id: string;
  title: string;
  completed: boolean;
}

interface StudentSubjectSyllabus {
  id: string;
  code: string;
  name: string;
  type: string;
  weekly_periods: number;
  theory_marks: number;
  internal_marks: number;
  teacher_in_charge: string;
  book_title: string;
  total_chapters: number;
  completed_chapters: number;
  progress_pct: number;
  chapters: SyllabusChapter[];
}

const SUBJECT_ACCENTS = [
  { header: 'bg-blue-50 border-blue-200', icon: 'bg-blue-600 text-white', bar: 'bg-blue-600', pct: 'text-blue-700' },
  { header: 'bg-emerald-50 border-emerald-200', icon: 'bg-emerald-600 text-white', bar: 'bg-emerald-600', pct: 'text-emerald-700' },
  { header: 'bg-indigo-50 border-indigo-200', icon: 'bg-indigo-600 text-white', bar: 'bg-indigo-600', pct: 'text-indigo-700' },
  { header: 'bg-amber-50 border-amber-200', icon: 'bg-amber-600 text-white', bar: 'bg-amber-600', pct: 'text-amber-700' },
  { header: 'bg-rose-50 border-rose-200', icon: 'bg-rose-600 text-white', bar: 'bg-rose-600', pct: 'text-rose-700' },
  { header: 'bg-teal-50 border-teal-200', icon: 'bg-teal-600 text-white', bar: 'bg-teal-600', pct: 'text-teal-700' },
];

interface ChildSyllabusBundle {
  id: string;
  full_name: string;
  admission_number: string;
  class_section: string;
  subjects: StudentSubjectSyllabus[];
}

export function StudentSyllabusView({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [selectedSubject, setSelectedSubject] = React.useState<StudentSubjectSyllabus | null>(null);
  const [selectedChildId, setSelectedChildId] = React.useState<string>('');

  React.useEffect(() => {
    document.title = (isHindi ? 'पाठ्यक्रम' : 'Syllabus') + ' – AdarshFlow';
  }, [isHindi]);

  const query = useQuery({
    queryKey: ['student-syllabus', scope],
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{
        subjects?: StudentSubjectSyllabus[];
        children?: ChildSyllabusBundle[];
      }>('/api/v1/academics/syllabus/my/', { signal });
      return {
        subjects: res.data.subjects ?? [],
        children: res.data.children ?? [],
      };
    },
  });

  const children = query.data?.children ?? [];
  const activeChild =
    children.find((c) => c.id === selectedChildId) ?? children[0] ?? null;
  const subjects = activeChild ? activeChild.subjects : (query.data?.subjects ?? []);

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2 pb-2">
        {children.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap rounded-[4px] border border-border bg-slate-100/80 p-1.5">
            {children.map((c) => {
              const selected = activeChild?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedChildId(c.id);
                    setSelectedSubject(null);
                  }}
                  className={cn(
                    'inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] border text-xs transition-colors cursor-pointer',
                    selected
                      ? 'bg-primary border-orange-800 text-white font-bold shadow-2xs'
                      : 'bg-white border-border text-foreground hover:border-primary/40 font-semibold',
                  )}
                >
                  <span>{c.full_name}</span>
                  {c.class_section && (
                    <span className={cn('text-[10.5px] font-mono', selected ? 'text-orange-100' : 'text-muted-foreground')}>
                      {c.class_section}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {query.isPending ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-52 rounded-[4px] border border-border bg-white animate-pulse" />
            ))}
          </div>
        ) : query.isError ? (
          <VFCard bodyClassName="p-3">
            <VFEmptyState
              compact
              title={tr('Could not load syllabus', 'पाठ्यक्रम लोड नहीं हो सका')}
              description={tr('Please try again in a moment.', 'कृपया कुछ देर बाद पुनः प्रयास करें।')}
              primaryAction={{ label: tr('Retry', 'पुनः प्रयास'), onClick: () => void query.refetch() }}
            />
          </VFCard>
        ) : subjects.length === 0 ? (
          <VFCard bodyClassName="p-3">
            <VFEmptyState
              compact
              icon={<Layers className="h-5 w-5 text-primary" />}
              title={tr('No syllabus published yet', 'अभी कोई पाठ्यक्रम उपलब्ध नहीं है')}
              description={tr(
                'Subjects and chapters assigned by your teachers will appear here.',
                'आपके शिक्षकों द्वारा जोड़े गए विषय व अध्याय यहाँ दिखाई देंगे।',
              )}
            />
          </VFCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {subjects.map((sub, idx) => {
              const accent = SUBJECT_ACCENTS[idx % SUBJECT_ACCENTS.length];
              const remaining = Math.max(0, sub.total_chapters - sub.completed_chapters);
              return (
                <VFCard
                  key={sub.id}
                  onClick={() => setSelectedSubject(sub)}
                  className="cursor-pointer hover:border-slate-400 transition-colors overflow-hidden"
                  bodyClassName="p-0 flex flex-col h-full"
                >
                  {/* Color-coded Subject Header Band */}
                  <div className={cn('px-3 py-2.5 border-b flex items-center justify-between gap-2.5', accent.header)}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={cn('h-10 w-10 rounded-[4px] flex items-center justify-center shrink-0 shadow-xs', accent.icon)}>
                        <BookOpen className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-slate-950 truncate leading-tight">
                          {sub.name}
                        </h3>
                        <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                          {sub.type || tr('Core Subject', 'मुख्य विषय')}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-bold bg-white border border-slate-300 text-slate-800 rounded-[3px] px-2 py-0.5 shrink-0">
                      {sub.code}
                    </span>
                  </div>

                  {/* Details Body */}
                  <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between bg-white">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-slate-800">
                        <UserCheck className="h-4 w-4 text-slate-500 shrink-0" />
                        <span className="text-muted-foreground font-medium">{tr('Teacher', 'शिक्षक')}:</span>
                        <span className="font-bold text-slate-950 truncate">
                          {sub.teacher_in_charge || tr('Not assigned', 'नियुक्त नहीं')}
                        </span>
                      </div>

                      {sub.book_title && (
                        <div className="flex items-center gap-2 text-xs text-slate-700">
                          <Layers className="h-4 w-4 text-slate-500 shrink-0" />
                          <span className="truncate font-medium">{sub.book_title}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="rounded-[4px] border border-border bg-slate-50 px-2 py-1.5 text-center">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Chapters', 'अध्याय')}</div>
                          <div className="text-sm font-black font-mono text-slate-950">{sub.total_chapters}</div>
                        </div>
                        <div className="rounded-[4px] border border-emerald-200 bg-emerald-50/60 px-2 py-1.5 text-center">
                          <div className="text-[10px] font-bold uppercase text-emerald-700">{tr('Covered', 'पूर्ण')}</div>
                          <div className="text-sm font-black font-mono text-emerald-800">{sub.completed_chapters}</div>
                        </div>
                        <div className="rounded-[4px] border border-amber-200 bg-amber-50/60 px-2 py-1.5 text-center">
                          <div className="text-[10px] font-bold uppercase text-amber-700">{tr('Left', 'शेष')}</div>
                          <div className="text-sm font-black font-mono text-amber-900">{remaining}</div>
                        </div>
                      </div>
                    </div>

                    {/* Progress Section */}
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-700">{tr('Syllabus Coverage', 'पाठ्यक्रम प्रगति')}</span>
                        <span className={cn('font-mono text-sm font-black', accent.pct)}>{sub.progress_pct}%</span>
                      </div>
                      <div className="w-full h-2.5 rounded-[3px] bg-slate-200/80 overflow-hidden">
                        <div
                          className={cn('h-full transition-all', accent.bar)}
                          style={{ width: `${Math.min(100, Math.max(0, sub.progress_pct))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="px-3 py-2 bg-slate-50 border-t border-border flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-600 font-semibold">
                      <Clock className="h-3.5 w-3.5 text-slate-500" />
                      {sub.weekly_periods} {tr('periods / week', 'पीरियड / सप्ताह')}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-primary">
                      {tr('Open chapters', 'अध्याय देखें')}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </VFCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Read-Only Chapter Checklist Drawer */}
      <VFDrawer
        isOpen={Boolean(selectedSubject)}
        onClose={() => setSelectedSubject(null)}
        title={selectedSubject ? selectedSubject.name : tr('Syllabus', 'पाठ्यक्रम')}
        description={
          selectedSubject
            ? `${selectedSubject.teacher_in_charge || tr('Unassigned', 'नियुक्त नहीं')} · ${selectedSubject.completed_chapters}/${selectedSubject.total_chapters} ${tr('chapters completed', 'अध्याय पूर्ण')}`
            : undefined
        }
        className="max-w-md"
        bodyClassName="p-3 space-y-2.5"
      >
        {selectedSubject && (
          <>
            <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{tr('Coverage Progress', 'कवरेज प्रगति')}</span>
                <span className="font-mono text-emerald-700">{selectedSubject.progress_pct}%</span>
              </div>
              <div className="w-full h-2 rounded-[2px] bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-600"
                  style={{ width: `${Math.min(100, Math.max(0, selectedSubject.progress_pct))}%` }}
                />
              </div>
            </div>

            {selectedSubject.chapters.length === 0 ? (
              <p className="text-xs text-muted-foreground p-3 text-center">
                {tr('No chapters added for this subject yet.', 'इस विषय के लिए अभी कोई अध्याय नहीं जोड़ा गया है।')}
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedSubject.chapters.map((ch, idx) => (
                  <div
                    key={ch.id}
                    className={cn(
                      'flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] border text-xs',
                      ch.completed
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                        : 'bg-white border-border text-foreground',
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {ch.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                      )}
                      <span className="truncate font-semibold">
                        <span className="font-mono text-muted-foreground mr-1.5">{idx + 1}.</span>
                        {ch.title}
                      </span>
                    </div>
                    <VFBadge variant={ch.completed ? 'success' : 'outline'} className="text-[10px] shrink-0">
                      {ch.completed ? tr('Covered', 'पूर्ण') : tr('Pending', 'शेष')}
                    </VFBadge>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </VFDrawer>
    </VFPageContainer>
  );
}
