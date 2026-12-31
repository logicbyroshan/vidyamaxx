import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  Clock,
  Layers,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

const GENERATE_URL = '/timetable/generate/';
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const DAY_SHORT_EN: Record<string, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
};
const DAY_LABELS_HI: Record<string, string> = {
  Monday: 'सोमवार',
  Tuesday: 'मंगलवार',
  Wednesday: 'बुधवार',
  Thursday: 'गुरुवार',
  Friday: 'शुक्रवार',
  Saturday: 'शनिवार',
};
const DAY_BADGE_CLASSES: Record<string, string> = {
  Monday: 'bg-sky-50 text-sky-700 border-sky-200',
  Tuesday: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Wednesday: 'bg-amber-50 text-amber-700 border-amber-200',
  Thursday: 'bg-purple-50 text-purple-700 border-purple-200',
  Friday: 'bg-rose-50 text-rose-700 border-rose-200',
  Saturday: 'bg-cyan-50 text-cyan-700 border-cyan-200',
};

type EntryType = 'Core' | 'Lab' | 'Elective' | 'Activity';

interface LessonRequirement {
  subject_name: string;
  teacher_name: string;
  room_label: string;
  count: number;
  entry_type: EntryType;
}

interface GeneratedSlot {
  class_section_label: string;
  day_of_week: string;
  period_number: number;
  time_label: string;
  subject_name: string;
  teacher_name: string;
  room_label: string;
  entry_type?: EntryType;
}

interface ClassOption {
  label: string;
  grade_class_name: string;
  section_name: string;
  room_number: string;
  existing_count: number;
  default_lessons: LessonRequirement[];
}

interface PeriodOption {
  period_number: number;
  time_label: string;
}

interface PlannerMetaResponse {
  teachers: string[];
  subjects: string[];
  rooms: string[];
  periods: PeriodOption[];
  classes: ClassOption[];
  existing_counts: Record<string, number>;
}

const createEmptyLesson = (defaultRoom = 'Room 101'): LessonRequirement => ({
  subject_name: '',
  teacher_name: '',
  room_label: defaultRoom,
  count: 1,
  entry_type: 'Core',
});

function formatPlannerError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function Scheduler() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const scope = [membership?.id, membership?.school_id, branch].join('/');

  useEffect(() => {
    document.title = (hi ? 'स्वचालित समय सारणी' : 'Auto Timetable') + ' – AdarshFlow';
  }, [hi]);

  if (!effectiveRoles.includes(ROLES.SCHOOL_ADMIN)) {
    return (
      <VFPageContainer className="overflow-hidden">
        <VFEmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title={hi ? 'पहुँच सीमित' : 'School Admin Access Required'}
          description={
            hi
              ? 'स्वचालित समय सारणी केवल विद्यालय प्रशासक (School Admin) के लिए उपलब्ध है।'
              : 'Auto Timetable generation is restricted to School Administrators.'
          }
        />
      </VFPageContainer>
    );
  }

  return <Planner key={scope} scope={scope} />;
}

