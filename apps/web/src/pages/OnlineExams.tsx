import {
  type Dispatch,
  type FormEvent,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import { splitClassSection } from '@vidyafloww/utils';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCardContent,
  VFCardHeader,
  VFCardTitle,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  Edit2,
  Eye,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Target,
  Trash2,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useOptionalViewParam } from '../lib/useOptionalViewParam';
import { ROLES, getEffectiveRoles, type Role } from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '../components/common/UnsavedChangesDialog';
import { useGlobalStore } from '../stores/globalStore';

type ExamStatus = 'draft' | 'published' | 'released';
type DifficultyLevel = 'easy' | 'medium' | 'hard';
type BloomLevel = 'remember' | 'understand' | 'apply' | 'analyze' | 'evaluate' | 'create';

export interface AuthorQuestion {
  prompt: string;
  choices: string[];
  correct: number;
}

export interface QuestionBankItem {
  id: string;
  subject: string;
  class_section: string;
  topic: string;
  learning_outcome: string;
  difficulty: DifficultyLevel;
  bloom_level: BloomLevel;
  prompt: string;
  choices: string[];
  correct: number;
  marks: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface QuestionBankResponse {
  results?: QuestionBankItem[];
  data?: QuestionBankItem[];
  subjects?: string[];
  class_sections?: string[];
  difficulty_counts?: Partial<Record<DifficultyLevel, number>>;
  mapped_outcomes_count?: number;
}

interface QuestionBankPayload {
  subject: string;
  class_section: string;
  topic: string;
  learning_outcome: string;
  difficulty: DifficultyLevel;
  bloom_level: BloomLevel;
  prompt: string;
  choices: string[];
  correct: number;
  marks: number;
}

export interface StudentQuestion {
  prompt: string;
  choices: string[];
}

export interface ExamAttemptSummary {
  student_name: string;
  score: number;
  submitted_at: string;
}

export interface StudentAttempt {
  deadline: string;
  submitted_at: string | null;
  score: number | null;
  questions: StudentQuestion[];
  answers: number[];
}

export interface OnlineExam {
  id: string | number;
  title: string;
  class_section: string;
  duration_minutes: number;
  status: ExamStatus;
  questions?: AuthorQuestion[];
  attempts?: ExamAttemptSummary[];
  attempt?: StudentAttempt | null;
}

interface CreateExamPayload {
  title: string;
  class_section: string;
  duration_minutes: number;
  questions: AuthorQuestion[];
}

export type TranslateFn = (en: string, hi: string) => string;
type StatusFilter = 'all' | ExamStatus;

const ONLINE_EXAMS_URL = '/examinations/online/';
const QUESTION_BANK_URL = '/examinations/question-bank/';
const QUIZ_PREFIX = '[Quiz] ';

function isQuizItem(exam: OnlineExam): boolean {
  const title = (exam.title || '').trim();
  return (
    title.toLowerCase().startsWith('[quiz]') ||
    /\bquiz\b/i.test(title) ||
    exam.duration_minutes <= 20
  );
}

function formatAssessmentTitle(title: string): string {
  return (title || '').replace(/^\[quiz\]\s*/i, '').trim();
}
const AUTHOR_ROLES = new Set<string>([
  ROLES.TEACHER,
  ROLES.SCHOOL_ADMIN,
  ROLES.SCHOOL_EXECUTIVE,
  ROLES.PLATFORM_ADMIN,
  ROLES.PLATFORM_EXECUTIVE,
]);

const DIFFICULTY_LEVELS: DifficultyLevel[] = ['easy', 'medium', 'hard'];
const BLOOM_LEVELS: BloomLevel[] = [
  'remember',
  'understand',
  'apply',
  'analyze',
  'evaluate',
  'create',
];

function getDifficultyBadgeVariant(
  difficulty: DifficultyLevel,
): 'success' | 'warning' | 'danger' | 'default' {
  if (difficulty === 'easy') return 'success';
  if (difficulty === 'medium') return 'warning';
  if (difficulty === 'hard') return 'danger';
  return 'default';
}

function getDifficultyLabel(difficulty: DifficultyLevel, tr: TranslateFn): string {
  if (difficulty === 'easy') return tr('Easy', 'सरल');
  if (difficulty === 'medium') return tr('Medium', 'मध्यम');
  if (difficulty === 'hard') return tr('Hard', 'कठिन');
  return difficulty;
}

function getBloomLabel(level: BloomLevel, tr: TranslateFn): string {
  switch (level) {
    case 'remember':
      return tr('Remember', 'स्मरण');
    case 'understand':
      return tr('Understand', 'समझ');
    case 'apply':
      return tr('Apply', 'अनुप्रयोग');
    case 'analyze':
      return tr('Analyze', 'विश्लेषण');
    case 'evaluate':
      return tr('Evaluate', 'मूल्यांकन');
    case 'create':
      return tr('Create', 'सृजन');
    default:
      return level;
  }
}

function formatApiError(error: unknown, tr: TranslateFn, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return tr(
        'You do not have permission to perform this action.',
        'आपको यह कार्य करने की अनुमति नहीं है।',
      );
    }
    const fieldMessages = error.errors
      ? Object.entries(error.errors)
          .flatMap(([key, val]) => {
            const msgs = Array.isArray(val) ? val : [String(val)];
            return msgs.filter(Boolean).map((m) => (key === 'non_field_errors' ? m : `${key}: ${m}`));
          })
          .join(' · ')
      : '';
    const base =
      error.message && error.message !== 'An API error occurred.' ? error.message : '';
    if (base && fieldMessages) return `${base} (${fieldMessages})`;
    if (fieldMessages) return fieldMessages;
    if (base) return base;
  } else if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function formatDateTime(iso: string | null | undefined, lang: 'en' | 'hi'): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRemaining(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

function getStatusBadgeVariant(
  status: ExamStatus,
): 'default' | 'warning' | 'success' | 'info' {
  if (status === 'draft') return 'warning';
  if (status === 'published') return 'info';
  if (status === 'released') return 'success';
  return 'default';
}

function getStatusLabel(status: ExamStatus, tr: TranslateFn): string {
  if (status === 'draft') return tr('Draft', 'ड्राफ्ट');
  if (status === 'published') return tr('Published', 'प्रकाशित');
  if (status === 'released') return tr('Released', 'परिणाम जारी');
  return status;
}

function createEmptyQuestion(): AuthorQuestion {
  return {
    prompt: '',
    choices: ['', '', '', ''],
    correct: 0,
  };
}

function normalizeAnswers(attempt: StudentAttempt): number[] {
  const len = attempt.questions.length;
  return Array.from({ length: len }, (_, idx) => {
    const val = attempt.answers?.[idx];
    return typeof val === 'number' && Number.isInteger(val) ? val : -1;
  });
}

export default function OnlineExams() {
  const { lang } = useTranslation();
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const role = membership?.user_type ?? currentUser?.user_type ?? '';
  const scopeKey = [
    membership?.tenant_id,
    membership?.school_id,
    membership?.id,
    branch,
    effectiveRoles.join(','),
    role,
  ].join('/');

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <p className="text-sm text-muted-foreground">
          {lang === 'hi'
            ? 'ऑनलाइन टेस्ट और क्विज़ देखने के लिए कृपया एक विद्यालय चुनें।'
            : 'Please select a school to view tests and quizzes.'}
        </p>
      </VFPageContainer>
    );
  }

  return (
    <OnlineExamsWorkspace
      key={scopeKey}
      role={role}
      effectiveRoles={effectiveRoles}
      scopeKey={scopeKey}
    />
  );
}

