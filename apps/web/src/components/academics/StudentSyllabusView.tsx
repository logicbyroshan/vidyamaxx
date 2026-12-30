import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFPageContainer,
  VFStatCard,
  cn,
} from '@vidyafloww/ui';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  GraduationCap,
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

export function StudentSyllabusView({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [selectedSubject, setSelectedSubject] = React.useState<StudentSubjectSyllabus | null>(null);

  React.useEffect(() => {
    document.title = (isHindi ? 'पाठ्यक्रम' : 'Syllabus') + ' – AdarshFlow';
  }, [isHindi]);

  const query = useQuery({
    queryKey: ['student-syllabus', scope],
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ subjects?: StudentSubjectSyllabus[] }>(
        '/api/v1/academics/syllabus/my/',
        { signal },
      );
      return res.data.subjects ?? [];
    },
  });

  const subjects = query.data ?? [];
  const totalChapters = subjects.reduce((sum, s) => sum + s.total_chapters, 0);
  const completedChapters = subjects.reduce((sum, s) => sum + s.completed_chapters, 0);
  const overallPct = totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0;
  const totalPeriods = subjects.reduce((sum, s) => sum + (Number(s.weekly_periods) || 0), 0);

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2 pb-2">
        {/* Compact Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <VFStatCard
            title={tr('Subjects', 'विषय')}
            value={subjects.length}
            icon={<BookOpen className="h-4 w-4" />}
            accentColor="blue"
            isLoading={query.isPending}
          />
          <VFStatCard
            title={tr('Completed Chapters', 'पूर्ण अध्याय')}
            value={`${completedChapters} / ${totalChapters}`}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accentColor="emerald"
            isLoading={query.isPending}
          />
          <VFStatCard
            title={tr('Syllabus Covered', 'कुल पाठ्यक्रम')}
            value={`${overallPct}%`}
            icon={<GraduationCap className="h-4 w-4" />}
            accentColor="primary"
            isLoading={query.isPending}
          />
          <VFStatCard
            title={tr('Weekly Periods', 'साप्ताहिक पीरियड')}
            value={totalPeriods}
            icon={<Clock className="h-4 w-4" />}
            accentColor="indigo"
            isLoading={query.isPending}
          />
        </div>

        {query.isPending ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-36 rounded-[4px] border border-border bg-white animate-pulse" />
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {subjects.map((sub) => {
              const barColor =
                sub.progress_pct >= 75
                  ? 'bg-emerald-600'
                  : sub.progress_pct >= 40
                    ? 'bg-amber-500'
                    : 'bg-primary';
              return (
                <VFCard
                  key={sub.id}
                  onClick={() => setSelectedSubject(sub)}
                  className="cursor-pointer hover:border-primary/50 transition-colors overflow-hidden"
                  bodyClassName="p-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-foreground truncate">{sub.name}</h3>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted-foreground">
                        <UserCheck className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        <span className="truncate font-semibold">
                          {sub.teacher_in_charge || tr('Teacher not assigned', 'शिक्षक नियुक्त नहीं')}
                        </span>
                      </div>
                    </div>
                    <VFBadge variant="outline" className="font-mono text-[10px] shrink-0">
                      {sub.code}
                    </VFBadge>
                  </div>

                  {sub.book_title && (
                    <div className="text-[11px] text-slate-600 flex items-center gap-1.5 truncate">
                      <BookOpen className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate">{sub.book_title}</span>
                    </div>
                  )}

                  <div className="space-y-1 pt-1 border-t border-slate-100">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-muted-foreground">
                        {sub.completed_chapters} / {sub.total_chapters} {tr('chapters', 'अध्याय')}
                      </span>
                      <span className="font-mono text-foreground">{sub.progress_pct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-[2px] bg-slate-100 overflow-hidden">
                      <div
                        className={cn('h-full transition-all', barColor)}
                        style={{ width: `${Math.min(100, Math.max(0, sub.progress_pct))}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{sub.weekly_periods} {tr('periods / week', 'पीरियड / सप्ताह')}</span>
                    <span className="font-bold text-primary">
                      {tr('View chapters →', 'अध्याय देखें →')}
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
