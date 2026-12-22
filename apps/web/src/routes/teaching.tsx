import * as React from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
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
  School,
  Sparkles,
  Users,
  CalendarDays,
  MapPin,
  ClipboardCheck,
  BookMarked,
  Trash2,
  Calendar,
} from 'lucide-react';

export const Route = createFileRoute('/teaching')({
  component: TeachingPage,
});

interface TimetableRow {
  day_of_week: string;
  period_number: number;
  subject_name: string;
  class_section_label?: string;
  room_label?: string;
  entry_type?: string;
}

interface StudentRow {
  id: string;
  class_section_label?: string;
}

interface MyClassCard {
  key: string;
  classLabel: string;
  normalizedClass: string;
  subject: string;
  room: string;
  weeklyPeriods: number;
  days: string[];
  todayPeriods: number[];
  studentCount: number;
  planCount: number;
}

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

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT: Record<string, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
};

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
  const navigate = useNavigate();
  const { addNotification, activeMembership, currentUser } = useGlobalStore();
  const isTeacher = (activeMembership?.user_type || currentUser?.user_type) === 'STAFF';
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'मेरी टीचिंग' : 'My Teaching') + ' – VidyaFloww';
  }, [isHindi]);

  const todayName = React.useMemo(
    () => new Date().toLocaleDateString('en-US', { weekday: 'long' }),
    []
  );

  const [activeTab, setActiveTab] = React.useState<'classes' | 'planner'>('classes');
  const [timetableRows, setTimetableRows] = React.useState<TimetableRow[]>([]);
  const [students, setStudents] = React.useState<StudentRow[]>([]);
  const [plans, setPlans] = React.useState<LessonPlanItem[]>([]);
  const [isLoadingData, setIsLoadingData] = React.useState(true);

  const [planClassFilter, setPlanClassFilter] = React.useState<string>('ALL');
  const [activePlanId, setActivePlanId] = React.useState<string | null>(null);
  const [isNewPlanOpen, setIsNewPlanOpen] = React.useState(false);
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
      const mapped: LessonPlanItem[] = rows.map((r) => ({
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
      }));
      setPlans(mapped);
    } catch {
      setPlans([]);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    setIsLoadingData(true);
    Promise.allSettled([
      apiClient.get(API_ENDPOINTS.TIMETABLE.ENTRIES),
      apiClient.get(API_ENDPOINTS.STUDENTS.LIST),
      loadPlans(),
    ])
      .then(([ttRes, stuRes]) => {
        if (!active) return;
        if (ttRes.status === 'fulfilled') {
          setTimetableRows(extractApiList<TimetableRow>(ttRes.value));
        } else {
          setTimetableRows([]);
        }
        if (stuRes.status === 'fulfilled') {
          setStudents(extractApiList<StudentRow>(stuRes.value));
        } else {
          setStudents([]);
        }
      })
      .finally(() => {
        if (active) setIsLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [loadPlans]);

  // Student count keyed by normalized class section label (e.g. "10-A")
  const studentCountByClass = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const key = normalizeClassLabel(s.class_section_label).toLowerCase();
      if (!key) continue;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [students]);

  // Group real timetable entries into teacher-owned Class + Subject cards
  const myClasses = React.useMemo<MyClassCard[]>(() => {
    const groups = new Map<string, {
      classLabel: string;
      normalizedClass: string;
      subject: string;
      room: string;
      weeklyPeriods: number;
      daySet: Set<string>;
      todayPeriods: number[];
    }>();

    for (const row of timetableRows) {
      const normClass = normalizeClassLabel(row.class_section_label);
      const classLabel = formatClassDisplay(row.class_section_label);
      const subject = (row.subject_name || 'General').trim();
      const key = `${normClass.toLowerCase()}__${subject.toLowerCase()}`;
      const existing = groups.get(key);
      if (existing) {
        existing.weeklyPeriods += 1;
        if (row.day_of_week) existing.daySet.add(row.day_of_week);
        if (row.day_of_week?.toLowerCase() === todayName.toLowerCase()) {
          existing.todayPeriods.push(row.period_number);
        }
        if (!existing.room && row.room_label) existing.room = row.room_label;
      } else {
        const daySet = new Set<string>();
        if (row.day_of_week) daySet.add(row.day_of_week);
        groups.set(key, {
          classLabel,
          normalizedClass: normClass,
          subject,
          room: row.room_label || 'Assigned Room',
          weeklyPeriods: 1,
          daySet,
          todayPeriods:
            row.day_of_week?.toLowerCase() === todayName.toLowerCase()
              ? [row.period_number]
              : [],
        });
      }
    }

    return Array.from(groups.entries())
      .map(([key, g]) => {
        const normLower = g.normalizedClass.toLowerCase();
        const subjLower = g.subject.toLowerCase();
        const planCount = plans.filter(
          (p) =>
            normalizeClassLabel(p.classLabel).toLowerCase() === normLower &&
            p.subject.toLowerCase() === subjLower
        ).length;
        return {
          key,
          classLabel: g.classLabel,
          normalizedClass: g.normalizedClass,
          subject: g.subject,
          room: g.room,
          weeklyPeriods: g.weeklyPeriods,
          days: Array.from(g.daySet).sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b)),
          todayPeriods: g.todayPeriods.sort((a, b) => a - b),
          studentCount: studentCountByClass.get(normLower) ?? 0,
          planCount,
        };
      })
      .sort((a, b) => a.classLabel.localeCompare(b.classLabel) || a.subject.localeCompare(b.subject));
  }, [timetableRows, plans, studentCountByClass, todayName]);

  // Today's exact period-by-period teaching schedule
  const todaySchedule = React.useMemo(
    () =>
      timetableRows
        .filter((r) => r.day_of_week?.toLowerCase() === todayName.toLowerCase())
        .sort((a, b) => a.period_number - b.period_number),
    [timetableRows, todayName]
  );

  // Dynamic options for Lesson Plan drawer & filter
  const classOptions = React.useMemo(() => {
    const unique = Array.from(new Set(myClasses.map((c) => c.classLabel)));
    if (unique.length === 0) {
      return ['Class 9-A', 'Class 10-A', 'Class 11-Sci', 'Class 12-Com'].map((v) => ({
        label: v,
        value: v,
      }));
    }
    return unique.map((v) => ({ label: v, value: v }));
  }, [myClasses]);

  const subjectOptions = React.useMemo(() => {
    const unique = Array.from(new Set(myClasses.map((c) => c.subject)));
    if (unique.length === 0) {
      return ['Mathematics', 'Physics', 'Chemistry', 'English'].map((v) => ({
        label: v,
        value: v,
      }));
    }
    return unique.map((v) => ({ label: v, value: v }));
  }, [myClasses]);

  const totalWeeklyPeriods = React.useMemo(
    () => myClasses.reduce((sum, c) => sum + c.weeklyPeriods, 0),
    [myClasses]
  );
  const totalStudents = students.length;

  const filteredPlans = React.useMemo(() => {
    if (planClassFilter === 'ALL') return plans;
    return plans.filter((p) => p.classLabel === planClassFilter);
  }, [plans, planClassFilter]);

  const activePlan =
    filteredPlans.find((p) => p.id === activePlanId) ?? filteredPlans[0] ?? null;

  const openNewPlanFor = (classLabel?: string, subject?: string) => {
    setNewClass(classLabel || classOptions[0]?.value || 'Class 10-A');
    setNewSubject(subject || subjectOptions[0]?.value || 'Mathematics');
    setNewTitle('');
    setNewObjective('');
    setNewDate(new Date().toISOString().slice(0, 10));
    setNewDuration('45');
    setIsNewPlanOpen(true);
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
        description: isHindi ? `"${savedTitle}" सेव हो गया।` : `"${savedTitle}" added to your lesson planner.`,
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
      {/* ── Top Teacher Snapshot KPIs ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <VFStatCard
          title={isHindi ? 'मेरी क्लासेज' : 'My Classes'}
          value={String(myClasses.length)}
          icon={<School className="h-5 w-5" />}
          trendLabel={
            isHindi
              ? `${new Set(myClasses.map((c) => c.subject)).size} सब्जेक्ट`
              : `${new Set(myClasses.map((c) => c.subject)).size} subject${new Set(myClasses.map((c) => c.subject)).size === 1 ? '' : 's'}`
          }
          accentColor="blue"
        />
        <VFStatCard
          title={isHindi ? 'वीकली पीरियड्स' : 'Weekly Periods'}
          value={String(totalWeeklyPeriods)}
          icon={<CalendarDays className="h-5 w-5" />}
          trendLabel={isHindi ? 'आपके कुल पीरियड्स' : 'Assigned to you'}
          accentColor="indigo"
        />
        <VFStatCard
          title={isHindi ? 'आज के पीरियड्स' : "Today's Periods"}
          value={String(todaySchedule.length)}
          icon={<Clock className="h-5 w-5" />}
          trendLabel={todayName}
          accentColor="amber"
        />
        <VFStatCard
          title={isHindi ? 'मेरे स्टूडेंट्स' : 'My Students'}
          value={String(totalStudents)}
          icon={<Users className="h-5 w-5" />}
          trendLabel={isHindi ? `${plans.length} लेसन प्लान` : `${plans.length} lesson plan${plans.length === 1 ? '' : 's'}`}
          accentColor="emerald"
        />
      </div>

      {/* ── Unified Toolbar ── */}
      <VFPageToolbar>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-[4px] border border-border/70">
            <button
              type="button"
              id="tab-classes"
              onClick={() => setActiveTab('classes')}
              className={cn(
                'px-3.5 py-1.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-2 cursor-pointer',
                activeTab === 'classes'
                  ? 'bg-white text-foreground shadow-xs border border-border/80'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <School className="h-3.5 w-3.5" />
              {isHindi ? 'मेरी क्लासेज & पीरियड्स' : 'My Classes & Periods'}
            </button>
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
              <span className="font-mono text-[11px] px-1.5 py-0 rounded-[3px] bg-slate-100 border border-border/70 text-foreground">
                {plans.length}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'planner' && (
            <VFSelect
              size="sm"
              aria-label={isHindi ? 'क्लास फ़िल्टर' : 'Filter by class'}
              value={planClassFilter}
              onChange={(e) => setPlanClassFilter(String(e.target.value))}
              options={[
                { label: isHindi ? 'सभी क्लासेज' : 'All Classes', value: 'ALL' },
                ...classOptions,
              ]}
              wrapperClassName="w-36"
            />
          )}
          <VFButton
            size="sm"
            onClick={() => openNewPlanFor()}
            className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            {isHindi ? 'न्यू लेसन प्लान' : 'New Lesson Plan'}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 1: MY CLASSES & PERIODS (Teacher-First Cards + Today's Schedule)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'classes' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-2">
          {/* Today's Classes Strip (only shown when periods exist today) */}
          {todaySchedule.length > 0 && (
            <div className="border border-border rounded-[4px] bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {isHindi ? 'आज की आपकी क्लासेज' : "Today's Teaching Schedule"}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground font-mono">
                  {new Date().toLocaleDateString('en-GB', {
                    weekday: 'long',
                    day: '2-digit',
                    month: 'short',
                  })}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {todaySchedule.map((slot, idx) => {
                  const classDisp = formatClassDisplay(slot.class_section_label);
                  return (
                    <div
                      key={`${slot.period_number}-${idx}`}
                      className="p-3 bg-slate-50 border border-border rounded-[4px] flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className="font-mono text-[11px] font-bold text-primary block">
                          {isHindi ? `पीरियड ${slot.period_number}` : `Period ${slot.period_number}`}
                        </span>
                        <p className="text-sm font-bold text-foreground truncate">{classDisp}</p>
                        <p className="text-xs text-muted-foreground truncate">{slot.subject_name}</p>
                        {slot.room_label && (
                          <p className="text-[11px] font-mono text-emerald-700 flex items-center gap-1 pt-0.5">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{slot.room_label}</span>
                          </p>
                        )}
                      </div>
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px] rounded-[4px] shrink-0"
                        onClick={() => openNewPlanFor(classDisp, slot.subject_name)}
                      >
                        {isHindi ? 'प्लान' : 'Plan'}
                      </VFButton>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* My Classes Grid */}
          {isLoadingData ? (
            <div className="p-8 rounded-[4px] border border-border bg-white text-center text-xs text-muted-foreground">
              {isHindi ? 'आपकी क्लासेज लोड हो रही हैं...' : 'Loading your assigned classes...'}
            </div>
          ) : myClasses.length === 0 ? (
            <VFEmptyState
              compact
              icon={<School className="h-5 w-5" />}
              title={isHindi ? 'अभी कोई क्लास असाइन नहीं है' : 'No Classes Assigned Yet'}
              description={
                isHindi
                  ? 'जब स्कूल एडमिन आपके टाइमटेबल में पीरियड्स असाइन करेंगे, वे यहाँ दिखाई देंगे।'
                  : 'Once the school admin assigns periods to your timetable, your classes, subjects, and weekly period counts will appear here.'
              }
              primaryAction={{
                label: isHindi ? 'टाइमटेबल देखें' : 'View Timetable',
                onClick: () => navigate({ to: '/timetable' }),
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {myClasses.map((cls) => (
                <div
                  key={cls.key}
                  className="bg-white border border-border rounded-[4px] p-4 flex flex-col justify-between gap-3.5 hover:border-slate-300 transition-colors"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <VFBadge variant="outline" className="text-xs font-bold px-2 py-0.5 rounded-[4px]">
                          {cls.classLabel}
                        </VFBadge>
                        {cls.todayPeriods.length > 0 && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-orange-50 text-orange-800 border border-orange-200">
                            {isHindi
                              ? `आज: P${cls.todayPeriods.join(', P')}`
                              : `Today: P${cls.todayPeriods.join(', P')}`}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-foreground mt-2 truncate" title={cls.subject}>
                        {cls.subject}
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-border px-2 py-1 rounded-[4px] flex items-center gap-1 shrink-0">
                      <MapPin className="h-3 w-3 text-primary shrink-0" />
                      {cls.room}
                    </span>
                  </div>

                  {/* Key Teacher Numbers */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border/80 text-center">
                      <span className="block text-base font-black text-foreground font-mono">
                        {cls.weeklyPeriods}
                      </span>
                      <span className="block text-[11px] font-medium text-muted-foreground">
                        {isHindi ? 'पीरियड्स/सप्ताह' : 'Periods / wk'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border/80 text-center">
                      <span className="block text-base font-black text-foreground font-mono">
                        {cls.studentCount}
                      </span>
                      <span className="block text-[11px] font-medium text-muted-foreground">
                        {isHindi ? 'स्टूडेंट्स' : 'Students'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-[4px] bg-slate-50 border border-border/80 text-center">
                      <span className="block text-base font-black text-foreground font-mono">
                        {cls.planCount}
                      </span>
                      <span className="block text-[11px] font-medium text-muted-foreground">
                        {isHindi ? 'प्लान्स' : 'Plans'}
                      </span>
                    </div>
                  </div>

                  {/* Teaching Days */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {DAY_ORDER.filter((d) => cls.days.includes(d)).map((d) => {
                      const isToday = d.toLowerCase() === todayName.toLowerCase();
                      return (
                        <span
                          key={d}
                          className={cn(
                            'text-[11px] font-bold px-2 py-0.5 rounded-[3px] border',
                            isToday
                              ? 'bg-primary text-white border-primary'
                              : 'bg-slate-50 text-slate-700 border-border'
                          )}
                        >
                          {DAY_SHORT[d] || d}
                        </span>
                      );
                    })}
                  </div>

                  {/* Practical Teacher Shortcuts */}
                  <div className="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-border/80">
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 px-2 text-xs font-semibold rounded-[4px]"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => openNewPlanFor(cls.classLabel, cls.subject)}
                    >
                      {isHindi ? 'प्लान' : 'Plan'}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 px-2 text-xs font-semibold rounded-[4px]"
                      leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
                      onClick={() => navigate({ to: '/attendance' })}
                    >
                      {isHindi ? 'अटेंडेंस' : 'Roll Call'}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-8 px-2 text-xs font-semibold rounded-[4px]"
                      leftIcon={<BookMarked className="h-3.5 w-3.5" />}
                      onClick={() => navigate({ to: '/homework' })}
                    >
                      {isHindi ? 'होमवर्क' : 'Homework'}
                    </VFButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 2: LESSON PLANS (Clean, Real Status & Delete)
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
                  : 'Prepare your next class by saving a topic, scheduled date, duration, and learning objectives.'
              }
              primaryAction={{
                label: isHindi ? 'न्यू लेसन प्लान' : 'New Lesson Plan',
                onClick: () => openNewPlanFor(planClassFilter !== 'ALL' ? planClassFilter : undefined),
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
                      {/* Meta Row */}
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

                      {/* Objectives */}
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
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

                      {/* Status Controls & Delete */}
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

      {/* ── Create Lesson Plan Drawer ── */}
      <VFDrawer
        isOpen={isNewPlanOpen}
        onClose={() => setIsNewPlanOpen(false)}
        title={isHindi ? 'न्यू लेसन प्लान बनाएं' : 'New Lesson Plan'}
        description={isHindi ? 'अपनी क्लास का टॉपिक, तारीख और लर्निंग ऑब्जेक्टिव्स जोड़ें' : 'Add the topic, scheduled date, and learning objectives for your class'}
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
