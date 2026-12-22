import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFCard,
  VFBadge,
  VFDrawer,
  VFSelect,
} from '@vidyafloww/ui';
import {
  BookOpenCheck,
  Clock,
  CheckCircle2,
  Plus,
  BookOpen,
  Printer,
  School,
  Sparkles,
} from 'lucide-react';

export const Route = createFileRoute('/teaching')({
  component: TeachingPage,
});

interface ClassWorkload {
  code: string;
  grade: string;
  section: string;
  subject: string;
  room: string;
  students: number;
  avgAttendance: string;
  weeklyPeriods: number;
  status: 'Active' | 'Review';
}

interface LessonPlanItem {
  id: string;
  title: string;
  subject: string;
  grade: string;
  duration: string;
  date: string;
  objectives: string[];
  outline: string;
}

const INITIAL_CLASSES: ClassWorkload[] = [
  { code: 'CLS-10A', grade: 'Class 10', section: 'A', subject: 'Physics', room: 'Lab 204', students: 42, avgAttendance: '95.2%', weeklyPeriods: 6, status: 'Active' },
  { code: 'CLS-09B', grade: 'Class 9', section: 'B', subject: 'Mathematics', room: 'Room 108', students: 38, avgAttendance: '92.4%', weeklyPeriods: 6, status: 'Active' },
  { code: 'CLS-11SCI', grade: 'Class 11', section: 'Science', subject: 'Advanced Physics', room: 'Lab 201', students: 36, avgAttendance: '98.1%', weeklyPeriods: 7, status: 'Active' },
  { code: 'CLS-09A', grade: 'Class 9', section: 'A', subject: 'Mathematics', room: 'Room 105', students: 40, avgAttendance: '96.0%', weeklyPeriods: 5, status: 'Active' },
];

const DAILY_SCHEDULE = [
  { period: 'Period 1', time: '08:30 - 09:15', class: 'Class 10 - A', subject: 'Physics', room: 'Lab 204', type: 'Lecture' },
  { period: 'Period 2', time: '09:15 - 10:00', class: 'Class 9 - B', subject: 'Mathematics', room: 'Room 108', type: 'Problem Solving' },
  { period: 'Break', time: '10:00 - 10:20', class: '—', subject: 'Recess / Staff Room', room: 'Staff Lounge', type: 'Break' },
  { period: 'Period 3', time: '10:20 - 11:05', class: 'Class 11 - Sci', subject: 'Advanced Physics', room: 'Lab 201', type: 'Lab Practical' },
  { period: 'Period 4', time: '11:05 - 11:50', class: 'Free Period', subject: 'Lesson Planning / Doubt Desk', room: 'Faculty Cabin #12', type: 'Prep' },
  { period: 'Period 5', time: '12:30 - 01:15', class: 'Class 9 - A', subject: 'Mathematics', room: 'Room 105', type: 'Lecture' },
];

