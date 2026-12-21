import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCardContent,
  VFCardHeader,
  VFCardTitle,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageHeader,
  VFSearchBar,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FilePlus2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

type ExamStatus = 'draft' | 'published' | 'released';

export interface AuthorQuestion {
  prompt: string;
  choices: string[];
  correct: number;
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

type TranslateFn = (en: string, hi: string) => string;
type StatusFilter = 'all' | ExamStatus;

const ONLINE_EXAMS_URL = '/examinations/online/';
const AUTHOR_ROLES = new Set([
  'STAFF',
  'SCHOOL_ADMIN',
  'SCHOOL_EXECUTIVE',
  'SUPER_ADMIN',
  'SUPER_EXECUTIVE',
]);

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
  const branch = useGlobalStore((s) => s.activeBranchId);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const role = membership?.user_type ?? currentUser?.user_type ?? '';
  const scopeKey = [membership?.tenant_id, membership?.school_id, membership?.id, branch, role].join(
    '/',
  );

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <p className="text-sm text-muted-foreground">
          {lang === 'hi'
            ? 'ऑनलाइन परीक्षाएँ देखने के लिए कृपया एक विद्यालय चुनें।'
            : 'Please select a school to view online exams.'}
        </p>
      </VFPageContainer>
    );
  }

  return <OnlineExamsWorkspace key={scopeKey} role={role} scopeKey={scopeKey} />;
}

