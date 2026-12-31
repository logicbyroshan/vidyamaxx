import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore, getEffectiveUserRoles } from '../stores/globalStore';
import { API_ENDPOINTS, ROLES } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { useSchoolModuleSettings } from '../lib/schoolModules';
import { isWorkspaceTargetAllowed } from '../lib/workspaceAccess';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFCard,
  VFCheckbox,
  VFBadge,
  VFDrawer,
  VFSelect,
  VFInput,
  VFSearchBar,
  VFTextarea,
  VFDatePicker,
  VFEmptyState,
  VFConfirmDialog,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  BookOpenCheck,
  Clock,
  Pencil,
  Plus,
  Trash2,
  Calendar,
  NotebookPen,
  ListChecks,
  Video,
  ExternalLink,
  CheckCircle2,
  Link2,
  X,
} from 'lucide-react';
import { NotesPanel } from '../components/teaching/NotesPanel';
import { ClassWorkAndFieldsPanel } from '../components/teaching/ClassWorkAndFieldsPanel';
import { HomeworkPage } from './homework';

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
  completionPct: number;
  status: 'Upcoming' | 'In Progress' | 'Completed' | 'Pending Review';
  customFields: Record<string, any>;
}

interface CustomLpFieldDef {
  id: string;
  code: string;
  label: string;
  field_type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';
  options_json: string[];
  is_required: boolean;
  is_active: boolean;
}

interface DiaryEntryItem {
  id: string;
  entryDate: string;
  periodLabel: string;
  classLabel: string;
  subject: string;
  topicCovered: string;
  homeworkAssigned: string;
  notes: string;
}

interface LiveClassSessionItem {
  id: string;
  sessionCode: string;
  title: string;
  classLabel: string;
  subject: string;
  teacherName: string;
  scheduledStart: string;
  durationMinutes: number;
  meetingUrl: string;
  status: 'Scheduled' | 'Live' | 'Completed' | 'Cancelled';
}

function generateJitsiUrl(title: string, classLabel: string): string {
  const slug = `${classLabel}-${title}`
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'Session';
  const rand = Math.random().toString(36).slice(2, 7);
  return `https://meet.jit.si/AdarshFlow-${slug}-${rand}`;
}

function getEmbeddableJitsiUrl(url: string, displayName: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host === 'meet.jit.si' || host.endsWith('.jit.si')) {
      const cleanRoom = parsed.pathname.replace(/^\/+/, '');
      if (!cleanRoom) return null;
      const hash = [
        'config.prejoinPageEnabled=false',
        'config.disableDeepLinking=true',
        'interfaceConfig.SHOW_JITSI_WATERMARK=false',
        `userInfo.displayName=${encodeURIComponent(displayName || 'Teacher')}`,
      ].join('&');
      return `${parsed.origin}/${cleanRoom}#${hash}`;
    }
    return null;
  } catch {
    return null;
  }
}

