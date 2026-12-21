import { type FormEvent, useCallback, useMemo, useState } from 'react';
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
  VFSearchBar,
  VFStatCard,
  VFTextarea,
} from '@vidyafloww/ui';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  EyeOff,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';

export type DiscussionState = 'pending' | 'published' | 'hidden';
type ModerationFilter = 'all' | DiscussionState;
type TranslateFn = (en: string, hi: string) => string;

export interface DiscussionComment {
  id: string;
  title: string;
  body: string;
  role: string;
  state: DiscussionState;
  created_at: string;
}

export interface DiscussionThread {
  id: string;
  title: string;
  body: string;
  role: string;
  state: DiscussionState;
  created_at: string;
  comments: DiscussionComment[];
}

export interface DiscussionBoardPanelProps {
  compact?: boolean;
}

const DISCUSSIONS_URL = '/teaching/discussions/';
const BOARD_ROLES = new Set(['SCHOOL_ADMIN', 'STAFF', 'PARENT', 'STUDENT']);
const THREAD_CREATOR_ROLES = new Set(['SCHOOL_ADMIN', 'STAFF']);

function formatApiError(error: unknown, tr: TranslateFn, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return tr(
        'You do not have permission to perform this action on the discussion board.',
        'आपको चर्चा मंच पर यह कार्य करने की अनुमति नहीं है।',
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

function getStateBadgeVariant(
  state: DiscussionState,
): 'success' | 'warning' | 'danger' | 'default' {
  if (state === 'published') return 'success';
  if (state === 'pending') return 'warning';
  if (state === 'hidden') return 'danger';
  return 'default';
}

function getStateLabel(state: DiscussionState, tr: TranslateFn): string {
  if (state === 'published') return tr('Published', 'प्रकाशित');
  if (state === 'pending') return tr('Pending Review', 'समीक्षाधीन');
  if (state === 'hidden') return tr('Hidden', 'छिपाया गया');
  return state;
}

function getRoleBadgeVariant(
  role: string,
): 'primary' | 'info' | 'secondary' | 'default' {
  if (role === 'SCHOOL_ADMIN') return 'primary';
  if (role === 'STAFF') return 'info';
  if (role === 'PARENT') return 'secondary';
  return 'default';
}

function getRoleLabel(role: string, tr: TranslateFn): string {
  if (role === 'SCHOOL_ADMIN') return tr('Principal', 'प्रधानाचार्य');
  if (role === 'STAFF') return tr('Teacher', 'शिक्षक');
  if (role === 'PARENT') return tr('Parent', 'अभिभावक');
  if (role === 'STUDENT') return tr('Student', 'विद्यार्थी');
  return tr('Member', 'सदस्य');
}

export function DiscussionBoardPanel({ compact = false }: DiscussionBoardPanelProps) {
  const { lang } = useTranslation();
  const tr = useCallback<TranslateFn>((en, hi) => (lang === 'hi' ? hi : en), [lang]);

  const membership = useGlobalStore((s) => s.activeMembership);
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const role = membership?.user_type ?? currentUser?.user_type ?? '';

  const isAdmin = role === 'SCHOOL_ADMIN';
  const canCreateThread = THREAD_CREATOR_ROLES.has(role);
  const canReply = BOARD_ROLES.has(role);

  const [search, setSearch] = useState('');
  const [moderationFilter, setModerationFilter] = useState<ModerationFilter>('all');
  const [showComposer, setShowComposer] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);

  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});
  const [boardError, setBoardError] = useState<string | null>(null);

  const discussionsQuery = useQuery({
    queryKey: ['teaching-discussions', membership?.school_id, membership?.id, activeBranchId],
    enabled: Boolean(membership?.school_id),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get(DISCUSSIONS_URL, { signal });
      return extractApiList<DiscussionThread>(res);
    },
  });

  const threads = useMemo(() => discussionsQuery.data ?? [], [discussionsQuery.data]);

  const stats = useMemo(() => {
    const totalThreads = threads.length;
    const publishedThreads = threads.filter((t) => t.state === 'published').length;
    const pendingItems = threads.reduce(
      (acc, t) =>
        acc +
        (t.state === 'pending' ? 1 : 0) +
        (t.comments ?? []).filter((c) => c.state === 'pending').length,
      0,
    );
    const hiddenItems = threads.reduce(
      (acc, t) =>
        acc +
        (t.state === 'hidden' ? 1 : 0) +
        (t.comments ?? []).filter((c) => c.state === 'hidden').length,
      0,
    );
    const totalReplies = threads.reduce((acc, t) => acc + (t.comments?.length ?? 0), 0);
    return { totalThreads, publishedThreads, pendingItems, hiddenItems, totalReplies };
  }, [threads]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((thread) => {
      if (isAdmin && moderationFilter !== 'all') {
        const hasCommentWithState = (thread.comments ?? []).some(
          (c) => c.state === moderationFilter,
        );
        if (thread.state !== moderationFilter && !hasCommentWithState) {
          return false;
        }
      }
      if (!q) return true;
      const inTitle = thread.title.toLowerCase().includes(q);
      const inBody = thread.body.toLowerCase().includes(q);
      const inComments = (thread.comments ?? []).some((c) =>
        c.body.toLowerCase().includes(q),
      );
      return inTitle || inBody || inComments;
    });
  }, [threads, search, isAdmin, moderationFilter]);

  const createThreadMutation = useMutation({
    mutationFn: async (payload: { title: string; body: string }) => {
      const res = await apiClient.post(DISCUSSIONS_URL, payload);
      return res.data;
    },
    onSuccess: async () => {
      setComposerError(null);
      setBoardError(null);
      setNewTitle('');
      setNewBody('');
      setShowComposer(false);
      await discussionsQuery.refetch();
      toast.success(
        isAdmin
          ? tr('Discussion thread published.', 'चर्चा विषय प्रकाशित किया गया।')
          : tr(
              'Discussion submitted for Principal review.',
              'चर्चा प्रधानाचार्य की समीक्षा के लिए भेजी गई।',
            ),
      );
    },
    onError: (err) => {
      setComposerError(
        formatApiError(err, tr, tr('Failed to create discussion.', 'चर्चा बनाने में विफल।')),
      );
    },
  });

  const createReplyMutation = useMutation({
    mutationFn: async (payload: { thread: string; body: string }) => {
      const res = await apiClient.post(DISCUSSIONS_URL, payload);
      return { data: res.data, threadId: payload.thread };
    },
    onSuccess: async ({ threadId }) => {
      setBoardError(null);
      setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
      setReplyErrors((prev) => {
        const next = { ...prev };
        delete next[threadId];
        return next;
      });
      setExpandedThreads((prev) => ({ ...prev, [threadId]: true }));
      await discussionsQuery.refetch();
      toast.success(
        isAdmin
          ? tr('Reply published.', 'उत्तर प्रकाशित किया गया।')
          : tr('Reply submitted for moderation review.', 'उत्तर समीक्षा के लिए भेजा गया।'),
      );
    },
    onError: (err, vars) => {
      setReplyErrors((prev) => ({
        ...prev,
        [vars.thread]: formatApiError(
          err,
          tr,
          tr('Failed to post reply.', 'उत्तर भेजने में विफल।'),
        ),
      }));
    },
  });

  const moderateMutation = useMutation({
    mutationFn: async ({
      entryId,
      state,
    }: {
      entryId: string;
      state: 'published' | 'hidden';
    }) => {
      const res = await apiClient.patch(`${DISCUSSIONS_URL}${entryId}/`, { state });
      return { data: res.data, entryId, state };
    },
    onSuccess: async ({ state }) => {
      setBoardError(null);
      await discussionsQuery.refetch();
      toast.success(
        state === 'published'
          ? tr('Post published to school board.', 'पोस्ट स्कूल मंच पर प्रकाशित की गई।')
          : tr('Post hidden from school board.', 'पोस्ट स्कूल मंच से छिपाई गई।'),
      );
    },
    onError: (err) => {
      setBoardError(
        formatApiError(
          err,
          tr,
          tr('Could not update moderation status.', 'समीक्षा स्थिति अपडेट नहीं हो सकी।'),
        ),
      );
    },
  });

  const handleCreateThread = (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = newTitle.trim();
    const trimmedBody = newBody.trim();
    if (!trimmedTitle) {
      setComposerError(tr('Discussion title is required.', 'चर्चा का शीर्षक आवश्यक है।'));
      return;
    }
    if (trimmedTitle.length > 150) {
      setComposerError(
        tr('Title must be 150 characters or fewer.', 'शीर्षक 150 अक्षरों से अधिक नहीं हो सकता।'),
      );
      return;
    }
    if (!trimmedBody) {
      setComposerError(tr('Discussion message is required.', 'चर्चा का संदेश आवश्यक है।'));
      return;
    }
    setComposerError(null);
    createThreadMutation.mutate({ title: trimmedTitle, body: trimmedBody });
  };

  const handlePostReply = (e: FormEvent, threadId: string) => {
    e.preventDefault();
    const body = (replyDrafts[threadId] ?? '').trim();
    if (!body) {
      setReplyErrors((prev) => ({
        ...prev,
        [threadId]: tr('Please enter a reply message.', 'कृपया उत्तर संदेश लिखें।'),
      }));
      return;
    }
    setReplyErrors((prev) => {
      const next = { ...prev };
      delete next[threadId];
      return next;
    });
    createReplyMutation.mutate({ thread: threadId, body });
  };

  const toggleThread = (threadId: string) => {
    setExpandedThreads((prev) => ({ ...prev, [threadId]: !prev[threadId] }));
  };

  if (!membership?.school_id) {
    return (
      <VFCard className="rounded-[4px]">
        <VFCardContent className="p-5">
          <p className="text-sm text-muted-foreground">
            {tr(
              'Please select a school to access the discussion board.',
              'चर्चा मंच देखने के लिए कृपया एक विद्यालय चुनें।',
            )}
          </p>
        </VFCardContent>
      </VFCard>
    );
  }

  const isForbidden =
    discussionsQuery.isError &&
    discussionsQuery.error instanceof ApiError &&
    discussionsQuery.error.status === 403;

  return (
    <div className="space-y-4">
      {/* KPI Row (full mode) */}
      {!compact && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <VFStatCard
            title={tr('Discussion Threads', 'कुल चर्चा विषय')}
            value={stats.totalThreads}
            icon={<MessageSquare className="h-4 w-4" />}
            accentColor="blue"
            isLoading={discussionsQuery.isLoading}
          />
          <VFStatCard
            title={tr('Published Topics', 'प्रकाशित विषय')}
            value={stats.publishedThreads}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accentColor="emerald"
            isLoading={discussionsQuery.isLoading}
          />
          {isAdmin || canCreateThread ? (
            <VFStatCard
              title={tr('Pending Moderation', 'समीक्षाधीन पोस्ट')}
              value={stats.pendingItems}
              icon={<Clock className="h-4 w-4" />}
              accentColor="amber"
              isLoading={discussionsQuery.isLoading}
            />
          ) : (
            <VFStatCard
              title={tr('Total Replies', 'कुल उत्तर')}
              value={stats.totalReplies}
              icon={<MessageSquare className="h-4 w-4" />}
              accentColor="cyan"
              isLoading={discussionsQuery.isLoading}
            />
          )}
          <VFStatCard
            title={isAdmin ? tr('Hidden Posts', 'छिपाई गई पोस्ट') : tr('Total Replies', 'कुल उत्तर')}
            value={isAdmin ? stats.hiddenItems : stats.totalReplies}
            icon={isAdmin ? <EyeOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
            accentColor={isAdmin ? 'rose' : 'cyan'}
            isLoading={discussionsQuery.isLoading}
          />
        </div>
      )}

      {/* Privacy Guarantee Notice */}
      <div
        role="note"
        className="flex items-start gap-2.5 rounded-[4px] border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground"
      >
        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
        <p>
          {tr(
            'Privacy Protected Board: Posts display only institutional roles (Principal, Teacher, Parent, Student) — personal names and student identifiers are never exposed.',
            'गोपनीयता सुरक्षित मंच: पोस्ट में केवल संस्थागत भूमिका (प्रधानाचार्य, शिक्षक, अभिभावक, विद्यार्थी) दिखती है — व्यक्तिगत नाम या विद्यार्थी पहचान कभी साझा नहीं की जाती।',
          )}
        </p>
      </div>

      {/* Main Board Card */}
      <VFCard className="rounded-[4px]">
        <VFCardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <VFCardTitle>
              {tr('School Discussion Board', 'विद्यालय चर्चा मंच')}
            </VFCardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isAdmin
                ? tr(
                    'Publish announcements, review pending submissions, and moderate discussions.',
                    'चर्चाएँ प्रकाशित करें, समीक्षाधीन पोस्ट अनुमोदित करें और मंच का संचालन करें।',
                  )
                : canCreateThread
                  ? tr(
                      'Start academic discussions and reply to published school topics.',
                      'शैक्षणिक चर्चाएँ शुरू करें और प्रकाशित विषयों पर उत्तर दें।',
                    )
                  : tr(
                      'Read moderated school topics and participate by posting replies.',
                      'समीक्षित विद्यालय विषयों को पढ़ें और उत्तर देकर भाग लें।',
                    )}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <VFButton
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              isLoading={discussionsQuery.isFetching}
              onClick={() => {
                void discussionsQuery.refetch();
              }}
            >
              {tr('Refresh', 'रीफ्रेश')}
            </VFButton>
            {canCreateThread && (
              <VFButton
                variant={showComposer ? 'outline' : 'primary'}
                size="sm"
                leftIcon={showComposer ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setShowComposer((prev) => !prev);
                  setComposerError(null);
                }}
              >
                {showComposer
                  ? tr('Close Form', 'फ़ॉर्म बंद करें')
                  : tr('Start New Discussion', 'नई चर्चा शुरू करें')}
              </VFButton>
            )}
          </div>
        </VFCardHeader>

        <VFCardContent className="space-y-4">
          {/* New Discussion Form (SCHOOL_ADMIN & STAFF) */}
          {canCreateThread && showComposer && (
            <form
              onSubmit={handleCreateThread}
              className="rounded-[4px] border border-border bg-muted/30 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-foreground">
                  {tr('Start a New Discussion Thread', 'नया चर्चा विषय शुरू करें')}
                </h3>
                {!isAdmin && (
                  <VFBadge variant="warning">
                    {tr('Requires Principal Approval', 'प्रधानाचार्य अनुमोदन आवश्यक')}
                  </VFBadge>
                )}
              </div>

              {!isAdmin && (
                <p className="text-xs text-muted-foreground">
                  {tr(
                    'Threads created by teachers start in Pending Review until published by the School Admin.',
                    'शिक्षकों द्वारा बनाई गई चर्चाएँ स्कूल प्रशासक द्वारा प्रकाशित किए जाने तक समीक्षाधीन रहती हैं।',
                  )}
                </p>
              )}

              <VFInput
                label={tr('Discussion Title', 'चर्चा शीर्षक')}
                required
                maxLength={150}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={tr(
                  'e.g. Science Fair Project Guidelines & Timeline',
                  'जैसे: विज्ञान मेला परियोजना दिशानिर्देश एवं समय-सारिणी',
                )}
              />

              <VFTextarea
                label={tr('Message', 'संदेश')}
                required
                rows={4}
                maxLength={4000}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder={tr(
                  'Share details clearly without including personal student names or phone numbers...',
                  'विद्यार्थियों के व्यक्तिगत नाम या फ़ोन नंबर शामिल किए बिना स्पष्ट विवरण लिखें...',
                )}
              />

              {composerError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {composerError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2">
                <VFButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowComposer(false);
                    setComposerError(null);
                  }}
                >
                  {tr('Cancel', 'रद्द करें')}
                </VFButton>
                <VFButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                  isLoading={createThreadMutation.isPending}
                >
                  {isAdmin
                    ? tr('Publish Discussion', 'चर्चा प्रकाशित करें')
                    : tr('Submit for Review', 'समीक्षा के लिए भेजें')}
                </VFButton>
              </div>
            </form>
          )}

          {/* Search & Admin Moderation Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="w-full md:w-80">
              <VFSearchBar
                value={search}
                onChange={(val) => setSearch(val)}
                onSearch={(val) => setSearch(val)}
                placeholder={tr('Search discussions...', 'चर्चाएँ खोजें...')}
              />
            </div>

            {isAdmin && (
              <div
                role="group"
                aria-label={tr('Moderation status filter', 'समीक्षा स्थिति फ़िल्टर')}
                className="flex items-center gap-1 flex-wrap bg-muted/40 p-1 rounded-[4px] border border-border"
              >
                {(
                  [
                    { id: 'all', label: tr('All', 'सभी'), count: stats.totalThreads },
                    {
                      id: 'pending',
                      label: tr('Pending Review', 'समीक्षाधीन'),
                      count: stats.pendingItems,
                    },
                    {
                      id: 'published',
                      label: tr('Published', 'प्रकाशित'),
                      count: stats.publishedThreads,
                    },
                    { id: 'hidden', label: tr('Hidden', 'छिपाया गया'), count: stats.hiddenItems },
                  ] as { id: ModerationFilter; label: string; count: number }[]
                ).map((item) => {
                  const active = moderationFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setModerationFilter(item.id)}
                      aria-pressed={active}
                      className={`px-2.5 h-7 text-xs font-bold rounded-[3px] transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-card text-foreground border border-border shadow-xs'
                          : 'text-muted-foreground hover:text-foreground border border-transparent'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span className="text-[11px] font-mono px-1 rounded-[2px] bg-muted text-muted-foreground">
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {boardError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {boardError}
            </div>
          )}

          {/* Board Content States */}
          {discussionsQuery.isLoading ? (
            <VFLoadingTable rows={4} cols={3} />
          ) : isForbidden ? (
            <VFEmptyState
              title={tr('Discussion Board Access Restricted', 'चर्चा मंच तक पहुँच सीमित')}
              description={tr(
                'The moderated school discussion board is available to Principals, Teachers, Parents, and Students assigned to this campus.',
                'समीक्षित विद्यालय चर्चा मंच इस परिसर के प्रधानाचार्य, शिक्षक, अभिभावक और विद्यार्थियों के लिए उपलब्ध है।',
              )}
            />
          ) : discussionsQuery.isError ? (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/30 bg-destructive/10 px-4 py-3 flex items-center justify-between gap-3"
            >
              <span className="text-sm text-destructive">
                {formatApiError(
                  discussionsQuery.error,
                  tr,
                  tr('Could not load discussions.', 'चर्चाएँ लोड नहीं हो सकीं।'),
                )}
              </span>
              <VFButton
                variant="outline"
                size="sm"
                onClick={() => {
                  void discussionsQuery.refetch();
                }}
              >
                {tr('Retry', 'पुनः प्रयास करें')}
              </VFButton>
            </div>
          ) : filteredThreads.length === 0 ? (
            <VFEmptyState
              title={tr('No discussions found', 'कोई चर्चा नहीं मिली')}
              description={
                search.trim() || (isAdmin && moderationFilter !== 'all')
                  ? tr(
                      'No discussion threads match your current search or filter.',
                      'आपकी खोज या फ़िल्टर से कोई चर्चा विषय मेल नहीं खाता।',
                    )
                  : canCreateThread
                    ? tr(
                        'Start the first school discussion thread to engage teachers, parents, and students.',
                        'शिक्षकों, अभिभावकों और विद्यार्थियों को जोड़ने के लिए पहली चर्चा शुरू करें।',
                      )
                    : tr(
                        'No published discussions are available yet. Check back soon.',
                        'अभी कोई प्रकाशित चर्चा उपलब्ध नहीं है। कृपया बाद में पुनः देखें।',
                      )
              }
              primaryAction={
                canCreateThread && !search.trim() && moderationFilter === 'all'
                  ? {
                      label: tr('Start New Discussion', 'नई चर्चा शुरू करें'),
                      onClick: () => setShowComposer(true),
                    }
                  : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredThreads.map((thread) => {
                const isExpanded = Boolean(expandedThreads[thread.id]);
                const comments = thread.comments ?? [];
                const pendingReplyCount = comments.filter((c) => c.state === 'pending').length;
                const isModeratingThread =
                  moderateMutation.isPending &&
                  moderateMutation.variables?.entryId === thread.id;
                const isReplyingThis =
                  createReplyMutation.isPending &&
                  createReplyMutation.variables?.thread === thread.id;

                return (
                  <article
                    key={thread.id}
                    className="rounded-[4px] border border-border bg-card overflow-hidden"
                  >
                    {/* Thread Header & Body */}
                    <div className="p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <VFBadge variant={getRoleBadgeVariant(thread.role)}>
                              {getRoleLabel(thread.role, tr)}
                            </VFBadge>
                            <VFBadge variant={getStateBadgeVariant(thread.state)}>
                              {getStateLabel(thread.state, tr)}
                            </VFBadge>
                            {isAdmin && pendingReplyCount > 0 && (
                              <VFBadge variant="warning">
                                {pendingReplyCount}{' '}
                                {tr('pending reply(s)', 'समीक्षाधीन उत्तर')}
                              </VFBadge>
                            )}
                            <span className="text-xs text-muted-foreground">
                              {formatDateTime(thread.created_at, lang)}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-foreground break-words">
                            {thread.title || tr('Untitled Discussion', 'बिना शीर्षक चर्चा')}
                          </h3>
                        </div>

                        {/* Admin Moderation Actions on Thread */}
                        {isAdmin && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {thread.state !== 'published' && (
                              <VFButton
                                type="button"
                                size="sm"
                                variant="success"
                                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                isLoading={isModeratingThread}
                                onClick={() =>
                                  moderateMutation.mutate({
                                    entryId: thread.id,
                                    state: 'published',
                                  })
                                }
                              >
                                {tr('Publish', 'प्रकाशित करें')}
                              </VFButton>
                            )}
                            {thread.state !== 'hidden' && (
                              <VFButton
                                type="button"
                                size="sm"
                                variant="outline"
                                leftIcon={<EyeOff className="h-3.5 w-3.5" />}
                                isLoading={isModeratingThread}
                                onClick={() =>
                                  moderateMutation.mutate({
                                    entryId: thread.id,
                                    state: 'hidden',
                                  })
                                }
                              >
                                {tr('Hide', 'छिपाएँ')}
                              </VFButton>
                            )}
                          </div>
                        )}
                      </div>

                      <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
                        {thread.body}
                      </p>

                      {/* Expand / Collapse Footer */}
                      <div className="flex items-center justify-between pt-2 border-t border-border/60">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleThread(thread.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 rounded-[3px] px-1 py-0.5"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>
                            {comments.length}{' '}
                            {comments.length === 1
                              ? tr('Reply', 'उत्तर')
                              : tr('Replies', 'उत्तर')}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>

                        {!isExpanded && canReply && thread.state === 'published' && (
                          <VFButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setExpandedThreads((prev) => ({ ...prev, [thread.id]: true }))
                            }
                          >
                            {tr('Write a Reply', 'उत्तर लिखें')}
                          </VFButton>
                        )}
                      </div>
                    </div>

                    {/* Expanded Replies & Inline Reply Form */}
                    {isExpanded && (
                      <div className="border-t border-border bg-muted/25 px-4 py-3.5 space-y-3">
                        {comments.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            {tr(
                              'No replies yet. Start the conversation below.',
                              'अभी कोई उत्तर नहीं है। नीचे बातचीत शुरू करें।',
                            )}
                          </p>
                        ) : (
                          <ul className="space-y-2.5">
                            {comments.map((comment) => {
                              const isModeratingComment =
                                moderateMutation.isPending &&
                                moderateMutation.variables?.entryId === comment.id;

                              return (
                                <li
                                  key={comment.id}
                                  className="rounded-[4px] border border-border bg-card p-3 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <VFBadge variant={getRoleBadgeVariant(comment.role)}>
                                        {getRoleLabel(comment.role, tr)}
                                      </VFBadge>
                                      <VFBadge variant={getStateBadgeVariant(comment.state)}>
                                        {getStateLabel(comment.state, tr)}
                                      </VFBadge>
                                      <span className="text-[11px] text-muted-foreground">
                                        {formatDateTime(comment.created_at, lang)}
                                      </span>
                                    </div>

                                    {isAdmin && (
                                      <div className="flex items-center gap-1.5">
                                        {comment.state !== 'published' && (
                                          <VFButton
                                            type="button"
                                            size="sm"
                                            variant="success"
                                            isLoading={isModeratingComment}
                                            onClick={() =>
                                              moderateMutation.mutate({
                                                entryId: comment.id,
                                                state: 'published',
                                              })
                                            }
                                          >
                                            {tr('Publish', 'प्रकाशित करें')}
                                          </VFButton>
                                        )}
                                        {comment.state !== 'hidden' && (
                                          <VFButton
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            isLoading={isModeratingComment}
                                            onClick={() =>
                                              moderateMutation.mutate({
                                                entryId: comment.id,
                                                state: 'hidden',
                                              })
                                            }
                                          >
                                            {tr('Hide', 'छिपाएँ')}
                                          </VFButton>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                  <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words">
                                    {comment.body}
                                  </p>
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        {/* Inline Reply Form on Published Threads */}
                        {canReply && thread.state === 'published' ? (
                          <form
                            onSubmit={(e) => handlePostReply(e, thread.id)}
                            className="space-y-2 pt-2 border-t border-border/60"
                          >
                            <VFTextarea
                              label={tr('Post a Reply', 'उत्तर लिखें')}
                              rows={2}
                              maxLength={4000}
                              value={replyDrafts[thread.id] ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [thread.id]: e.target.value,
                                }))
                              }
                              placeholder={tr(
                                'Add a respectful reply (only your role will be shown)...',
                                'सम्मानजनक उत्तर लिखें (केवल आपकी भूमिका दिखाई देगी)...',
                              )}
                              error={replyErrors[thread.id]}
                            />
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              {!isAdmin ? (
                                <span className="text-[11px] text-muted-foreground">
                                  {tr(
                                    'Replies appear to everyone after Principal review.',
                                    'उत्तर प्रधानाचार्य की समीक्षा के बाद सभी को दिखाई देंगे।',
                                  )}
                                </span>
                              ) : (
                                <span />
                              )}
                              <VFButton
                                type="submit"
                                size="sm"
                                variant="primary"
                                leftIcon={<Send className="h-3.5 w-3.5" />}
                                isLoading={isReplyingThis}
                              >
                                {tr('Post Reply', 'उत्तर भेजें')}
                              </VFButton>
                            </div>
                          </form>
                        ) : thread.state === 'pending' ? (
                          <p className="text-xs text-muted-foreground pt-1 border-t border-border/60">
                            {tr(
                              'Replies will open once this thread is published by the School Admin.',
                              'स्कूल प्रशासक द्वारा यह विषय प्रकाशित करने के बाद उत्तर खोले जाएँगे।',
                            )}
                          </p>
                        ) : null}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </VFCardContent>
      </VFCard>
    </div>
  );
}