function Planner({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();

  const [selectedClassOption, setSelectedClassOption] = useState<string>('');
  const [customSection, setCustomSection] = useState<string>('');
  const [days, setDays] = useState<string[]>(WEEKDAYS.slice(0, 5));
  const [lessons, setLessons] = useState<LessonRequirement[]>([createEmptyLesson()]);
  const [replaceExisting, setReplaceExisting] = useState<boolean>(false);
  const [previewMode, setPreviewMode] = useState<'grid' | 'list'>('grid');
  const [confirmApplyOpen, setConfirmApplyOpen] = useState<boolean>(false);

  const metaQuery = useQuery({
    queryKey: ['scheduler-meta', scope],
    queryFn: async ({ signal }) =>
      (await apiClient.get<PlannerMetaResponse>(GENERATE_URL, { signal })).data,
  });

  const meta = metaQuery.data;
  const classes = meta?.classes ?? [];
  const teachers = meta?.teachers ?? [];
  const subjects = meta?.subjects ?? [];
  const rooms = meta?.rooms ?? [];
  const periods = meta?.periods ?? [];

  // Default to first available school section once metadata loads
  useEffect(() => {
    if (!selectedClassOption && classes.length > 0) {
      const first = classes[0];
      setSelectedClassOption(first.label);
      setReplaceExisting(first.existing_count > 0);
      if (first.default_lessons.length > 0) {
        setLessons(
          first.default_lessons.map((item) => ({
            ...item,
            teacher_name: teachers.includes(item.teacher_name) ? item.teacher_name : '',
          })),
        );
      } else {
        setLessons([createEmptyLesson(first.room_number || 'Room 101')]);
      }
    } else if (!selectedClassOption && meta && classes.length === 0) {
      setSelectedClassOption('__custom__');
    }
  }, [classes, meta, selectedClassOption, teachers]);

  const activeSectionLabel =
    selectedClassOption === '__custom__' ? customSection.trim() : selectedClassOption;
  const matchedClass = classes.find((c) => c.label === activeSectionLabel);
  const existingCount = activeSectionLabel
    ? (meta?.existing_counts?.[activeSectionLabel] ?? matchedClass?.existing_count ?? 0)
    : 0;

  const plan = useMutation({
    mutationFn: async (expected?: GeneratedSlot[]) =>
      (
        await apiClient.post<{ results: GeneratedSlot[]; applied: boolean }>(GENERATE_URL, {
          class_section_label: activeSectionLabel,
          days,
          lessons,
          replace_existing: replaceExisting,
          ...(expected ? { expected } : {}),
        })
      ).data,
    onSuccess: async (res) => {
      if (res.applied) {
        setConfirmApplyOpen(false);
        showToast({ type: 'success', title: tr(
            `Saved ${res.results.length} periods for ${activeSectionLabel}.`,
            `${activeSectionLabel} के लिए ${res.results.length} पीरियड सहेजे गए।`,
          ) });
        await Promise.all([
          metaQuery.refetch(),
          queryClient.invalidateQueries({ queryKey: ['timetable'] }),
          queryClient.invalidateQueries({ queryKey: ['tt-all-entries'] }),
        ]);
      }
    },
    onError: () => {
      setConfirmApplyOpen(false);
    },
  });

  const handleClassSelect = (value: string) => {
    setSelectedClassOption(value);
    plan.reset();
    if (value === '__custom__') {
      setReplaceExisting(false);
      return;
    }
    const found = classes.find((c) => c.label === value);
    setReplaceExisting((found?.existing_count ?? 0) > 0);
    if (found && found.default_lessons.length > 0) {
      setLessons(
        found.default_lessons.map((item) => ({
          ...item,
          teacher_name: teachers.includes(item.teacher_name) ? item.teacher_name : '',
        })),
      );
    } else {
      setLessons([createEmptyLesson(found?.room_number || 'Room 101')]);
    }
  };

  const handleAutoFillCurriculum = () => {
    if (!matchedClass || matchedClass.default_lessons.length === 0) return;
    plan.reset();
    setLessons(
      matchedClass.default_lessons.map((item) => ({
        ...item,
        teacher_name: teachers.includes(item.teacher_name) ? item.teacher_name : '',
      })),
    );
    showToast({ type: 'info', title: tr(
        `Loaded ${matchedClass.default_lessons.length} curriculum subjects for ${matchedClass.label}.`,
        `${matchedClass.label} के लिए ${matchedClass.default_lessons.length} पाठ्यक्रम विषय लोड किए गए।`,
      ) });
  };

  const updateLesson = (index: number, patch: Partial<LessonRequirement>) => {
    plan.reset();
    setLessons((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const toggleDay = (day: string) => {
    plan.reset();
    setDays((prev) => {
      const next = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day];
      return WEEKDAYS.filter((w) => next.includes(w));
    });
  };

  const weekPreset = days.length === 6 && days.includes('Saturday') ? '6days' : '5days';
  const totalRequested = lessons.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
  const periodsPerDay = periods.length || 7;
  const maxWeeklySlots = Math.min(days.length * periodsPerDay, 42);
  const capacityExceeded = totalRequested > maxWeeklySlots;
  const canPreview =
    Boolean(activeSectionLabel) &&
    days.length > 0 &&
    teachers.length > 0 &&
    lessons.length > 0 &&
    lessons.every(
      (item) =>
        item.subject_name.trim().length > 0 &&
        item.teacher_name.trim().length > 0 &&
        item.room_label.trim().length > 0 &&
        item.count >= 1,
    ) &&
    !capacityExceeded;

  const previewSlotsByKey = useMemo(() => {
    const map = new Map<string, GeneratedSlot>();
    for (const slot of plan.data?.results ?? []) {
      map.set(`${slot.day_of_week}::${slot.period_number}`, slot);
    }
    return map;
  }, [plan.data]);

  const classSelectOptions = [
    ...classes.map((c) => ({
      value: c.label,
      label:
        c.existing_count > 0
          ? `${c.label} (${c.existing_count} ${tr('slots', 'पीरियड')})`
          : c.label,
    })),
    { value: '__custom__', label: tr('+ Custom Class / Section...', '+ कस्टम कक्षा / अनुभाग...') },
  ];

  const teacherOptions = teachers.map((name) => ({ value: name, label: name }));
  const entryTypeOptions: { value: EntryType; label: string }[] = [
    { value: 'Core', label: tr('Core', 'मुख्य') },
    { value: 'Lab', label: tr('Lab', 'प्रयोगशाला') },
    { value: 'Elective', label: tr('Elective', 'वैकल्पिक') },
    { value: 'Activity', label: tr('Activity', 'गतिविधि') },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Unified Toolbar */}
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <VFSelect
            size="sm"
            wrapperClassName="w-44"
            aria-label={tr('Class and section', 'कक्षा और अनुभाग')}
            value={selectedClassOption}
            onChange={(e) => handleClassSelect(String(e.target.value))}
            options={classSelectOptions}
            placeholder={tr('Select class...', 'कक्षा चुनें...')}
          />

          {selectedClassOption === '__custom__' && (
            <VFInput
              className="w-32 h-8 text-xs"
              aria-label={tr('Custom class and section', 'कस्टम कक्षा और अनुभाग')}
              placeholder="e.g. 9-A"
              maxLength={40}
              value={customSection}
              onChange={(e) => {
                setCustomSection(e.target.value);
                plan.reset();
              }}
            />
          )}

          <VFTabs
            variant="pills"
            activeTabId={weekPreset}
            onTabChange={(id) => {
              plan.reset();
              setDays(id === '6days' ? [...WEEKDAYS] : WEEKDAYS.slice(0, 5));
            }}
            items={[
              { id: '5days', label: tr('5 Days (Mon–Fri)', '5 दिन (सोम–शुक्र)') },
              { id: '6days', label: tr('6 Days (Mon–Sat)', '6 दिन (सोम–शनि)') },
            ]}
          />

          <div className="hidden xl:flex items-center gap-1">
            {WEEKDAYS.map((day) => {
              const active = days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(day)}
                  className={cn(
                    'h-8 px-2.5 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                    active
                      ? 'bg-orange-50 border-orange-300 text-orange-700'
                      : 'bg-white border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {hi ? DAY_LABELS_HI[day] : DAY_SHORT_EN[day]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {matchedClass && matchedClass.default_lessons.length > 0 && (
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Wand2 className="h-3.5 w-3.5" />}
              onClick={handleAutoFillCurriculum}
            >
              {tr('Load Curriculum', 'पाठ्यक्रम लोड करें')}
            </VFButton>
          )}
          <VFButton
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            isLoading={metaQuery.isFetching}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void metaQuery.refetch()}
          >
            {tr('Refresh', 'रीफ़्रेश')}
          </VFButton>
          <VFButton
            type="submit"
            form="scheduler-plan-form"
            variant="primary"
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            disabled={!canPreview || plan.isPending}
            isLoading={plan.isPending && !plan.variables}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
          >
            {tr('Generate Preview', 'पूर्वावलोकन बनाएँ')}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* Main Scrollable Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        {/* Capacity & Status KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <VFStatCard
            title={tr('Requested Weekly Periods', 'अनुरोधित साप्ताहिक पीरियड')}
            value={`${totalRequested} / ${maxWeeklySlots}`}
            icon={<CalendarCheck />}
            accentColor={capacityExceeded ? 'rose' : 'blue'}
            isLoading={metaQuery.isLoading}
          />
          <VFStatCard
            title={tr('Schedule Grid Capacity', 'साप्ताहिक स्लॉट क्षमता')}
            value={`${days.length} × ${periodsPerDay}`}
            icon={<Clock />}
            accentColor="emerald"
            isLoading={metaQuery.isLoading}
          />
          <VFStatCard
            title={tr('Existing Class Slots', 'कक्षा के मौजूदा पीरियड')}
            value={existingCount}
            icon={<Layers />}
            accentColor={existingCount > 0 ? 'amber' : 'primary'}
            isLoading={metaQuery.isLoading}
          />
        </div>

        {/* Alerts */}
        {metaQuery.isError && (
          <div
            role="alert"
            className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive flex items-center justify-between gap-3"
          >
            <span>
              {formatPlannerError(
                metaQuery.error,
                tr('Failed to load teachers and classes.', 'शिक्षक और कक्षाएँ लोड नहीं हो सकीं।'),
              )}
            </span>
            <VFButton size="sm" variant="outline" onClick={() => void metaQuery.refetch()}>
              {tr('Retry', 'पुनः प्रयास करें')}
            </VFButton>
          </div>
        )}

        {meta && teachers.length === 0 && (
          <div
            role="alert"
            className="rounded-[4px] border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 font-medium"
          >
            {tr(
              'No active faculty members found in this branch. Add teachers first before generating a timetable.',
              'इस शाखा में कोई सक्रिय शिक्षक नहीं मिला। समय सारणी बनाने से पहले शिक्षक जोड़ें।',
            )}
          </div>
        )}

        {capacityExceeded && (
          <div
            role="alert"
            className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive font-medium"
          >
            {tr(
              `Requested ${totalRequested} periods, but only ${maxWeeklySlots} slots exist across ${days.length} selected days.`,
              `आपने ${totalRequested} पीरियड माँगे हैं, जबकि चुने गए ${days.length} दिनों में केवल ${maxWeeklySlots} स्लॉट उपलब्ध हैं।`,
            )}
          </div>
        )}

        {plan.isError && (
          <div
            role="alert"
            className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive font-medium"
          >
            {formatPlannerError(
              plan.error,
              tr(
                'Unable to fit a conflict-free schedule. Check teacher availability, rooms, and period counts.',
                'बिना टकराव के समय सारणी नहीं बन सकी। शिक्षक, कक्ष और पीरियड संख्या जाँचें।',
              ),
            )}
          </div>
        )}

        {/* Subject & Faculty Requirements Card */}
        <VFCard
          title={tr('Subject & Faculty Weekly Requirements', 'विषय व शिक्षक साप्ताहिक आवश्यकताएँ')}
          description={tr(
            'Subjects are automatically distributed across weekdays without teacher or room double-booking.',
            'विषयों को बिना शिक्षक या कक्ष टकराव के पूरे सप्ताह में समान रूप से वितरित किया जाएगा।',
          )}
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-2 h-8 px-2.5 rounded-[4px] border border-border bg-slate-50">
                <VFCheckbox
                  checked={replaceExisting}
                  onChange={(e) => {
                    setReplaceExisting(e.target.checked);
                    plan.reset();
                  }}
                  label={tr('Replace existing slots', 'मौजूदा पीरियड बदलें')}
                />
              </div>
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[4px]"
                disabled={lessons.length >= 42}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setLessons((prev) => [
                    ...prev,
                    createEmptyLesson(matchedClass?.room_number || 'Room 101'),
                  ]);
                  plan.reset();
                }}
              >
                {tr('Add Subject', 'विषय जोड़ें')}
              </VFButton>
            </div>
          }
        >
          <datalist id="scheduler-subjects-list">
            {subjects.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <datalist id="scheduler-rooms-list">
            {rooms.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>

          {metaQuery.isLoading ? (
            <VFLoadingTable rows={3} cols={5} />
          ) : (
            <form
              id="scheduler-plan-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (canPreview) plan.mutate(undefined);
              }}
              className="space-y-2.5"
            >
              {/* Mobile/Tablet day selector fallback */}
              <div className="flex xl:hidden items-center gap-1.5 flex-wrap pb-1">
                {WEEKDAYS.map((day) => {
                  const active = days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDay(day)}
                      className={cn(
                        'h-7 px-2.5 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                        active
                          ? 'bg-orange-50 border-orange-300 text-orange-700'
                          : 'bg-white border-border text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {hi ? DAY_LABELS_HI[day] : DAY_SHORT_EN[day]}
                    </button>
                  );
                })}
              </div>

              {lessons.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end p-2.5 rounded-[4px] border border-border/80 bg-slate-50/50"
                >
                  <div className="md:col-span-3">
                    <VFInput
                      className="h-8 text-xs"
                      required
                      list="scheduler-subjects-list"
                      label={idx === 0 ? tr('Subject', 'विषय') : undefined}
                      aria-label={tr('Subject', 'विषय')}
                      placeholder={tr('e.g. Mathematics', 'जैसे: गणित')}
                      maxLength={120}
                      value={item.subject_name}
                      onChange={(e) => updateLesson(idx, { subject_name: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <VFSelect
                      size="sm"
                      required
                      label={idx === 0 ? tr('Faculty Teacher', 'शिक्षक') : undefined}
                      aria-label={tr('Faculty Teacher', 'शिक्षक')}
                      value={item.teacher_name}
                      onChange={(e) => updateLesson(idx, { teacher_name: String(e.target.value) })}
                      options={teacherOptions}
                      placeholder={tr('Select teacher...', 'शिक्षक चुनें...')}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <VFInput
                      className="h-8 text-xs"
                      required
                      list="scheduler-rooms-list"
                      label={idx === 0 ? tr('Room / Lab', 'कक्ष / प्रयोगशाला') : undefined}
                      aria-label={tr('Room / Lab', 'कक्ष / प्रयोगशाला')}
                      placeholder="Room 101"
                      maxLength={60}
                      value={item.room_label}
                      onChange={(e) => updateLesson(idx, { room_label: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <VFSelect
                      size="sm"
                      label={idx === 0 ? tr('Type', 'प्रकार') : undefined}
                      aria-label={tr('Type', 'प्रकार')}
                      value={item.entry_type}
                      onChange={(e) =>
                        updateLesson(idx, { entry_type: String(e.target.value) as EntryType })
                      }
                      options={entryTypeOptions}
                    />
                  </div>
                  <div className="md:col-span-1">
                    <VFInput
                      className="h-8 text-xs"
                      type="number"
                      min={1}
                      max={42}
                      required
                      label={idx === 0 ? tr('Periods', 'पीरियड') : undefined}
                      aria-label={tr('Periods per week', 'प्रति सप्ताह पीरियड')}
                      value={item.count || ''}
                      onChange={(e) =>
                        updateLesson(idx, { count: Math.max(1, Number(e.target.value) || 1) })
                      }
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <VFButton
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      disabled={lessons.length === 1}
                      aria-label={tr('Remove subject', 'विषय हटाएँ')}
                      onClick={() => {
                        setLessons((prev) => prev.filter((_, j) => j !== idx));
                        plan.reset();
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </VFButton>
                  </div>
                </div>
              ))}
            </form>
          )}
        </VFCard>

        {/* Generated Preview / Empty Prompt */}
        {!plan.data ? (
          <VFCard>
            <VFEmptyState
              compact
              icon={<Sparkles className="h-5 w-5" />}
              title={tr('Ready to Generate Weekly Schedule', 'साप्ताहिक समय सारणी बनाने के लिए तैयार')}
              description={tr(
                'Select a class section, configure subject teachers and weekly counts above, then click Generate Preview.',
                'ऊपर कक्षा अनुभाग, शिक्षक और साप्ताहिक पीरियड संख्या चुनें, फिर पूर्वावलोकन बनाएँ पर क्लिक करें।',
              )}
            />
          </VFCard>
        ) : (
          <VFCard
            title={tr(
              `Generated Schedule Preview · ${activeSectionLabel}`,
              `निर्मित समय सारणी पूर्वावलोकन · ${activeSectionLabel}`,
            )}
            description={tr(
              `${plan.data.results.length} conflict-free periods scheduled across ${days.length} days.`,
              `${days.length} दिनों में ${plan.data.results.length} टकराव-रहित पीरियड व्यवस्थित किए गए।`,
            )}
            actions={
              <div className="flex items-center gap-2 flex-wrap">
                <VFTabs
                  variant="pills"
                  activeTabId={previewMode}
                  onTabChange={(id) => setPreviewMode(id as 'grid' | 'list')}
                  items={[
                    { id: 'grid', label: tr('Weekly Grid', 'साप्ताहिक ग्रिड'), icon: <LayoutGrid /> },
                    { id: 'list', label: tr('Slot List', 'सूची'), icon: <List /> },
                  ]}
                />

                {plan.data.applied ? (
                  <>
                    <VFBadge variant="success" className="h-8 px-2.5 rounded-[4px] inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5" />
                      <span>{tr('Saved', 'सहेजा गया')}</span>
                    </VFBadge>
                    <Link
                      to="/timetable"
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-border bg-white hover:bg-slate-50 text-xs font-bold text-foreground transition-colors"
                    >
                      <span>{tr('Open Timetable', 'टाइमटेबल खोलें')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </>
                ) : (
                  <VFButton
                    type="button"
                    variant="primary"
                    size="sm"
                    className="h-8 rounded-[4px] font-bold"
                    disabled={plan.isPending}
                    leftIcon={<Check className="h-3.5 w-3.5" />}
                    onClick={() => setConfirmApplyOpen(true)}
                  >
                    {replaceExisting
                      ? tr('Replace & Save Schedule', 'बदलकर समय सारणी सहेजें')
                      : tr('Save Schedule', 'समय सारणी सहेजें')}
                  </VFButton>
                )}
              </div>
            }
          >
            {previewMode === 'grid' ? (
              <div className="border border-border rounded-[4px] bg-slate-50 overflow-x-auto no-scrollbar">
                <div
                  className="grid border-b border-border bg-slate-50 min-w-[780px]"
                  style={{
                    gridTemplateColumns: `120px repeat(${periods.length || 7}, minmax(120px, 1fr))`,
                  }}
                >
                  <div className="p-2.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground border-r border-border flex items-center justify-center">
                    {tr('Day / Period', 'दिन / पीरियड')}
                  </div>
                  {(periods.length > 0
                    ? periods
                    : Array.from({ length: 7 }, (_, i) => ({
                        period_number: i + 1,
                        time_label: `P${i + 1}`,
                      }))
                  ).map((p) => (
                    <div
                      key={p.period_number}
                      className="p-2.5 border-r last:border-r-0 border-border flex flex-col justify-center"
                    >
                      <span className="text-xs font-black text-foreground">
                        {tr(`Period ${p.period_number}`, `पीरियड ${p.period_number}`)}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground truncate">
                        {p.time_label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="divide-y divide-border min-w-[780px]">
                  {days.map((day) => (
                    <div
                      key={day}
                      className="grid divide-x divide-border"
                      style={{
                        gridTemplateColumns: `120px repeat(${periods.length || 7}, minmax(120px, 1fr))`,
                      }}
                    >
                      <div className="p-2 bg-slate-50 flex items-center justify-center">
                        <span
                          className={cn(
                            'text-[11px] font-black uppercase tracking-wider px-2 py-1 rounded-[4px] border',
                            DAY_BADGE_CLASSES[day] || DAY_BADGE_CLASSES.Monday,
                          )}
                        >
                          {hi ? DAY_LABELS_HI[day] : DAY_SHORT_EN[day]}
                        </span>
                      </div>
                      {(periods.length > 0
                        ? periods
                        : Array.from({ length: 7 }, (_, i) => ({
                            period_number: i + 1,
                            time_label: '',
                          }))
                      ).map((p) => {
                        const slot = previewSlotsByKey.get(`${day}::${p.period_number}`);
                        if (!slot) {
                          return (
                            <div key={p.period_number} className="p-1.5 bg-slate-50">
                              <div className="h-full min-h-[68px] rounded-[4px] border border-dashed border-border/80 bg-white/60 flex items-center justify-center text-[11px] text-muted-foreground">
                                {tr('Free', 'खाली')}
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div key={p.period_number} className="p-1.5 bg-slate-50">
                            <div className="h-full min-h-[68px] p-2 rounded-[4px] bg-white border border-border flex flex-col justify-between gap-1 shadow-2xs">
                              <div className="flex items-start justify-between gap-1">
                                <span className="text-xs font-bold text-foreground leading-tight line-clamp-2">
                                  {slot.subject_name}
                                </span>
                                {slot.entry_type === 'Lab' && (
                                  <span className="text-[9px] font-mono font-bold px-1 py-0.5 rounded-[3px] bg-sky-50 border border-sky-200 text-sky-700 shrink-0">
                                    Lab
                                  </span>
                                )}
                              </div>
                              <div className="space-y-0.5">
                                <p className="text-[11px] font-semibold text-muted-foreground truncate">
                                  {slot.teacher_name}
                                </p>
                                <p className="text-[10px] font-mono text-slate-600 truncate">
                                  {slot.room_label}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell sticky={false}>{tr('Day', 'दिन')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false}>{tr('Period', 'पीरियड')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false}>{tr('Time', 'समय')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false}>{tr('Subject', 'विषय')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false}>{tr('Teacher', 'शिक्षक')}</VFTableHeaderCell>
                    <VFTableHeaderCell sticky={false}>{tr('Room', 'कक्ष')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {plan.data.results.map((row) => (
                    <VFTableRow key={`${row.day_of_week}-${row.period_number}`}>
                      <VFTableCell className="font-semibold">
                        {hi ? DAY_LABELS_HI[row.day_of_week] : row.day_of_week}
                      </VFTableCell>
                      <VFTableCell className="font-mono">{row.period_number}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">
                        {row.time_label}
                      </VFTableCell>
                      <VFTableCell className="font-semibold">{row.subject_name}</VFTableCell>
                      <VFTableCell>{row.teacher_name}</VFTableCell>
                      <VFTableCell className="font-mono text-xs">{row.room_label}</VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </VFCard>
        )}
      </div>

      <VFConfirmDialog
        isOpen={confirmApplyOpen}
        onClose={() => {
          if (!plan.isPending) setConfirmApplyOpen(false);
        }}
        onConfirm={() => {
          if (plan.data?.results) {
            plan.mutate(plan.data.results);
          }
        }}
        title={
          replaceExisting
            ? tr('Replace & Save Timetable?', 'समय सारणी बदलकर सहेजें?')
            : tr('Save Generated Timetable?', 'निर्मित समय सारणी सहेजें?')
        }
        description={
          replaceExisting
            ? tr(
                `This will replace existing slots on the selected weekdays for ${activeSectionLabel} and save ${plan.data?.results.length ?? 0} periods.`,
                `यह ${activeSectionLabel} के चुने गए दिनों के मौजूदा पीरियड बदल देगा और ${plan.data?.results.length ?? 0} पीरियड सहेजेगा।`,
              )
            : tr(
                `Save ${plan.data?.results.length ?? 0} generated periods for ${activeSectionLabel} into the live timetable.`,
                `${activeSectionLabel} के लिए लाइव समय सारणी में ${plan.data?.results.length ?? 0} निर्मित पीरियड सहेजें।`,
              )
        }
        confirmLabel={replaceExisting ? tr('Replace & Save', 'बदलें और सहेजें') : tr('Save All', 'सभी सहेजें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
        variant={replaceExisting ? 'warning' : 'primary'}
        isLoading={plan.isPending}
      />
    </VFPageContainer>
  );
}
