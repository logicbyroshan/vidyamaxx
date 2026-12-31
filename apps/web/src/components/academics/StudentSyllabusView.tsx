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
                      ? 'bg-slate-900 border-slate-900 text-white font-bold'
                      : 'bg-white border-border text-foreground hover:border-slate-400 font-semibold',
                  )}
                >
                  <span>{c.full_name}</span>
                  {c.class_section && (
                    <span className={cn('text-[10.5px] font-mono', selected ? 'text-slate-300' : 'text-muted-foreground')}>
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
            {subjects.map((sub) => {
              const remaining = Math.max(0, sub.total_chapters - sub.completed_chapters);
              return (
                <VFCard
                  key={sub.id}
                  onClick={() => setSelectedSubject(sub)}
                  className="cursor-pointer hover:border-slate-400 transition-colors overflow-hidden rounded-[4px]"
                  bodyClassName="p-0 flex flex-col h-full"
                >
                  {/* Neutral Subject Header Band */}
                  <div className="px-3 py-2.5 border-b border-border bg-slate-50 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-9 w-9 rounded-[4px] border border-border bg-white text-foreground flex items-center justify-center shrink-0">
                        <BookOpen className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-foreground truncate leading-tight">
                          {sub.name}
                        </h3>
                        <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">
                          {sub.type || tr('Core Subject', 'मुख्य विषय')}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-bold bg-white border border-border text-foreground rounded-[4px] px-2 py-0.5 shrink-0">
                      {sub.code}
                    </span>
                  </div>

                  {/* Details Body */}
                  <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between bg-white">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-foreground">
                        <UserCheck className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="text-muted-foreground font-medium">{tr('Teacher', 'शिक्षक')}:</span>
                        <span className="font-bold text-foreground truncate">
                          {sub.teacher_in_charge || tr('Not assigned', 'नियुक्त नहीं')}
                        </span>
                      </div>

                      {sub.book_title && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Layers className="h-4 w-4 text-muted-foreground shrink-0" />
                          <span className="truncate font-medium">{sub.book_title}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="rounded-[4px] border border-border bg-slate-50 px-2 py-1.5 text-center">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Chapters', 'अध्याय')}</div>
                          <div className="text-sm font-black font-mono text-foreground">{sub.total_chapters}</div>
                        </div>
                        <div className="rounded-[4px] border border-border bg-slate-50 px-2 py-1.5 text-center">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Covered', 'पूर्ण')}</div>
                          <div className="text-sm font-black font-mono text-foreground">{sub.completed_chapters}</div>
                        </div>
                        <div className="rounded-[4px] border border-border bg-slate-50 px-2 py-1.5 text-center">
                          <div className="text-[10px] font-bold uppercase text-muted-foreground">{tr('Left', 'शेष')}</div>
                          <div className="text-sm font-black font-mono text-foreground">{remaining}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="px-3 py-2 bg-slate-50 border-t border-border flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground font-semibold">
                      <Clock className="h-3.5 w-3.5" />
                      {sub.weekly_periods} {tr('periods / week', 'पीरियड / सप्ताह')}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-foreground">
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
            <div className="rounded-[4px] border border-border bg-slate-50 p-2.5 flex items-center justify-between text-xs font-bold">
              <span>{tr('Chapters Covered', 'पूर्ण अध्याय')}</span>
              <span className="font-mono text-foreground">
                {selectedSubject.completed_chapters} / {selectedSubject.total_chapters}
              </span>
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
                        ? 'bg-slate-50 border-border text-foreground'
                        : 'bg-white border-border text-foreground',
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {ch.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-foreground shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                      )}
                      <span className="truncate font-semibold">
                        <span className="font-mono text-muted-foreground mr-1.5">{idx + 1}.</span>
                        {ch.title}
                      </span>
                    </div>
                    <VFBadge variant="outline" className="text-[10px] rounded-[4px] shrink-0">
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