function OnlineExamsWorkspace({ role, scopeKey }: { role: string; scopeKey: string }) {
  const { lang } = useTranslation();
  const tr = useCallback<TranslateFn>((en, hi) => (lang === 'hi' ? hi : en), [lang]);

  const isAuthor = AUTHOR_ROLES.has(role);
  const isStudent = role === 'STUDENT';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [reviewExamId, setReviewExamId] = useState<string | null>(null);
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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
      if (!q) return true;
      return (
        exam.title.toLowerCase().includes(q) ||
        exam.class_section.toLowerCase().includes(q)
      );
    });
  }, [exams, search, statusFilter]);

  const stats = useMemo(() => {
    const total = exams.length;
    const draft = exams.filter((e) => e.status === 'draft').length;
    const published = exams.filter((e) => e.status === 'published').length;
    const released = exams.filter((e) => e.status === 'released').length;
    const completedByStudent = exams.filter((e) => Boolean(e.attempt?.submitted_at)).length;
    return { total, draft, published, released, completedByStudent };
  }, [exams]);

  const createMutation = useMutation({
    mutationFn: async (payload: CreateExamPayload) => {
      const res = await apiClient.post(ONLINE_EXAMS_URL, payload);
      return res.data;
    },
    onSuccess: async () => {
      setActionError(null);
      setShowCreateForm(false);
      await examsQuery.refetch();
      toast.success(tr('Online exam created.', 'ऑनलाइन परीक्षा बनाई गई।'));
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
        toast.success(tr('Exam published to students.', 'परीक्षा विद्यार्थियों के लिए प्रकाशित हुई।'));
      } else if (action === 'release') {
        toast.success(tr('Results released.', 'परिणाम जारी किए गए।'));
      } else if (action === 'start') {
        setActiveExamId(examId);
        toast.success(tr('Exam started. Timer is running.', 'परीक्षा शुरू हो गई है। टाइमर चालू है।'));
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
        <VFPageHeader
          title={tr('Online Exams', 'ऑनलाइन परीक्षाएँ')}
          description={tr(
            'Timed multiple-choice examinations',
            'समयबद्ध बहुविकल्पीय परीक्षाएँ',
          )}
        />
        <VFEmptyState
          title={tr('Access Restricted', 'पहुँच सीमित')}
          description={tr(
            'Online exams are available to staff, school administrators, and students.',
            'ऑनलाइन परीक्षाएँ केवल स्टाफ, स्कूल प्रशासक और विद्यार्थियों के लिए उपलब्ध हैं।',
          )}
        />
      </VFPageContainer>
    );
  }

  return (
    <VFPageContainer>
      <VFPageHeader
        title={tr('Online Exams', 'ऑनलाइन परीक्षाएँ')}
        description={
          isAuthor
            ? tr(
                'Author timed multiple-choice exams, publish to classes, and release results.',
                'समयबद्ध बहुविकल्पीय परीक्षाएँ बनाएँ, प्रकाशित करें और परिणाम जारी करें।',
              )
            : tr(
                'Take timed multiple-choice exams and review released scores.',
                'समयबद्ध बहुविकल्पीय परीक्षाएँ दें और जारी परिणाम देखें।',
              )
        }
        actions={
          <div className="flex items-center gap-2">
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
                variant={showCreateForm ? 'outline' : 'primary'}
                size="sm"
                leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  setShowCreateForm((prev) => !prev);
                  setActionError(null);
                }}
              >
                {showCreateForm
                  ? tr('Close Builder', 'निर्माता बंद करें')
                  : tr('Create Exam', 'नई परीक्षा बनाएँ')}
              </VFButton>
            )}
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <VFStatCard
          title={tr('Total Exams', 'कुल परीक्षाएँ')}
          value={stats.total}
          icon={<ClipboardCheck className="h-4 w-4" />}
          accentColor="blue"
        />
        {isAuthor ? (
          <VFStatCard
            title={tr('Drafts', 'ड्राफ्ट')}
            value={stats.draft}
            icon={<FilePlus2 className="h-4 w-4" />}
            accentColor="amber"
          />
        ) : (
          <VFStatCard
            title={tr('Completed', 'पूर्ण')}
            value={stats.completedByStudent}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accentColor="emerald"
          />
        )}
        <VFStatCard
          title={tr('Published', 'प्रकाशित')}
          value={stats.published}
          icon={<Play className="h-4 w-4" />}
          accentColor="cyan"
        />
        <VFStatCard
          title={tr('Results Released', 'परिणाम जारी')}
          value={stats.released}
          icon={<Award className="h-4 w-4" />}
          accentColor="emerald"
        />
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      {examsQuery.isError && (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {formatApiError(
            examsQuery.error,
            tr,
            tr('Could not load online exams.', 'ऑनलाइन परीक्षाएँ लोड नहीं हो सकीं।'),
          )}
        </div>
      )}

      {/* Student Active Timed Exam Taker */}
      {isStudent && activeStudentExam && activeStudentExam.attempt && (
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
      )}

      {/* Author Create Exam Form */}
      {isAuthor && showCreateForm && (
        <CreateExamForm
          tr={tr}
          isSubmitting={createMutation.isPending}
          onSubmit={(payload) => createMutation.mutate(payload)}
          onCancel={() => setShowCreateForm(false)}
        />
      )}

      {/* Author Review Questions & Attempts Panel */}
      {isAuthor && reviewExam && (
        <AuthorReviewPanel
          exam={reviewExam}
          lang={lang}
          tr={tr}
          onClose={() => setReviewExamId(null)}
        />
      )}

      {/* Exams Catalog */}
      <VFCard>
        <VFCardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <VFCardTitle>
            {isAuthor
              ? tr('Manage Online Exams', 'ऑनलाइन परीक्षा प्रबंधन')
              : tr('Available Exams', 'उपलब्ध परीक्षाएँ')}
          </VFCardTitle>
          <div className="w-full sm:w-72">
            <VFSearchBar
              value={search}
              onChange={(val) => setSearch(val)}
              onSearch={(val) => setSearch(val)}
              placeholder={tr('Search by title or class...', 'शीर्षक या कक्षा से खोजें...')}
            />
          </div>
        </VFCardHeader>
        <VFCardContent className="space-y-3">
          <VFTabs
            variant="top-bar"
            activeTabId={statusFilter}
            onTabChange={(id) => setStatusFilter(id as StatusFilter)}
            items={[
              {
                id: 'all',
                label: tr('All', 'सभी'),
                badge: exams.length,
                content: null,
              },
              ...(isAuthor
                ? [
                    {
                      id: 'draft',
                      label: tr('Draft', 'ड्राफ्ट'),
                      badge: stats.draft,
                      content: null,
                    },
                  ]
                : []),
              {
                id: 'published',
                label: tr('Published', 'प्रकाशित'),
                badge: stats.published,
                content: null,
              },
              {
                id: 'released',
                label: tr('Released', 'जारी'),
                badge: stats.released,
                content: null,
              },
            ]}
          />

          {examsQuery.isLoading ? (
            <VFLoadingTable rows={4} cols={5} />
          ) : filteredExams.length === 0 ? (
            <VFEmptyState
              title={tr('No exams found', 'कोई परीक्षा नहीं मिली')}
              description={
                isAuthor
                  ? tr(
                      'Create a new timed multiple-choice exam to get started.',
                      'शुरू करने के लिए एक नई समयबद्ध बहुविकल्पीय परीक्षा बनाएँ।',
                    )
                  : tr(
                      'No published online exams match your filter.',
                      'आपके फ़िल्टर से मेल खाने वाली कोई प्रकाशित परीक्षा नहीं है।',
                    )
              }
              primaryAction={
                isAuthor
                  ? {
                      label: tr('Create Exam', 'नई परीक्षा बनाएँ'),
                      onClick: () => setShowCreateForm(true),
                    }
                  : undefined
              }
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Exam Title', 'परीक्षा शीर्षक')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Class / Section', 'कक्षा / वर्ग')}</VFTableHeaderCell>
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
                        {exam.title}
                      </VFTableCell>
                      <VFTableCell>{exam.class_section}</VFTableCell>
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
                              <span className="text-xs font-medium text-emerald-700">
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
                                    lifecycleMutation.mutate({
                                      examId: exam.id,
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
                                    lifecycleMutation.mutate({
                                      examId: exam.id,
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
    </VFPageContainer>
  );
}

function CreateExamForm({
  tr,
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  tr: TranslateFn;
  isSubmitting: boolean;
  onSubmit: (payload: CreateExamPayload) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState('');
  const [classSection, setClassSection] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [questions, setQuestions] = useState<AuthorQuestion[]>([createEmptyQuestion()]);
  const [formError, setFormError] = useState<string | null>(null);

  const updateQuestion = (qIdx: number, updater: (q: AuthorQuestion) => AuthorQuestion) => {
    setQuestions((prev) => prev.map((q, idx) => (idx === qIdx ? updater(q) : q)));
  };

  const handleCreate = (e: React.FormEvent) => {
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
    onSubmit({
      title: trimmedTitle,
      class_section: trimmedClass,
      duration_minutes: parsedDuration,
      questions: cleanedQuestions,
    });
  };

  return (
    <VFCard accentColor="primary">
      <VFCardHeader>
        <VFCardTitle>{tr('Create Timed Multiple-Choice Exam', 'नई समयबद्ध MCQ परीक्षा बनाएँ')}</VFCardTitle>
      </VFCardHeader>
      <VFCardContent>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <VFInput
              label={tr('Exam Title', 'परीक्षा शीर्षक')}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr('e.g. Science Unit Test 1', 'जैसे: विज्ञान इकाई परीक्षा 1')}
            />
            <VFInput
              label={tr('Class / Section', 'कक्षा / वर्ग')}
              required
              value={classSection}
              onChange={(e) => setClassSection(e.target.value)}
              placeholder={tr('e.g. Class 10 - A', 'जैसे: कक्षा 10 - अ')}
            />
            <VFInput
              label={tr('Duration (Minutes)', 'अवधि (मिनट)')}
              required
              type="number"
              min={1}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
                {tr('Questions', 'प्रश्न')} ({questions.length})
              </h3>
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion()])}
              >
                {tr('Add Question', 'प्रश्न जोड़ें')}
              </VFButton>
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
                        setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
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
                        <input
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
                          className="flex h-9 w-full rounded-[4px] border border-border bg-background px-3 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:border-primary"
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

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <VFButton type="button" variant="outline" onClick={onCancel}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton type="submit" variant="primary" isLoading={isSubmitting}>
              {tr('Save Draft Exam', 'ड्राफ्ट परीक्षा सहेजें')}
            </VFButton>
          </div>
        </form>
      </VFCardContent>
    </VFCard>
  );
}

