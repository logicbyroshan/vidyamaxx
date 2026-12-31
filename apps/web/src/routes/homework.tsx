import * as React from 'react';
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFBadge,
  VFCard,
  VFEmptyState,
  VFInput,
  VFTable,
  VFTableHead,
  VFTableBody,
  VFTableRow,
  VFTableHeaderCell,
  VFTableCell,
  VFSelect,
  VFDatePicker,
  VFSearchBar,
  VFConfirmDialog,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  Plus,
  Download,
  Send,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Quote,
  Image,
  Minus,
  Sparkles,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  FileText,
  ArrowLeft,
  Trash2,
  Calendar,
  BookOpen,
} from 'lucide-react';
import { useGlobalStore, getEffectiveUserRoles } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { API_ENDPOINTS, ROLES } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { sanitizeHtml, splitClassSection } from '@vidyafloww/utils';
import { useSchoolModuleSettings } from '../lib/schoolModules';
import { isWorkspaceTargetAllowed } from '../lib/workspaceAccess';

export const Route = createFileRoute('/homework')({
  component: HomeworkPage,
});

interface HomeworkRecord {
  id: string;
  code: string;
  title: string;
  subject: string;
  class: string;
  dueDate: string;
  instructions: string;
  submitted: number;
  totalStudents: number;
  status: 'Published' | 'Draft' | 'Closed';
  createdAt: string;
}

interface StudentSubmission {
  roll: string;
  name: string;
  status: 'Submitted' | 'Pending' | 'Late';
  submittedAt: string;
  file: string;
}

const DEFAULT_CLASSES = [
  { label: 'Class 10 – A', value: 'Class 10-A' },
  { label: 'Class 10 – B', value: 'Class 10-B' },
  { label: 'Class 9 – A', value: 'Class 9-A' },
  { label: 'Class 11 – Sci', value: 'Class 11-Sci' },
  { label: 'Class 12 – Com', value: 'Class 12-Com' },
];

const DEFAULT_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'English Core',
  'Computer Science',
  'Accountancy',
  'Biology',
  'Hindi',
  'Social Science',
];

const FORMATTED_RICH_CLASS = cn(
  '[&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:mt-3 [&_h2]:mb-1',
  '[&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-slate-800 [&_h3]:mt-2.5 [&_h3]:mb-1',
  '[&_p]:my-1 [&_p]:leading-relaxed',
  '[&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:bg-orange-50/60 [&_blockquote]:pl-3 [&_blockquote]:py-1.5 [&_blockquote]:pr-2 [&_blockquote]:my-2 [&_blockquote]:text-slate-700 [&_blockquote]:italic',
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1.5 [&_ul]:space-y-0.5',
  '[&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1.5 [&_ol]:space-y-0.5',
  '[&_hr]:border-border [&_hr]:my-3',
  '[&_img]:max-w-full [&_img]:max-h-64 [&_img]:object-contain [&_img]:rounded-[4px] [&_img]:border [&_img]:border-border/70 [&_img]:my-2 [&_img]:block',
);

const HOMEWORK_TEMPLATE_HTML =
  '<h3>Questions to Solve</h3><ol><li>Solve Exercise 4.2 — Questions 1 to 5 in your notebook.</li><li>Show complete step-by-step working.</li></ol><h3>Reading</h3><ul><li>Revise solved examples on pages 74–76.</li></ul><blockquote><strong>Note:</strong> Bring your notebook neatly completed on the due date.</blockquote>';

function execFormat(cmd: string, value?: string) {
  document.execCommand(cmd, false, value);
}

function normalizeClassLabel(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  return cleaned.toLowerCase().startsWith('class ') ? cleaned : `Class ${cleaned}`;
}

