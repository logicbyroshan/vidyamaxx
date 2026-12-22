import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFButton,
  VFBadge,
  VFCard,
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
  cn,
} from '@vidyafloww/ui';
import {
  Plus,
  Download,
  Send,
  Bold,
  Italic,
  List,
  Quote,
  Image,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  FileText,
  ArrowLeft,
  Trash2,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { sanitizeHtml } from '@vidyafloww/utils';

export const Route = createFileRoute('/homework')({
  component: HomeworkPage,
});

interface HomeworkRecord {
  id: string;
  code: string;
  kind: 'Homework' | 'Assignment';
  title: string;
  subject: string;
  class: string;
  dueDate: string;
  maxMarks: number;
  submissionType: string;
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

const CLASSES = [
  { label: 'Class 10 – A', value: 'Class 10-A' },
  { label: 'Class 10 – B', value: 'Class 10-B' },
  { label: 'Class 9 – A', value: 'Class 9-A' },
  { label: 'Class 11 – Sci', value: 'Class 11-Sci' },
  { label: 'Class 12 – Com', value: 'Class 12-Com' },
];

const SUBJECTS = [
  'Mathematics', 'Physics', 'Chemistry', 'English Core',
  'Computer Science', 'Accountancy', 'Biology', 'Hindi', 'Social Science',
];

// Per-class mock submissions so detail feels real
const SUBMISSIONS_BY_CLASS: Record<string, StudentSubmission[]> = {
  'Class 10-A': [
    { roll: '101', name: 'Aditya Verma', status: 'Submitted', submittedAt: 'Yesterday, 04:20 PM', file: 'Aditya_HW.pdf' },
    { roll: '102', name: 'Priya Sharma', status: 'Submitted', submittedAt: 'Yesterday, 07:15 PM', file: 'Priya_HW.pdf' },
    { roll: '103', name: 'Rahul Gupta', status: 'Submitted', submittedAt: 'Today, 09:10 AM', file: 'Rahul_HW.pdf' },
    { roll: '104', name: 'Sneha Rao', status: 'Pending', submittedAt: '—', file: '—' },
    { roll: '105', name: 'Ishaan Malhotra', status: 'Late', submittedAt: 'Today, 02:30 PM', file: 'Ishaan_HW.jpg' },
    { roll: '106', name: 'Ananya Iyer', status: 'Submitted', submittedAt: 'Yesterday, 11:59 PM', file: 'Ananya_HW.pdf' },
    { roll: '107', name: 'Rohan Joshi', status: 'Pending', submittedAt: '—', file: '—' },
    { roll: '108', name: 'Meera Nair', status: 'Submitted', submittedAt: 'Today, 08:45 AM', file: 'Meera_HW.pdf' },
  ],
  'Class 10-B': [
    { roll: '201', name: 'Karan Singh', status: 'Submitted', submittedAt: 'Today, 10:00 AM', file: 'Karan_HW.pdf' },
    { roll: '202', name: 'Divya Menon', status: 'Pending', submittedAt: '—', file: '—' },
    { roll: '203', name: 'Arjun Rao', status: 'Late', submittedAt: 'Today, 03:10 PM', file: 'Arjun_HW.jpg' },
    { roll: '204', name: 'Nisha Patel', status: 'Submitted', submittedAt: 'Yesterday, 09:00 PM', file: 'Nisha_HW.pdf' },
  ],
  'Class 9-A': [
    { roll: '301', name: 'Vivek Kumar', status: 'Submitted', submittedAt: 'Today, 08:00 AM', file: 'Vivek_HW.pdf' },
    { roll: '302', name: 'Sonal Tiwari', status: 'Submitted', submittedAt: 'Yesterday, 06:00 PM', file: 'Sonal_HW.pdf' },
    { roll: '303', name: 'Dev Sharma', status: 'Pending', submittedAt: '—', file: '—' },
  ],
  'Class 11-Sci': [
    { roll: '401', name: 'Riya Das', status: 'Submitted', submittedAt: 'Today, 11:30 AM', file: 'Riya_HW.py' },
    { roll: '402', name: 'Mohit Kapoor', status: 'Late', submittedAt: 'Today, 04:00 PM', file: 'Mohit_HW.py' },
    { roll: '403', name: 'Tanvi Bose', status: 'Submitted', submittedAt: 'Yesterday, 05:00 PM', file: 'Tanvi_HW.py' },
  ],
  'Class 12-Com': [
    { roll: '501', name: 'Akash Jain', status: 'Submitted', submittedAt: 'Today, 09:45 AM', file: 'Akash_Ledger.xlsx' },
    { roll: '502', name: 'Pooja Mehta', status: 'Pending', submittedAt: '—', file: '—' },
    { roll: '503', name: 'Sahil Roy', status: 'Submitted', submittedAt: 'Yesterday, 08:00 PM', file: 'Sahil_Ledger.xlsx' },
  ],
};

function execFormat(cmd: string, value?: string) {
  document.execCommand(cmd, false, value);
}

function HomeworkPage() {
  const { addNotification, activeMembership, currentUser } = useGlobalStore();
  const isTeacher = (activeMembership?.user_type || currentUser?.user_type) === 'STAFF';
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';

  React.useEffect(() => {
    document.title = (isHindi ? 'होमवर्क' : 'Homework') + ' – VidyaFloww';
  }, [isHindi]);

  const [activeTab, setActiveTab] = React.useState<'assign' | 'review'>('assign');

  // ── ASSIGN STATE ──────────────────────────────────────────
  const [assignKind, setAssignKind] = React.useState<'Homework' | 'Assignment'>('Homework');
  const [assignClass, setAssignClass] = React.useState<string>('Class 10-A');
  const [assignSubject, setAssignSubject] = React.useState<string>('Mathematics');
  const [assignDue, setAssignDue] = React.useState<string>('');
  const [assignMaxMarks, setAssignMaxMarks] = React.useState<string>('20');
  const [assignSubmissionType, setAssignSubmissionType] = React.useState<string>('Digital PDF / Photo');
  const [assignStatus, setAssignStatus] = React.useState<'Published' | 'Draft'>('Published');
  const editorRef = React.useRef<HTMLDivElement>(null);

  // ── REVIEW STATE ──────────────────────────────────────────
  const [homeworkList, setHomeworkList] = React.useState<HomeworkRecord[]>([]);

  // Sync homework assignments from Django backend (/api/v1/homework/assignments/)
  const loadHomework = React.useCallback(async () => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.HOMEWORK.ASSIGNMENTS);
      const rows = extractApiList<{
        id: string;
        assignment_code: string;
        title: string;
        subject_name: string;
        class_section_label: string;
        due_date: string;
        max_marks?: number;
        submission_type?: string;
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
          kind: r.assignment_code?.startsWith('ASN-') ? 'Assignment' : 'Homework',
          title: r.title,
          subject: r.subject_name,
          class: r.class_section_label,
          dueDate: r.due_date,
          maxMarks: r.max_marks ?? 20,
          submissionType: r.submission_type || 'Digital PDF / Photo',
          instructions: r.description || '',
          submitted: r.submitted_count ?? 0,
          totalStudents: r.total_students ?? 0,
          status: r.status === 'Draft' ? 'Draft' : r.status === 'Closed' ? 'Closed' : 'Published',
          createdAt: r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : 'Synced',
        }))
      );
    } catch {
      setHomeworkList([]);
    }
  }, []);

  React.useEffect(() => {
    loadHomework();
  }, [loadHomework]);
  const [reviewSearch, setReviewSearch] = React.useState<string>('');
  const [reviewStatusFilter, setReviewStatusFilter] = React.useState<string>('All');
  // When set, shows the submission detail view for that homework
  const [detailHW, setDetailHW] = React.useState<HomeworkRecord | null>(null);
  const [liveSubmissions, setLiveSubmissions] = React.useState<StudentSubmission[] | null>(null);
  const [isSubmittingHW, setIsSubmittingHW] = React.useState(false);
  const [deleteTargetHW, setDeleteTargetHW] = React.useState<HomeworkRecord | null>(null);
  const [isDeletingHW, setIsDeletingHW] = React.useState(false);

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
        description: err instanceof Error ? err.message : 'Unable to remove homework assignment.',
        type: 'error',
      });
    } finally {
      setIsDeletingHW(false);
    }
  };

  React.useEffect(() => {
    if (!detailHW) {
      setLiveSubmissions(null);
      return;
    }
    let active = true;
    apiClient
      .get(API_ENDPOINTS.HOMEWORK.SUBMISSIONS(detailHW.id))
      .then((res) => {
        if (!active) return;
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
            }))
          );
        } else {
          setLiveSubmissions(null);
        }
      })
      .catch(() => {
        if (active) setLiveSubmissions(null);
      });
    return () => {
      active = false;
    };
  }, [detailHW]);

  // Filtered all-class homework for review list
  const filteredHomework = React.useMemo(() => {
    return homeworkList.filter((h) => {
      const matchStatus = reviewStatusFilter === 'All' || h.status === reviewStatusFilter;
      const q = reviewSearch.toLowerCase().trim();
      const matchSearch = !q
        || h.title.toLowerCase().includes(q)
        || h.subject.toLowerCase().includes(q)
        || h.code.toLowerCase().includes(q)
        || h.class.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [homeworkList, reviewSearch, reviewStatusFilter]);

  // Submissions for the detail view (prefer live API; no fake mock rows for teachers)
  const detailSubmissions: StudentSubmission[] = detailHW
    ? (liveSubmissions ?? (isTeacher ? [] : (SUBMISSIONS_BY_CLASS[detailHW.class] ?? [])))
    : [];

  // ── IMAGE PASTE HANDLER ───────────────────────────────────
  const handleEditorPaste = React.useCallback((e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData.items);
    const imageItem = items.find((i) => i.type.startsWith('image/'));
    if (!imageItem) return; // let default text paste proceed

    e.preventDefault();
    const blob = imageItem.getAsFile();
    if (!blob || !editorRef.current) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      editorRef.current?.focus();
      execFormat('insertImage', dataUrl);
    };
    reader.readAsDataURL(blob);
  }, []);

  // ── ASSIGN SUBMIT ─────────────────────────────────────────
  const handleAssignHomework = async () => {
    if (isSubmittingHW) return;
    const textContent = editorRef.current?.textContent?.trim() || '';
    const htmlContent = editorRef.current?.innerHTML?.trim() || '';
    const hasImage = /<img\b/i.test(htmlContent);

    if (!textContent && !hasImage) {
      addNotification({ title: 'Empty', description: 'Write the homework or attach a photo before sending.', type: 'warning' });
      return;
    }
    if (!assignDue) {
      addNotification({ title: 'Due date required', description: 'Set a due date.', type: 'warning' });
      return;
    }

    setIsSubmittingHW(true);
    const yr = new Date().getFullYear();
    const prefix = assignKind === 'Assignment' ? 'ASN' : 'HW';
    const code = `${prefix}-${yr}-${Date.now().toString().slice(-4)}`;
    const title = textContent
      ? textContent.slice(0, 60) + (textContent.length > 60 ? '…' : '')
      : `${assignSubject} ${assignKind} (${assignClass})`;
    const safeHtmlContent = sanitizeHtml(htmlContent);
    const parsedMarks = Math.max(1, parseInt(assignMaxMarks, 10) || 20);
    try {
      await apiClient.post(API_ENDPOINTS.HOMEWORK.ASSIGNMENTS, {
        assignment_code: code,
        title,
        description: safeHtmlContent,
        class_section_label: assignClass,
        subject_name: assignSubject,
        teacher_name: currentUser?.full_name || 'Faculty',
        due_date: assignDue,
        max_marks: parsedMarks,
        submission_type: assignSubmissionType,
        status: assignStatus === 'Draft' ? 'Draft' : 'Active',
      });
      await loadHomework();
      if (editorRef.current) editorRef.current.innerHTML = '';
      setAssignDue('');
      addNotification({
        title:
          assignStatus === 'Published'
            ? assignKind === 'Assignment'
              ? (isHindi ? 'असाइनमेंट सेंड हुआ' : 'Assignment Sent')
              : (isHindi ? 'होमवर्क सेंड हुआ' : 'Homework Sent')
            : 'Draft Saved',
        description: `${code} → ${assignClass} · ${assignSubject} saved to database.`,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save homework assignment.',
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
    let csvLines: string[];
    let filename: string;
    if (detailHW) {
      csvLines = [
        ['Roll', 'Student', 'Submitted At', 'File', 'Status'].map(esc).join(','),
        ...detailSubmissions.map((s) => [s.roll, s.name, s.submittedAt, s.file, s.status].map(esc).join(',')),
      ];
      filename = `Homework_${detailHW.code}_Submissions.csv`;
    } else {
      csvLines = [
        ['Code', 'Title', 'Subject', 'Class', 'Due Date', 'Submitted', 'Total Students', 'Status'].map(esc).join(','),
        ...filteredHomework.map((h) =>
          [h.code, h.title, h.subject, h.class, h.dueDate, h.submitted, h.totalStudents, h.status].map(esc).join(',')
        ),
      ];
      filename = `Homework_Roster_${new Date().toISOString().slice(0, 10)}.csv`;
    }
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addNotification({ title: 'Exported', description: `Downloaded ${filename}.`, type: 'success' });
  };

  return (
    <VFPageContainer className="overflow-hidden">

      {/* ── SINGLE UNIFIED HEADER ──────────────────────────── */}
      <div className="p-2.5 rounded-[4px] bg-white border border-border/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0 shadow-xs">

        {/* Left: Tab switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-[4px] border border-border/70 text-xs">
            <button
              type="button"
              id="tab-assign"
              onClick={() => { setActiveTab('assign'); setDetailHW(null); }}
              className={cn(
                'px-3 py-1.5 font-bold rounded-[3px] transition-colors cursor-pointer flex items-center gap-1.5',
                activeTab === 'assign'
                  ? 'bg-white text-foreground shadow-xs border border-border/70'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Plus className="h-3.5 w-3.5" />
              {isHindi ? 'असाइन करें' : 'Assign'}
            </button>
            <button
              type="button"
              id="tab-review"
              onClick={() => { setActiveTab('review'); setDetailHW(null); }}
              className={cn(
                'px-3 py-1.5 font-bold rounded-[3px] transition-colors cursor-pointer flex items-center gap-1.5',
                activeTab === 'review'
                  ? 'bg-white text-foreground shadow-xs border border-border/70'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Eye className="h-3.5 w-3.5" />
              {isHindi ? 'रिव्यू करें' : 'Review'}
            </button>
          </div>

          {/* Type toggle & Class selector – only in Assign tab */}
          {activeTab === 'assign' && (
            <>
              <div className="h-4 w-[1px] bg-border/70" />
              <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-[4px] border border-border/70 text-xs">
                {(['Homework', 'Assignment'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAssignKind(k)}
                    className={cn(
                      'px-2.5 py-1 rounded-[3px] font-bold transition-colors cursor-pointer text-xs',
                      assignKind === k
                        ? 'bg-primary text-white shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {k === 'Homework'
                      ? (isHindi ? 'होमवर्क' : 'Homework')
                      : (isHindi ? 'असाइनमेंट' : 'Assignment')}
                  </button>
                ))}
              </div>
              <div className="h-4 w-[1px] bg-border/70" />
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Class:</span>
                <VFSelect
                  id="assign-class"
                  size="sm"
                  wrapperClassName="w-auto min-w-[132px]"
                  value={assignClass}
                  onChange={(e) => setAssignClass(String(e.target.value))}
                  options={CLASSES.map((c) => ({ label: c.label, value: c.value }))}
                />
              </div>
            </>
          )}

          {/* In Review detail view: back breadcrumb */}
          {activeTab === 'review' && detailHW && (
            <>
              <div className="h-4 w-[1px] bg-border/70" />
              <button
                type="button"
                onClick={() => setDetailHW(null)}
                className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Homework
              </button>
              <span className="text-muted-foreground text-xs">›</span>
              <span className="text-xs font-bold text-foreground truncate max-w-[180px]">{detailHW.code}</span>
            </>
          )}
        </div>

        {/* Right side in Assign tab: Subject, Due date, and Publish badges */}
        {activeTab === 'assign' && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Subject Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Subject:</span>
              <VFSelect
                id="assign-subject"
                size="sm"
                wrapperClassName="w-auto min-w-[140px]"
                value={assignSubject}
                onChange={(e) => setAssignSubject(String(e.target.value))}
                options={SUBJECTS.map((s) => ({ label: s, value: s }))}
              />
            </div>

            <div className="h-4 w-[1px] bg-border/70 hidden sm:block" />

            {/* Due Date */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Due:</span>
              <div className="w-[146px]">
                <VFDatePicker
                  id="assign-due"
                  size="sm"
                  placeholder="Due date"
                  value={assignDue}
                  onChange={(e) => setAssignDue(e.target.value)}
                />
              </div>
            </div>

            <div className="h-4 w-[1px] bg-border/70 hidden sm:block" />

            {/* Publish Status Badges */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Publish:</span>
              <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-[4px] border border-border/70 text-xs">
                <button
                  type="button"
                  onClick={() => setAssignStatus('Published')}
                  className={cn(
                    'px-2.5 py-1 rounded-[3px] font-bold transition-colors cursor-pointer text-xs',
                    assignStatus === 'Published'
                      ? 'bg-emerald-500/20 text-emerald-700 border border-emerald-500/40 shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Now
                </button>
                <button
                  type="button"
                  onClick={() => setAssignStatus('Draft')}
                  className={cn(
                    'px-2.5 py-1 rounded-[3px] font-bold transition-colors cursor-pointer text-xs',
                    assignStatus === 'Draft'
                      ? 'bg-amber-500/20 text-amber-700 border border-amber-500/40 shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Draft
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Right: Review filters (hidden in detail view since only submission table shown) */}
        {activeTab === 'review' && !detailHW && (
          <div className="flex items-center gap-2 shrink-0">
            <VFSearchBar
              size="sm"
              className="w-48"
              placeholder="Search homework..."
              showShortcut={false}
              value={reviewSearch}
              onSearch={setReviewSearch}
            />
            <VFSelect
              size="sm"
              wrapperClassName="w-auto min-w-[120px]"
              value={reviewStatusFilter}
              onChange={(e) => setReviewStatusFilter(String(e.target.value))}
              options={[
                { label: 'All Status', value: 'All' },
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
              Export
            </VFButton>
          </div>
        )}

        {/* Detail view right side: export submissions */}
        {activeTab === 'review' && detailHW && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono text-muted-foreground">
              {detailHW.class} · {detailHW.subject}
            </span>
            <VFButton
              size="sm"
              variant="outline"
              onClick={handleExport}
              className="h-8 px-2.5 text-xs font-bold rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              Export
            </VFButton>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════
          TAB 1 — ASSIGN (Rich-text editor + Assignment Settings)
          ══════════════════════════════════════════ */}
      {activeTab === 'assign' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5">
          {/* Assignment Settings Bar (visible when setting an Assignment) */}
          {assignKind === 'Assignment' && (
            <div className="px-3 py-2 rounded-[4px] bg-slate-50 border border-border flex flex-wrap items-center gap-3 shrink-0 text-xs">
              <span className="font-bold text-foreground uppercase tracking-wider text-[11px]">
                {isHindi ? 'असाइनमेंट सेटिंग्स' : 'Assignment Settings'}
              </span>
              <div className="h-4 w-[1px] bg-border/70 hidden sm:block" />
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-muted-foreground">
                  {isHindi ? 'अधिकतम अंक:' : 'Max Marks:'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={assignMaxMarks}
                  onChange={(e) => setAssignMaxMarks(e.target.value)}
                  className="h-7 w-16 px-2 rounded-[4px] border border-border bg-white font-mono text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-muted-foreground">
                  {isHindi ? 'सबमिशन:' : 'Submission:'}
                </span>
                <VFSelect
                  size="sm"
                  wrapperClassName="w-auto min-w-[170px]"
                  value={assignSubmissionType}
                  onChange={(e) => setAssignSubmissionType(String(e.target.value))}
                  options={[
                    { label: 'Digital PDF / Photo', value: 'Digital PDF / Photo' },
                    { label: 'Notebook (Offline)', value: 'Notebook (Offline)' },
                    { label: 'Worksheet / Sheet', value: 'Worksheet / Sheet' },
                    { label: 'Project / Chart', value: 'Project / Chart' },
                  ]}
                />
              </div>
            </div>
          )}

          {/* Rich Text Editor */}
          <VFCard className="bg-white border-border/80 flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar">
            {/* Toolbar */}
            <div className="flex items-center gap-0.5 px-3 py-2 border-b border-border/70 bg-slate-100 shrink-0">
              <span className="text-[10px] font-semibold text-muted-foreground mr-2 hidden sm:inline">Format</span>

              {[
                { icon: <Bold className="h-3.5 w-3.5" />, cmd: 'bold', title: 'Bold' },
                { icon: <Italic className="h-3.5 w-3.5" />, cmd: 'italic', title: 'Italic' },
              ].map((btn) => (
                <button
                  key={btn.cmd}
                  type="button"
                  title={btn.title}
                  onMouseDown={(e) => { e.preventDefault(); execFormat(btn.cmd); }}
                  className="p-1.5 rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {btn.icon}
                </button>
              ))}

              <div className="w-[1px] h-4 bg-border/70 mx-1" />

              <button type="button" title="Bullet list" onMouseDown={(e) => { e.preventDefault(); execFormat('insertUnorderedList'); }} className="p-1.5 rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-slate-200 transition-colors cursor-pointer">
                <List className="h-3.5 w-3.5" />
              </button>
              <button type="button" title="Numbered list" onMouseDown={(e) => { e.preventDefault(); execFormat('insertOrderedList'); }} className="p-1.5 rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-slate-200 transition-colors cursor-pointer">
                <FileText className="h-3.5 w-3.5" />
              </button>
              <button type="button" title="Quote" onMouseDown={(e) => { e.preventDefault(); execFormat('formatBlock', 'blockquote'); }} className="p-1.5 rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-slate-200 transition-colors cursor-pointer">
                <Quote className="h-3.5 w-3.5" />
              </button>

              <div className="w-[1px] h-4 bg-border/70 mx-1" />

              {['H1', 'H2', 'H3'].map((h) => (
                <button
                  key={h}
                  type="button"
                  title={`Heading ${h.slice(1)}`}
                  onMouseDown={(e) => { e.preventDefault(); execFormat('formatBlock', h.toLowerCase()); }}
                  className="px-1.5 py-1 text-[10px] font-black rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {h}
                </button>
              ))}

              <div className="w-[1px] h-4 bg-border/70 mx-1" />

              {/* File-picker attach (for manual pick) */}
              <label title="Attach photo" className="p-1.5 rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-slate-200 transition-colors cursor-pointer flex items-center gap-1">
                <Image className="h-3.5 w-3.5" />
                <span className="text-[10px] font-semibold hidden sm:inline">Photo</span>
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
                    };
                    reader.readAsDataURL(file);
                    e.target.value = '';
                  }}
                />
              </label>

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { if (editorRef.current) editorRef.current.innerHTML = ''; }}
                  className="text-[10px] font-semibold text-muted-foreground hover:text-rose-700 transition-colors cursor-pointer px-1.5"
                >
                  Clear
                </button>
                <VFButton
                  size="sm"
                  disabled={isSubmittingHW}
                  onClick={handleAssignHomework}
                  className="h-7 px-3 text-[11px] font-bold rounded-[4px] shadow-xs"
                  leftIcon={<Send className="h-3 w-3" />}
                >
                  {isSubmittingHW ? 'Saving...' : assignStatus === 'Published' ? 'Send' : 'Save Draft'}
                </VFButton>
              </div>
            </div>

            {/* Editable area */}
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              id="hw-editor"
              data-placeholder={isHindi
                ? 'यहाँ होमवर्क टाइप करें… क्वेश्चंस, निर्देश, या बोर्ड की फ़ोटो पेस्ट करें।'
                : 'Write homework here… questions, page refs, instructions. Paste a board photo directly.'}
              onPaste={handleEditorPaste}
              className={cn(
                'flex-1 min-h-0 overflow-y-auto p-4 text-sm text-foreground leading-relaxed focus:outline-none',
                '[&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-muted-foreground [&:empty]:before:pointer-events-none',
                '[&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_blockquote]:italic',
                '[&_h1]:text-lg [&_h1]:font-black [&_h1]:text-foreground [&_h1]:mb-1',
                '[&_h2]:text-base [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mb-1',
                '[&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-slate-700 [&_h3]:mb-1',
                '[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-0.5',
                '[&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-0.5',
                '[&_img]:max-w-full [&_img]:max-h-80 [&_img]:object-contain [&_img]:rounded-[4px] [&_img]:border [&_img]:border-border/70 [&_img]:mt-2 [&_img]:block'
              )}
            />

            <div className="px-4 py-2 border-t border-border/40 shrink-0 flex items-center gap-2 text-[10px] text-muted-foreground bg-slate-50">
              <span>💡</span>
              <span>Paste a photo of the blackboard directly (Ctrl+V) — it will embed inline. Use Bold for question numbers.</span>
            </div>
          </VFCard>
        </div>
      )}

      {/* ══════════════════════════════════════════
          TAB 2 — REVIEW: All classes homework table
          ══════════════════════════════════════════ */}
      {activeTab === 'review' && !detailHW && (
        <VFCard className="bg-white border-border/80 flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
          <VFTable className="w-full text-xs border-0 rounded-none" containerClassName="border-0 rounded-none flex-1 min-h-0 overflow-y-auto no-scrollbar">
            <VFTableHead className="bg-slate-100 sticky top-0 z-10">
              <VFTableRow>
                <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-28 text-center" align="center">Code</VFTableHeaderCell>
                <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground">Homework</VFTableHeaderCell>
                <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-24 text-center" align="center">Class</VFTableHeaderCell>
                <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-28 text-center" align="center">Due</VFTableHeaderCell>
                <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-36 text-center" align="center">Submitted</VFTableHeaderCell>
                <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-24 text-center" align="center">Status</VFTableHeaderCell>
                <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-20 text-center" align="center">Action</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {filteredHomework.length === 0 ? (
                <VFTableRow>
                  <VFTableCell colSpan={7} className="py-12 text-center text-muted-foreground text-xs">
                    No assignments found.
                  </VFTableCell>
                </VFTableRow>
              ) : (
                filteredHomework.map((hw) => {
                  const pct = hw.totalStudents > 0 ? Math.round((hw.submitted / hw.totalStudents) * 100) : 0;
                  return (
                    <VFTableRow key={hw.id} className="hover:bg-slate-100 transition-colors">
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <span className="font-mono font-bold text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-[2px] border border-border/50">
                          {hw.code}
                        </span>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <p className="font-bold text-foreground text-xs leading-tight max-w-[180px] sm:max-w-[240px] truncate" title={hw.title}>{hw.title}</p>
                          <VFBadge
                            variant={hw.kind === 'Assignment' ? 'warning' : 'outline'}
                            className="text-[10px] px-1.5 py-0 rounded-[3px] shrink-0"
                          >
                            {hw.kind === 'Assignment' ? `${hw.kind} · ${hw.maxMarks}m` : hw.kind}
                          </VFBadge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[200px] sm:max-w-[260px] truncate">{hw.subject}</p>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <span className="font-bold text-xs text-foreground">{hw.class}</span>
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
                          className="text-[10px] font-bold"
                        >
                          {hw.status}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-center" align="center">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 border-border hover:border-slate-400 rounded-[4px]"
                            title={isHindi ? 'असाइनमेंट देखें' : 'View Homework Details'}
                            aria-label={isHindi ? 'असाइनमेंट देखें' : 'View Homework Details'}
                            onClick={() => setDetailHW(hw)}
                          >
                            <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                          </VFButton>
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 border-border hover:border-rose-300 hover:bg-rose-50 rounded-[4px]"
                            title={isHindi ? 'असाइनमेंट हटाएं' : 'Remove Homework'}
                            aria-label={isHindi ? 'असाइनमेंट हटाएं' : 'Remove Homework'}
                            onClick={() => setDeleteTargetHW(hw)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </VFButton>
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })
              )}
            </VFTableBody>
          </VFTable>
        </VFCard>
      )}

      {/* ══════════════════════════════════════════
          TAB 2 — DETAIL: Student submission view
          ══════════════════════════════════════════ */}
      {activeTab === 'review' && detailHW && (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {/* Summary stats */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {(() => {
              const subs = detailSubmissions;
              const submitted = subs.filter((s) => s.status === 'Submitted').length;
              const late = subs.filter((s) => s.status === 'Late').length;
              const pending = subs.filter((s) => s.status === 'Pending').length;
              const total = subs.length > 0 ? subs.length : detailHW.totalStudents;
              const pct = total > 0 ? Math.round(((submitted + late) / total) * 100) : 0;
              return (
                <>
                  <div className="flex-1 min-w-[180px] p-3 rounded-[4px] bg-white border border-border/80 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-muted-foreground font-semibold">Total Students</p>
                      <p className="text-xl font-black text-foreground font-mono">{total}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground font-semibold">Turn-in Rate</p>
                      <p className={cn('text-xl font-black font-mono', pct >= 80 ? 'text-emerald-700' : pct >= 50 ? 'text-amber-700' : 'text-rose-700')}>{pct}%</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-[4px] bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <div>
                      <p className="text-[10px] text-muted-foreground">Submitted</p>
                      <p className="text-base font-black text-emerald-700 font-mono">{submitted}</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-[4px] bg-amber-500/10 border border-amber-500/30 flex items-center gap-2">
                    <Clock className="h-4 w-4 text-amber-700" />
                    <div>
                      <p className="text-[10px] text-muted-foreground">Late</p>
                      <p className="text-base font-black text-amber-700 font-mono">{late}</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-[4px] bg-rose-500/10 border border-rose-500/30 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-rose-700" />
                    <div>
                      <p className="text-[10px] text-muted-foreground">Pending</p>
                      <p className="text-base font-black text-rose-700 font-mono">{pending}</p>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {detailHW.instructions && (
            <div className="p-3 rounded-[4px] bg-white border border-border/80 text-xs space-y-1 shrink-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Assignment Instructions</p>
              <div
                className="text-foreground leading-relaxed [&_img]:max-h-48 [&_img]:rounded-[4px] [&_img]:mt-1"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(detailHW.instructions) }}
              />
            </div>
          )}

          {/* Student table */}
          <VFCard className="bg-white border-border/80 flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 overflow-auto">
            <VFTable className="w-full text-xs border-0 rounded-none" containerClassName="border-0 rounded-none flex-1 min-h-0">
              <VFTableHead className="bg-slate-100 sticky top-0 z-10">
                <VFTableRow>
                  <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-16 text-center" align="center">Roll</VFTableHeaderCell>
                  <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground">Student</VFTableHeaderCell>
                  <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground w-44">Submitted At</VFTableHeaderCell>
                  <VFTableHeaderCell className="py-2.5 px-3 text-xs font-bold text-muted-foreground">File</VFTableHeaderCell>
                  <VFTableHeaderCell className="py-2.5 px-4 text-xs font-bold text-muted-foreground w-24 text-center" align="center">Status</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {detailSubmissions.length === 0 ? (
                  <VFTableRow>
                    <VFTableCell colSpan={5} className="py-12 text-center text-muted-foreground text-xs">
                      No submission data available.
                    </VFTableCell>
                  </VFTableRow>
                ) : (
                  detailSubmissions.map((s) => (
                    <VFTableRow key={s.roll} className="hover:bg-slate-100 whitespace-nowrap">
                      <VFTableCell className="py-2.5 px-3 font-mono font-bold text-muted-foreground text-xs text-center" align="center">{s.roll}</VFTableCell>
                      <VFTableCell className="py-2.5 px-3 font-bold text-foreground text-xs max-w-[180px] truncate" title={s.name}>{s.name}</VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-xs font-mono text-muted-foreground">
                        {s.status === 'Pending'
                          ? <span className="text-rose-700 flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Not submitted</span>
                          : <span className="flex items-center gap-1"><Clock className="h-3 w-3 text-slate-500" /> {s.submittedAt}</span>
                        }
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-3 text-xs max-w-[180px] truncate" title={s.file}>
                        {s.file === '—'
                          ? <span className="text-muted-foreground">—</span>
                          : <span className="flex items-center gap-1 text-slate-700 font-mono truncate"><FileText className="h-3 w-3 shrink-0 text-slate-500" /> <span className="truncate">{s.file}</span></span>
                        }
                      </VFTableCell>
                      <VFTableCell className="py-2.5 px-4 text-center" align="center">
                        <VFBadge
                          variant={s.status === 'Submitted' ? 'success' : s.status === 'Late' ? 'warning' : 'danger'}
                          className="text-[10px] font-bold"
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
            ? (isHindi
                ? `क्या आप वाकई "${deleteTargetHW.title}" को हटाना चाहते हैं?`
                : `Are you sure you want to remove "${deleteTargetHW.title}"?`)
            : ''
        }
        confirmLabel={isHindi ? 'हटाएं' : 'Remove'}
        cancelLabel={isHindi ? 'रद्द करें' : 'Cancel'}
      />
    </VFPageContainer>
  );
}