function formatDateTimeDisplay(iso: string): string {
  if (!iso) return 'Unscheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  const {
    addNotification,
    currentUser,
    activeMembership,
    memberships,
    activeBranchId,
    responsibilities,
    teacherModules,
    executiveAccess,
  } = useGlobalStore();
  const schoolId = activeMembership?.school_id || currentUser?.active_school_id;
  const moduleSettings = useSchoolModuleSettings(schoolId || 'platform');
  const effectiveRoles = getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type);
  const isDemo = effectiveRoles.includes(ROLES.DEMO);
  const accessOptions = React.useMemo(
    () => ({
      effectiveRoles,
      responsibilities,
      teacherModules,
      executiveAccess,
      disabledModules: isDemo ? [] : moduleSettings.data?.disabled,
      moduleAccessKnown: isDemo || !schoolId || Boolean(moduleSettings.data),
    }),
    [effectiveRoles, responsibilities, teacherModules, executiveAccess, isDemo, schoolId, moduleSettings.data],
  );
  const canAccessTeaching = isWorkspaceTargetAllowed('/teaching', accessOptions);
  const canAccessHomework = isWorkspaceTargetAllowed('/homework', accessOptions, { view: 'review' });
  const location = useLocation();
  const navigate = useNavigate();
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'टीचिंग' : 'Teaching') + ' – AdarshFlow';
  }, [isHindi]);

  const urlTab = React.useMemo<'planner' | 'diary' | 'notes' | 'live' | 'classwork' | 'lp-fields' | 'homework'>(() => {
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view');
      if (v === 'planner' || v === 'diary' || v === 'notes' || v === 'live' || v === 'classwork' || v === 'lp-fields' || v === 'homework') return v;
    } catch {
      // ignore malformed query string
    }
    return 'planner';
  }, [location.searchStr]);

  const [activeTab, setActiveTabState] = React.useState<'planner' | 'diary' | 'notes' | 'live' | 'classwork' | 'lp-fields' | 'homework'>(urlTab);
  React.useEffect(() => {
    setActiveTabState(urlTab);
  }, [urlTab]);
  const setActiveTab = React.useCallback(
    (next: 'planner' | 'diary' | 'notes' | 'live' | 'classwork' | 'lp-fields' | 'homework') => {
      setActiveTabState(next);
      navigate({ to: '/teaching', search: { view: next } as never });
    },
    [navigate]
  );
  const [isNewNoteOpen, setIsNewNoteOpen] = React.useState(false);
  const [plans, setPlans] = React.useState<LessonPlanItem[]>([]);
  const [diaryEntries, setDiaryEntries] = React.useState<DiaryEntryItem[]>([]);
  const [liveSessions, setLiveSessions] = React.useState<LiveClassSessionItem[]>([]);
  const [assignedClassOptions, setAssignedClassOptions] = React.useState<Array<{ label: string; value: string }>>([]);
  const [assignedSubjectOptions, setAssignedSubjectOptions] = React.useState<Array<{ label: string; value: string }>>([]);

  const [classFilter, setClassFilter] = React.useState<string>('ALL');
  const [searchText, setSearchText] = React.useState('');
  const [planStatusFilter, setPlanStatusFilter] = React.useState<string>('ALL');
  const [diaryDateFilter, setDiaryDateFilter] = React.useState<string>('');
  const [customFieldDefs, setCustomFieldDefs] = React.useState<CustomLpFieldDef[]>([]);
  const [newCustomFields, setNewCustomFields] = React.useState<Record<string, any>>({});
  const [newCompletionPct, setNewCompletionPct] = React.useState('0');
  const [activePlanId, setActivePlanId] = React.useState<string | null>(null);
  const [isNewPlanOpen, setIsNewPlanOpen] = React.useState(false);
  const [editingPlan, setEditingPlan] = React.useState<LessonPlanItem | null>(null);
  const [isNewDiaryOpen, setIsNewDiaryOpen] = React.useState(false);
  const [editingDiary, setEditingDiary] = React.useState<DiaryEntryItem | null>(null);
  const [isNewLiveOpen, setIsNewLiveOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<LessonPlanItem | null>(null);
  const [deleteDiaryTarget, setDeleteDiaryTarget] = React.useState<DiaryEntryItem | null>(null);
  const [deleteLiveTarget, setDeleteLiveTarget] = React.useState<LiveClassSessionItem | null>(null);
  const [activeMeetingSession, setActiveMeetingSession] = React.useState<LiveClassSessionItem | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isDeletingDiary, setIsDeletingDiary] = React.useState(false);
  const [isDeletingLive, setIsDeletingLive] = React.useState(false);

  // New Lesson Plan Form State
  const [newTitle, setNewTitle] = React.useState('');
  const [newSubject, setNewSubject] = React.useState('');
  const [newClass, setNewClass] = React.useState('');
  const [newDate, setNewDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [newDuration, setNewDuration] = React.useState('45');
  const [newObjective, setNewObjective] = React.useState('');
  const [isSavingPlan, setIsSavingPlan] = React.useState(false);

  // New Teaching Diary Entry Form State
  const [diaryDate, setDiaryDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [diaryPeriod, setDiaryPeriod] = React.useState('Period 1');
  const [diaryClass, setDiaryClass] = React.useState('');
  const [diarySubject, setDiarySubject] = React.useState('');
  const [diaryTopic, setDiaryTopic] = React.useState('');
  const [diaryHomework, setDiaryHomework] = React.useState('');
  const [diaryNotes, setDiaryNotes] = React.useState('');
  const [isSavingDiary, setIsSavingDiary] = React.useState(false);

  // New Live Class Form State
  const [liveTitle, setLiveTitle] = React.useState('');
  const [liveClass, setLiveClass] = React.useState('');
  const [liveSubject, setLiveSubject] = React.useState('');
  const [liveDate, setLiveDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [liveTime, setLiveTime] = React.useState('10:00');
  const [liveDuration, setLiveDuration] = React.useState('45');
  const [liveUrl, setLiveUrl] = React.useState('');
  const [liveError, setLiveError] = React.useState<string | null>(null);
  const [isSavingLive, setIsSavingLive] = React.useState(false);

  const loadPlans = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.TEACHING.LESSON_PLANS, {
        params: { page_size: 100 },
        signal,
      });
      if (signal?.aborted) return;
      const rows = extractApiList<{
        id: string;
        plan_code: string;
        topic_title: string;
        subject_name: string;
        class_section_label: string;
        duration_minutes?: number;
        scheduled_date?: string;
        learning_objectives?: string;
        completion_pct?: number;
        custom_fields_json?: Record<string, any>;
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
          completionPct: Math.min(100, Math.max(0, Number(r.completion_pct ?? 0))),
          customFields: r.custom_fields_json && typeof r.custom_fields_json === 'object' ? r.custom_fields_json : {},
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
      if (!signal?.aborted) setPlans([]);
    }
  }, []);

  const loadCustomFields = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiClient.get('/api/v1/teaching/lesson-plan-fields/', {
        params: { active_only: true, page_size: 100 },
        signal,
      });
      if (!signal?.aborted) setCustomFieldDefs(extractApiList<CustomLpFieldDef>(res));
    } catch {
      if (!signal?.aborted) setCustomFieldDefs([]);
    }
  }, []);

  const loadDiary = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.TEACHING.DIARY, {
        params: { page_size: 100 },
        signal,
      });
      if (signal?.aborted) return;
      const rows = extractApiList<{
        id: string;
        entry_date: string;
        period_label?: string;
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
          periodLabel: r.period_label || 'Period 1',
          classLabel: formatClassDisplay(r.class_section_label),
          subject: r.subject_name,
          topicCovered: r.topic_covered,
          homeworkAssigned: r.homework_assigned || '',
          notes: r.notes || '',
        }))
      );
    } catch {
      if (!signal?.aborted) setDiaryEntries([]);
    }
  }, []);

  const loadLiveSessions = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.TEACHING.ONLINE_CLASSES, {
        params: { page_size: 100 },
        signal,
      });
      if (signal?.aborted) return;
      const rows = extractApiList<{
        id: string;
        session_code: string;
        title: string;
        class_section_label: string;
        subject_name: string;
        teacher_name: string;
        scheduled_start: string;
        duration_minutes?: number;
        meeting_url?: string;
        status?: string;
      }>(res);
      setLiveSessions(
        rows.map((r) => ({
          id: r.id,
          sessionCode: r.session_code || r.id.slice(0, 8),
          title: r.title,
          classLabel: formatClassDisplay(r.class_section_label),
          subject: r.subject_name,
          teacherName: r.teacher_name || 'Faculty',
          scheduledStart: r.scheduled_start || '',
          durationMinutes: r.duration_minutes || 45,
          meetingUrl: r.meeting_url || '',
          status:
            r.status === 'Live' || r.status === 'Completed' || r.status === 'Cancelled'
              ? r.status
              : 'Scheduled',
        }))
      );
    } catch {
      if (!signal?.aborted) setLiveSessions([]);
    }
  }, []);

  React.useEffect(() => {
    if (!canAccessTeaching) return;
    const controller = new AbortController();
    const { signal } = controller;
    void loadPlans(signal);
    void loadDiary(signal);
    void loadLiveSessions(signal);
    void loadCustomFields(signal);
    // Fetch only unique class & subject names for dropdowns (no duplicate timetable view)
    apiClient
      .get(API_ENDPOINTS.TIMETABLE.ENTRIES, { params: { page_size: 100 }, signal })
      .then((res) => {
        if (signal.aborted) return;
        const rows = extractApiList<{ class_section_label?: string; subject_name?: string }>(res);
        const cls = Array.from(new Set(rows.map((r) => formatClassDisplay(r.class_section_label)).filter((v) => v !== 'Unassigned'))).sort();
        const subj = Array.from(new Set(rows.map((r) => (r.subject_name || '').trim()).filter(Boolean))).sort();
        setAssignedClassOptions(cls.map((v) => ({ label: v, value: v })));
        setAssignedSubjectOptions(subj.map((v) => ({ label: v, value: v })));
      })
      .catch(() => {
        if (signal.aborted) return;
        setAssignedClassOptions([]);
        setAssignedSubjectOptions([]);
      });
    return () => {
      controller.abort();
    };
  }, [canAccessTeaching, activeBranchId, schoolId, loadPlans, loadDiary, loadLiveSessions, loadCustomFields]);

  React.useEffect(() => {
    if (canAccessTeaching && activeTab === 'planner') void loadCustomFields();
  }, [canAccessTeaching, activeTab, loadCustomFields]);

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

  const filteredPlans = React.useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return plans.filter((p) => {
      if (classFilter !== 'ALL' && p.classLabel !== classFilter) return false;
      if (planStatusFilter !== 'ALL' && p.status !== planStatusFilter) return false;
      if (q && ![p.title, p.subject, p.classLabel, p.code].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [plans, classFilter, planStatusFilter, searchText]);

  const filteredDiary = React.useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return diaryEntries.filter((d) => {
      if (classFilter !== 'ALL' && d.classLabel !== classFilter) return false;
      if (diaryDateFilter && d.entryDate !== diaryDateFilter) return false;
      if (q && ![d.topicCovered, d.subject, d.classLabel, d.homeworkAssigned, d.notes].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [diaryEntries, classFilter, diaryDateFilter, searchText]);

  const filteredLiveSessions = React.useMemo(
    () => (classFilter === 'ALL' ? liveSessions : liveSessions.filter((s) => s.classLabel === classFilter)),
    [liveSessions, classFilter]
  );

  const activePlan =
    filteredPlans.find((p) => p.id === activePlanId) ?? filteredPlans[0] ?? null;

  const openNewPlan = () => {
    setEditingPlan(null);
    setNewClass(classFilter !== 'ALL' ? classFilter : classOptions[0]?.value || 'Class 10-A');
    setNewSubject(subjectOptions[0]?.value || 'Mathematics');
    setNewTitle('');
    setNewObjective('');
    setNewDate(new Date().toISOString().slice(0, 10));
    setNewDuration('45');
    setNewCompletionPct('0');
    setNewCustomFields({});
    setIsNewPlanOpen(true);
  };

  const openEditPlan = (plan: LessonPlanItem) => {
    setEditingPlan(plan);
    setNewClass(plan.classLabel);
    setNewSubject(plan.subject);
    setNewTitle(plan.title);
    setNewObjective(plan.objectives.join('\n'));
    setNewDate(plan.scheduledDate || new Date().toISOString().slice(0, 10));
    setNewDuration(String(plan.durationMinutes || 45));
    setNewCompletionPct(String(plan.completionPct ?? 0));
    setNewCustomFields(plan.customFields ? { ...plan.customFields } : {});
    setIsNewPlanOpen(true);
  };

  const openNewDiary = () => {
    setEditingDiary(null);
    setDiaryDate(new Date().toISOString().slice(0, 10));
    setDiaryPeriod('Period 1');
    setDiaryClass(classFilter !== 'ALL' ? classFilter : classOptions[0]?.value || 'Class 10-A');
    setDiarySubject(subjectOptions[0]?.value || 'Mathematics');
    setDiaryTopic('');
    setDiaryHomework('');
    setDiaryNotes('');
    setIsNewDiaryOpen(true);
  };

  const openEditDiary = (entry: DiaryEntryItem) => {
    setEditingDiary(entry);
    setDiaryDate(entry.entryDate || new Date().toISOString().slice(0, 10));
    setDiaryPeriod(entry.periodLabel || 'Period 1');
    setDiaryClass(entry.classLabel);
    setDiarySubject(entry.subject);
    setDiaryTopic(entry.topicCovered);
    setDiaryHomework(entry.homeworkAssigned);
    setDiaryNotes(entry.notes);
    setIsNewDiaryOpen(true);
  };

  const openNewLive = () => {
    const defaultClass = classFilter !== 'ALL' ? classFilter : classOptions[0]?.value || 'Class 10-A';
    setLiveClass(defaultClass);
    setLiveSubject(subjectOptions[0]?.value || 'Mathematics');
    setLiveTitle('');
    setLiveDate(new Date().toISOString().slice(0, 10));
    setLiveTime('10:00');
    setLiveDuration('45');
    setLiveUrl('');
    setLiveError(null);
    setIsNewLiveOpen(true);
  };

  const handleCreateLiveClass = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!liveTitle.trim() || isSavingLive) return;
    const trimmedUrl = liveUrl.trim() || generateJitsiUrl(liveTitle.trim(), liveClass);
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      setLiveError(isHindi ? 'सही http:// या https:// मीटिंग लिंक दर्ज करें।' : 'Enter a valid http:// or https:// meeting URL.');
      return;
    }
    setLiveError(null);
    setIsSavingLive(true);
    try {
      const scheduledIso = new Date(`${liveDate}T${liveTime || '10:00'}:00`).toISOString();
      const sessionCode = `LIVE-${Date.now().toString().slice(-4)}`;
      await apiClient.post(API_ENDPOINTS.TEACHING.ONLINE_CLASSES, {
        session_code: sessionCode,
        title: liveTitle.trim(),
        class_section_label: normalizeClassLabel(liveClass) || liveClass,
        subject_name: liveSubject,
        teacher_name: currentUser?.full_name || 'Faculty',
        scheduled_start: scheduledIso,
        duration_minutes: Math.max(10, parseInt(liveDuration, 10) || 45),
        meeting_url: trimmedUrl,
        status: 'Scheduled',
      });
      await loadLiveSessions();
      const savedTitle = liveTitle.trim();
      setIsNewLiveOpen(false);
      setActiveTab('live');
      addNotification({
        title: isHindi ? 'लाइव क्लास शेड्यूल हुई' : 'Live Class Scheduled',
        description: isHindi ? `"${savedTitle}" जुड़ गया।` : `"${savedTitle}" is ready to start.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'सेव करने में विफल' : 'Schedule Failed',
        description: err instanceof Error ? err.message : 'Unable to schedule live class.',
        type: 'error',
      });
    } finally {
      setIsSavingLive(false);
    }
  };

  const handleStartOrJoinLive = async (session: LiveClassSessionItem) => {
    const safeUrl = /^https?:\/\//i.test(session.meetingUrl) ? session.meetingUrl : '';
    if (!safeUrl) {
      addNotification({
        title: isHindi ? 'मीटिंग लिंक उपलब्ध नहीं है' : 'Meeting Link Missing',
        description: isHindi ? 'कृपया पहले मीटिंग लिंक जोड़ें।' : 'No valid meeting URL is configured for this session.',
        type: 'error',
      });
      return;
    }
    if (session.status === 'Scheduled') {
      try {
        await apiClient.patch(API_ENDPOINTS.TEACHING.ONLINE_CLASS_DETAIL(session.id), {
          status: 'Live',
        });
        const updated = { ...session, status: 'Live' as const };
        setLiveSessions((prev) =>
          prev.map((s) => (s.id === session.id ? updated : s))
        );
        setActiveMeetingSession(updated);
        return;
      } catch {
        // Still allow opening the room even if status update fails transiently
      }
    }
    setActiveMeetingSession(session);
  };

  const handleUpdateLiveStatus = async (
    session: LiveClassSessionItem,
    nextStatus: LiveClassSessionItem['status']
  ) => {
    try {
      await apiClient.patch(API_ENDPOINTS.TEACHING.ONLINE_CLASS_DETAIL(session.id), {
        status: nextStatus,
      });
      setLiveSessions((prev) =>
        prev.map((s) => (s.id === session.id ? { ...s, status: nextStatus } : s))
      );
      addNotification({
        title: isHindi ? 'क्लास स्टेटस अपडेट हुआ' : 'Session Updated',
        description: `${session.title} → ${nextStatus}`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'अपडेट विफल' : 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to update live session.',
        type: 'error',
      });
    }
  };

  const handleConfirmDeleteLive = async () => {
    if (!deleteLiveTarget || isDeletingLive) return;
    setIsDeletingLive(true);
    try {
      await apiClient.delete(API_ENDPOINTS.TEACHING.ONLINE_CLASS_DETAIL(deleteLiveTarget.id));
      addNotification({
        title: isHindi ? 'लाइव क्लास हटाई गई' : 'Live Class Removed',
        description: deleteLiveTarget.title,
        type: 'success',
      });
      setDeleteLiveTarget(null);
      await loadLiveSessions();
    } catch (err) {
      addNotification({
        title: isHindi ? 'हटाने में विफल' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to remove live class.',
        type: 'error',
      });
    } finally {
      setIsDeletingLive(false);
    }
  };

  const handleCreatePlan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newTitle.trim() || isSavingPlan) return;
    setIsSavingPlan(true);

    try {
      const payload = {
        class_section_label: normalizeClassLabel(newClass) || newClass,
        subject_name: newSubject,
        teacher_name: currentUser?.full_name || 'Faculty',
        unit_title: newTitle.trim(),
        topic_title: newTitle.trim(),
        scheduled_date: newDate || undefined,
        duration_minutes: Math.max(10, parseInt(newDuration, 10) || 45),
        completion_pct: Math.min(100, Math.max(0, parseInt(newCompletionPct, 10) || 0)),
        learning_objectives: newObjective.trim(),
        custom_fields_json: newCustomFields,
      };
      if (editingPlan) {
        await apiClient.patch(API_ENDPOINTS.TEACHING.LESSON_PLAN_DETAIL(editingPlan.id), payload);
      } else {
        await apiClient.post(API_ENDPOINTS.TEACHING.LESSON_PLANS, {
          plan_code: `LP-${Date.now().toString().slice(-4)}`,
          ...payload,
          status: 'Upcoming',
        });
      }
      await loadPlans();
      const savedTitle = newTitle.trim();
      setIsNewPlanOpen(false);
      setEditingPlan(null);
      setActiveTab('planner');
      addNotification({
        title: editingPlan
          ? (isHindi ? 'लेसन प्लान अपडेट हुआ' : 'Lesson Plan Updated')
          : (isHindi ? 'लेसन प्लान सेव हुआ' : 'Lesson Plan Saved'),
        description: isHindi ? `"${savedTitle}" सेव हो गया।` : `"${savedTitle}" saved.`,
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
      const payload = {
        entry_date: diaryDate,
        period_label: diaryPeriod || 'Period 1',
        class_section_label: normalizeClassLabel(diaryClass) || diaryClass,
        subject_name: diarySubject,
        teacher_name: currentUser?.full_name || 'Faculty',
        topic_covered: diaryTopic.trim(),
        homework_assigned: diaryHomework.trim(),
        notes: diaryNotes.trim(),
      };
      if (editingDiary) {
        await apiClient.patch(API_ENDPOINTS.TEACHING.DIARY_DETAIL(editingDiary.id), payload);
      } else {
        await apiClient.post(API_ENDPOINTS.TEACHING.DIARY, payload);
      }
      await loadDiary();
      setIsNewDiaryOpen(false);
      setEditingDiary(null);
      setActiveTab('diary');
      addNotification({
        title: editingDiary
          ? (isHindi ? 'डायरी लॉग अपडेट हुआ' : 'Diary Entry Updated')
          : (isHindi ? 'टीचिंग डायरी सेव हुई' : 'Diary Entry Saved'),
        description: isHindi ? 'लेसन लॉग सहेजा गया।' : 'Class teaching log recorded.',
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

  const handleConfirmDeleteDiary = async () => {
    if (!deleteDiaryTarget || isDeletingDiary) return;
    setIsDeletingDiary(true);
    try {
      await apiClient.delete(API_ENDPOINTS.TEACHING.DIARY_DETAIL(deleteDiaryTarget.id));
      addNotification({
        title: isHindi ? 'डायरी लॉग हटाया गया' : 'Diary Entry Removed',
        description: deleteDiaryTarget.topicCovered,
        type: 'success',
      });
      setDeleteDiaryTarget(null);
      await loadDiary();
    } catch (err) {
      addNotification({
        title: isHindi ? 'हटाने में विफल' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to delete diary entry.',
        type: 'error',
      });
    } finally {
      setIsDeletingDiary(false);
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

  const statusBadgeVariant = (status: LessonPlanItem['status']) => {
    if (status === 'Completed') return 'success';
    if (status === 'In Progress') return 'warning';
    return 'outline';
  };

  if (!canAccessTeaching && !(activeTab === 'homework' && canAccessHomework)) {
    return (
      <VFPageContainer>
        <VFEmptyState
          compact
          icon={<BookOpenCheck className="h-5 w-5" />}
          title={isHindi ? 'पहुँच प्रतिबंधित' : 'Access Restricted'}
          description={
            isHindi
              ? 'इस मॉड्यूल के लिए आपको अनुमति नहीं दी गई है।'
              : 'You do not have access to this teaching workspace module.'
          }
        />
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden">
      {/* ── Unified Toolbar (hidden for sub-views that have their own compact toolbar) ── */}
      {activeTab !== 'homework' && activeTab !== 'classwork' && activeTab !== 'lp-fields' && (
      <VFPageToolbar>
        <div className="flex items-center gap-2 shrink-0 flex-wrap flex-1 min-w-0">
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
          {activeTab === 'planner' && (
            <VFSelect
              size="sm"
              aria-label={isHindi ? 'स्थिति फ़िल्टर' : 'Filter by status'}
              value={planStatusFilter}
              onChange={(e) => setPlanStatusFilter(String(e.target.value))}
              options={[
                { label: isHindi ? 'सभी स्थिति' : 'All Status', value: 'ALL' },
                { label: 'Upcoming', value: 'Upcoming' },
                { label: 'In Progress', value: 'In Progress' },
                { label: 'Completed', value: 'Completed' },
              ]}
              wrapperClassName="w-32"
            />
          )}
          {activeTab === 'diary' && (
            <div className="w-36">
              <VFDatePicker
                size="sm"
                value={diaryDateFilter}
                onChange={(e) => setDiaryDateFilter(e.target.value)}
              />
            </div>
          )}
          {(activeTab === 'planner' || activeTab === 'diary') && (
            <div className="w-48">
              <VFSearchBar
                size="sm"
                showShortcut={false}
                placeholder={isHindi ? 'खोजें…' : 'Search…'}
                value={searchText}
                onChange={setSearchText}
                onSearch={setSearchText}
              />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {activeTab === 'planner' ? (
            <VFButton
              size="sm"
              onClick={openNewPlan}
              className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'न्यू लेसन प्लान' : 'New Lesson Plan'}
            </VFButton>
          ) : activeTab === 'diary' ? (
            <VFButton
              size="sm"
              onClick={openNewDiary}
              className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'डायरी लॉग जोड़ें' : 'Log Today’s Class'}
            </VFButton>
          ) : activeTab === 'notes' ? (
            <VFButton
              size="sm"
              onClick={() => setIsNewNoteOpen(true)}
              className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'नोट्स / PDF जोड़ें' : 'Add Note / PDF'}
            </VFButton>
          ) : activeTab === 'live' ? (
            <VFButton
              size="sm"
              onClick={openNewLive}
              className="h-8 px-3.5 text-xs font-bold shadow-xs rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'लाइव क्लास शेड्यूल करें' : 'Schedule Live Class'}
            </VFButton>
          ) : null}
        </div>
      </VFPageToolbar>
      )}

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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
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
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2.5 flex-wrap text-xs text-muted-foreground pb-2.5 border-b border-border/80">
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
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-muted-foreground uppercase tracking-wider">
                            {isHindi ? 'पूर्णता प्रगति' : 'Completion'}
                          </span>
                          <span className="font-mono font-bold text-foreground">{activePlan.completionPct}%</span>
                        </div>
                        <div className="h-2 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                          <div
                            className={cn('h-full transition-all', activePlan.completionPct >= 100 ? 'bg-emerald-600' : 'bg-primary')}
                            style={{ width: `${activePlan.completionPct}%` }}
                          />
                        </div>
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

                      {customFieldDefs.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/70">
                          {customFieldDefs.map((f) => {
                            const raw = activePlan.customFields?.[f.code];
                            const val =
                              f.field_type === 'checkbox'
                                ? raw ? (isHindi ? 'हाँ' : 'Yes') : (isHindi ? 'नहीं' : 'No')
                                : String(raw ?? '').trim() || '—';
                            return (
                              <div key={f.id} className="rounded-[4px] border border-border/70 bg-slate-50 px-2.5 py-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">{f.label}</span>
                                <span className="text-xs font-semibold text-foreground">{val}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t border-border/80">
                        <VFTabs
                          variant="pills"
                          activeTabId={activePlan.status}
                          onTabChange={(id) =>
                            handleUpdatePlanStatus(activePlan, id as LessonPlanItem['status'])
                          }
                          items={(['Upcoming', 'In Progress', 'Completed'] as const).map((st) => ({
                            id: st,
                            label: st,
                          }))}
                        />

                        <div className="flex items-center gap-2">
                          <VFButton
                            size="sm"
                            variant="outline"
                            className="rounded-[4px]"
                            leftIcon={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => openEditPlan(activePlan)}
                          >
                            {isHindi ? 'एडिट' : 'Edit'}
                          </VFButton>
                          <VFButton
                            size="sm"
                            variant="danger"
                            className="rounded-[4px]"
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                            onClick={() => setDeleteTarget(activePlan)}
                          >
                            {isHindi ? 'हटाएं' : 'Remove'}
                          </VFButton>
                        </div>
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
                  className="bg-white border border-border rounded-[4px] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <VFBadge variant="outline" className="text-xs font-bold px-2 py-0.5 rounded-[4px]">
                        {entry.classLabel}
                      </VFBadge>
                      <VFBadge variant="secondary" className="text-[11px] font-mono px-2 py-0.5 rounded-[4px]">
                        {entry.periodLabel}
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

                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-border/60">
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs rounded-[4px]"
                      leftIcon={<Pencil className="h-3 w-3" />}
                      onClick={() => openEditDiary(entry)}
                    >
                      {isHindi ? 'एडिट' : 'Edit'}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="danger"
                      className="h-7 px-2.5 text-xs rounded-[4px]"
                      leftIcon={<Trash2 className="h-3 w-3" />}
                      onClick={() => setDeleteDiaryTarget(entry)}
                    >
                      {isHindi ? 'हटाएं' : 'Remove'}
                    </VFButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 3: NOTES (Create & Format PDF Notes + Upload PDF / Links)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'notes' && (
        <NotesPanel
          classFilter={classFilter}
          classOptions={classOptions}
          subjectOptions={subjectOptions}
          isDrawerOpen={isNewNoteOpen}
          onOpenDrawer={() => setIsNewNoteOpen(true)}
          onCloseDrawer={() => setIsNewNoteOpen(false)}
        />
      )}

      {/* ──────────────────────────────────────────────────────────────────────────
          TAB 4: LIVE CLASSES (Online Teaching Rooms — Embedded Jitsi Meet)
          ────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'live' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden pb-1">
          {activeMeetingSession ? (() => {
            const embedUrl = getEmbeddableJitsiUrl(
              activeMeetingSession.meetingUrl,
              currentUser?.full_name || activeMeetingSession.teacherName || 'Teacher',
            );
            return (
              <div className="flex-1 min-h-0 flex flex-col bg-white border border-border rounded-[4px] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-primary text-white flex items-center justify-between gap-2 flex-wrap shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-rose-600 text-[11px] font-bold tracking-wide uppercase shrink-0">
                      <span className="h-1.5 w-1.5 rounded-[1px] bg-white animate-pulse" />
                      LIVE
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold truncate">{activeMeetingSession.title}</p>
                      <p className="text-[11px] text-orange-100 truncate">
                        {activeMeetingSession.classLabel} · {activeMeetingSession.subject}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <VFButton
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs rounded-[4px] bg-white/10 text-white border-white/25 hover:bg-white/20"
                      leftIcon={<ExternalLink className="h-3 w-3" />}
                      onClick={() => window.open(activeMeetingSession.meetingUrl, '_blank', 'noopener,noreferrer')}
                    >
                      {isHindi ? 'नई टैब में खोलें' : 'Open in New Tab'}
                    </VFButton>
                    <VFButton
                      size="sm"
                      variant="primary"
                      className="h-7 px-2.5 text-xs rounded-[4px] font-bold bg-emerald-600 hover:bg-emerald-700 border-emerald-600"
                      leftIcon={<CheckCircle2 className="h-3 w-3" />}
                      onClick={async () => {
                        await handleUpdateLiveStatus(activeMeetingSession, 'Completed');
                        setActiveMeetingSession(null);
                      }}
                    >
                      {isHindi ? 'क्लास समाप्त करें' : 'End Class'}
                    </VFButton>
                    <VFButton
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setActiveMeetingSession(null)}
                      className="h-7 w-7 rounded-[4px] bg-white/10 hover:bg-white/20 border border-white/20 text-white hover:text-white"
                      title={isHindi ? 'रूम बंद करें' : 'Close Room'}
                      aria-label={isHindi ? 'रूम बंद करें' : 'Close Room'}
                    >
                      <X className="h-3.5 w-3.5 text-white" />
                    </VFButton>
                  </div>
                </div>

                {embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title={activeMeetingSession.title}
                    className="flex-1 w-full min-h-[420px] border-0 bg-slate-950"
                    allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write"
                    allowFullScreen
                  />
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center bg-slate-50">
                    <Video className="h-8 w-8 text-primary" />
                    <h3 className="text-sm font-bold text-foreground">
                      {isHindi
                        ? 'यह बाहरी मीटिंग लिंक सीधे एम्बेड नहीं हो सकता'
                        : 'This external meeting link cannot be embedded'}
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-md">
                      {isHindi
                        ? 'Google Meet / Zoom सुरक्षा कारणों से iframe को ब्लॉक करते हैं। आप इसे नई टैब में खोल सकते हैं, या इन-ऐप मीटिंग के लिए Jitsi रूम का उपयोग करें।'
                        : 'Providers like Google Meet and Zoom block iframe embedding. Open it in a new tab below, or generate a Jitsi room for in-app live classes.'}
                    </p>
                    <VFButton
                      size="sm"
                      leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                      onClick={() => window.open(activeMeetingSession.meetingUrl, '_blank', 'noopener,noreferrer')}
                    >
                      {isHindi ? 'नई टैब में मीटिंग खोलें' : 'Open Meeting in New Tab'}
                    </VFButton>
                  </div>
                )}
              </div>
            );
          })() : (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
          {filteredLiveSessions.length === 0 ? (
            <VFEmptyState
              compact
              icon={<Video className="h-5 w-5" />}
              title={isHindi ? 'कोई लाइव क्लास शेड्यूल नहीं है' : 'No Live Classes Scheduled'}
              description={
                isHindi
                  ? 'ऑनलाइन क्लास लेने के लिए एक नया रूम (Jitsi, Google Meet या Zoom लिंक) शेड्यूल करें।'
                  : 'Schedule an online class with an instant Jitsi room or paste your Google Meet / Zoom link.'
              }
              primaryAction={{
                label: isHindi ? 'लाइव क्लास शेड्यूल करें' : 'Schedule Live Class',
                onClick: openNewLive,
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredLiveSessions.map((session) => {
                const liveBadgeVariant =
                  session.status === 'Live'
                    ? 'success'
                    : session.status === 'Scheduled'
                      ? 'info'
                      : session.status === 'Cancelled'
                        ? 'danger'
                        : 'default';
                const isJitsi = Boolean(getEmbeddableJitsiUrl(session.meetingUrl, 'Teacher'));
                return (
                  <div
                    key={session.id}
                    className="bg-white border border-border rounded-[4px] p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <VFBadge variant="outline" className="text-[11px] font-bold px-2 py-0.5 min-h-[22px] rounded-[3px]">
                          {session.classLabel}
                        </VFBadge>
                        <span className="text-xs font-semibold text-foreground">{session.subject}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">{session.sessionCode}</span>
                      </div>
                      <VFBadge variant={liveBadgeVariant} className="text-[11px] px-2 py-0.5 min-h-[22px] rounded-[3px] shrink-0">
                        {session.status}
                      </VFBadge>
                    </div>

                    <h3 className="text-sm font-bold text-foreground">{session.title}</h3>

                    <div className="flex items-center gap-2.5 flex-wrap text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5 font-mono">
                        <Calendar className="h-3.5 w-3.5 text-primary" />
                        {formatDateTimeDisplay(session.scheduledStart)}
                      </span>
                      <span className="flex items-center gap-1.5 font-mono">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        {session.durationMinutes} {isHindi ? 'मिनट' : 'mins'}
                      </span>
                      {isJitsi && (
                        <VFBadge variant="secondary" className="text-[10px] min-h-[22px] px-1.5 rounded-[3px]">
                          {isHindi ? 'इन-ऐप वीडियो' : 'In-App Meet'}
                        </VFBadge>
                      )}
                    </div>

                    {session.meetingUrl && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 border border-border/70 rounded-[4px] px-2.5 py-1.5 truncate">
                        <Link2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate font-mono">{session.meetingUrl}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-border/70 mt-auto">
                      <div className="flex items-center gap-2">
                        <VFButton
                          size="sm"
                          variant={session.status === 'Completed' ? 'outline' : 'primary'}
                          className="h-8 rounded-[4px] font-bold"
                          leftIcon={isJitsi ? <Video className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
                          onClick={() => handleStartOrJoinLive(session)}
                        >
                          {session.status === 'Live'
                            ? isHindi ? 'क्लास में जुड़ें' : 'Join Live'
                            : session.status === 'Completed'
                              ? isHindi ? 'रूम खोलें' : 'Open Room'
                              : isHindi ? 'लाइव शुरू करें' : 'Start Live'}
                        </VFButton>
                        {session.status !== 'Completed' && (
                          <VFButton
                            size="sm"
                            variant="success"
                            className="h-8 rounded-[4px]"
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => handleUpdateLiveStatus(session, 'Completed')}
                          >
                            {isHindi ? 'पूर्ण करें' : 'Complete'}
                          </VFButton>
                        )}
                      </div>

                      <VFButton
                        size="sm"
                        variant="danger"
                        className="h-8 rounded-[4px]"
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => setDeleteLiveTarget(session)}
                      >
                        {isHindi ? 'हटाएं' : 'Remove'}
                      </VFButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
          )}
        </div>
      )}

      {activeTab === 'classwork' && (
        <ClassWorkAndFieldsPanel mode="classwork" classOptions={classOptions} subjectOptions={subjectOptions} />
      )}
      {activeTab === 'lp-fields' && (
        <ClassWorkAndFieldsPanel mode="lp-fields" classOptions={classOptions} subjectOptions={subjectOptions} />
      )}
      {activeTab === 'homework' && (
        canAccessHomework ? (
          <HomeworkPage embedded />
        ) : (
          <VFEmptyState
            compact
            icon={<BookOpenCheck className="h-5 w-5" />}
            title={isHindi ? 'होमवर्क मॉड्यूल उपलब्ध नहीं है' : 'Homework Access Restricted'}
            description={
              isHindi
                ? 'आपके खाते के लिए होमवर्क मॉड्यूल सक्षम नहीं है।'
                : 'Homework is not enabled for your account or school plan.'
            }
          />
        )
      )}

      {/* ── Schedule Live Class Drawer ── */}
      <VFDrawer
        isOpen={isNewLiveOpen}
        onClose={() => setIsNewLiveOpen(false)}
        title={isHindi ? 'लाइव क्लास शेड्यूल करें' : 'Schedule Live Class'}
        description={
          isHindi
            ? 'ऑनलाइन सत्र की जानकारी दर्ज करें और Jitsi रूम बनाएं या अपना मीटिंग लिंक पेस्ट करें'
            : 'Set session details and generate an instant Jitsi room or paste your Google Meet / Zoom link'
        }
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsNewLiveOpen(false)}
              className="rounded-[4px]"
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              variant="primary"
              size="sm"
              onClick={() => handleCreateLiveClass()}
              disabled={!liveTitle.trim() || isSavingLive}
              className="rounded-[4px] font-bold"
            >
              {isSavingLive
                ? (isHindi ? 'सेव हो रहा है...' : 'Saving...')
                : (isHindi ? 'क्लास शेड्यूल करें' : 'Save Live Class')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleCreateLiveClass} className="space-y-3.5">
          <VFInput
            label={isHindi ? 'क्लास शीर्षक *' : 'Session Title *'}
            value={liveTitle}
            onChange={(e) => setLiveTitle(e.target.value)}
            placeholder="e.g. Algebra Doubt Clearing Session"
          />

          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={isHindi ? 'क्लास' : 'Class'}
              value={liveClass}
              onChange={(e) => setLiveClass(String(e.target.value))}
              options={classOptions}
            />
            <VFSelect
              label={isHindi ? 'सब्जेक्ट' : 'Subject'}
              value={liveSubject}
              onChange={(e) => setLiveSubject(String(e.target.value))}
              options={subjectOptions}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <VFDatePicker
              label={isHindi ? 'तारीख' : 'Date'}
              placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
              value={liveDate}
              onChange={(e) => setLiveDate(e.target.value)}
            />
            <VFInput
              label={isHindi ? 'शुरू होने का समय' : 'Start Time'}
              type="time"
              value={liveTime}
              onChange={(e) => setLiveTime(e.target.value)}
            />
          </div>

          <VFInput
            label={isHindi ? 'अवधि (मिनट)' : 'Duration (mins)'}
            type="number"
            min="10"
            max="180"
            value={liveDuration}
            onChange={(e) => setLiveDuration(e.target.value)}
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-foreground">
                {isHindi ? 'मीटिंग लिंक' : 'Meeting URL'}
              </label>
              <VFButton
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-[11px] rounded-[4px]"
                leftIcon={<Video className="h-3 w-3 text-orange-700" />}
                onClick={() => {
                  setLiveUrl(generateJitsiUrl(liveTitle || liveSubject, liveClass));
                  setLiveError(null);
                }}
              >
                {isHindi ? 'Jitsi रूम बनाएं' : 'Generate Jitsi Room'}
              </VFButton>
            </div>
            <VFInput
              value={liveUrl}
              onChange={(e) => {
                setLiveUrl(e.target.value);
                if (liveError) setLiveError(null);
              }}
              placeholder="https://meet.jit.si/... or Google Meet / Zoom URL"
            />
            <p className="text-[11px] text-muted-foreground">
              {isHindi
                ? 'खाली छोड़ने पर तुरंत एक नया Jitsi रूम लिंक बन जाएगा (बिना लॉगिन के)।'
                : 'Leave blank to auto-create an instant Jitsi room (no account needed).'}
            </p>
            {liveError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {liveError}
              </p>
            )}
          </div>
        </form>
      </VFDrawer>

      {/* ── Create / Edit Lesson Plan Drawer ── */}
      <VFDrawer
        isOpen={isNewPlanOpen}
        onClose={() => {
          setIsNewPlanOpen(false);
          setEditingPlan(null);
        }}
        title={
          editingPlan
            ? (isHindi ? 'लेसन प्लान एडिट करें' : 'Edit Lesson Plan')
            : (isHindi ? 'न्यू लेसन प्लान बनाएं' : 'New Lesson Plan')
        }
        description={isHindi ? 'टॉपिक, तारीख और लर्निंग ऑब्जेक्टिव्स जोड़ें' : 'Add the topic, scheduled date, and learning objectives'}
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => {
                setIsNewPlanOpen(false);
                setEditingPlan(null);
              }}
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
                : editingPlan
                  ? (isHindi ? 'अपडेट करें' : 'Update Plan')
                  : (isHindi ? 'प्लान सेव करें' : 'Save Plan')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleCreatePlan} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-bold text-foreground">
              {isHindi ? 'लेसन टॉपिक / टाइटल *' : 'Lesson Topic / Title *'}
            </label>
            <VFInput
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Quadratic Equations — Factorisation"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={isHindi ? 'क्लास' : 'Class'}
              value={newClass}
              onChange={(e) => setNewClass(String(e.target.value))}
              options={classOptions}
            />
            <VFSelect
              label={isHindi ? 'सब्जेक्ट' : 'Subject'}
              value={newSubject}
              onChange={(e) => setNewSubject(String(e.target.value))}
              options={subjectOptions}
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <VFDatePicker
              label={isHindi ? 'तारीख' : 'Date'}
              placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
            <VFInput
              label={isHindi ? 'अवधि (मिनट)' : 'Duration (m)'}
              type="number"
              min="10"
              max="180"
              value={newDuration}
              onChange={(e) => setNewDuration(e.target.value)}
            />
            <VFInput
              label={isHindi ? 'पूर्णता %' : 'Done %'}
              type="number"
              min="0"
              max="100"
              value={newCompletionPct}
              onChange={(e) => setNewCompletionPct(e.target.value)}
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

          {customFieldDefs.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-border/70">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {isHindi ? 'अतिरिक्त फ़ील्ड्स (Custom Fields)' : 'Custom Lesson Plan Fields'}
              </p>
              {customFieldDefs.map((f) => {
                const val = newCustomFields[f.code];
                const setVal = (next: any) =>
                  setNewCustomFields((prev) => ({ ...prev, [f.code]: next }));
                if (f.field_type === 'textarea') {
                  return (
                    <VFTextarea
                      key={f.id}
                      label={`${f.label}${f.is_required ? ' *' : ''}`}
                      rows={2}
                      value={String(val ?? '')}
                      onChange={(e) => setVal(e.target.value)}
                    />
                  );
                }
                if (f.field_type === 'select') {
                  return (
                    <VFSelect
                      key={f.id}
                      label={`${f.label}${f.is_required ? ' *' : ''}`}
                      value={String(val ?? '')}
                      onChange={(e) => setVal(String(e.target.value))}
                      options={[
                        { label: isHindi ? 'चुनें' : 'Select…', value: '' },
                        ...(f.options_json || []).map((opt) => ({ label: opt, value: opt })),
                      ]}
                    />
                  );
                }
                if (f.field_type === 'checkbox') {
                  return (
                    <VFCheckbox
                      key={f.id}
                      label={`${f.label}${f.is_required ? ' *' : ''}`}
                      checked={Boolean(val)}
                      onChange={(e) => setVal(e.target.checked)}
                    />
                  );
                }
                if (f.field_type === 'date') {
                  return (
                    <VFDatePicker
                      key={f.id}
                      label={`${f.label}${f.is_required ? ' *' : ''}`}
                      value={String(val ?? '')}
                      onChange={(e) => setVal(e.target.value)}
                    />
                  );
                }
                return (
                  <VFInput
                    key={f.id}
                    label={`${f.label}${f.is_required ? ' *' : ''}`}
                    type={f.field_type === 'number' ? 'number' : 'text'}
                    value={String(val ?? '')}
                    onChange={(e) => setVal(e.target.value)}
                  />
                );
              })}
            </div>
          )}
        </form>
      </VFDrawer>

      {/* ── Log / Edit Teaching Diary Drawer ── */}
      <VFDrawer
        isOpen={isNewDiaryOpen}
        onClose={() => {
          setIsNewDiaryOpen(false);
          setEditingDiary(null);
        }}
        title={
          editingDiary
            ? (isHindi ? 'टीचिंग डायरी एडिट करें' : 'Edit Diary Entry')
            : (isHindi ? 'टीचिंग डायरी लॉग जोड़ें' : 'Log Today’s Class')
        }
        description={isHindi ? 'कक्षा में जो पढ़ाया और होमवर्क दिया उसका रिकॉर्ड रखें' : 'Record the topic covered, homework assigned, and follow-up notes'}
        className="max-w-md"
        bodyClassName="p-2.5 sm:p-3"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => {
                setIsNewDiaryOpen(false);
                setEditingDiary(null);
              }}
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
                : editingDiary
                  ? (isHindi ? 'अपडेट करें' : 'Update Log')
                  : (isHindi ? 'लॉग सेव करें' : 'Save Log')}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleCreateDiary} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <VFDatePicker
              label={isHindi ? 'तारीख' : 'Date'}
              placeholder={isHindi ? 'तारीख चुनें' : 'Select date'}
              value={diaryDate}
              onChange={(e) => setDiaryDate(e.target.value)}
            />
            <VFSelect
              label={isHindi ? 'पीरियड' : 'Period'}
              value={diaryPeriod}
              onChange={(e) => setDiaryPeriod(String(e.target.value))}
              options={Array.from({ length: 8 }, (_, idx) => ({
                label: `Period ${idx + 1}`,
                value: `Period ${idx + 1}`,
              }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <VFSelect
              label={isHindi ? 'क्लास' : 'Class'}
              value={diaryClass}
              onChange={(e) => setDiaryClass(String(e.target.value))}
              options={classOptions}
            />
            <VFSelect
              label={isHindi ? 'सब्जेक्ट' : 'Subject'}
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

      {/* ── Delete Diary Confirm Modal ── */}
      <VFConfirmDialog
        isOpen={Boolean(deleteDiaryTarget)}
        onClose={() => setDeleteDiaryTarget(null)}
        onConfirm={handleConfirmDeleteDiary}
        title={isHindi ? 'डायरी लॉग हटाएं?' : 'Remove Diary Entry?'}
        description={
          deleteDiaryTarget
            ? `"${deleteDiaryTarget.topicCovered}" will be removed from your class diary.`
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Remove'}
        variant="danger"
        isLoading={isDeletingDiary}
      />

      {/* ── Delete Live Class Confirm Modal ── */}
      <VFConfirmDialog
        isOpen={Boolean(deleteLiveTarget)}
        onClose={() => setDeleteLiveTarget(null)}
        onConfirm={handleConfirmDeleteLive}
        title={isHindi ? 'लाइव क्लास हटाएं?' : 'Remove Live Class?'}
        description={
          deleteLiveTarget
            ? `"${deleteLiveTarget.title}" will be removed from your live classes schedule.`
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Remove'}
        variant="danger"
        isLoading={isDeletingLive}
      />
    </VFPageContainer>
  );
}
