import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFPageContainer,
  VFPageToolbar,
  VFStatCard,
  VFButton,
  VFCard,
  VFBadge,
  VFDrawer,
  VFSelect,
  VFInput,
  VFTextarea,
  VFDatePicker,
  VFEmptyState,
  VFConfirmDialog,
  cn,
} from '@vidyafloww/ui';
import {
  BookOpenCheck,
  Clock,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
  Calendar,
  NotebookPen,
  ListChecks,
} from 'lucide-react';

export const Route = createFileRoute('/teaching')({
  component: TeachingPage,
});

interface LessonPlanItem {
  id: string;
  code: string;
  title: string;
  subject: string;
  classLabel: string;
  durationMinutes: number;
  scheduledDate: string;
  objectives: string[];
  status: 'Upcoming' | 'In Progress' | 'Completed' | 'Pending Review';
}

interface DiaryEntryItem {
  id: string;
  entryDate: string;
  classLabel: string;
  subject: string;
  topicCovered: string;
  homeworkAssigned: string;
  notes: string;
}

function normalizeClassLabel(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  return cleaned.toLowerCase().startsWith('class ') ? cleaned.slice(6).trim() : cleaned;
}

function formatClassDisplay(raw?: string): string {
  const norm = normalizeClassLabel(raw);
  return norm ? `Class ${norm}` : 'Unassigned';
}