function TeachingPage() {
  const { t, lang } = useTranslation();
  const { addNotification, activeMembership, currentUser } = useGlobalStore();
  const isTeacher = (activeMembership?.user_type || currentUser?.user_type) === 'STAFF';
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'टीचिंग' : 'Teaching') + ' – VidyaFloww';
  }, [isHindi]);

  const [activeTab, setActiveTab] = React.useState<'classes' | 'planner'>('classes');
  const [classes] = React.useState<ClassWorkload[]>(INITIAL_CLASSES);
  const [plans, setPlans] = React.useState<LessonPlanItem[]>([]);
  const [todaySchedule, setTodaySchedule] = React.useState<typeof DAILY_SCHEDULE>(() =>
    isTeacher ? [] : DAILY_SCHEDULE
  );

  React.useEffect(() => {
    if (!isTeacher) return;
    let active = true;
    const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    apiClient
      .get(API_ENDPOINTS.TIMETABLE.ENTRIES)
      .then((res) => {
        if (!active) return;
        const rows = extractApiList<{
          day_of_week: string;
          period_number: number;
          subject_name: string;
          class_section_label?: string;
          room_label?: string;
          entry_type?: string;
        }>(res);
        const todays = rows
          .filter((r) => r.day_of_week.toLowerCase() === todayName.toLowerCase())
          .sort((a, b) => a.period_number - b.period_number)
          .map((r) => ({
            period: `Period ${r.period_number}`,
            time: '',
            class: r.class_section_label ? `Class ${r.class_section_label}` : '—',
            subject: r.subject_name,
            room: r.room_label || 'Assigned Room',
            type: r.entry_type || 'Lecture',
          }));
        setTodaySchedule(todays);
      })
      .catch(() => {
        if (active) setTodaySchedule([]);
      });
    return () => {
      active = false;
    };
  }, [isTeacher]);

  // Sync lesson plans from Django backend (/api/v1/teaching/lesson-plans/)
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
      }>(res);
      setPlans(
        rows.map((r) => ({
          id: r.plan_code || r.id,
          title: r.topic_title,
          subject: r.subject_name,
          grade: r.class_section_label,
          duration: `${r.duration_minutes || 45} mins`,
          date: r.scheduled_date || 'Scheduled',
          objectives: r.learning_objectives ? r.learning_objectives.split('\n').filter(Boolean) : ['Master core topic concepts.'],
          outline: `Structured classroom session for ${r.topic_title}`,
        }))
      );
    } catch {
      setPlans([]);
    }
  }, []);

  React.useEffect(() => {
    loadPlans();
  }, [loadPlans]);
  const [activePlan, setActivePlan] = React.useState<LessonPlanItem | null>(null);
  const [isNewPlanModalOpen, setIsNewPlanModalOpen] = React.useState(false);

  // New Lesson Plan Form State
  const [newTitle, setNewTitle] = React.useState('');
  const [newSubject, setNewSubject] = React.useState('Physics');
  const [newGrade, setNewGrade] = React.useState('Class 10');
  const [newObjective, setNewObjective] = React.useState('');
  const [isGeneratingAI, setIsGeneratingAI] = React.useState(false);
  const [isSavingPlan, setIsSavingPlan] = React.useState(false);

  const handleCreatePlan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newTitle.trim() || isSavingPlan) return;
    setIsSavingPlan(true);

    const code = `LP-${Date.now().toString().slice(-4)}`;
    try {
      await apiClient.post(API_ENDPOINTS.TEACHING.LESSON_PLANS, {
        plan_code: code,
        class_section_label: newGrade,
        subject_name: newSubject,
        teacher_name: 'Faculty',
        unit_title: newTitle.trim(),
        topic_title: newTitle.trim(),
        learning_objectives:
          newObjective.trim() || 'Understand foundational concepts with real-world applications.',
        status: 'In Progress',
      });
      await loadPlans();
      const savedTitle = newTitle.trim();
      setIsNewPlanModalOpen(false);
      setNewTitle('');
      setNewObjective('');
      addNotification({
        title: isHindi ? 'लेसन प्लान क्रिएट हुआ' : 'Lesson Plan Created',
        description: isHindi ? `"${savedTitle}" सफलतापूर्वक सेव हुआ।` : `"${savedTitle}" persisted to database.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save lesson plan.',
        type: 'error',
      });
    } finally {
      setIsSavingPlan(false);
    }
  };

  const handleAIAssist = async () => {
    const topic = newTitle.trim() || `${newSubject} Lesson (${newGrade})`;
    if (!newTitle.trim()) setNewTitle(topic);
    setIsGeneratingAI(true);
    try {
      const res = await apiClient.post(API_ENDPOINTS.ANALYTICS.AI_ASSIST, {
        capability: 'lesson_plan',
        prompt: `${newSubject} for ${newGrade}: ${topic}`,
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

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ── SINGLE UNIFIED HEADER (Consistent Standard Padding & Typography) ── */}
      <VFPageToolbar>
        {/* Left: Tab Switcher */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-[4px] border border-border/70">
            <button
              type="button"
              id="tab-classes"
              onClick={() => setActiveTab('classes')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'classes'
                  ? 'bg-white text-foreground shadow-xs border border-border/80'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <School className="h-4 w-4" />
              {isHindi ? 'असाइंड क्लासेज & वर्कलोड' : 'Classes & Workload'}
            </button>
            <button
              type="button"
              id="tab-planner"
              onClick={() => setActiveTab('planner')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-[3px] transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'planner'
                  ? 'bg-white text-foreground shadow-xs border border-border/80'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BookOpenCheck className="h-4 w-4" />
              {isHindi ? 'लेसन प्लानर & रूटीन' : 'Lesson Planner'}
            </button>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            size="sm"
            onClick={() => setIsNewPlanModalOpen(true)}
            className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            {isHindi ? 'न्यू लेसन प्लान' : 'New Lesson Plan'}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 1: ASSIGNED CLASSES & WORKLOAD (Standardized Cell Padding & Hierarchy)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'classes' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="border border-border/80 rounded-[4px] overflow-hidden bg-card w-full min-w-full flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-auto no-scrollbar w-full min-w-full">
              <table className="w-full min-w-full text-left border-collapse text-xs table-auto">
                <thead>
                  <tr className="border-b border-border/80 bg-white text-muted-foreground font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                    <th className="py-2.5 px-3 text-center w-24">{isHindi ? 'क्लास कोड' : 'Class Code'}</th>
                    <th className="py-2.5 px-3">{isHindi ? 'क्लास & सेक्शन' : 'Grade & Section'}</th>
                    <th className="py-2.5 px-3">{t('col.subject')}</th>
                    <th className="py-2.5 px-3 text-center">{isHindi ? 'रूम नंबर' : 'Room'}</th>
                    <th className="py-2.5 px-3 text-center">{isHindi ? 'स्टूडेंट्स काउंट' : 'Students'}</th>
                    <th className="py-2.5 px-3 text-center">{isHindi ? 'वीकली पीरियड्स' : 'Weekly Periods'}</th>
                    <th className="py-2.5 px-3 text-center">{isHindi ? 'एवरेज अटेंडेंस' : 'Avg Attendance'}</th>
                    <th className="py-2.5 px-3 text-center w-24">{t('col.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {classes.map((cls) => (
                    <tr key={cls.code} className="hover:bg-slate-100 transition-colors whitespace-nowrap">
                      <td className="py-2.5 px-3 font-mono font-bold text-primary text-xs text-center">{cls.code}</td>
                      <td className="py-2.5 px-3 font-bold text-foreground text-xs sm:text-sm">{cls.grade} – {cls.section}</td>
                      <td className="py-2.5 px-3 text-foreground font-medium text-xs max-w-[180px] truncate" title={cls.subject}>{cls.subject}</td>
                      <td className="py-2.5 px-3 text-muted-foreground font-mono text-xs text-center">{cls.room}</td>
                      <td className="py-2.5 px-3 font-bold text-foreground text-xs text-center">{cls.students} students</td>
                      <td className="py-2.5 px-3 font-mono text-muted-foreground text-xs text-center">{cls.weeklyPeriods} periods/wk</td>
                      <td className="py-2.5 px-3 font-bold text-emerald-700 text-xs text-center">{cls.avgAttendance}</td>
                      <td className="py-2.5 px-3 text-center">
                        <VFBadge variant="success" className="text-xs px-2 py-0.5 rounded-[3px] mx-auto">{cls.status}</VFBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 2: LESSON PLANNER & DAILY ROUTINE (Enhanced Cards & Typography)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'planner' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Left: Saved Plans */}
            <div className="lg:col-span-1 space-y-2.5">
              <div className="p-3 bg-white border border-border/80 rounded-[4px] flex items-center justify-between">
                <span className="text-sm font-bold text-foreground">{isHindi ? 'सेव्ड लेसन प्लान्स' : 'Saved Lesson Plans'}</span>
                <span className="text-xs text-muted-foreground font-mono">{plans.length} Plans</span>
              </div>
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {plans.length === 0 ? (
                  <div className="p-5 rounded-[4px] border border-dashed border-border bg-white text-center text-xs text-muted-foreground">
                    {isHindi ? 'अभी कोई लेसन प्लान सेव नहीं है।' : 'No saved lesson plans yet.'}
                  </div>
                ) : (
                  plans.map((p) => {
                  const isSelected = activePlan?.id === p.id || (!activePlan && plans[0]?.id === p.id);
                  return (
                    <div
                      key={p.id}
                      onClick={() => setActivePlan(p)}
                      className={`p-3.5 rounded-[4px] border cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-slate-100 border-slate-300 text-foreground shadow-xs'
                          : 'bg-white border-border/80 hover:bg-slate-50 text-muted-foreground'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-primary font-bold">{p.id}</span>
                        <span className="text-xs text-muted-foreground font-mono">{p.duration}</span>
                      </div>
                      <h4 className="text-sm font-bold text-foreground mt-1.5 line-clamp-1">{p.title}</h4>
                      <div className="flex items-center gap-2 mt-2 text-xs">
                        <VFBadge variant="outline" className="text-xs px-2 py-0.5 rounded-[3px]">{p.grade}</VFBadge>
                        <span className="text-muted-foreground font-medium">{p.subject}</span>
                      </div>
                    </div>
                  );
                })
                )}
              </div>
            </div>

            {/* Right: Selected Plan Timeline */}
            <div className="lg:col-span-2">
              {(() => {
                const current = activePlan || plans[0];
                if (!current) {
                  return (
                    <div className="h-full min-h-[240px] rounded-[4px] border border-dashed border-border bg-white flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                      <BookOpenCheck className="h-7 w-7 text-primary/70" />
                      <p className="text-sm font-bold text-foreground">
                        {isHindi ? 'कोई लेसन प्लान सेलेक्ट नहीं है' : 'No Lesson Plan Available'}
                      </p>
                      <p className="text-xs text-muted-foreground max-w-sm">
                        {isHindi
                          ? 'क्लास के लिए स्ट्रक्चर्ड लेसन प्लान और लर्निंग ऑब्जेक्टिव्स तैयार करने के लिए नीचे क्लिक करें।'
                          : 'Create your first structured lesson plan with learning objectives and period timeline.'}
                      </p>
                      <VFButton
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() => setIsNewPlanModalOpen(true)}
                        className="rounded-[4px]"
                      >
                        {isHindi ? 'न्यू लेसन प्लान' : 'New Lesson Plan'}
                      </VFButton>
                    </div>
                  );
                }
                return (
                  <VFCard
                    title={current.title}
                    description={`${current.grade} · ${current.subject} · ${current.duration} Timeline`}
                    className="rounded-[4px] border-border/80"
                  >
                    <div className="space-y-4 text-xs mt-1">
                      <div>
                        <h4 className="font-bold text-foreground uppercase tracking-wider text-xs mb-2 flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          {isHindi ? 'प्राइमरी लर्निंग ऑब्जेक्टिव्स' : 'Learning Objectives'}
                        </h4>
                        <ul className="space-y-1.5 pl-4 list-disc text-muted-foreground text-xs leading-relaxed">
                          {current.objectives.map((obj, i) => (
                            <li key={i}>{obj}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="border-t border-border/80 pt-3.5">
                        <h4 className="font-bold text-foreground uppercase tracking-wider text-xs mb-2 flex items-center gap-1.5">
                          <Clock className="h-4 w-4 text-primary" />
                          {isHindi ? `${current.duration} टाइम ब्रेकडाउन` : `${current.duration} Period Breakdown`}
                        </h4>
                        <div className="p-3.5 bg-slate-50 border border-border/70 rounded-[4px] font-mono text-xs whitespace-pre-wrap text-foreground/90 leading-relaxed">
                          {current.outline}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
                        <VFButton
                          size="sm"
                          variant="outline"
                          leftIcon={<Printer className="h-3.5 w-3.5" />}
                          onClick={() => window.print()}
                          className="rounded-[4px] h-8 px-3 text-xs font-bold"
                        >
                          {isHindi ? 'प्रिंट करें' : 'Print'}
                        </VFButton>
                        <VFButton
                          size="sm"
                          leftIcon={<BookOpen className="h-3.5 w-3.5" />}
                          onClick={() => {
                            addNotification({
                              title: isHindi ? 'क्लास में स्टार्ट किया गया' : 'Active in Classroom',
                              description: `Timer active for "${current.title}".`,
                              type: 'info',
                            });
                          }}
                          className="rounded-[4px] h-8 px-3.5 text-xs font-bold"
                        >
                          {isHindi ? 'क्लास में लॉन्च करें' : 'Launch in Class'}
                        </VFButton>
                      </div>
                    </div>
                  </VFCard>
                );
              })()}
            </div>
          </div>

          {/* Daily Schedule Row */}
          <div className="border border-border/80 rounded-[4px] bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-foreground">{isHindi ? 'आज का पीरियड टाइमटेबल' : 'Today’s Period Timetable'}</span>
              <span className="text-xs text-muted-foreground font-mono">
                {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' })}
              </span>
            </div>
            {todaySchedule.length === 0 ? (
              <div className="p-4 rounded-[4px] border border-dashed border-border bg-slate-50 text-center text-xs text-muted-foreground">
                {isHindi ? 'आज के लिए कोई पीरियड शेड्यूल नहीं है।' : 'No periods scheduled for today.'}
              </div>
            ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {todaySchedule.map((slot, idx) => (
                <div key={idx} className="p-2.5 bg-slate-50 border border-border/70 rounded-[4px] text-xs space-y-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono font-bold text-primary text-xs">{slot.period}</span>
                    <span className="text-[11px] text-muted-foreground font-mono">{slot.type}</span>
                  </div>
                  {slot.time && <p className="text-[11px] font-mono text-muted-foreground">{slot.time}</p>}
                  <p className="font-bold text-foreground truncate text-xs">{slot.class}</p>
                  <p className="text-muted-foreground truncate text-xs">{slot.subject}</p>
                  <p className="text-xs font-mono text-emerald-700 mt-1">{slot.room}</p>
                </div>
              ))}
            </div>
            )}
          </div>
        </div>
      )}

      {/* ── Create Lesson Plan Dialog ── */}
      <VFDrawer
        isOpen={isNewPlanModalOpen}
        onClose={() => setIsNewPlanModalOpen(false)}
        title={isHindi ? 'न्यू लेसन प्लान क्रिएट करें' : 'Create New Lesson Plan'}
        bodyClassName="p-4 sm:p-5"
        description={isHindi ? '45 मिनट का स्ट्रक्चर्ड टीचिंग टाइमलाइन और लर्निंग ऑब्जेक्टिव्स एंटर करें' : 'Build a 45-minute structured teaching timeline and learning objectives'}
        className="max-w-md rounded-[4px]"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsNewPlanModalOpen(false)}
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
        <form onSubmit={handleCreatePlan} className="space-y-3 text-xs mt-1">
          <div>
            <label className="block font-bold text-foreground mb-1">
              {isHindi ? 'लेसन टॉपिक / टाइटल' : 'Lesson Topic / Title'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Electromagnetic Induction"
                className="flex-1 px-3 py-2 border border-border rounded-[4px] bg-white text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {!isTeacher && (
                <VFButton
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Sparkles className="h-3 w-3 text-amber-700" />}
                  onClick={handleAIAssist}
                  disabled={isGeneratingAI}
                  className="rounded-[4px] text-[11px] shrink-0"
                >
                  {isGeneratingAI ? 'AI...' : 'AI Suggest'}
                </VFButton>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-foreground mb-1">{isHindi ? 'सब्जेक्ट' : 'Subject'}</label>
              <VFSelect
                size="sm"
                value={newSubject}
                onChange={(e) => setNewSubject(String(e.target.value))}
                options={[
                  { label: 'Physics', value: 'Physics' },
                  { label: 'Mathematics', value: 'Mathematics' },
                  { label: 'Chemistry', value: 'Chemistry' },
                  { label: 'Biology', value: 'Biology' },
                ]}
              />
            </div>
            <div>
              <label className="block font-bold text-foreground mb-1">{isHindi ? 'क्लास' : 'Grade'}</label>
              <VFSelect
                size="sm"
                value={newGrade}
                onChange={(e) => setNewGrade(String(e.target.value))}
                options={[
                  { label: 'Class 9', value: 'Class 9' },
                  { label: 'Class 10', value: 'Class 10' },
                  { label: 'Class 11', value: 'Class 11' },
                  { label: 'Class 12', value: 'Class 12' },
                ]}
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-foreground mb-1">
              {isHindi ? 'प्राइमरी लर्निंग ऑब्जेक्टिव्स' : 'Primary Learning Objective'}
            </label>
            <textarea
              rows={3}
              value={newObjective}
              onChange={(e) => setNewObjective(e.target.value)}
              placeholder="e.g. Derive induced EMF equation and solve 2 numerical exercises..."
              className="w-full px-3 py-2 border border-border rounded-[4px] bg-white text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>
        </form>
      </VFDrawer>
    </VFPageContainer>
  );
}