function OnlineExamsWorkspace({
  role,
  effectiveRoles,
  scopeKey,
}: {
  role: string;
  effectiveRoles: Role[];
  scopeKey: string;
}) {
  const { lang } = useTranslation();
  const tr = useCallback<TranslateFn>((en, hi) => (lang === 'hi' ? hi : en), [lang]);

  const isAuthor = effectiveRoles.some((r) => AUTHOR_ROLES.has(r)) || AUTHOR_ROLES.has(role);
  const isStudent = effectiveRoles.includes(ROLES.STUDENT) || role === ROLES.STUDENT;
  const { view: urlView, setView: pushUrlView } = useOptionalViewParam();
  const activeView: 'exams' | 'question-bank' = urlView === 'question-bank' ? 'question-bank' : 'exams';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [kindFilter] = useState<'all' | 'test' | 'quiz'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [composerKind, setComposerKind] = useState<'test' | 'quiz'>('test');
  const [composerTitle, setComposerTitle] = useState('');
  const [composerClassSection, setComposerClassSection] = useState('');
  const [composerDuration, setComposerDuration] = useState('30');
  const [composerQuestions, setComposerQuestions] = useState<AuthorQuestion[]>(() => [
    createEmptyQuestion(),
  ]);
  const [reviewExamId, setReviewExamId] = useState<string | null>(null);
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingLifecycleConfirm, setPendingLifecycleConfirm] = useState<{
    exam: OnlineExam;
    action: 'publish' | 'release';
  } | null>(null);

  const resetComposer = useCallback(() => {
    setComposerTitle('');
    setComposerClassSection('');
    setComposerDuration('30');
    setComposerQuestions([createEmptyQuestion()]);
  }, []);

  const examsQuery = useQuery({
    queryKey: [ONLINE_EXAMS_URL, scopeKey],
    gcTime: 0,
    queryFn: async ({ signal }) =>
      extractApiList<OnlineExam>(await apiClient.get(ONLINE_EXAMS_URL, { signal })),
  });

  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data]);

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((exam) => {
      if (statusFilter !== 'all' && exam.status !== statusFilter) return false;
      const isQuiz = isQuizItem(exam);
      if (kindFilter === 'quiz' && !isQuiz) return false;
      if (kindFilter === 'test' && isQuiz) return false;
      if (!q) return true;
      return (
        exam.title.toLowerCase().includes(q) ||
        exam.class_section.toLowerCase().includes(q)
      );
    });
  }, [exams, search, statusFilter, kindFilter]);

  const stats = useMemo(() => {
    const total = exams.length;
    const tests = exams.filter((e) => !isQuizItem(e)).length;
    const quizzes = exams.filter((e) => isQuizItem(e)).length;
    const draft = exams.filter((e) => e.status === 'draft').length;
    const published = exams.filter((e) => e.status === 'published').length;
    const released = exams.filter((e) => e.status === 'released').length;
    const completedByStudent = exams.filter((e) => Boolean(e.attempt?.submitted_at)).length;
    return { total, tests, quizzes, draft, published, released, completedByStudent };
  }, [exams]);

  const createMutation = useMutation({
    mutationFn: async (payload: CreateExamPayload) => {
      const res = await apiClient.post(ONLINE_EXAMS_URL, payload);
      return res.data;
    },
    onSuccess: async () => {
      setActionError(null);
      setShowCreateForm(false);
      resetComposer();
      await examsQuery.refetch();
      showToast({ type: 'success', title: tr('Online exam created.', 'ऑनलाइन परीक्षा बनाई गई।') });
    },
    onError: (err) => {
      setActionError(
        formatApiError(err, tr, tr('Failed to create exam.', 'परीक्षा बनाने में विफल।')),
      );
    },
  });

  const lifecycleMutation = useMutation({
    mutationFn: async ({
      examId,
      action,
    }: {
      examId: string | number;
      action: 'publish' | 'release' | 'start';
    }) => {
      const res = await apiClient.post(`${ONLINE_EXAMS_URL}${examId}/${action}/`, {});
      return { data: res.data, examId: String(examId), action };
    },
    onSuccess: async ({ examId, action }) => {
      setActionError(null);
      await examsQuery.refetch();
      if (action === 'publish') {
        showToast({ type: 'success', title: tr('Exam published to students.', 'परीक्षा विद्यार्थियों के लिए प्रकाशित हुई।') });
      } else if (action === 'release') {
        showToast({ type: 'success', title: tr('Results released.', 'परिणाम जारी किए गए।') });
      } else if (action === 'start') {
        setActiveExamId(examId);
        showToast({ type: 'success', title: tr('Exam started. Timer is running.', 'परीक्षा शुरू हो गई है। टाइमर चालू है।') });
      }
    },
    onError: (err) => {
      setActionError(
        formatApiError(err, tr, tr('Action failed.', 'कार्य विफल रहा।')),
      );
    },
  });

  const activeStudentExam = useMemo(() => {
    if (!isStudent || !activeExamId) return null;
    const found = exams.find((e) => String(e.id) === activeExamId);
    if (!found || !found.attempt || found.attempt.submitted_at) return null;
    return found;
  }, [isStudent, activeExamId, exams]);

  const reviewExam = useMemo(() => {
    if (!isAuthor || !reviewExamId) return null;
    return exams.find((e) => String(e.id) === reviewExamId) ?? null;
  }, [isAuthor, reviewExamId, exams]);

  if (!isAuthor && !isStudent) {
    return (
      <VFPageContainer>
        <VFEmptyState
          title={tr('Access Restricted', 'पहुँच सीमित')}
          description={tr(
            'Online tests and quizzes are available to staff, school administrators, and students.',
            'ऑनलाइन टेस्ट व क्विज़ केवल स्टाफ, स्कूल प्रशासक और विद्यार्थियों के लिए उपलब्ध हैं।',
          )}
        />
      </VFPageContainer>
    );
  }

  if (isAuthor && activeView === 'question-bank') {
    return (
      <VFPageContainer>
        <QuestionBankPanel
          scopeKey={scopeKey}
          tr={tr}
          onSendToComposer={(items) => {
            const mapped: AuthorQuestion[] = items.map((item) => ({
              prompt: item.prompt,
              choices: [...item.choices],
              correct: item.correct,
            }));
            if (mapped.length === 0) return;
            setComposerQuestions((prev) => {
              const kept = prev.filter((q) => q.prompt.trim() !== '');
              return [...kept, ...mapped];
            });
            setShowCreateForm(true);
            pushUrlView('/online-exams', 'exams');
          }}
        />
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          {!(isStudent && activeStudentExam && activeStudentExam.attempt) && (
            <VFTabs
              variant="pills"
              activeTabId={statusFilter}
              onTabChange={(id) => setStatusFilter(id as StatusFilter)}
              items={[
                {
                  id: 'all',
                  label: tr('All', 'सभी'),
                  badge: exams.length,
                },
                ...(isAuthor
                  ? [
                      {
                        id: 'draft',
                        label: tr('Draft', 'ड्राफ्ट'),
                        badge: stats.draft,
                      },
                    ]
                  : []),
                {
                  id: 'published',
                  label: tr('Published', 'प्रकाशित'),
                  badge: stats.published,
                },
                {
                  id: 'released',
                  label: tr('Released', 'जारी'),
                  badge: stats.released,
                },
              ]}
            />
          )}
          <div className="w-full sm:w-64">
            <VFSearchBar
              size="sm"
              showShortcut={false}
              value={search}
              onChange={(val) => setSearch(val)}
              onSearch={(val) => setSearch(val)}
              placeholder={tr('Search by title or class...', 'शीर्षक या कक्षा से खोजें...')}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            isLoading={examsQuery.isFetching}
            onClick={() => {
              void examsQuery.refetch();
            }}
          >
            {tr('Refresh', 'रीफ्रेश')}
          </VFButton>
          {isAuthor && (
            <VFButton
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setShowCreateForm(true);
                setReviewExamId(null);
                setActionError(null);
              }}
            >
              {tr('Create New', 'नया बनाएँ')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      {actionError && (
        <div
          role="alert"
          className="shrink-0 rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      {examsQuery.isError && (
        <div
          role="alert"
          className="shrink-0 rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {formatApiError(
            examsQuery.error,
            tr,
            tr('Could not load online exams.', 'ऑनलाइन परीक्षाएँ लोड नहीं हो सकीं।'),
          )}
        </div>
      )}

      {/* Student Active Timed Exam Taker */}
      {isStudent && activeStudentExam && activeStudentExam.attempt ? (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
          <StudentExamTaker
            key={`${activeStudentExam.id}:${activeStudentExam.attempt.deadline}`}
            exam={activeStudentExam}
            attempt={activeStudentExam.attempt}
            lang={lang}
            tr={tr}
            onRefetch={async () => {
              await examsQuery.refetch();
            }}
            onClose={() => setActiveExamId(null)}
          />
        </div>
      ) : (
        /* Tests & Quizzes Catalog */
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <VFCard className="flex-1 min-h-0" bodyClassName="flex-1 min-h-0 flex flex-col overflow-hidden">
            <VFCardContent className="flex-1 min-h-0 flex flex-col overflow-hidden space-y-3">
              {examsQuery.isLoading ? (
                <VFLoadingTable rows={4} cols={5} />
              ) : filteredExams.length === 0 ? (
                <VFEmptyState
                  compact
                  title={tr('No tests or quizzes found', 'कोई टेस्ट या क्विज़ नहीं मिला')}
                  description={
                    isAuthor
                      ? tr(
                          'Create a new timed test or quiz to get started.',
                          'शुरू करने के लिए एक नया टेस्ट या क्विज़ बनाएँ।',
                        )
                      : tr(
                          'No published tests or quizzes match your filter.',
                          'आपके फ़िल्टर से मेल खाने वाला कोई टेस्ट या क्विज़ नहीं है।',
                        )
                  }
                  primaryAction={
                    isAuthor
                      ? {
                          label: tr('Create New', 'नया बनाएँ'),
                          onClick: () => setShowCreateForm(true),
                        }
                      : undefined
                  }
                />
              ) : (
                <VFTable containerClassName="flex-1 min-h-0">
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Title', 'शीर्षक')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="center">{tr('Class', 'कक्षा')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="center">{tr('Section', 'सेक्शन')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Duration', 'अवधि')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                      <VFTableHeaderCell>
                        {isAuthor
                          ? tr('Questions / Attempts', 'प्रश्न / प्रयास')
                          : tr('Attempt & Score', 'प्रयास और अंक')}
                      </VFTableHeaderCell>
                      <VFTableHeaderCell align="right">
                        {tr('Actions', 'कार्य')}
                      </VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                      <VFTableBody>
                        {filteredExams.map((exam) => {
                          const examIdStr = String(exam.id);
                          const isMutatingThis =
                            lifecycleMutation.isPending &&
                            String(lifecycleMutation.variables?.examId) === examIdStr;

                          const attempt = exam.attempt ?? null;
                          const questionCount =
                            exam.questions?.length ?? attempt?.questions?.length ?? 0;

                          return (
                            <VFTableRow key={examIdStr}>
                              <VFTableCell className="font-semibold text-foreground">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span>{formatAssessmentTitle(exam.title)}</span>
                                  <VFBadge
                                    variant={isQuizItem(exam) ? 'warning' : 'outline'}
                                    className="text-[10px] px-1.5 py-0.5 rounded-[3px]"
                                  >
                                    {isQuizItem(exam) ? tr('Quiz', 'क्विज़') : tr('Test', 'टेस्ट')}
                                  </VFBadge>
                                </div>
                              </VFTableCell>
                              <VFTableCell align="center" className="text-xs font-medium text-foreground">
                                {splitClassSection(exam.class_section).className}
                              </VFTableCell>
                              <VFTableCell align="center" className="text-xs text-muted-foreground">
                                {splitClassSection(exam.class_section).section}
                              </VFTableCell>
                              <VFTableCell>
                                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                  <Clock className="h-3.5 w-3.5" />
                                  {exam.duration_minutes} {tr('min', 'मिनट')}
                                </span>
                              </VFTableCell>
                              <VFTableCell>
                                <VFBadge variant={getStatusBadgeVariant(exam.status)}>
                                  {getStatusLabel(exam.status, tr)}
                                </VFBadge>
                              </VFTableCell>
                              <VFTableCell>
                                {isAuthor ? (
                                  <span className="text-xs text-muted-foreground">
                                    {exam.questions?.length ?? 0} {tr('Q', 'प्र')} ·{' '}
                                    {exam.attempts?.length ?? 0} {tr('attempts', 'प्रयास')}
                                  </span>
                                ) : attempt ? (
                                  attempt.submitted_at ? (
                                    <div className="flex flex-col gap-0.5">
                                      <span className="text-xs font-medium text-primary">
                                        {tr('Submitted', 'जमा किया गया')}:{' '}
                                        {formatDateTime(attempt.submitted_at, lang)}
                                      </span>
                                      {exam.status === 'released' && attempt.score !== null ? (
                                        <span className="text-xs font-bold text-foreground">
                                          {tr('Score', 'अंक')}: {attempt.score}
                                          {questionCount > 0 ? ` / ${questionCount}` : ''}
                                        </span>
                                      ) : (
                                        <span className="text-xs text-muted-foreground">
                                          {tr('Awaiting result release', 'परिणाम जारी होने की प्रतीक्षा')}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <VFBadge variant="warning">
                                      {tr('In Progress', 'प्रगति पर')}
                                    </VFBadge>
                                  )
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    {tr('Not started', 'शुरू नहीं हुई')}
                                  </span>
                                )}
                              </VFTableCell>
                              <VFTableCell align="right">
                                <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                                  {isAuthor && (
                                    <>
                                      {exam.status === 'draft' && (
                                        <VFButton
                                          size="sm"
                                          variant="primary"
                                          isLoading={isMutatingThis}
                                          onClick={() =>
                                            setPendingLifecycleConfirm({
                                              exam,
                                              action: 'publish',
                                            })
                                          }
                                        >
                                          {tr('Publish', 'प्रकाशित करें')}
                                        </VFButton>
                                      )}
                                      {exam.status === 'published' && (
                                        <VFButton
                                          size="sm"
                                          variant="success"
                                          isLoading={isMutatingThis}
                                          onClick={() =>
                                            setPendingLifecycleConfirm({
                                              exam,
                                              action: 'release',
                                            })
                                          }
                                        >
                                          {tr('Release Results', 'परिणाम जारी करें')}
                                        </VFButton>
                                      )}
                                      <VFButton
                                        size="sm"
                                        variant="outline"
                                        leftIcon={<Eye className="h-3.5 w-3.5" />}
                                        onClick={() =>
                                          setReviewExamId((prev) =>
                                            prev === examIdStr ? null : examIdStr,
                                          )
                                        }
                                      >
                                        {reviewExamId === examIdStr
                                          ? tr('Hide', 'छिपाएँ')
                                          : tr('Review', 'समीक्षा')}
                                      </VFButton>
                                    </>
                                  )}

                                  {isStudent && (
                                    <>
                                      {!attempt && exam.status === 'published' && (
                                        <VFButton
                                          size="sm"
                                          variant="primary"
                                          leftIcon={<Play className="h-3.5 w-3.5" />}
                                          isLoading={isMutatingThis}
                                          onClick={() =>
                                            lifecycleMutation.mutate({
                                              examId: exam.id,
                                              action: 'start',
                                            })
                                          }
                                        >
                                          {tr('Start Exam', 'परीक्षा शुरू करें')}
                                        </VFButton>
                                      )}
                                      {attempt && !attempt.submitted_at && (
                                        <VFButton
                                          size="sm"
                                          variant="primary"
                                          leftIcon={<Play className="h-3.5 w-3.5" />}
                                          onClick={() => setActiveExamId(examIdStr)}
                                        >
                                          {activeExamId === examIdStr
                                            ? tr('Taking Now', 'जारी है')
                                            : tr('Resume Exam', 'परीक्षा जारी रखें')}
                                        </VFButton>
                                      )}
                                      {attempt?.submitted_at && (
                                        <VFBadge variant="success">
                                          {tr('Completed', 'पूर्ण')}
                                        </VFBadge>
                                      )}
                                    </>
                                  )}
                                </div>
                              </VFTableCell>
                            </VFTableRow>
                          );
                        })}
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCardContent>
              </VFCard>
            </div>
          )}

          {/* Author Create Test / Quiz Drawer */}
          <CreateExamForm
            isOpen={isAuthor && showCreateForm}
            tr={tr}
            kind={composerKind}
            onKindChange={(k) => {
              setComposerKind(k);
              setComposerDuration(k === 'quiz' ? '15' : '30');
            }}
            title={composerTitle}
            classSection={composerClassSection}
            durationMinutes={composerDuration}
            questions={composerQuestions}
            onTitleChange={setComposerTitle}
            onClassSectionChange={setComposerClassSection}
            onDurationChange={setComposerDuration}
            onQuestionsChange={setComposerQuestions}
            isSubmitting={createMutation.isPending}
            onSubmit={(payload) => createMutation.mutate(payload)}
            onCancel={() => setShowCreateForm(false)}
          />

          {/* Author Review Questions & Attempts Drawer */}
          <AuthorReviewPanel
            isOpen={isAuthor && Boolean(reviewExam)}
            exam={reviewExam}
            lang={lang}
            tr={tr}
            onClose={() => setReviewExamId(null)}
          />

          {/* Publish / Release Results Confirmation Dialog */}
          <VFConfirmDialog
            isOpen={Boolean(pendingLifecycleConfirm)}
            onClose={() => {
              if (!lifecycleMutation.isPending) {
                setPendingLifecycleConfirm(null);
              }
            }}
            onConfirm={() => {
              if (!pendingLifecycleConfirm) return;
              lifecycleMutation.mutate(
                {
                  examId: pendingLifecycleConfirm.exam.id,
                  action: pendingLifecycleConfirm.action,
                },
                {
                  onSettled: () => setPendingLifecycleConfirm(null),
                },
              );
            }}
            variant={pendingLifecycleConfirm?.action === 'release' ? 'warning' : 'primary'}
            isLoading={lifecycleMutation.isPending}
            title={
              pendingLifecycleConfirm?.action === 'release'
                ? tr('Release Exam Results?', 'परीक्षा परिणाम जारी करें?')
                : tr('Publish Exam?', 'परीक्षा प्रकाशित करें?')
            }
            description={
              pendingLifecycleConfirm
                ? pendingLifecycleConfirm.action === 'release'
                  ? tr(
                      `Releasing results for "${formatAssessmentTitle(pendingLifecycleConfirm.exam.title)}" will immediately reveal scores to students.`,
                      `"${formatAssessmentTitle(pendingLifecycleConfirm.exam.title)}" के परिणाम जारी करने से विद्यार्थियों को तुरंत अंक दिखाई देंगे।`,
                    )
                  : tr(
                      `Publishing "${formatAssessmentTitle(pendingLifecycleConfirm.exam.title)}" will make it visible and startable for ${pendingLifecycleConfirm.exam.class_section}.`,
                      `"${formatAssessmentTitle(pendingLifecycleConfirm.exam.title)}" प्रकाशित करने से यह ${pendingLifecycleConfirm.exam.class_section} के विद्यार्थियों के लिए उपलब्ध हो जाएगी।`,
                    )
                : ''
            }
            confirmLabel={
              pendingLifecycleConfirm?.action === 'release'
                ? tr('Release Results', 'परिणाम जारी करें')
                : tr('Publish', 'प्रकाशित करें')
            }
            cancelLabel={tr('Cancel', 'रद्द करें')}
          />
    </VFPageContainer>
  );
}

function CreateExamForm({
  isOpen,
  tr,
  kind,
  onKindChange,
  title,
  classSection,
  durationMinutes,
  questions,
  onTitleChange,
  onClassSectionChange,
  onDurationChange,
  onQuestionsChange,
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  isOpen: boolean;
  tr: TranslateFn;
  kind: 'test' | 'quiz';
  onKindChange: (val: 'test' | 'quiz') => void;
  title: string;
  classSection: string;
  durationMinutes: string;
  questions: AuthorQuestion[];
  onTitleChange: (val: string) => void;
  onClassSectionChange: (val: string) => void;
  onDurationChange: (val: string) => void;
  onQuestionsChange: Dispatch<SetStateAction<AuthorQuestion[]>>;
  isSubmitting: boolean;
  onSubmit: (payload: CreateExamPayload) => void;
  onCancel: () => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);

  const updateQuestion = (qIdx: number, updater: (q: AuthorQuestion) => AuthorQuestion) => {
    onQuestionsChange((prev) => prev.map((q, idx) => (idx === qIdx ? updater(q) : q)));
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedClass = classSection.trim();
    const parsedDuration = Number(durationMinutes);

    if (!trimmedTitle) {
      setFormError(tr('Exam title is required.', 'परीक्षा शीर्षक आवश्यक है।'));
      return;
    }
    if (!trimmedClass) {
      setFormError(tr('Class / Section is required.', 'कक्षा / वर्ग आवश्यक है।'));
      return;
    }
    if (!Number.isInteger(parsedDuration) || parsedDuration <= 0) {
      setFormError(
        tr(
          'Duration must be a positive whole number of minutes.',
          'अवधि मिनटों में एक धनात्मक पूर्णांक होनी चाहिए।',
        ),
      );
      return;
    }
    if (questions.length === 0) {
      setFormError(tr('Add at least one question.', 'कम से कम एक प्रश्न जोड़ें।'));
      return;
    }

    const cleanedQuestions: AuthorQuestion[] = [];
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      const prompt = q.prompt.trim();
      const choices = q.choices.map((c) => c.trim());
      if (!prompt) {
        setFormError(
          tr(`Question ${i + 1} prompt is required.`, `प्रश्न ${i + 1} का विवरण आवश्यक है।`),
        );
        return;
      }
      if (choices.length < 2 || choices.some((c) => !c)) {
        setFormError(
          tr(
            `Question ${i + 1} must have at least 2 non-empty choices.`,
            `प्रश्न ${i + 1} में कम से कम 2 गैर-रिक्त विकल्प होने चाहिए।`,
          ),
        );
        return;
      }
      if (q.correct < 0 || q.correct >= choices.length) {
        setFormError(
          tr(
            `Select a valid correct choice for Question ${i + 1}.`,
            `प्रश्न ${i + 1} के लिए सही उत्तर चुनें।`,
          ),
        );
        return;
      }
      cleanedQuestions.push({ prompt, choices, correct: q.correct });
    }

    setFormError(null);
    const finalTitle =
      kind === 'quiz' && !trimmedTitle.toLowerCase().startsWith('[quiz]')
        ? `${QUIZ_PREFIX}${trimmedTitle}`
        : trimmedTitle;
    onSubmit({
      title: finalTitle,
      class_section: trimmedClass,
      duration_minutes: parsedDuration,
      questions: cleanedQuestions,
    });
  };

  return (
    <VFDrawer
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) {
          onCancel();
        }
      }}
      title={
        kind === 'quiz'
          ? tr('Create Quick Quiz', 'नया त्वरित क्विज़ बनाएँ')
          : tr('Create Timed Online Test', 'नया समयबद्ध ऑनलाइन टेस्ट बनाएँ')
      }
      className="max-w-2xl"
      bodyClassName="p-2.5 space-y-2.5"
      headerActions={
        <VFTabs
          variant="pills"
          activeTabId={kind}
          onTabChange={(id) => onKindChange(id as 'test' | 'quiz')}
          items={[
            { id: 'test', label: tr('Online Test', 'ऑनलाइन टेस्ट') },
            { id: 'quiz', label: tr('Quick Quiz', 'क्विज़') },
          ]}
        />
      }
      footerActions={
        <div className="flex items-center justify-end gap-2 w-full">
          <VFButton
            type="button"
            variant="outline"
            size="sm"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            {tr('Cancel', 'रद्द करें')}
          </VFButton>
          <VFButton
            type="submit"
            form="create-exam-form"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
          >
            {tr('Save Draft Exam', 'ड्राफ्ट परीक्षा सहेजें')}
          </VFButton>
        </div>
      }
    >
      <form id="create-exam-form" onSubmit={handleCreate} className="space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <VFInput
            label={tr('Title', 'शीर्षक')}
            required
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder={tr('e.g. Science Unit Test 1', 'जैसे: विज्ञान इकाई टेस्ट 1')}
          />
          <VFInput
            label={tr('Class / Section', 'कक्षा / वर्ग')}
            required
            value={classSection}
            onChange={(e) => onClassSectionChange(e.target.value)}
            placeholder={tr('e.g. Class 10 - A', 'जैसे: कक्षा 10 - अ')}
          />
          <VFInput
            label={tr('Duration (Minutes)', 'अवधि (मिनट)')}
            required
            type="number"
            min={1}
            value={durationMinutes}
            onChange={(e) => onDurationChange(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
              {tr('Questions', 'प्रश्न')} ({questions.length})
            </h3>
            <div className="flex items-center gap-2">
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => onQuestionsChange((prev) => [...prev, createEmptyQuestion()])}
              >
                {tr('Add Question', 'प्रश्न जोड़ें')}
              </VFButton>
            </div>
          </div>

          {questions.map((q, qIdx) => (
            <div
              key={qIdx}
              className="rounded-[4px] border border-border bg-muted/40 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {tr(`Question ${qIdx + 1}`, `प्रश्न ${qIdx + 1}`)}
                </span>
                {questions.length > 1 && (
                  <VFButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    leftIcon={<Trash2 className="h-3.5 w-3.5 text-destructive" />}
                    onClick={() =>
                      onQuestionsChange((prev) => prev.filter((_, idx) => idx !== qIdx))
                    }
                  >
                    {tr('Remove', 'हटाएँ')}
                  </VFButton>
                )}
              </div>

              <VFInput
                label={tr('Prompt', 'प्रश्न विवरण')}
                required
                value={q.prompt}
                onChange={(e) =>
                  updateQuestion(qIdx, (curr) => ({ ...curr, prompt: e.target.value }))
                }
                placeholder={tr('Enter question text...', 'प्रश्न लिखें...')}
              />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    {tr('Choices (select the correct answer)', 'विकल्प (सही उत्तर चुनें)')}
                  </span>
                  <VFButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      updateQuestion(qIdx, (curr) => ({
                        ...curr,
                        choices: [...curr.choices, ''],
                      }))
                    }
                  >
                    + {tr('Add Choice', 'विकल्प जोड़ें')}
                  </VFButton>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {q.choices.map((choice, cIdx) => (
                    <div key={cIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${qIdx}`}
                        checked={q.correct === cIdx}
                        onChange={() =>
                          updateQuestion(qIdx, (curr) => ({ ...curr, correct: cIdx }))
                        }
                        aria-label={tr(
                          `Mark choice ${cIdx + 1} as correct for question ${qIdx + 1}`,
                          `प्रश्न ${qIdx + 1} का विकल्प ${cIdx + 1} सही चुनें`,
                        )}
                        className="h-4 w-4 accent-primary cursor-pointer shrink-0"
                      />
                      <VFInput
                        type="text"
                        value={choice}
                        onChange={(e) =>
                          updateQuestion(qIdx, (curr) => ({
                            ...curr,
                            choices: curr.choices.map((val, idx) =>
                              idx === cIdx ? e.target.value : val,
                            ),
                          }))
                        }
                        placeholder={tr(`Choice ${cIdx + 1}`, `विकल्प ${cIdx + 1}`)}
                      />
                      {q.choices.length > 2 && (
                        <VFButton
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={tr('Remove choice', 'विकल्प हटाएँ')}
                          onClick={() =>
                            updateQuestion(qIdx, (curr) => {
                              const nextChoices = curr.choices.filter((_, idx) => idx !== cIdx);
                              const nextCorrect =
                                curr.correct >= nextChoices.length
                                  ? 0
                                  : curr.correct === cIdx
                                    ? 0
                                    : curr.correct > cIdx
                                      ? curr.correct - 1
                                      : curr.correct;
                              return {
                                ...curr,
                                choices: nextChoices,
                                correct: nextCorrect,
                              };
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                        </VFButton>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {formError && (
          <p role="alert" className="text-sm text-destructive font-medium">
            {formError}
          </p>
        )}
      </form>
    </VFDrawer>
  );
}

function AuthorReviewPanel({
  isOpen,
  exam,
  lang,
  tr,
  onClose,
}: {
  isOpen: boolean;
  exam: OnlineExam | null;
  lang: 'en' | 'hi';
  tr: TranslateFn;
  onClose: () => void;
}) {
  const questions = exam?.questions ?? [];
  const attempts = exam?.attempts ?? [];

  return (
    <VFDrawer
      isOpen={isOpen && Boolean(exam)}
      onClose={onClose}
      title={
        exam
          ? `${exam.title} — ${tr('Review Questions & Results', 'प्रश्न एवं परिणाम समीक्षा')}`
          : tr('Review Questions & Results', 'प्रश्न एवं परिणाम समीक्षा')
      }
      description={
        exam
          ? `${exam.class_section} · ${exam.duration_minutes} ${tr('min', 'मिनट')}`
          : undefined
      }
      className="max-w-2xl"
      bodyClassName="p-4 space-y-5"
      footerActions={
        <div className="flex items-center justify-end w-full">
          <VFButton variant="outline" size="sm" onClick={onClose}>
            {tr('Close', 'बंद करें')}
          </VFButton>
        </div>
      }
    >
      {exam && (
        <div className="space-y-2.5">
          {/* Questions Preview */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Questions', 'प्रश्न')} ({questions.length})
            </h4>
            {questions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {tr('No questions available.', 'कोई प्रश्न उपलब्ध नहीं है।')}
              </p>
            ) : (
              <div className="space-y-2">
                {questions.map((q, qIdx) => (
                  <div
                    key={qIdx}
                    className="rounded-[4px] border border-border bg-card p-3 space-y-1.5"
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {qIdx + 1}. {q.prompt}
                    </p>
                    <ul className="space-y-1">
                      {q.choices.map((choice, cIdx) => {
                        const isCorrect = cIdx === q.correct;
                        return (
                          <li
                            key={cIdx}
                            className={`text-xs px-2 py-1 rounded-[4px] border ${
                              isCorrect
                                ? 'border-primary/30 bg-primary/10 text-primary font-semibold'
                                : 'border-border bg-muted/50 text-muted-foreground'
                            }`}
                          >
                            {choice}
                            {isCorrect && ` (${tr('Correct', 'सही')})`}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Attempts Table */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Student Attempts', 'विद्यार्थी प्रयास')} ({attempts.length})
            </h4>
            {attempts.length === 0 ? (
              <VFEmptyState
                title={tr('No submissions yet', 'अभी कोई सबमिशन नहीं')}
                description={tr(
                  'Student scores will appear here once attempts are submitted.',
                  'विद्यार्थियों द्वारा परीक्षा जमा करने के बाद अंक यहाँ दिखेंगे।',
                )}
              />
            ) : (
              <VFTable maxHeight={384}>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Score', 'अंक')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Submitted At', 'जमा समय')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {attempts.map((a, idx) => (
                    <VFTableRow key={`${a.student_name}-${idx}`}>
                      <VFTableCell className="font-medium">{a.student_name}</VFTableCell>
                      <VFTableCell className="font-bold">
                        {a.score}
                        {questions.length > 0 ? ` / ${questions.length}` : ''}
                      </VFTableCell>
                      <VFTableCell className="text-xs text-muted-foreground">
                        {formatDateTime(a.submitted_at, lang)}
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
            )}
          </div>
        </div>
      )}
    </VFDrawer>
  );
}

function StudentExamTaker({
  exam,
  attempt,
  tr,
  onRefetch,
  onClose,
}: {
  exam: OnlineExam;
  attempt: StudentAttempt;
  lang: 'en' | 'hi';
  tr: TranslateFn;
  onRefetch: () => Promise<void>;
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState<number[]>(() => normalizeAnswers(attempt));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const [takerError, setTakerError] = useState<string | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  // Fullscreen Exam Proctoring Lock & Rule Violation / AI-Paste Detection
  const MAX_VIOLATIONS = 3;
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [violations, setViolations] = useState<Array<{ reason: string; at: string }>>([]);
  const [activeWarning, setActiveWarning] = useState<{ reason: string; count: number; disqualified: boolean } | null>(null);
  const violationCountRef = useRef(0);
  const lastViolationTsRef = useRef(0);

  const editVersionRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const deadlineMs = useMemo(() => new Date(attempt.deadline).getTime(), [attempt.deadline]);
  const hasValidDeadline = !Number.isNaN(deadlineMs);
  const remainingSeconds = hasValidDeadline
    ? Math.max(0, Math.floor((deadlineMs - nowMs) / 1000))
    : exam.duration_minutes * 60;

  const saveMutation = useMutation({
    mutationFn: async (payload: { answers: number[]; version: number }) => {
      await apiClient.post(`${ONLINE_EXAMS_URL}${exam.id}/save/`, {
        answers: payload.answers,
      });
      return payload.version;
    },
    onSuccess: async (savedVersion) => {
      setTakerError(null);
      if (editVersionRef.current === savedVersion) {
        setSaveState('saved');
      }
      await onRefetch();
    },
    onError: (err) => {
      setSaveState('error');
      setTakerError(
        formatApiError(err, tr, tr('Failed to save answers.', 'उत्तर सहेजने में विफल।')),
      );
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (finalAnswers: number[]) => {
      await apiClient.post(`${ONLINE_EXAMS_URL}${exam.id}/submit/`, {
        answers: finalAnswers,
      });
    },
    onSuccess: async () => {
      setTakerError(null);
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
      await onRefetch();
      if (violationCountRef.current >= MAX_VIOLATIONS) {
        showToast({ type: 'error', title: tr(
            'Exam submitted and flagged for 0 marks due to repeated rule violations.',
            'बार-बार नियम उल्लंघन के कारण परीक्षा 0 अंक के लिए चिह्नित होकर जमा हुई।',
          ) });
      } else {
        showToast({ type: 'success', title: tr('Exam submitted successfully.', 'परीक्षा सफलतापूर्वक जमा हो गई।') });
      }
      onClose();
    },
    onError: (err) => {
      autoSubmittedRef.current = false;
      setTakerError(
        formatApiError(err, tr, tr('Failed to submit exam.', 'परीक्षा जमा करने में विफल।')),
      );
    },
  });

  // Countdown tick every second
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Auto-submit when timer expires
  useEffect(() => {
    if (
      hasValidDeadline &&
      remainingSeconds <= 0 &&
      !autoSubmittedRef.current &&
      !submitMutation.isPending
    ) {
      autoSubmittedRef.current = true;
      submitMutation.mutate(answersRef.current);
    }
  }, [hasValidDeadline, remainingSeconds, submitMutation]);

  // Debounced autosave when answers are modified
  useEffect(() => {
    if (saveState !== 'dirty' || submitMutation.isPending) return;
    const versionAtSchedule = editVersionRef.current;
    const timerId = window.setTimeout(() => {
      setSaveState('saving');
      saveMutation.mutate({ answers: answersRef.current, version: versionAtSchedule });
    }, 1500);
    return () => window.clearTimeout(timerId);
  }, [answers, saveState, saveMutation, submitMutation.isPending]);

  const handleSelectChoice = (qIdx: number, choiceIdx: number) => {
    editVersionRef.current += 1;
    setSaveState('dirty');
    setAnswers((prev) => prev.map((val, idx) => (idx === qIdx ? choiceIdx : val)));
  };

  const unsavedGuard = useUnsavedChangesGuard({
    isDirty: saveState === 'dirty' || saveState === 'error',
    enabled: !attempt.submitted_at,
    title: tr('Unsaved Exam Answers', 'असहेजे परीक्षा उत्तर'),
    description: tr(
      'Some of your latest answers have not been saved yet. If you leave now, those changes may be lost.',
      'आपके कुछ नवीनतम उत्तर अभी सहेजे नहीं गए हैं। अभी बाहर जाने पर वे बदलाव खो सकते हैं।',
    ),
  });

  // Enter fullscreen lock on mount & enforce tab/focus/paste/AI-content proctoring rules
  useEffect(() => {
    const requestLock = () => {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen().catch(() => {});
      }
    };
    requestLock();

    const recordViolation = (reason: string) => {
      if (autoSubmittedRef.current || submitMutation.isPending) return;
      const nowTs = Date.now();
      // Debounce simultaneous visibilitychange + blur firing for the same tab switch.
      if (nowTs - lastViolationTsRef.current < 1500) return;
      lastViolationTsRef.current = nowTs;
      const nextCount = violationCountRef.current + 1;
      violationCountRef.current = nextCount;
      setViolations((prev) => [...prev, { reason, at: new Date().toLocaleTimeString() }]);
      const disqualified = nextCount >= MAX_VIOLATIONS;
      setActiveWarning({ reason, count: nextCount, disqualified });
      if (disqualified) {
        autoSubmittedRef.current = true;
        window.setTimeout(() => {
          submitMutation.mutate(answersRef.current);
        }, 1800);
      }
    };

    const onFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        recordViolation(tr('Exited fullscreen exam lock', 'फ़ुलस्क्रीन परीक्षा लॉक से बाहर गए'));
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        recordViolation(tr('Switched browser tab or minimized window', 'ब्राउज़र टैब बदला या विंडो छोटी की'));
      }
    };

    const onWindowBlur = () => {
      recordViolation(tr('Left the exam window / switched application', 'परीक्षा विंडो छोड़कर दूसरे ऐप पर गए'));
    };

    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      const pastedText = e.clipboardData?.getData('text/plain') || '';
      const aiPattern = /(as an ai|chatgpt|openai|gemini|here is the answer|certainly!|let's break)/i;
      const isAiLike = pastedText.length > 60 || aiPattern.test(pastedText);
      recordViolation(
        isAiLike
          ? tr('Paste / AI-assisted answer detected (blocked)', 'पेस्ट / AI-सहायता प्राप्त उत्तर पकड़ा गया')
          : tr('Copy/paste is prohibited during the exam', 'परीक्षा के दौरान कॉपी/पेस्ट प्रतिबंधित है'),
      );
    };

    const onCopyCut = (e: ClipboardEvent) => {
      e.preventDefault();
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 't', 'n', 'u', 'p'].includes(k)) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(k))
      ) {
        e.preventDefault();
        if ((e.ctrlKey || e.metaKey) && k === 'v') {
          recordViolation(tr('Paste shortcut / AI lookup attempt blocked', 'पेस्ट शॉर्टकट अवरुद्ध'));
        }
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('paste', onPaste, true);
    document.addEventListener('copy', onCopyCut, true);
    document.addEventListener('cut', onCopyCut, true);
    document.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('paste', onPaste, true);
      document.removeEventListener('copy', onCopyCut, true);
      document.removeEventListener('cut', onCopyCut, true);
      document.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answeredCount = answers.filter((a) => a >= 0).length;
  const totalCount = attempt.questions.length;
  const unansweredCount = totalCount - answeredCount;
  const isLowTime = remainingSeconds <= 60;

  return (
    <div className="fixed inset-0 z-[100] bg-background flex flex-col overflow-hidden select-none">
    <VFCard accentColor={isLowTime ? 'rose' : 'primary'} className="flex-1 flex flex-col rounded-none border-0 overflow-hidden" bodyClassName="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 max-w-5xl w-full mx-auto space-y-4">
      <VFCardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-900 text-white border-b border-slate-700 rounded-none">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <VFCardTitle className="text-white">{exam.title}</VFCardTitle>
            <VFBadge variant={violations.length > 0 ? 'danger' : 'success'} className="text-[10px]">
              {tr(`Locked · Violations ${violations.length}/${MAX_VIOLATIONS}`, `लॉक · उल्लंघन ${violations.length}/${MAX_VIOLATIONS}`)}
            </VFBadge>
          </div>
          <p className="text-xs text-slate-300 mt-0.5">
            {exam.class_section} · {answeredCount}/{totalCount}{' '}
            {tr('answered', 'उत्तर दिए गए')} · {tr('Do not switch tabs, exit fullscreen, or paste answers.', 'टैब न बदलें, फ़ुलस्क्रीन बंद न करें और उत्तर पेस्ट न करें।')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isFullscreen && (
            <VFButton
              type="button"
              size="sm"
              variant="outline"
              className="border-amber-400 text-amber-200 hover:bg-amber-900/40"
              onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}
            >
              {tr('Re-enter Fullscreen', 'फ़ुलस्क्रीन लॉक')}
            </VFButton>
          )}
          <div
            role="timer"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[4px] border text-xs font-bold tabular-nums ${
              isLowTime
                ? 'border-destructive/60 bg-destructive text-white'
                : 'border-slate-600 bg-slate-800 text-white'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {formatRemaining(remainingSeconds)}
          </div>

          <span role="status" className="text-xs text-slate-300 px-1">
            {saveState === 'saving'
              ? tr('Saving...', 'सहेजा जा रहा है...')
              : saveState === 'saved'
                ? tr('Saved', 'सहेजा गया')
                : saveState === 'dirty'
                  ? tr('Unsaved changes', 'असहेजे परिवर्तन')
                  : ''}
          </span>

          <VFButton
            type="button"
            variant="outline"
            size="sm"
            className="border-slate-500 text-white hover:bg-slate-800"
            leftIcon={<Save className="h-3.5 w-3.5" />}
            isLoading={saveMutation.isPending}
            disabled={submitMutation.isPending}
            onClick={() => {
              const version = editVersionRef.current;
              setSaveState('saving');
              saveMutation.mutate({ answers: answersRef.current, version });
            }}
          >
            {tr('Save', 'सहेजें')}
          </VFButton>

          <VFButton
            type="button"
            variant="primary"
            size="sm"
            leftIcon={<Send className="h-3.5 w-3.5" />}
            isLoading={submitMutation.isPending}
            onClick={() => setShowSubmitConfirm(true)}
          >
            {tr('Submit Exam', 'परीक्षा जमा करें')}
          </VFButton>
        </div>
      </VFCardHeader>

      <VFConfirmDialog
        isOpen={showSubmitConfirm}
        onClose={() => {
          if (!submitMutation.isPending) {
            setShowSubmitConfirm(false);
          }
        }}
        onConfirm={() => {
          autoSubmittedRef.current = true;
          submitMutation.mutate(answersRef.current, {
            onSettled: () => setShowSubmitConfirm(false),
          });
        }}
        variant={unansweredCount > 0 ? 'warning' : 'primary'}
        isLoading={submitMutation.isPending}
        title={tr('Submit Exam?', 'परीक्षा जमा करें?')}
        description={
          unansweredCount > 0
            ? tr(
                `You have ${unansweredCount} unanswered question(s) out of ${totalCount}. Once submitted, you cannot change your answers.`,
                `${totalCount} में से ${unansweredCount} प्रश्न अभी अनुत्तरित हैं। एक बार जमा करने के बाद आप अपने उत्तर नहीं बदल सकेंगे।`,
              )
            : tr(
                `All ${totalCount} questions are answered. Once submitted, you cannot change your answers.`,
                `सभी ${totalCount} प्रश्नों के उत्तर दे दिए गए हैं। एक बार जमा करने के बाद आप अपने उत्तर नहीं बदल सकेंगे।`,
              )
        }
        confirmLabel={tr('Submit Exam', 'परीक्षा जमा करें')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
      />

      <VFCardContent className="space-y-2.5">
        {takerError && (
          <div
            role="alert"
            className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {takerError}
          </div>
        )}

        {/* Question status strip */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {attempt.questions.map((_, idx) => {
            const isAnswered = answers[idx] >= 0;
            return (
              <span
                key={idx}
                className={`inline-flex items-center justify-center h-7 w-7 rounded-[4px] text-xs font-bold border ${
                  isAnswered
                    ? 'border-primary/30 bg-primary/10 text-primary'
                    : 'border-border bg-card text-muted-foreground'
                }`}
              >
                {idx + 1}
              </span>
            );
          })}
        </div>

        {/* Questions list */}
        <div className="space-y-2">
          {attempt.questions.map((q, qIdx) => {
            const selected = answers[qIdx] ?? -1;
            return (
              <div
                key={qIdx}
                className="rounded-[4px] border border-border bg-card p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {qIdx + 1}. {q.prompt}
                  </p>
                  {selected >= 0 && (
                    <VFButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSelectChoice(qIdx, -1)}
                    >
                      {tr('Clear', 'साफ़ करें')}
                    </VFButton>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {q.choices.map((choice, cIdx) => {
                    const isChecked = selected === cIdx;
                    return (
                      <label
                        key={cIdx}
                        className={`flex items-center gap-2.5 rounded-[4px] border px-3 py-2 text-sm cursor-pointer transition-colors ${
                          isChecked
                            ? 'border-primary bg-primary/5 text-foreground font-medium'
                            : 'border-border bg-muted/40 text-foreground hover:bg-muted/70'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`exam-${exam.id}-q-${qIdx}`}
                          checked={isChecked}
                          onChange={() => handleSelectChoice(qIdx, cIdx)}
                          className="h-4 w-4 accent-primary cursor-pointer shrink-0"
                        />
                        <span>{choice}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </VFCardContent>
      <UnsavedChangesDialog guard={unsavedGuard} />
    </VFCard>

      {/* Rule Violation / AI-Paste Warning Overlay */}
      {activeWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] bg-slate-950/85 flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full rounded-[4px] border-2 border-rose-500 bg-white p-6 space-y-4 shadow-xl text-center">
            <div className="h-12 w-12 mx-auto rounded-[4px] bg-rose-100 border border-rose-300 text-rose-700 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black text-rose-800">
                {activeWarning.disqualified
                  ? tr('Exam Disqualified — Zero Marks', 'परीक्षा अयोग्य — 0 अंक')
                  : tr('Rule Violated!', 'नियम उल्लंघन!')}
              </h2>
              <p className="text-xs font-bold text-slate-900">{activeWarning.reason}</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {activeWarning.disqualified
                  ? tr(
                      'You reached 3 rule violations. This paper has been flagged for 0 marks and is being auto-submitted now.',
                      '3 नियम उल्लंघन पूरे हो गए हैं। यह पेपर 0 अंक के लिए चिह्नित होकर स्वतः जमा हो रहा है।',
                    )
                  : tr(
                      `Warning ${activeWarning.count} of ${MAX_VIOLATIONS}. Leaving this tab, exiting fullscreen, or pasting/AI-assisted answers is strictly prohibited. Reaching ${MAX_VIOLATIONS} violations will result in 0 marks for this paper.`,
                      `चेतावनी ${activeWarning.count}/${MAX_VIOLATIONS}। टैब बदलना, फ़ुलस्क्रीन से बाहर जाना या AI/पेस्ट उत्तर उपयोग करना सख्त मना है। ${MAX_VIOLATIONS} उल्लंघन होने पर आपको 0 अंक दिए जाएँगे।`,
                    )}
              </p>
            </div>
            {!activeWarning.disqualified && (
              <VFButton
                size="sm"
                variant="danger"
                className="w-full"
                onClick={() => {
                  setActiveWarning(null);
                  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                    void document.documentElement.requestFullscreen().catch(() => {});
                  }
                }}
              >
                {tr('I Understand — Return to Fullscreen Exam', 'मैं समझता हूँ — परीक्षा में लौटें')}
              </VFButton>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function QuestionBankPanel({
  scopeKey,
  tr,
  onSendToComposer,
}: {
  scopeKey: string;
  tr: TranslateFn;
  onSendToComposer: (items: QuestionBankItem[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | DifficultyLevel>('all');
  const [bloomFilter, setBloomFilter] = useState<'all' | BloomLevel>('all');
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<QuestionBankItem | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);

  const queryParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (search.trim()) params.search = search.trim();
    if (subjectFilter !== 'all') params.subject = subjectFilter;
    if (difficultyFilter !== 'all') params.difficulty = difficultyFilter;
    if (bloomFilter !== 'all') params.bloom_level = bloomFilter;
    if (outcomeFilter.trim()) params.outcome = outcomeFilter.trim();
    if (includeArchived) params.include_archived = 'true';
    return params;
  }, [search, subjectFilter, difficultyFilter, bloomFilter, outcomeFilter, includeArchived]);

  const bankQuery = useQuery({
    queryKey: [QUESTION_BANK_URL, scopeKey, queryParams],
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<QuestionBankResponse>(QUESTION_BANK_URL, {
        params: queryParams,
        signal,
      });
      return res.data;
    },
  });

  const items = useMemo(() => {
    const data = bankQuery.data;
    if (!data) return [];
    if (Array.isArray(data.results)) return data.results;
    if (Array.isArray(data.data)) return data.data;
    return [];
  }, [bankQuery.data]);

  const subjects = useMemo(() => bankQuery.data?.subjects ?? [], [bankQuery.data?.subjects]);

  const difficultyCounts = useMemo(() => {
    const raw = bankQuery.data?.difficulty_counts;
    return {
      easy: raw?.easy ?? items.filter((i) => i.difficulty === 'easy').length,
      medium: raw?.medium ?? items.filter((i) => i.difficulty === 'medium').length,
      hard: raw?.hard ?? items.filter((i) => i.difficulty === 'hard').length,
    };
  }, [bankQuery.data?.difficulty_counts, items]);

  const mappedOutcomesCount = useMemo(
    () =>
      bankQuery.data?.mapped_outcomes_count ??
      items.filter((i) => Boolean(i.learning_outcome?.trim())).length,
    [bankQuery.data?.mapped_outcomes_count, items],
  );

  // Keep selectedIds pruned to items that still exist and are active
  const activeVisibleItems = useMemo(() => items.filter((item) => item.is_active), [items]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedItems = useMemo(
    () => activeVisibleItems.filter((item) => selectedIdSet.has(item.id)),
    [activeVisibleItems, selectedIdSet],
  );

  const allActiveVisibleSelected =
    activeVisibleItems.length > 0 &&
    activeVisibleItems.every((item) => selectedIdSet.has(item.id));

  const saveQuestionMutation = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: QuestionBankPayload }) => {
      if (id) {
        const res = await apiClient.patch(`${QUESTION_BANK_URL}${id}/`, payload);
        return res.data;
      }
      const res = await apiClient.post(QUESTION_BANK_URL, payload);
      return res.data;
    },
    onSuccess: async (_data, vars) => {
      setBankError(null);
      setIsDrawerOpen(false);
      setEditingItem(null);
      await bankQuery.refetch();
      showToast({ type: 'success', title: vars.id
          ? tr('Question updated in bank.', 'प्रश्न बैंक में प्रश्न अपडेट किया गया।')
          : tr('Question added to bank.', 'प्रश्न बैंक में नया प्रश्न जोड़ा गया।') });
    },
    onError: (err) => {
      setBankError(
        formatApiError(err, tr, tr('Failed to save question.', 'प्रश्न सहेजने में विफल।')),
      );
    },
  });

  const archiveMutation = useMutation({
    mutationFn: async ({ id, restore }: { id: string; restore?: boolean }) => {
      if (restore) {
        const res = await apiClient.patch(`${QUESTION_BANK_URL}${id}/`, { is_active: true });
        return { data: res.data, id, restore: true };
      }
      const res = await apiClient.delete(`${QUESTION_BANK_URL}${id}/`);
      return { data: res.data, id, restore: false };
    },
    onSuccess: async ({ id, restore }) => {
      setBankError(null);
      if (!restore) {
        setSelectedIds((prev) => prev.filter((sid) => sid !== id));
      }
      await bankQuery.refetch();
      showToast({ type: 'success', title: restore
          ? tr('Question restored to active bank.', 'प्रश्न सक्रिय बैंक में पुनर्स्थापित किया गया।')
          : tr('Question archived.', 'प्रश्न संग्रहीत किया गया।') });
    },
    onError: (err) => {
      setBankError(
        formatApiError(
          err,
          tr,
          tr('Could not update question archive state.', 'प्रश्न की स्थिति अपडेट नहीं हो सकी।'),
        ),
      );
    },
  });

  const hasActiveFilters =
    Boolean(search.trim()) ||
    subjectFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    bloomFilter !== 'all' ||
    Boolean(outcomeFilter.trim()) ||
    includeArchived;

  const clearFilters = () => {
    setSearch('');
    setSubjectFilter('all');
    setDifficultyFilter('all');
    setBloomFilter('all');
    setOutcomeFilter('');
    setIncludeArchived(false);
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    if (allActiveVisibleSelected) {
      const visibleSet = new Set(activeVisibleItems.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const item of activeVisibleItems) {
          next.add(item.id);
        }
        return Array.from(next);
      });
    }
  };

  const openCreateDrawer = () => {
    setEditingItem(null);
    setBankError(null);
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (item: QuestionBankItem) => {
    setEditingItem(item);
    setBankError(null);
    setIsDrawerOpen(true);
  };

  return (
    <div className="space-y-2.5">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <VFStatCard
          title={tr('Total Bank Questions', 'कुल बैंक प्रश्न')}
          value={items.length}
          icon={<BookOpen className="h-4 w-4" />}
          accentColor="blue"
          isLoading={bankQuery.isLoading}
        />
        <VFStatCard
          title={tr('Easy / Medium / Hard', 'सरल / मध्यम / कठिन')}
          value={`${difficultyCounts.easy} / ${difficultyCounts.medium} / ${difficultyCounts.hard}`}
          icon={<Layers className="h-4 w-4" />}
          accentColor="amber"
          isLoading={bankQuery.isLoading}
        />
        <VFStatCard
          title={tr('Mapped Learning Outcomes', 'मैप किए गए अधिगम प्रतिफल')}
          value={mappedOutcomesCount}
          icon={<Target className="h-4 w-4" />}
          accentColor="emerald"
          isLoading={bankQuery.isLoading}
        />
        <VFStatCard
          title={tr('Subjects Covered', 'शामिल विषय')}
          value={subjects.length}
          icon={<ClipboardCheck className="h-4 w-4" />}
          accentColor="cyan"
          isLoading={bankQuery.isLoading}
        />
      </div>

      {bankError && (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {bankError}
        </div>
      )}

      {bankQuery.isError && (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {formatApiError(
            bankQuery.error,
            tr,
            tr('Could not load question bank.', 'प्रश्न बैंक लोड नहीं हो सका।'),
          )}
        </div>
      )}

      {/* Bank Card: Filters + Assembly Toolbar + Table */}
      <VFCard>
        <VFCardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <VFCardTitle>{tr('Question Bank & Outcome Repository', 'प्रश्न बैंक एवं अधिगम प्रतिफल भंडार')}</VFCardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {tr(
                'Filter reusable questions by subject, difficulty, Bloom taxonomy, or learning outcome and send them directly into an exam.',
                'विषय, कठिनाई, ब्लूम स्तर या अधिगम प्रतिफल के आधार पर प्रश्न फ़िल्टर करें और सीधे परीक्षा निर्माता में भेजें।',
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <VFButton
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              isLoading={bankQuery.isFetching}
              onClick={() => {
                void bankQuery.refetch();
              }}
            >
              {tr('Refresh', 'रीफ्रेश')}
            </VFButton>
            <VFButton
              variant="success"
              size="sm"
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              disabled={selectedItems.length === 0}
              onClick={() => {
                onSendToComposer(selectedItems);
                setSelectedIds([]);
              }}
            >
              {tr('Send Selected to Exam Composer', 'चयनित प्रश्न परीक्षा निर्माता में भेजें')}
              {selectedItems.length > 0 ? ` (${selectedItems.length})` : ''}
            </VFButton>
            <VFButton
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openCreateDrawer}
            >
              {tr('New Question', 'नया प्रश्न')}
            </VFButton>
          </div>
        </VFCardHeader>

        <VFCardContent className="space-y-2">
          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
            <div className="lg:col-span-2">
              <VFSearchBar
                value={search}
                onChange={(val) => setSearch(val)}
                onSearch={(val) => setSearch(val)}
                placeholder={tr(
                  'Search prompt, topic, or subject...',
                  'प्रश्न, प्रकरण या विषय से खोजें...',
                )}
              />
            </div>

            <VFSelect
              size="sm"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(String(e.target.value))}
              options={[
                { label: tr('All Subjects', 'सभी विषय'), value: 'all' },
                ...subjects.map((subj) => ({ label: subj, value: subj })),
              ]}
            />

            <VFSelect
              size="sm"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(String(e.target.value) as 'all' | DifficultyLevel)}
              options={[
                { label: tr('All Difficulties', 'सभी कठिनाई स्तर'), value: 'all' },
                ...DIFFICULTY_LEVELS.map((d) => ({
                  label: getDifficultyLabel(d, tr),
                  value: d,
                })),
              ]}
            />

            <VFSelect
              size="sm"
              value={bloomFilter}
              onChange={(e) => setBloomFilter(String(e.target.value) as 'all' | BloomLevel)}
              options={[
                { label: tr('All Bloom Levels', 'सभी ब्लूम स्तर'), value: 'all' },
                ...BLOOM_LEVELS.map((b) => ({
                  label: getBloomLabel(b, tr),
                  value: b,
                })),
              ]}
            />

            <VFInput
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              placeholder={tr('Outcome code (e.g. LO-PHY)', 'प्रतिफल कोड (जैसे LO-PHY)')}
              aria-label={tr('Filter by learning outcome', 'अधिगम प्रतिफल से फ़िल्टर करें')}
              className="h-8 text-xs"
            />
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-border/60">
            <div className="flex items-center gap-3 flex-wrap">
              <VFCheckbox
                label={tr('Show archived questions', 'संग्रहीत प्रश्न दिखाएँ')}
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />

              {hasActiveFilters && (
                <VFButton variant="ghost" size="sm" onClick={clearFilters}>
                  {tr('Clear Filters', 'फ़िल्टर हटाएँ')}
                </VFButton>
              )}
            </div>

            {selectedItems.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-primary">
                  {selectedItems.length}{' '}
                  {tr('selected for exam assembly', 'परीक्षा संयोजन के लिए चयनित')}
                </span>
                <VFButton variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
                  {tr('Clear Selection', 'चयन हटाएँ')}
                </VFButton>
              </div>
            )}
          </div>

          {/* Question Bank Table */}
          {bankQuery.isLoading ? (
            <VFLoadingTable rows={5} cols={6} />
          ) : items.length === 0 ? (
            <VFEmptyState
              title={tr('No questions in bank', 'प्रश्न बैंक में कोई प्रश्न नहीं')}
              description={
                hasActiveFilters
                  ? tr(
                      'No bank questions match your current filters. Try clearing one or more filters.',
                      'आपके वर्तमान फ़िल्टर से कोई प्रश्न मेल नहीं खाता। कृपया फ़िल्टर बदलें।',
                    )
                  : tr(
                      'Build a reusable repository of curriculum-mapped questions to assemble online exams faster.',
                      'ऑनलाइन परीक्षाएँ तेज़ी से बनाने के लिए पाठ्यक्रम-आधारित प्रश्नों का भंडार बनाएँ।',
                    )
              }
              primaryAction={
                hasActiveFilters
                  ? { label: tr('Clear Filters', 'फ़िल्टर हटाएँ'), onClick: clearFilters }
                  : { label: tr('Add First Question', 'पहला प्रश्न जोड़ें'), onClick: openCreateDrawer }
              }
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky={false} className="w-10">
                    <VFCheckbox
                      label=""
                      checked={allActiveVisibleSelected}
                      disabled={activeVisibleItems.length === 0}
                      onChange={toggleSelectAllVisible}
                      aria-label={tr(
                        'Select all active questions',
                        'सभी सक्रिय प्रश्न चुनें',
                      )}
                    />
                  </VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{tr('Question & Learning Outcome', 'प्रश्न एवं अधिगम प्रतिफल')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{tr('Subject', 'विषय')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="center">{tr('Class', 'कक्षा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="center">{tr('Section', 'सेक्शन')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{tr('Difficulty & Bloom', 'कठिनाई एवं ब्लूम स्तर')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false}>{tr('Marks & Key', 'अंक एवं उत्तर')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky={false} align="right">{tr('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {items.map((item) => {
                  const isSelected = selectedIdSet.has(item.id);
                  const isArchivingThis =
                    archiveMutation.isPending && archiveMutation.variables?.id === item.id;
                  const correctText = item.choices[item.correct] ?? '—';

                  return (
                    <VFTableRow
                      key={item.id}
                      className={!item.is_active ? 'opacity-65 bg-muted/30' : undefined}
                    >
                      <VFTableCell>
                        <VFCheckbox
                          label=""
                          checked={isSelected}
                          disabled={!item.is_active}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={tr(
                            `Select question: ${item.prompt.slice(0, 60)}`,
                            `प्रश्न चुनें: ${item.prompt.slice(0, 60)}`,
                          )}
                        />
                      </VFTableCell>
                      <VFTableCell className="max-w-md">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-foreground line-clamp-2">
                            {item.prompt}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {item.topic && (
                              <span className="text-[11px] px-1.5 py-0.5 rounded-[3px] border border-border bg-muted/60 text-muted-foreground font-medium">
                                {item.topic}
                              </span>
                            )}
                            {item.learning_outcome && (
                              <span className="text-[11px] px-1.5 py-0.5 rounded-[3px] border border-primary/30 bg-primary/10 text-primary font-semibold">
                                {item.learning_outcome}
                              </span>
                            )}
                            {!item.is_active && (
                              <VFBadge variant="outline">
                                {tr('Archived', 'संग्रहीत')}
                              </VFBadge>
                            )}
                          </div>
                        </div>
                      </VFTableCell>
                      <VFTableCell className="text-xs font-bold text-foreground">
                        {item.subject}
                      </VFTableCell>
                      <VFTableCell align="center" className="text-xs font-medium text-foreground">
                        {splitClassSection(item.class_section).className}
                      </VFTableCell>
                      <VFTableCell align="center" className="text-xs text-muted-foreground">
                        {splitClassSection(item.class_section).section}
                      </VFTableCell>
                      <VFTableCell>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <VFBadge variant={getDifficultyBadgeVariant(item.difficulty)}>
                            {getDifficultyLabel(item.difficulty, tr)}
                          </VFBadge>
                          <VFBadge variant="info">
                            {getBloomLabel(item.bloom_level, tr)}
                          </VFBadge>
                        </div>
                      </VFTableCell>
                      <VFTableCell>
                        <div className="flex flex-col gap-0.5 text-xs">
                          <span className="font-bold text-foreground">
                            {item.marks} {tr('mark(s)', 'अंक')} · {item.choices.length}{' '}
                            {tr('choices', 'विकल्प')}
                          </span>
                          <span
                            className="text-muted-foreground truncate max-w-[180px]"
                            title={correctText}
                          >
                            {tr('Key', 'उत्तर')}: {correctText}
                          </span>
                        </div>
                      </VFTableCell>
                      <VFTableCell align="right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <VFButton
                            size="sm"
                            variant="outline"
                            leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                            onClick={() => openEditDrawer(item)}
                          >
                            {tr('Edit', 'संपादित')}
                          </VFButton>
                          {item.is_active ? (
                            <VFButton
                              size="sm"
                              variant="ghost"
                              leftIcon={<Archive className="h-3.5 w-3.5 text-destructive" />}
                              isLoading={isArchivingThis}
                              onClick={() => archiveMutation.mutate({ id: item.id, restore: false })}
                            >
                              {tr('Archive', 'संग्रहीत')}
                            </VFButton>
                          ) : (
                            <VFButton
                              size="sm"
                              variant="outline"
                              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                              isLoading={isArchivingThis}
                              onClick={() => archiveMutation.mutate({ id: item.id, restore: true })}
                            >
                              {tr('Restore', 'पुनर्स्थापित')}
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
        </VFCardContent>
      </VFCard>

      {/* Create / Edit Question Bank Item Drawer */}
      <QuestionBankFormDrawer
        isOpen={isDrawerOpen}
        editingItem={editingItem}
        tr={tr}
        isSubmitting={saveQuestionMutation.isPending}
        serverError={bankError}
        onClose={() => {
          setIsDrawerOpen(false);
          setEditingItem(null);
          setBankError(null);
        }}
        onSubmit={(payload) =>
          saveQuestionMutation.mutate({ id: editingItem?.id, payload })
        }
      />
    </div>
  );
}

function QuestionBankFormDrawer({
  isOpen,
  editingItem,
  tr,
  isSubmitting,
  serverError,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  editingItem: QuestionBankItem | null;
  tr: TranslateFn;
  isSubmitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (payload: QuestionBankPayload) => void;
}) {
  const [subject, setSubject] = useState('');
  const [classSection, setClassSection] = useState('');
  const [topic, setTopic] = useState('');
  const [learningOutcome, setLearningOutcome] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [bloomLevel, setBloomLevel] = useState<BloomLevel>('understand');
  const [marks, setMarks] = useState('1');
  const [prompt, setPrompt] = useState('');
  const [choices, setChoices] = useState<string[]>(['', '', '', '']);
  const [correct, setCorrect] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingItem) {
      setSubject(editingItem.subject);
      setClassSection(editingItem.class_section);
      setTopic(editingItem.topic ?? '');
      setLearningOutcome(editingItem.learning_outcome ?? '');
      setDifficulty(editingItem.difficulty);
      setBloomLevel(editingItem.bloom_level);
      setMarks(String(editingItem.marks));
      setPrompt(editingItem.prompt);
      setChoices(
        editingItem.choices.length >= 2 ? [...editingItem.choices] : ['', '', '', ''],
      );
      setCorrect(editingItem.correct);
    } else {
      setSubject('');
      setClassSection('');
      setTopic('');
      setLearningOutcome('');
      setDifficulty('medium');
      setBloomLevel('understand');
      setMarks('1');
      setPrompt('');
      setChoices(['', '', '', '']);
      setCorrect(0);
    }
    setValidationError(null);
  }, [isOpen, editingItem]);

  const handleSave = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleanedSubject = subject.trim();
    const cleanedClass = classSection.trim();
    const cleanedPrompt = prompt.trim();
    const cleanedChoices = choices.map((c) => c.trim());
    const parsedMarks = Number(marks);

    if (!cleanedSubject) {
      setValidationError(tr('Subject is required.', 'विषय आवश्यक है।'));
      return;
    }
    if (!cleanedClass) {
      setValidationError(tr('Class / Section is required.', 'कक्षा / वर्ग आवश्यक है।'));
      return;
    }
    if (!cleanedPrompt) {
      setValidationError(tr('Question prompt is required.', 'प्रश्न विवरण आवश्यक है।'));
      return;
    }
    if (!Number.isInteger(parsedMarks) || parsedMarks < 1 || parsedMarks > 100) {
      setValidationError(
        tr('Marks must be a whole number between 1 and 100.', 'अंक 1 से 100 के बीच पूर्णांक होने चाहिए।'),
      );
      return;
    }
    if (cleanedChoices.length < 2 || cleanedChoices.length > 8) {
      setValidationError(
        tr('Provide between 2 and 8 choices.', '2 से 8 विकल्प प्रदान करें।'),
      );
      return;
    }
    if (cleanedChoices.some((c) => !c)) {
      setValidationError(
        tr('All answer choices must be non-empty.', 'सभी विकल्प गैर-रिक्त होने चाहिए।'),
      );
      return;
    }
    if (new Set(cleanedChoices).size !== cleanedChoices.length) {
      setValidationError(
        tr('Answer choices must be distinct.', 'सभी उत्तर विकल्प अलग-अलग होने चाहिए।'),
      );
      return;
    }
    if (correct < 0 || correct >= cleanedChoices.length) {
      setValidationError(
        tr('Select a valid correct choice.', 'कृपया एक मान्य सही उत्तर चुनें।'),
      );
      return;
    }

    setValidationError(null);
    onSubmit({
      subject: cleanedSubject,
      class_section: cleanedClass,
      topic: topic.trim(),
      learning_outcome: learningOutcome.trim(),
      difficulty,
      bloom_level: bloomLevel,
      prompt: cleanedPrompt,
      choices: cleanedChoices,
      correct,
      marks: parsedMarks,
    });
  };

  return (
    <VFDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={
        editingItem
          ? tr('Edit Bank Question', 'बैंक प्रश्न संपादित करें')
          : tr('Add Question to Bank', 'प्रश्न बैंक में प्रश्न जोड़ें')
      }
      description={tr(
        'Map difficulty, Bloom level, and learning outcome for reusable assessments.',
        'पुन: उपयोगी परीक्षाओं के लिए कठिनाई, ब्लूम स्तर और अधिगम प्रतिफल मैप करें।',
      )}
      className="max-w-xl"
      bodyClassName="p-2.5 space-y-2.5"
      footerActions={
        <div className="flex items-center justify-end gap-2 w-full">
          <VFButton type="button" variant="outline" size="sm" onClick={onClose}>
            {tr('Cancel', 'रद्द करें')}
          </VFButton>
          <VFButton
            type="button"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            onClick={() => handleSave()}
          >
            {editingItem
              ? tr('Save Changes', 'परिवर्तन सहेजें')
              : tr('Add to Bank', 'बैंक में जोड़ें')}
          </VFButton>
        </div>
      }
    >
      <form onSubmit={handleSave} className="space-y-3.5">
        <VFTextarea
          label={tr('Question Prompt', 'प्रश्न विवरण')}
          required
          rows={3}
          maxLength={1200}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={tr('Write the multiple-choice question stem...', 'बहुविकल्पीय प्रश्न लिखें...')}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <VFInput
            label={tr('Subject', 'विषय')}
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={tr('e.g. Physics', 'जैसे: भौतिक विज्ञान')}
          />
          <VFInput
            label={tr('Class / Section', 'कक्षा / वर्ग')}
            required
            value={classSection}
            onChange={(e) => setClassSection(e.target.value)}
            placeholder={tr('e.g. 10-A', 'जैसे: 10-अ')}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <VFInput
            label={tr('Topic / Chapter', 'प्रकरण / अध्याय')}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={tr('e.g. Current Electricity', 'जैसे: विद्युत धारा')}
          />
          <VFInput
            label={tr('Learning Outcome Mapping', 'अधिगम प्रतिफल मैपिंग')}
            value={learningOutcome}
            onChange={(e) => setLearningOutcome(e.target.value)}
            placeholder={tr(
              "e.g. LO-PHY-10.2: Apply Ohm's Law",
              'जैसे: LO-PHY-10.2: ओम के नियम का अनुप्रयोग',
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <VFSelect
            label={tr('Difficulty', 'कठिनाई')}
            value={difficulty}
            onChange={(e) => setDifficulty(String(e.target.value) as DifficultyLevel)}
            options={DIFFICULTY_LEVELS.map((d) => ({
              label: getDifficultyLabel(d, tr),
              value: d,
            }))}
          />
          <VFSelect
            label={tr('Bloom Level', 'ब्लूम स्तर')}
            value={bloomLevel}
            onChange={(e) => setBloomLevel(String(e.target.value) as BloomLevel)}
            options={BLOOM_LEVELS.map((b) => ({
              label: getBloomLabel(b, tr),
              value: b,
            }))}
          />
          <VFInput
            label={tr('Marks', 'अंक')}
            required
            type="number"
            min={1}
            max={100}
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
          />
        </div>

        <div className="space-y-2 pt-1 border-t border-border">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
              {tr('Answer Choices (2–8, select correct)', 'उत्तर विकल्प (2–8, सही उत्तर चुनें)')}
            </span>
            <VFButton
              type="button"
              variant="ghost"
              size="sm"
              disabled={choices.length >= 8}
              onClick={() => setChoices((prev) => (prev.length < 8 ? [...prev, ''] : prev))}
            >
              + {tr('Add Choice', 'विकल्प जोड़ें')}
            </VFButton>
          </div>

          <div className="space-y-2">
            {choices.map((choice, cIdx) => (
              <div key={cIdx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="qb-correct-choice"
                  checked={correct === cIdx}
                  onChange={() => setCorrect(cIdx)}
                  aria-label={tr(
                    `Mark choice ${cIdx + 1} as correct`,
                    `विकल्प ${cIdx + 1} को सही चुनें`,
                  )}
                  className="h-4 w-4 accent-primary cursor-pointer shrink-0"
                />
                <VFInput
                  type="text"
                  value={choice}
                  maxLength={300}
                  onChange={(e) =>
                    setChoices((prev) =>
                      prev.map((val, idx) => (idx === cIdx ? e.target.value : val)),
                    )
                  }
                  placeholder={tr(`Choice ${cIdx + 1}`, `विकल्प ${cIdx + 1}`)}
                />
                {choices.length > 2 && (
                  <VFButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={tr('Remove choice', 'विकल्प हटाएँ')}
                    onClick={() => {
                      const nextChoices = choices.filter((_, idx) => idx !== cIdx);
                      const nextCorrect =
                        correct >= nextChoices.length
                          ? 0
                          : correct === cIdx
                            ? 0
                            : correct > cIdx
                              ? correct - 1
                              : correct;
                      setChoices(nextChoices);
                      setCorrect(nextCorrect);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </VFButton>
                )}
              </div>
            ))}
          </div>
        </div>

        {(validationError || serverError) && (
          <div
            role="alert"
            className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive font-medium"
          >
            {validationError || serverError}
          </div>
        )}
      </form>
    </VFDrawer>
  );
}