function TeachingPage() {
  const { t, lang } = useTranslation();
  const { addNotification, activeMembership, currentUser } = useGlobalStore();
  const isTeacher = (activeMembership?.user_type || currentUser?.user_type) === 'STAFF';
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'टीचिंग' : 'Teaching') + ' – VidyaFloww';
  }, [isHindi]);

  const [activeTab, setActiveTab] = React.useState<'planner' | 'diary'>('planner');
  const [plans, setPlans] = React.useState<LessonPlanItem[]>([]);
  const [diaryEntries, setDiaryEntries] = React.useState<DiaryEntryItem[]>([]);
  const [assignedClassOptions, setAssignedClassOptions] = React.useState<Array<{ label: string; value: string }>>([]);
  const [assignedSubjectOptions, setAssignedSubjectOptions] = React.useState<Array<{ label: string; value: string }>>([]);

  const [classFilter, setClassFilter] = React.useState<string>('ALL');
  const [activePlanId, setActivePlanId] = React.useState<string | null>(null);
  const [isNewPlanOpen, setIsNewPlanOpen] = React.useState(false);
  const [isNewDiaryOpen, setIsNewDiaryOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<LessonPlanItem | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  // New Lesson Plan Form State
  const [newTitle, setNewTitle] = React.useState('');
  const [newSubject, setNewSubject] = React.useState('');
  const [newClass, setNewClass] = React.useState('');
  const [newDate, setNewDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [newDuration, setNewDuration] = React.useState('45');
  const [newObjective, setNewObjective] = React.useState('');
  const [isGeneratingAI, setIsGeneratingAI] = React.useState(false);
  const [isSavingPlan, setIsSavingPlan] = React.useState(false);

  // New Teaching Diary Entry Form State
  const [diaryDate, setDiaryDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [diaryClass, setDiaryClass] = React.useState('');
  const [diarySubject, setDiarySubject] = React.useState('');
  const [diaryTopic, setDiaryTopic] = React.useState('');
  const [diaryHomework, setDiaryHomework] = React.useState('');
  const [diaryNotes, setDiaryNotes] = React.useState('');
  const [isSavingDiary, setIsSavingDiary] = React.useState(false);

  const loadPlans = React.useCallback(async () => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.TEACHING.LESSON_PLANS);
      const rows = extractApiList<{
        id: string;
        plan_code: string;
        topic_title: string;
        subject_name: string;
        class_section_label: string;
        duration_minutes?: number;
        scheduled_date?: string;
        learning_objectives?: string;
        status?: string;
      }>(res);
      setPlans(
        rows.map((r) => ({
          id: r.id,
          code: r.plan_code || r.id.slice(0, 8),
          title: r.topic_title,
          subject: r.subject_name,
          classLabel: formatClassDisplay(r.class_section_label),
          durationMinutes: r.duration_minutes || 45,
          scheduledDate: r.scheduled_date || '',
          objectives: r.learning_objectives
            ? r.learning_objectives.split('\n').map((s) => s.trim()).filter(Boolean)
            : [],
          status:
            r.status === 'Completed' || r.status === 'In Progress' || r.status === 'Pending Review'
              ? r.status
              : 'Upcoming',
        }))
      );
    } catch {
      setPlans([]);
    }
  }, []);

  const loadDiary = React.useCallback(async () => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.TEACHING.DIARY);
      const rows = extractApiList<{
        id: string;
        entry_date: string;
        class_section_label: string;
        subject_name: string;
        topic_covered: string;
        homework_assigned?: string;
        notes?: string;
      }>(res);
      setDiaryEntries(
        rows.map((r) => ({
          id: r.id,
          entryDate: r.entry_date,
          classLabel: formatClassDisplay(r.class_section_label),
          subject: r.subject_name,
          topicCovered: r.topic_covered,
          homeworkAssigned: r.homework_assigned || '',
          notes: r.notes || '',
        }))
      );
    } catch {
      setDiaryEntries([]);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    loadPlans();
    loadDiary();
    // Fetch only unique class & subject names for dropdowns (no duplicate timetable view)
    apiClient
      .get(API_ENDPOINTS.TIMETABLE.ENTRIES)
      .then((res) => {
        if (!active) return;
        const rows = extractApiList<{ class_section_label?: string; subject_name?: string }>(res);
        const cls = Array.from(new Set(rows.map((r) => formatClassDisplay(r.class_section_label)).filter((v) => v !== 'Unassigned'))).sort();
        const subj = Array.from(new Set(rows.map((r) => (r.subject_name || '').trim()).filter(Boolean))).sort();
        setAssignedClassOptions(cls.map((v) => ({ label: v, value: v })));
        setAssignedSubjectOptions(subj.map((v) => ({ label: v, value: v })));
      })
      .catch(() => {
        if (!active) return;
        setAssignedClassOptions([]);
        setAssignedSubjectOptions([]);
      });
    return () => {
      active = false;
    };
  }, [loadPlans, loadDiary]);

  const classOptions = React.useMemo(() => {
    if (assignedClassOptions.length > 0) return assignedClassOptions;
    return ['Class 9-A', 'Class 10-A', 'Class 11-Sci', 'Class 12-Com'].map((v) => ({
      label: v,
      value: v,
    }));
  }, [assignedClassOptions]);

  const subjectOptions = React.useMemo(() => {
    if (assignedSubjectOptions.length > 0) return assignedSubjectOptions;
    return ['Mathematics', 'Physics', 'Chemistry', 'English'].map((v) => ({
      label: v,
      value: v,
    }));
  }, [assignedSubjectOptions]);

  const filteredPlans = React.useMemo(
    () => (classFilter === 'ALL' ? plans : plans.filter((p) => p.classLabel === classFilter)),
    [plans, classFilter]
  );

  const filteredDiary = React.useMemo(
    () => (classFilter === 'ALL' ? diaryEntries : diaryEntries.filter((d) => d.classLabel === classFilter)),
    [diaryEntries, classFilter]
  );

  const activePlan =
    filteredPlans.find((p) => p.id === activePlanId) ?? filteredPlans[0] ?? null;

  const completedCount = plans.filter((p) => p.status === 'Completed').length;
  const inProgressCount = plans.filter((p) => p.status === 'In Progress').length;

  const openNewPlan = () => {
    setNewClass(classFilter !== 'ALL' ? classFilter : classOptions[0]?.value || 'Class 10-A');
    setNewSubject(subjectOptions[0]?.value || 'Mathematics');
    setNewTitle('');
    setNewObjective('');
    setNewDate(new Date().toISOString().slice(0, 10));
    setNewDuration('45');
    setIsNewPlanOpen(true);
  };

  const openNewDiary = () => {
    setDiaryDate(new Date().toISOString().slice(0, 10));
    setDiaryClass(classFilter !== 'ALL' ? classFilter : classOptions[0]?.value || 'Class 10-A');
    setDiarySubject(subjectOptions[0]?.value || 'Mathematics');
    setDiaryTopic('');
    setDiaryHomework('');
    setDiaryNotes('');
    setIsNewDiaryOpen(true);
  };

  const handleCreatePlan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newTitle.trim() || isSavingPlan) return;
    setIsSavingPlan(true);

    const code = `LP-${Date.now().toString().slice(-4)}`;
    try {
      await apiClient.post(API_ENDPOINTS.TEACHING.LESSON_PLANS, {
        plan_code: code,
        class_section_label: normalizeClassLabel(newClass) || newClass,
        subject_name: newSubject,
        teacher_name: currentUser?.full_name || 'Faculty',
        unit_title: newTitle.trim(),
        topic_title: newTitle.trim(),
        scheduled_date: newDate || undefined,
        duration_minutes: Math.max(10, parseInt(newDuration, 10) || 45),
        learning_objectives: newObjective.trim(),
        status: 'Upcoming',
      });
      await loadPlans();
      const savedTitle = newTitle.trim();
      setIsNewPlanOpen(false);
      setActiveTab('planner');
      addNotification({
        title: isHindi ? 'लेसन प्लान सेव हुआ' : 'Lesson Plan Saved',
        description: isHindi ? `"${savedTitle}" सेव हो गया।` : `"${savedTitle}" added to your lesson plans.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'सेव करने में विफल' : 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save lesson plan.',
        type: 'error',
      });
    } finally {
      setIsSavingPlan(false);
    }
  };

  const handleCreateDiary = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!diaryTopic.trim() || isSavingDiary) return;
    setIsSavingDiary(true);
    try {
      await apiClient.post(API_ENDPOINTS.TEACHING.DIARY, {
        entry_date: diaryDate,
        class_section_label: normalizeClassLabel(diaryClass) || diaryClass,
        subject_name: diarySubject,
        teacher_name: currentUser?.full_name || 'Faculty',
        topic_covered: diaryTopic.trim(),
        homework_assigned: diaryHomework.trim(),
        notes: diaryNotes.trim(),
      });
      await loadDiary();
      setIsNewDiaryOpen(false);
      setActiveTab('diary');
      addNotification({
        title: isHindi ? 'टीचिंग डायरी सेव हुई' : 'Diary Entry Saved',
        description: isHindi ? 'आज का लेसन लॉग सेव हो गया।' : 'Class teaching log recorded.',
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'सेव करने में विफल' : 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save diary entry.',
        type: 'error',
      });
    } finally {
      setIsSavingDiary(false);
    }
  };

  const handleUpdatePlanStatus = async (plan: LessonPlanItem, nextStatus: LessonPlanItem['status']) => {
    try {
      await apiClient.patch(API_ENDPOINTS.TEACHING.LESSON_PLAN_DETAIL(plan.id), {
        status: nextStatus,
      });
      setPlans((prev) =>
        prev.map((p) => (p.id === plan.id ? { ...p, status: nextStatus } : p))
      );
      addNotification({
        title: isHindi ? 'स्टेटस अपडेट हुआ' : 'Status Updated',
        description: `${plan.title} → ${nextStatus}`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपडेट विफल' : 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to update lesson plan.',
        type: 'error',
      });
    }
  };

  const handleConfirmDeletePlan = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await apiClient.delete(API_ENDPOINTS.TEACHING.LESSON_PLAN_DETAIL(deleteTarget.id));
      addNotification({
        title: isHindi ? 'लेसन प्लान हटाया गया' : 'Lesson Plan Removed',
        description: deleteTarget.title,
        type: 'success',
      });
      if (activePlanId === deleteTarget.id) setActivePlanId(null);
      setDeleteTarget(null);
      await loadPlans();
    } catch (err) {
      addNotification({
        title: isHindi ? 'हटाने में विफल' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to delete lesson plan.',
        type: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAIAssist = async () => {
    const topic = newTitle.trim() || `${newSubject} Lesson (${newClass})`;
    if (!newTitle.trim()) setNewTitle(topic);
    setIsGeneratingAI(true);
    try {
      const res = await apiClient.post(API_ENDPOINTS.ANALYTICS.AI_ASSIST, {
        capability: 'lesson_plan',
        prompt: `${newSubject} for ${newClass}: ${topic}`,
      });
      const suggestion = res.data?.data?.suggestion || res.data?.suggestion || '';
      setNewObjective(suggestion);
    } catch (err) {
      addNotification({
        title: 'AI Assist Unavailable',
        description: err instanceof Error ? err.message : 'Unable to generate lesson plan.',
        type: 'error',
      });
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const statusBadgeVariant = (status: LessonPlanItem['status']) => {
    if (status === 'Completed') return 'success';
    if (status === 'In Progress') return 'warning';
    return 'outline';
  };

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ── Top Teaching KPIs (strictly planning & diary — timetable stays in /timetable) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard
          title={isHindi ? 'लेसन प्लान्स' : 'Lesson Plans'}
          value={String(plans.length)}
          icon={<BookOpenCheck className="h-5 w-5" />}
          trendLabel={isHindi ? 'कुल तैयार प्लान्स' : 'Total saved'}
          accentColor="blue"
        />
        <VFStatCard
          title={isHindi ? 'जारी' : 'In Progress'}
          value={String(inProgressCount)}
          icon={<Clock className="h-5 w-5" />}
          trendLabel={isHindi ? 'चल रहे टॉपिक्स' : 'Active topics'}
          accentColor="amber"
        />
        <VFStatCard
          title={isHindi ? 'पूर्ण' : 'Completed'}
          value={String(completedCount)}
          icon={<CheckCircle2 className="h-5 w-5" />}
          trendLabel={isHindi ? 'पूरे हुए प्लान्स' : 'Finished'}
          accentColor="emerald"
        />
        <VFStatCard
          title={isHindi ? 'टीचिंग डायरी' : 'Diary Logs'}
          value={String(diaryEntries.length)}
          icon={<NotebookPen className="h-5 w-5" />}
          trendLabel={isHindi ? 'रिकॉर्डेड सेशन्स' : 'Sessions logged'}
          accentColor="indigo"
        />
      </div>

      {/* ── Unified Toolbar ── */}
      <VFPageToolbar>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-[4px] border border-border/70">
            <button
              type="button"
              id="tab-planner"
              onClick={() => setActiveTab('planner')}
              className={cn(
                'px-3.5 py-1.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-2 cursor-pointer',
                activeTab === 'planner'
                  ? 'bg-white text-foreground shadow-xs border border-border/80'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              {isHindi ? 'लेसन प्लान्स' : 'Lesson Plans'}
            </button>
            <button
              type="button"
              id="tab-diary"
              onClick={() => setActiveTab('diary')}
              className={cn(
                'px-3.5 py-1.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-2 cursor-pointer',
                activeTab === 'diary'
                  ? 'bg-white text-foreground shadow-xs border border-border/80'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <NotebookPen className="h-3.5 w-3.5" />
              {isHindi ? 'टीचिंग डायरी' : 'Teaching Diary'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <VFSelect
            size="sm"
            aria-label={isHindi ? 'क्लास फ़िल्टर' : 'Filter by class'}
            value={classFilter}
            onChange={(e) => setClassFilter(String(e.target.value))}
            options={[
              { label: isHindi ? 'सभी क्लासेज' : 'All Classes', value: 'ALL' },
              ...classOptions,
            ]}
            wrapperClassName="w-36"
          />
          {activeTab === 'planner' ? (
            <VFButton
              size="sm"
              onClick={openNewPlan}
              className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'न्यू लेसन प्लान' : 'New Lesson Plan'}
            </VFButton>
          ) : (
            <VFButton
              size="sm"
              onClick={openNewDiary}
              className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'डायरी लॉग जोड़ें' : 'Log Today’s Class'}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 1: LESSON PLANS
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'planner' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          {filteredPlans.length === 0 ? (
            <VFEmptyState
              compact
              icon={<BookOpenCheck className="h-5 w-5" />}
              title={isHindi ? 'कोई लेसन प्लान नहीं है' : 'No Lesson Plans Yet'}
              description={
                isHindi
                  ? 'अपनी क्लास के लिए टॉपिक, तारीख और लर्निंग ऑब्जेक्टिव्स के साथ लेसन प्लान बनाएं।'
                  : 'Prepare what you will teach by saving a topic, date, duration, and learning objectives.'
              }
              primaryAction={{
                label: isHindi ? 'न्यू लेसन प्लान' : 'New Lesson Plan',
                onClick: openNewPlan,
              }}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Left: Saved Plans List */}
              <div className="lg:col-span-1 space-y-2">
                {filteredPlans.map((p) => {
                  const isSelected = activePlan?.id === p.id;
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => setActivePlanId(p.id)}
                      className={cn(
                        'w-full text-left p-3.5 rounded-[4px] border transition-colors cursor-pointer space-y-2',
                        isSelected
                          ? 'bg-slate-100 border-slate-400 shadow-xs'
                          : 'bg-white border-border hover:bg-slate-50'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-primary">{p.code}</span>
                        <VFBadge variant={statusBadgeVariant(p.status)} className="text-[11px] px-2 py-0.5 rounded-[3px]">
                          {p.status}
                        </VFBadge>
                      </div>
                      <h4 className="text-sm font-bold text-foreground line-clamp-1">{p.title}</h4>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate font-medium">
                          {p.classLabel} · {p.subject}
                        </span>
                        <span className="font-mono text-[11px] shrink-0">{p.durationMinutes}m</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Selected Plan Details */}
              <div className="lg:col-span-2">
                {activePlan && (
                  <VFCard
                    title={activePlan.title}
                    description={`${activePlan.classLabel} · ${activePlan.subject} · ${activePlan.durationMinutes} mins`}
                    className="rounded-[4px] border-border"
                    actions={
                      <VFBadge variant={statusBadgeVariant(activePlan.status)} className="text-xs px-2.5 py-0.5 rounded-[4px]">
                        {activePlan.status}
                      </VFBadge>
                    }
                  >
                    <div className="space-y-4">
                      <div className="flex items-center gap-4 flex-wrap text-xs text-muted-foreground pb-3 border-b border-border/80">
                        <span className="flex items-center gap-1.5 font-mono">
                          <Calendar className="h-3.5 w-3.5 text-primary" />
                          {activePlan.scheduledDate || (isHindi ? 'तारीख तय नहीं' : 'Not scheduled')}
                        </span>
                        <span className="flex items-center gap-1.5 font-mono">
                          <Clock className="h-3.5 w-3.5 text-primary" />
                          {activePlan.durationMinutes} {isHindi ? 'मिनट' : 'minutes'}
                        </span>
                        <span className="font-mono text-foreground font-semibold">{activePlan.code}</span>
                      </div>

                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                          <ListChecks className="h-4 w-4 text-emerald-700" />
                          {isHindi ? 'लर्निंग ऑब्जेक्टिव्स' : 'Learning Objectives'}
                        </h4>
                        {activePlan.objectives.length > 0 ? (
                          <ul className="space-y-1.5 pl-5 list-disc text-sm text-slate-700 leading-relaxed">
                            {activePlan.objectives.map((obj, i) => (
                              <li key={i}>{obj}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            {isHindi ? 'कोई ऑब्जेक्टिव दर्ज नहीं किया गया।' : 'No learning objectives added yet.'}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t border-border/80">
                        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-[4px] border border-border/80">
                          {(['Upcoming', 'In Progress', 'Completed'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleUpdatePlanStatus(activePlan, st)}
                              className={cn(
                                'px-2.5 py-1 text-xs font-bold rounded-[3px] transition-colors cursor-pointer',
                                activePlan.status === st
                                  ? 'bg-white text-foreground shadow-xs border border-border'
                                  : 'text-muted-foreground hover:text-foreground'
                              )}
                            >
                              {st}
                            </button>
                          ))}
                        </div>

                        <VFButton
                          size="sm"
                          variant="outline"
                          className="text-rose-700 border-rose-200 hover:bg-rose-50 rounded-[4px]"
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                          onClick={() => setDeleteTarget(activePlan)}
                        >
                          {isHindi ? 'हटाएं' : 'Remove'}
                        </VFButton>
                      </div>
                    </div>
                  </VFCard>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 2: TEACHING DIARY (What Was Actually Taught)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'diary' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          {filteredDiary.length === 0 ? (
            <VFEmptyState
              compact
              icon={<NotebookPen className="h-5 w-5" />}
              title={isHindi ? 'अभी कोई डायरी लॉग नहीं है' : 'No Teaching Diary Entries Yet'}
              description={
                isHindi
                  ? 'कक्षा में आज जो टॉपिक पढ़ाया और होमवर्क दिया, उसका लॉग यहां सेव करें।'
                  : 'Record what topic you actually covered in class, any homework given, and quick follow-up notes.'
              }
              primaryAction={{
                label: isHindi ? 'डायरी लॉग जोड़ें' : 'Log Today’s Class',
                onClick: openNewDiary,
              }}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredDiary.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-white border border-border rounded-[4px] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <VFBadge variant="outline" className="text-xs font-bold px-2 py-0.5 rounded-[4px]">
                        {entry.classLabel}
                      </VFBadge>
                      <span className="text-xs font-semibold text-foreground">{entry.subject}</span>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      {entry.entryDate}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-foreground">{entry.topicCovered}</p>

                  {entry.homeworkAssigned && (
                    <p className="text-xs text-slate-700 bg-slate-50 border border-border/70 rounded-[4px] px-3 py-2">
                      <span className="font-bold text-foreground">
                        {isHindi ? 'होमवर्क: ' : 'Homework: '}
                      </span>
                      {entry.homeworkAssigned}
                    </p>
                  )}

                  {entry.notes && (
                    <p className="text-xs text-muted-foreground leading-relaxed">{entry.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Create Lesson Plan Drawer ── */}
      <VFDrawer
        isOpen={isNewPlanOpen}
        onClose={() => setIsNewPlanOpen(false)}
        title={isHindi ? 'न्यू लेसन प्लान बनाएं' : 'New Lesson Plan'}
        description={isHindi ? 'टॉपिक, तारीख और लर्निंग ऑब्जेक्टिव्स जोड़ें' : 'Add the topic, scheduled date, and learning objectives'}
        className="max-w-md"
        bodyClassName="p-4 sm:p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsNewPlanOpen(false)}
              className="rounded-[4px]"
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              variant="primary"
              size="sm"
              onClick={() => handleCreatePlan()}
              disabled={!newTitle.trim() || isSavingPlan}
              className="rounded-[4px] font-bold"
            >
              {isSavingPlan
                ? (isHindi ? 'सेव हो रहा है...' : 'Saving...')
                : (isHindi ? 'प्लान सेव करें' : 'Save Plan')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleCreatePlan} className="space-y-3.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-foreground">
                {isHindi ? 'लेसन टॉपिक / टाइटल *' : 'Lesson Topic / Title *'}
              </label>
              {!isTeacher && (
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Sparkles className="h-3 w-3 text-amber-700" />}
                  onClick={handleAIAssist}
                  disabled={isGeneratingAI}
                  className="h-7 px-2 rounded-[4px] text-[11px]"
                >
                  {isGeneratingAI ? 'AI...' : 'AI Suggest'}
                </VFButton>
              )}
            </div>
            <VFInput
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Quadratic Equations — Factorisation"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={isHindi ? 'क्लास' : 'Class'}
              size="sm"
              value={newClass}
              onChange={(e) => setNewClass(String(e.target.value))}
              options={classOptions}
            />
            <VFSelect
              label={isHindi ? 'सब्जेक्ट' : 'Subject'}
              size="sm"
              value={newSubject}
              onChange={(e) => setNewSubject(String(e.target.value))}
              options={subjectOptions}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground">
                {isHindi ? 'तारीख' : 'Scheduled Date'}
              </label>
              <VFDatePicker
                size="sm"
                placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
              />
            </div>
            <VFInput
              label={isHindi ? 'अवधि (मिनट)' : 'Duration (mins)'}
              type="number"
              min="10"
              max="180"
              value={newDuration}
              onChange={(e) => setNewDuration(e.target.value)}
            />
          </div>

          <VFTextarea
            label={isHindi ? 'लर्निंग ऑब्जेक्टिव्स' : 'Learning Objectives'}
            rows={4}
            value={newObjective}
            onChange={(e) => setNewObjective(e.target.value)}
            placeholder={
              isHindi
                ? 'हर लाइन पर एक ऑब्जेक्टिव लिखें...'
                : 'Enter one objective per line...'
            }
          />
        </form>
      </VFDrawer>

      {/* ── Log Teaching Diary Drawer ── */}
      <VFDrawer
        isOpen={isNewDiaryOpen}
        onClose={() => setIsNewDiaryOpen(false)}
        title={isHindi ? 'टीचिंग डायरी लॉग जोड़ें' : 'Log Today’s Class'}
        description={isHindi ? 'कक्षा में जो पढ़ाया और होमवर्क दिया उसका रिकॉर्ड रखें' : 'Record the topic covered, homework assigned, and follow-up notes'}
        className="max-w-md"
        bodyClassName="p-4 sm:p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsNewDiaryOpen(false)}
              className="rounded-[4px]"
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              variant="primary"
              size="sm"
              onClick={() => handleCreateDiary()}
              disabled={!diaryTopic.trim() || isSavingDiary}
              className="rounded-[4px] font-bold"
            >
              {isSavingDiary
                ? (isHindi ? 'सेव हो रहा है...' : 'Saving...')
                : (isHindi ? 'लॉग सेव करें' : 'Save Log')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleCreateDiary} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-bold text-foreground">
              {isHindi ? 'तारीख' : 'Date'}
            </label>
            <VFDatePicker
              size="sm"
              placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
              value={diaryDate}
              onChange={(e) => setDiaryDate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={isHindi ? 'क्लास' : 'Class'}
              size="sm"
              value={diaryClass}
              onChange={(e) => setDiaryClass(String(e.target.value))}
              options={classOptions}
            />
            <VFSelect
              label={isHindi ? 'सब्जेक्ट' : 'Subject'}
              size="sm"
              value={diarySubject}
              onChange={(e) => setDiarySubject(String(e.target.value))}
              options={subjectOptions}
            />
          </div>

          <VFInput
            label={isHindi ? 'पढ़ाया गया टॉपिक *' : 'Topic Covered *'}
            value={diaryTopic}
            onChange={(e) => setDiaryTopic(e.target.value)}
            placeholder="e.g. Solved Exercise 4.2 questions 1–6"
          />

          <VFInput
            label={isHindi ? 'दिया गया होमवर्क' : 'Homework Assigned'}
            value={diaryHomework}
            onChange={(e) => setDiaryHomework(e.target.value)}
            placeholder="e.g. Complete remaining questions 7–10"
          />

          <VFTextarea
            label={isHindi ? 'नोट्स / फॉलो-अप' : 'Notes / Follow-up'}
            rows={3}
            value={diaryNotes}
            onChange={(e) => setDiaryNotes(e.target.value)}
            placeholder={isHindi ? 'अगली क्लास के लिए रिमाइंडर...' : 'Anything to revisit next class...'}
          />
        </form>
      </VFDrawer>

      {/* ── Delete Lesson Plan Confirm Modal ── */}
      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeletePlan}
        title={isHindi ? 'लेसन प्लान हटाएं?' : 'Remove Lesson Plan?'}
        description={
          deleteTarget
            ? `"${deleteTarget.title}" will be permanently removed from your lesson planner.`
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Remove'}
        variant="danger"
        isLoading={isDeleting}
      />
    </VFPageContainer>
  );
}