function AuthorReviewPanel({
  exam,
  lang,
  tr,
  onClose,
}: {
  exam: OnlineExam;
  lang: 'en' | 'hi';
  tr: TranslateFn;
  onClose: () => void;
}) {
  const questions = exam.questions ?? [];
  const attempts = exam.attempts ?? [];

  return (
    <VFCard accentColor="blue">
      <VFCardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <VFCardTitle>
            {exam.title} — {tr('Review Questions & Results', 'प्रश्न एवं परिणाम समीक्षा')}
          </VFCardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            {exam.class_section} · {exam.duration_minutes} {tr('min', 'मिनट')}
          </p>
        </div>
        <VFButton variant="outline" size="sm" onClick={onClose}>
          {tr('Close', 'बंद करें')}
        </VFButton>
      </VFCardHeader>
      <VFCardContent className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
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
      </VFCardContent>
    </VFCard>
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

  const editVersionRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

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
      await onRefetch();
      toast.success(tr('Exam submitted successfully.', 'परीक्षा सफलतापूर्वक जमा हो गई।'));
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

  const answeredCount = answers.filter((a) => a >= 0).length;
  const totalCount = attempt.questions.length;
  const isLowTime = remainingSeconds <= 60;

  return (
    <VFCard accentColor={isLowTime ? 'rose' : 'primary'}>
      <VFCardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <VFCardTitle>{exam.title}</VFCardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            {exam.class_section} · {answeredCount}/{totalCount}{' '}
            {tr('answered', 'उत्तर दिए गए')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            role="timer"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[4px] border text-xs font-bold tabular-nums ${
              isLowTime
                ? 'border-destructive/40 bg-destructive/10 text-destructive'
                : 'border-border bg-muted text-foreground'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {formatRemaining(remainingSeconds)}
          </div>

          <span role="status" className="text-xs text-muted-foreground px-1">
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
            onClick={() => {
              autoSubmittedRef.current = true;
              submitMutation.mutate(answersRef.current);
            }}
          >
            {tr('Submit Exam', 'परीक्षा जमा करें')}
          </VFButton>
        </div>
      </VFCardHeader>

      <VFCardContent className="space-y-4">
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
        <div className="space-y-3">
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
    </VFCard>
  );
}