export function HomeworkPage({ embedded = false }: { embedded?: boolean }) {
  const {
    addNotification,
    activeMembership,
    memberships,
    currentUser,
    activeBranchId,
    responsibilities,
    teacherModules,
    executiveAccess,
  } = useGlobalStore();
  const schoolId = activeMembership?.school_id || currentUser?.active_school_id;
  const moduleSettings = useSchoolModuleSettings(schoolId || 'platform');
  const location = useLocation();
  const navigate = useNavigate();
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
  const isTeacher =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.TEACHER) &&
        !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
        !effectiveRoles.includes(ROLES.PRINCIPAL)
      : (activeMembership?.user_type || currentUser?.user_type) === ROLES.TEACHER;
  const isFamilyRole =
    effectiveRoles.length > 0
      ? !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
        !effectiveRoles.includes(ROLES.PRINCIPAL) &&
        !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) &&
        !effectiveRoles.includes(ROLES.TEACHER) &&
        (effectiveRoles.includes(ROLES.STUDENT) || effectiveRoles.includes(ROLES.PARENT))
      : ([ROLES.STUDENT, ROLES.PARENT] as readonly string[]).includes(
          activeMembership?.user_type || currentUser?.user_type || ''
        );
  const canGiveHomework =
    !isFamilyRole && isWorkspaceTargetAllowed('/homework', accessOptions, { view: 'give' });
  const canDeleteHomework = canGiveHomework;
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'होमवर्क' : 'Homework') + ' – AdarshFlow';
  }, [isHindi]);

  const urlTab = React.useMemo<'give' | 'review'>(() => {
    if (!canGiveHomework) return 'review';
    if (embedded) return 'give';
    try {
      const v = new URLSearchParams(location.searchStr || '').get('view');
      if (v === 'review' || v === 'give') return v;
    } catch {
      // ignore malformed query string
    }
    return 'give';
  }, [embedded, canGiveHomework, location.searchStr]);

  const [activeTab, setActiveTabState] = React.useState<'give' | 'review'>(urlTab);
  React.useEffect(() => {
    if (!embedded) setActiveTabState(urlTab);
  }, [embedded, urlTab]);
  const setActiveTab = React.useCallback(
    (next: 'give' | 'review') => {
      const resolved = !canGiveHomework ? 'review' : next;
      setActiveTabState(resolved);
      if (!embedded) {
        navigate({ to: '/homework', search: { view: resolved } as never });
      }
    },
    [embedded, canGiveHomework, navigate]
  );

  React.useEffect(() => {
    if (!canGiveHomework && activeTab === 'give') {
      setActiveTabState('review');
    }
  }, [canGiveHomework, activeTab]);

  // Dynamic class/subject options scoped for teachers from timetable
  const [assignedClasses, setAssignedClasses] = React.useState<Array<{ label: string; value: string }>>([]);
  const [assignedSubjects, setAssignedSubjects] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!isTeacher) return;
    const controller = new AbortController();
    apiClient
      .get(API_ENDPOINTS.TIMETABLE.ENTRIES, {
        params: { page_size: 100 },
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const rows = extractApiList<{ class_section_label?: string; subject_name?: string }>(res);
        const clsList = Array.from(new Set(rows.map((r) => normalizeClassLabel(r.class_section_label)).filter(Boolean))).sort();
        const subjList = Array.from(new Set(rows.map((r) => (r.subject_name || '').trim()).filter(Boolean))).sort();
        if (clsList.length > 0) setAssignedClasses(clsList.map((c) => ({ label: c, value: c })));
        if (subjList.length > 0) setAssignedSubjects(subjList);
      })
      .catch(() => {});
    return () => {
      controller.abort();
    };
  }, [isTeacher, activeBranchId, activeMembership?.id, activeMembership?.school_id]);

  const classOptions = assignedClasses.length > 0 ? assignedClasses : DEFAULT_CLASSES;
  const subjectOptions = assignedSubjects.length > 0 ? assignedSubjects : DEFAULT_SUBJECTS;

  // ── COMPOSE HOMEWORK STATE ────────────────────────────────
  const [hwTitle, setHwTitle] = React.useState<string>('');
  const [hwTopic, setHwTopic] = React.useState<string>('');
  const [assignClass, setAssignClass] = React.useState<string>(classOptions[0]?.value || 'Class 10-A');
  const [assignSubject, setAssignSubject] = React.useState<string>(subjectOptions[0] || 'Mathematics');
  const [assignDue, setAssignDue] = React.useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [assignStatus, setAssignStatus] = React.useState<'Published' | 'Draft'>('Published');
  const [previewHtml, setPreviewHtml] = React.useState<string>('');
  const editorRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (assignedClasses.length > 0 && !assignedClasses.some((c) => c.value === assignClass)) {
      setAssignClass(assignedClasses[0].value);
    }
  }, [assignedClasses, assignClass]);

  React.useEffect(() => {
    if (assignedSubjects.length > 0 && !assignedSubjects.includes(assignSubject)) {
      setAssignSubject(assignedSubjects[0]);
    }
  }, [assignedSubjects, assignSubject]);

  // ── REVIEW STATE ──────────────────────────────────────────
  const [homeworkList, setHomeworkList] = React.useState<HomeworkRecord[]>([]);
  const [homeworkLoadError, setHomeworkLoadError] = React.useState(false);
  const [reviewSearch, setReviewSearch] = React.useState<string>('');
  const [reviewStatusFilter, setReviewStatusFilter] = React.useState<string>('All');
  const [detailHW, setDetailHW] = React.useState<HomeworkRecord | null>(null);
  const [liveSubmissions, setLiveSubmissions] = React.useState<StudentSubmission[] | null>(null);
  const [isSubmittingHW, setIsSubmittingHW] = React.useState(false);
  const [deleteTargetHW, setDeleteTargetHW] = React.useState<HomeworkRecord | null>(null);
  const [isDeletingHW, setIsDeletingHW] = React.useState(false);

  const loadHomework = React.useCallback(async (signal?: AbortSignal) => {
    setHomeworkLoadError(false);
    try {
      const res = await apiClient.get(API_ENDPOINTS.HOMEWORK.ASSIGNMENTS, {
        params: { page_size: 100 },
        signal,
      });
      if (signal?.aborted) return;
      const rows = extractApiList<{
        id: string;
        assignment_code: string;
        title: string;
        subject_name: string;
        class_section_label: string;
        due_date: string;
        description: string;
        submitted_count: number;
        total_students: number;
        status: string;
        created_at?: string;
      }>(res);
      setHomeworkList(
        rows.map((r) => ({
          id: r.id,
          code: r.assignment_code,
          title: r.title,
          subject: r.subject_name,
          class: r.class_section_label,
          dueDate: r.due_date,
          instructions: r.description || '',
          submitted: r.submitted_count ?? 0,
          totalStudents: r.total_students ?? 0,
          status: r.status === 'Draft' ? 'Draft' : r.status === 'Closed' ? 'Closed' : 'Published',
          createdAt: r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : 'Synced',
        })),
      );
    } catch {
      if (!signal?.aborted) {
        setHomeworkList([]);
        setHomeworkLoadError(true);
      }
    }
  }, [activeBranchId, activeMembership?.id, activeMembership?.school_id]);

  React.useEffect(() => {
    const controller = new AbortController();
    void loadHomework(controller.signal);
    return () => controller.abort();
  }, [loadHomework]);

  React.useEffect(() => {
    if (!detailHW) {
      setLiveSubmissions(null);
      return;
    }
    const controller = new AbortController();
    apiClient
      .get(API_ENDPOINTS.HOMEWORK.SUBMISSIONS(detailHW.id), {
        params: { page_size: 100 },
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const rows = extractApiList<{
          roll_number?: string;
          student_name?: string;
          submitted_at?: string;
          attachment_name?: string;
          status?: string;
        }>(res);
        if (rows.length > 0) {
          setLiveSubmissions(
            rows.map((r, i) => ({
              roll: r.roll_number || String(i + 1).padStart(2, '0'),
              name: r.student_name || 'Student',
              submittedAt: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-IN') : '—',
              file: r.attachment_name || '—',
              status:
                r.status === 'Submitted' || r.status === 'Late' || r.status === 'Pending'
                  ? r.status
                  : 'Submitted',
            })),
          );
        } else {
          setLiveSubmissions(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLiveSubmissions(null);
      });
    return () => {
      controller.abort();
    };
  }, [detailHW]);

  const syncPreview = React.useCallback(() => {
    setPreviewHtml(editorRef.current?.innerHTML || '');
  }, []);

  const clearComposer = React.useCallback(() => {
    setHwTitle('');
    setHwTopic('');
    if (editorRef.current) editorRef.current.innerHTML = '';
    setPreviewHtml('');
  }, []);

  const hasEditorContent = React.useMemo(() => {
    if (/<img\b/i.test(previewHtml)) return true;
    const stripped = previewHtml
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .trim();
    return stripped.length > 0;
  }, [previewHtml]);

  const hasUnsavedHomework =
    canGiveHomework &&
    activeTab === 'give' &&
    Boolean(hwTitle.trim() || hwTopic.trim() || hasEditorContent);

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: hasUnsavedHomework,
    enabled: !isSubmittingHW,
    title: isHindi ? 'असहेजा होमवर्क ड्राफ्ट' : 'Unsaved Homework Draft',
    description: isHindi
      ? 'आपने होमवर्क लिखना शुरू किया है लेकिन अभी भेजा या सहेजा नहीं है। बाहर जाने पर यह हट जाएगा।'
      : 'You have an unsubmitted homework draft. If you leave now, your content will not be saved.',
    onDiscard: clearComposer,
  });

  const handleConfirmDeleteHW = async () => {
    if (!deleteTargetHW || isDeletingHW) return;
    setIsDeletingHW(true);
    try {
      await apiClient.delete(API_ENDPOINTS.HOMEWORK.ASSIGNMENT_DETAIL(deleteTargetHW.id));
      addNotification({
        title: isHindi ? 'होमवर्क हटाया गया' : 'Homework Removed',
        description: deleteTargetHW.title,
        type: 'success',
      });
      setDeleteTargetHW(null);
      await loadHomework();
    } catch (err) {
      addNotification({
        title: isHindi ? 'हटाने में विफल' : 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to remove homework.',
        type: 'error',
      });
    } finally {
      setIsDeletingHW(false);
    }
  };

  const filteredHomework = React.useMemo(() => {
    return homeworkList.filter((h) => {
      const matchStatus = reviewStatusFilter === 'All' || h.status === reviewStatusFilter;
      const q = reviewSearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        h.title.toLowerCase().includes(q) ||
        h.subject.toLowerCase().includes(q) ||
        h.code.toLowerCase().includes(q) ||
        h.class.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [homeworkList, reviewSearch, reviewStatusFilter]);

  const detailSubmissions: StudentSubmission[] = detailHW ? (liveSubmissions ?? []) : [];

  const handleEditorPaste = React.useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      const items = Array.from(e.clipboardData.items);
      const imageItem = items.find((i) => i.type.startsWith('image/'));
      if (!imageItem) return;
      e.preventDefault();
      const blob = imageItem.getAsFile();
      if (!blob || !editorRef.current) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result as string;
        editorRef.current?.focus();
        execFormat('insertImage', dataUrl);
        syncPreview();
      };
      reader.readAsDataURL(blob);
    },
    [syncPreview],
  );

  const handleInsertTemplate = () => {
    if (!editorRef.current) return;
    editorRef.current.innerHTML = HOMEWORK_TEMPLATE_HTML;
    editorRef.current.focus();
    syncPreview();
  };

  const handleSendHomework = async () => {
    if (isSubmittingHW) return;
    const textContent = editorRef.current?.textContent?.trim() || '';
    const htmlContent = editorRef.current?.innerHTML?.trim() || '';
    const hasImage = /<img\b/i.test(htmlContent);

    if (!hwTitle.trim() && !textContent && !hasImage) {
      addNotification({
        title: isHindi ? 'अधूरा होमवर्क' : 'Empty Homework',
        description: isHindi
          ? 'भेजने से पहले शीर्षक और होमवर्क लिखें।'
          : 'Write a title and homework instructions before sending.',
        type: 'warning',
      });
      return;
    }
    if (!assignDue) {
      addNotification({
        title: isHindi ? 'अंतिम तिथि आवश्यक है' : 'Due Date Required',
        description: isHindi ? 'कृपया अंतिम तिथि चुनें।' : 'Select a due date for students.',
        type: 'warning',
      });
      return;
    }

    setIsSubmittingHW(true);
    const yr = new Date().getFullYear();
    const code = `HW-${yr}-${Date.now().toString().slice(-4)}`;
    const finalTitle =
      hwTitle.trim() ||
      (textContent ? textContent.slice(0, 60) + (textContent.length > 60 ? '…' : '') : `${assignSubject} Homework`);
    const topicHeader = hwTopic.trim()
      ? `<p><strong>Topic:</strong> ${hwTopic.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`
      : '';
    const safeHtml = sanitizeHtml(`${topicHeader}${htmlContent}`);

    try {
      await apiClient.post(API_ENDPOINTS.HOMEWORK.ASSIGNMENTS, {
        assignment_code: code,
        title: finalTitle,
        description: safeHtml,
        class_section_label: assignClass,
        subject_name: assignSubject,
        teacher_name: currentUser?.full_name || 'Faculty',
        due_date: assignDue,
        status: assignStatus === 'Draft' ? 'Draft' : 'Active',
      });
      await loadHomework();
      setHwTitle('');
      setHwTopic('');
      if (editorRef.current) editorRef.current.innerHTML = '';
      setPreviewHtml('');
      addNotification({
        title:
          assignStatus === 'Published'
            ? isHindi ? 'होमवर्क विद्यार्थियों को भेजा गया' : 'Homework Sent to Students'
            : isHindi ? 'ड्राफ्ट सहेजा गया' : 'Homework Draft Saved',
        description: `${code} · ${assignClass} · ${assignSubject}`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: isHindi ? 'सहेजने में विफल' : 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save homework.',
        type: 'error',
      });
    } finally {
      setIsSubmittingHW(false);
    }
  };

  const handleExport = () => {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csvLines = detailHW
      ? [
          ['Roll', 'Student', 'Submitted At', 'File', 'Status'].map(esc).join(','),
          ...detailSubmissions.map((s) => [s.roll, s.name, s.submittedAt, s.file, s.status].map(esc).join(',')),
        ]
      : [
          ['Code', 'Title', 'Subject', 'Class', 'Due Date', 'Submitted', 'Total Students', 'Status'].map(esc).join(','),
          ...filteredHomework.map((h) =>
            [h.code, h.title, h.subject, h.class, h.dueDate, h.submitted, h.totalStudents, h.status].map(esc).join(','),
          ),
        ];
    const filename = detailHW
      ? `Homework_${detailHW.code}_Submissions.csv`
      : `Homework_${new Date().toISOString().slice(0, 10)}.csv`;
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addNotification({ title: isHindi ? 'एक्सपोर्ट हुआ' : 'Exported', description: `Downloaded ${filename}.`, type: 'success' });
  };

  const Wrapper = embedded ? 'div' : VFPageContainer;
  return (
    <Wrapper className={embedded ? 'flex-1 min-h-0 flex flex-col overflow-hidden gap-2' : 'overflow-hidden'}>
      {/* ── UNIFIED HEADER TOOLBAR ── */}
      <VFPageToolbar>
        <div className="flex flex-wrap items-center gap-2">
          <VFTabs
            variant="pills"
            activeTabId={activeTab}
            onTabChange={(id) => {
              const next = id as 'give' | 'review';
              if (next === activeTab) return;
              if (activeTab === 'give') {
                unsavedGuard.confirmAction(() => {
                  setActiveTab(next);
                  setDetailHW(null);
                });
              } else {
                setActiveTab(next);
                setDetailHW(null);
              }
            }}
            items={[
              ...(canGiveHomework
                ? [
                    {
                      id: 'give',
                      buttonId: 'tab-assign',
                      label: isHindi ? 'होमवर्क दें' : 'Give Homework',
                      icon: <Plus className="h-3.5 w-3.5" />,
                    },
                  ]
                : []),
              {
                id: 'review',
                buttonId: 'tab-review',
                label: isFamilyRole
                  ? (isHindi ? 'मेरा होमवर्क' : 'Assigned Homework')
                  : (isHindi ? 'रिव्यू करें' : 'Review'),
                icon: <Eye className="h-3.5 w-3.5" />,
              },
            ]}
          />

          {activeTab === 'review' && detailHW && (
            <>
              <div className="h-4 w-[1px] bg-border/80" />
              <VFButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDetailHW(null)}
                className="h-7 px-2 text-xs font-bold text-muted-foreground hover:text-foreground"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              >
                {isHindi ? 'सभी होमवर्क' : 'All Homework'}
              </VFButton>
              <span className="text-muted-foreground text-xs">›</span>
              <span className="text-xs font-mono font-bold text-foreground">{detailHW.code}</span>
            </>
          )}
        </div>

        {/* Right Controls */}
        {activeTab === 'give' && canGiveHomework && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <VFTabs
              variant="pills"
              activeTabId={assignStatus}
              onTabChange={(id) => setAssignStatus(id as 'Published' | 'Draft')}
              items={[
                {
                  id: 'Published',
                  label: isHindi ? 'अभी भेजें' : 'Publish Now',
                },
                {
                  id: 'Draft',
                  label: isHindi ? 'ड्राफ्ट' : 'Draft',
                },
              ]}
            />
            <VFButton
              size="sm"
              disabled={isSubmittingHW}
              onClick={handleSendHomework}
              className="h-8 px-3.5 text-xs font-bold rounded-[4px]"
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              {isSubmittingHW
                ? isHindi ? 'सहेजा जा रहा है…' : 'Saving…'
                : assignStatus === 'Published'
                  ? isHindi ? 'होमवर्क भेजें' : 'Send Homework'
                  : isHindi ? 'ड्राफ्ट सहेजें' : 'Save Draft'}
            </VFButton>
          </div>
        )}

        {activeTab === 'review' && !detailHW && (
          <div className="flex items-center gap-2 shrink-0">
            <VFSearchBar
              size="sm"
              className="w-48"
              placeholder={isHindi ? 'होमवर्क खोजें…' : 'Search homework…'}
              showShortcut={false}
              value={reviewSearch}
              onSearch={setReviewSearch}
            />
            <VFSelect
              size="sm"
              wrapperClassName="w-32"
              value={reviewStatusFilter}
              onChange={(e) => setReviewStatusFilter(String(e.target.value))}
              options={[
                { label: isHindi ? 'सभी स्थिति' : 'All Status', value: 'All' },
                { label: 'Published', value: 'Published' },
                { label: 'Draft', value: 'Draft' },
                { label: 'Closed', value: 'Closed' },
              ]}
            />
            <VFButton
              size="sm"
              variant="outline"
              onClick={handleExport}
              className="h-8 px-2.5 text-xs font-bold rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'एक्सपोर्ट' : 'Export'}
            </VFButton>
          </div>
        )}

        {activeTab === 'review' && detailHW && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono text-muted-foreground">
              {detailHW.class} · {detailHW.subject}
            </span>
            <VFButton
              size="sm"
              variant="outline"
              onClick={handleExport}
              className="h-8 px-2.5 text-xs font-bold rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'एक्सपोर्ट' : 'Export'}
            </VFButton>
          </div>
        )}
      </VFPageToolbar>

      {/* ══════════════════════════════════════════
          TAB 1 — GIVE HOMEWORK (Structured Composer | Live Student Preview)
          ══════════════════════════════════════════ */}
      {activeTab === 'give' && canGiveHomework && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 flex-1 min-h-0 overflow-hidden">
          {/* LEFT: Structured Composer */}
          <VFCard
            className="xl:col-span-7 bg-white border-border/80 min-h-0 flex flex-col overflow-hidden"
            bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {/* Metadata Fields */}
            <div className="p-3.5 border-b border-border/80 bg-slate-50/60 space-y-3 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <VFInput
                  label={isHindi ? 'होमवर्क शीर्षक' : 'Homework Title'}
                  required
                  value={hwTitle}
                  onChange={(e) => setHwTitle(e.target.value)}
                  placeholder="e.g. Quadratic Equations Practice"
                />
                <VFInput
                  label={isHindi ? 'अध्याय / टॉपिक (वैकल्पिक)' : 'Chapter / Topic (Optional)'}
                  value={hwTopic}
                  onChange={(e) => setHwTopic(e.target.value)}
                  placeholder="e.g. Chapter 4 · Exercise 4.2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <VFSelect
                  id="assign-class"
                  label={isHindi ? 'कक्षा' : 'Class'}
                  value={assignClass}
                  onChange={(e) => setAssignClass(String(e.target.value))}
                  options={classOptions}
                />
                <VFSelect
                  id="assign-subject"
                  label={isHindi ? 'विषय' : 'Subject'}
                  value={assignSubject}
                  onChange={(e) => setAssignSubject(String(e.target.value))}
                  options={subjectOptions.map((s) => ({ label: s, value: s }))}
                />
                <VFDatePicker
                  id="assign-due"
                  label={isHindi ? 'अंतिम तिथि' : 'Due Date'}
                  required
                  placeholder={isHindi ? 'तिथि चुनें' : 'Select due date'}
                  value={assignDue}
                  onChange={(e) => setAssignDue(e.target.value)}
                />
              </div>
            </div>

            {/* Formatting Toolbar */}
            <div className="flex items-center gap-0.5 px-3 py-2 border-b border-border/70 bg-slate-100 shrink-0 flex-wrap">
              {[
                { icon: <Bold className="h-3.5 w-3.5" />, cmd: 'bold', title: 'Bold' },
                { icon: <Italic className="h-3.5 w-3.5" />, cmd: 'italic', title: 'Italic' },
                { icon: <Underline className="h-3.5 w-3.5" />, cmd: 'underline', title: 'Underline' },
              ].map((btn) => (
                <button
                  key={btn.cmd}
                  type="button"
                  title={btn.title}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execFormat(btn.cmd);
                    syncPreview();
                  }}
                  className="p-1.5 rounded-[3px] text-slate-600 hover:text-foreground hover:bg-white transition-colors cursor-pointer"
                >
                  {btn.icon}
                </button>
              ))}

              <div className="w-[1px] h-4 bg-border mx-1" />

              {['H2', 'H3'].map((h) => (
                <button
                  key={h}
                  type="button"
                  title={`Heading ${h.slice(1)}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    execFormat('formatBlock', h.toLowerCase());
                    syncPreview();
                  }}
                  className="px-2 py-1 text-[11px] font-black rounded-[3px] text-slate-600 hover:text-foreground hover:bg-white transition-colors cursor-pointer"
                >
                  {h}
                </button>
              ))}

              <div className="w-[1px] h-4 bg-border mx-1" />

              <button
                type="button"
                title="Bullet list"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('insertUnorderedList');
                  syncPreview();
                }}
                className="p-1.5 rounded-[3px] text-slate-600 hover:text-foreground hover:bg-white transition-colors cursor-pointer"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Numbered list"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('insertOrderedList');
                  syncPreview();
                }}
                className="p-1.5 rounded-[3px] text-slate-600 hover:text-foreground hover:bg-white transition-colors cursor-pointer"
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Tip / Note box"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('formatBlock', 'blockquote');
                  syncPreview();
                }}
                className="p-1.5 rounded-[3px] text-slate-600 hover:text-foreground hover:bg-white transition-colors cursor-pointer"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Divider line"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('insertHorizontalRule');
                  syncPreview();
                }}
                className="p-1.5 rounded-[3px] text-slate-600 hover:text-foreground hover:bg-white transition-colors cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <div className="w-[1px] h-4 bg-border mx-1" />

              <label
                title="Attach photo"
                className="px-2 py-1 rounded-[3px] text-slate-700 hover:text-foreground hover:bg-white transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-bold"
              >
                <Image className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">{isHindi ? 'फ़ोटो' : 'Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file || !editorRef.current) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                      const dataUrl = ev.target?.result as string;
                      editorRef.current?.focus();
                      execFormat('insertImage', dataUrl);
                      syncPreview();
                    };
                    reader.readAsDataURL(file);
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                onClick={handleInsertTemplate}
                className="px-2 py-1 rounded-[3px] text-primary hover:bg-white transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-bold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isHindi ? 'टेम्पलेट' : 'Template'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (editorRef.current) editorRef.current.innerHTML = '';
                  syncPreview();
                }}
                className="ml-auto text-[11px] font-semibold text-muted-foreground hover:text-rose-700 transition-colors cursor-pointer px-1.5"
              >
                {isHindi ? 'साफ़ करें' : 'Clear'}
              </button>
            </div>

            {/* Editable Formatted Body */}
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              id="hw-editor"
              data-placeholder={
                isHindi
                  ? 'यहाँ साफ़ और फ़ॉर्मेट किया गया होमवर्क लिखें… या "टेम्पलेट" दबाएँ। बोर्ड की फ़ोटो Ctrl+V से पेस्ट करें।'
                  : 'Write formatted homework instructions here… or click "Template" for a quick structured format. Paste board photos directly with Ctrl+V.'
              }
              onInput={syncPreview}
              onBlur={syncPreview}
              onPaste={handleEditorPaste}
              className={cn(
                'flex-1 min-h-[200px] overflow-y-auto no-scrollbar p-4 text-sm text-foreground leading-relaxed focus:outline-none',
                '[&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-muted-foreground/75 [&:empty]:before:pointer-events-none',
                FORMATTED_RICH_CLASS,
              )}
            />
          </VFCard>

          {/* RIGHT: Live Student View Preview */}
          <div className="xl:col-span-5 min-h-0 flex flex-col bg-slate-100/80 border border-border rounded-[4px] overflow-hidden">
            <div className="px-3.5 py-2 bg-white border-b border-border flex items-center justify-between text-[11px] shrink-0">
              <span className="font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-primary" />
                {isHindi ? 'विद्यार्थी व्यू (लाइव प्रीव्यू)' : 'Student View (Live Preview)'}
              </span>
              <VFBadge variant={assignStatus === 'Published' ? 'success' : 'warning'} className="text-[10px] min-h-[22px] px-2 rounded-[3px]">
                {assignStatus === 'Published' ? (isHindi ? 'प्रकाशित' : 'Published') : (isHindi ? 'ड्राफ्ट' : 'Draft')}
              </VFBadge>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2.5">
              <div className="bg-white border border-border rounded-[4px] p-3 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <VFBadge variant="primary" className="text-[10px] min-h-[22px] px-2 rounded-[3px]">
                      {assignSubject}
                    </VFBadge>
                    <VFBadge variant="outline" className="text-[10px] min-h-[22px] px-2 rounded-[3px] font-mono">
                      {assignClass}
                    </VFBadge>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-slate-600 bg-slate-50 border border-border px-2 py-0.5 rounded-[3px]">
                    <Calendar className="h-3 w-3 text-primary" />
                    {isHindi ? 'अंतिम: ' : 'Due: '}
                    {assignDue || '—'}
                  </span>
                </div>

                <div className="pb-2.5 border-b border-border/70">
                  <h3 className="text-base font-bold text-slate-900">
                    {hwTitle.trim() || (
                      <span className="text-slate-400 font-medium">
                        {isHindi ? 'होमवर्क शीर्षक यहाँ दिखेगा' : 'Homework title appears here'}
                      </span>
                    )}
                  </h3>
                  {hwTopic.trim() && (
                    <p className="text-xs font-semibold text-primary mt-0.5">{hwTopic.trim()}</p>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {isHindi ? 'द्वारा: ' : 'Assigned by: '}
                    <span className="font-semibold text-slate-700">{currentUser?.full_name || 'Faculty'}</span>
                  </p>
                </div>

                <div className="text-sm text-slate-800">
                  {previewHtml.trim() ? (
                    <div
                      className={FORMATTED_RICH_CLASS}
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(previewHtml) }}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground italic py-3.5 text-center">
                      {isHindi
                        ? 'बाईं ओर होमवर्क लिखें और देखें कि यह विद्यार्थियों को कैसा दिखेगा।'
                        : 'Type instructions on the left to preview exactly how students see this homework.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          TAB 2 — REVIEW: Homework List
          ══════════════════════════════════════════ */}
      {activeTab === 'review' && !detailHW && (
        <VFCard
          className="bg-white border-border/80 flex-1 min-h-0 flex flex-col"
          bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {homeworkLoadError ? (
            <div role="alert" className="p-4 flex items-center justify-between gap-2 text-xs text-destructive">
              <span>{isHindi ? 'होमवर्क सूची लोड नहीं हो सकी।' : 'Could not load homework assignments.'}</span>
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void loadHomework()}>
                {isHindi ? 'पुनः प्रयास' : 'Retry'}
              </VFButton>
            </div>
          ) : filteredHomework.length === 0 ? (
            <div className="p-3">
              <VFEmptyState
                compact
                icon={<FileText className="h-5 w-5" />}
                title={isHindi ? 'कोई होमवर्क नहीं मिला' : 'No homework found'}
                description={
                  canGiveHomework
                    ? (isHindi ? 'नया होमवर्क देने के लिए "होमवर्क दें" टैब पर जाएं।' : 'Switch to "Give Homework" to share formatted homework with your students.')
                    : (isHindi ? 'वर्तमान फ़िल्टर के लिए कोई होमवर्क उपलब्ध नहीं है।' : 'No homework assignments match the selected filter.')
                }
                primaryAction={
                  canGiveHomework
                    ? {
                        label: isHindi ? 'होमवर्क दें' : 'Give Homework',
                        onClick: () => setActiveTab('give'),
                      }
                    : undefined
                }
              />
            </div>
          ) : (
            <VFTable
              className="w-full text-xs border-0 rounded-none"
              containerClassName="border-0 rounded-none flex-1 min-h-0 overflow-auto no-scrollbar"
            >
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell className="w-28" align="center">Code</VFTableHeaderCell>
                  <VFTableHeaderCell>Homework</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-28">Subject</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-20" align="center">Class</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-20" align="center">Section</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-28" align="center">Due</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-32" align="center">Submitted</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-24" align="center">Status</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-20" align="center">Action</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {filteredHomework.map((hw) => {
                  const pct = hw.totalStudents > 0 ? Math.round((hw.submitted / hw.totalStudents) * 100) : 0;
                  const cs = splitClassSection(hw.class);
                  return (
                    <VFTableRow key={hw.id} className="hover:bg-slate-50 transition-colors">
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <span className="font-mono font-bold text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-[3px] border border-border/50">
                          {hw.code}
                        </span>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3">
                        <p className="font-bold text-foreground text-xs leading-tight max-w-[260px] truncate" title={hw.title}>
                          {hw.title}
                        </p>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-xs text-muted-foreground">
                        {hw.subject || '—'}
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <span className="font-bold text-xs text-foreground">{cs.className}</span>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <span className="text-xs text-muted-foreground">{cs.section}</span>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 font-mono text-[11px] text-muted-foreground text-center" align="center">
                        {hw.dueDate}
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <div className="font-mono text-xs font-bold">
                          <span className="text-foreground">{hw.submitted}/{hw.totalStudents}</span>{' '}
                          <span className={pct >= 80 ? 'text-emerald-700' : pct >= 50 ? 'text-amber-700' : 'text-rose-700'}>
                            ({pct}%)
                          </span>
                        </div>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <VFBadge
                          variant={hw.status === 'Published' ? 'success' : hw.status === 'Draft' ? 'warning' : 'outline'}
                          className="text-[10px] font-bold min-h-[22px] px-2 rounded-[3px]"
                        >
                          {hw.status}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            title={isHindi ? 'होमवर्क देखें' : 'View Homework'}
                            onClick={() => setDetailHW(hw)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </VFButton>
                          {canDeleteHomework && (
                            <VFButton
                              size="icon"
                              variant="danger"
                              className="h-7 w-7 rounded-[4px]"
                              title={isHindi ? 'होमवर्क हटाएं' : 'Remove Homework'}
                              onClick={() => setDeleteTargetHW(hw)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </VFButton>
                          )}
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {/* ══════════════════════════════════════════
          TAB 2 — DETAIL: Formatted Homework & Student Submissions
          ══════════════════════════════════════════ */}
      {activeTab === 'review' && detailHW && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          {detailHW.instructions && (
            <div className="p-2.5 rounded-[4px] bg-white border border-border space-y-2 shrink-0 max-h-52 overflow-y-auto no-scrollbar">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-bold text-foreground">{detailHW.title}</p>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {isHindi ? 'अंतिम: ' : 'Due: '}
                  {detailHW.dueDate}
                </span>
              </div>
              <div
                className={cn('text-sm text-slate-800', FORMATTED_RICH_CLASS)}
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(detailHW.instructions) }}
              />
            </div>
          )}

          <VFCard
            className="bg-white border-border/80 flex-1 min-h-0 flex flex-col overflow-hidden"
            bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            <VFTable className="w-full text-xs border-0 rounded-none" containerClassName="border-0 rounded-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell className="w-16" align="center">Roll</VFTableHeaderCell>
                  <VFTableHeaderCell>Student</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-44">Submitted At</VFTableHeaderCell>
                  <VFTableHeaderCell>File</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-24" align="center">Status</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {detailSubmissions.length === 0 ? (
                  <VFTableRow>
                    <VFTableCell colSpan={5} className="py-12 text-center text-muted-foreground text-xs">
                      {isHindi ? 'अभी किसी विद्यार्थी ने सबमिट नहीं किया है।' : 'No student submissions yet.'}
                    </VFTableCell>
                  </VFTableRow>
                ) : (
                  detailSubmissions.map((s) => (
                    <VFTableRow key={s.roll} className="hover:bg-slate-50 whitespace-nowrap">
                      <VFTableCell className="py-2.5 px-3 font-mono font-bold text-muted-foreground text-xs text-center" align="center">{s.roll}</VFTableCell>
                      <VFTableCell className="py-2.5 px-3 font-bold text-foreground text-xs max-w-[180px] truncate" title={s.name}>{s.name}</VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-xs font-mono text-muted-foreground">
                        {s.status === 'Pending' ? (
                          <span className="text-rose-700 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> Not submitted
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            {s.status === 'Submitted' ? (
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Clock className="h-3 w-3 text-amber-600" />
                            )}
                            {s.submittedAt}
                          </span>
                        )}
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-xs max-w-[180px] truncate" title={s.file}>
                        {s.file === '—' ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <span className="flex items-center gap-1 text-slate-700 font-mono truncate">
                            <FileText className="h-3 w-3 shrink-0 text-slate-500" />
                            <span className="truncate">{s.file}</span>
                          </span>
                        )}
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-4 text-center" align="center">
                        <VFBadge
                          variant={s.status === 'Submitted' ? 'success' : s.status === 'Late' ? 'warning' : 'danger'}
                          className="text-[10px] font-bold min-h-[22px] px-2 rounded-[3px]"
                        >
                          {s.status}
                        </VFBadge>
                      </VFTableCell>
                    </VFTableRow>
                  ))
                )}
              </VFTableBody>
            </VFTable>
          </VFCard>
        </div>
      )}

      <VFConfirmDialog
        isOpen={Boolean(deleteTargetHW)}
        onClose={() => {
          if (!isDeletingHW) setDeleteTargetHW(null);
        }}
        onConfirm={() => void handleConfirmDeleteHW()}
        variant="danger"
        isLoading={isDeletingHW}
        title={isHindi ? 'होमवर्क हटाएं?' : 'Remove Homework?'}
        description={
          deleteTargetHW
            ? isHindi
              ? `क्या आप वाकई "${deleteTargetHW.title}" को हटाना चाहते हैं?`
              : `Are you sure you want to remove "${deleteTargetHW.title}"?`
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Remove'}
        cancelLabel={isHindi ? 'रद्द करें' : 'Cancel'}
      />

      <UnsavedChangesDialog guard={unsavedGuard} />
    </Wrapper>
  );
}
