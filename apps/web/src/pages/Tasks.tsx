import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  AlignLeft,
  Bold,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Clock,
  Copy,
  Heading2,
  Italic,
  List,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

type TaskStatus = 'todo' | 'in_progress' | 'done';

interface TaskItem {
  id: string;
  title: string;
  description?: string;
  due_date: string;
  status?: TaskStatus;
  done: boolean;
  labels_json?: string[];
  checklist_json?: ChecklistItem[];
  comments_json?: TaskComment[];
}

interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

interface TaskComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  kind?: 'comment' | 'activity';
}

interface TaskCardMeta {
  labels: string[];
  checklist: ChecklistItem[];
  comments: TaskComment[];
}

const TASKS_URL = '/api/v1/operations/tasks/';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const LABEL_OPTIONS: Array<{ id: string; label: string; hi: string; barCls: string; chipCls: string }> = [
  { id: 'urgent', label: 'Urgent', hi: 'अत्यावश्यक', barCls: 'bg-rose-500', chipCls: 'bg-rose-50 text-rose-700 border-rose-200' },
  { id: 'class', label: 'Class', hi: 'कक्षा', barCls: 'bg-sky-500', chipCls: 'bg-sky-50 text-sky-700 border-sky-200' },
  { id: 'exam', label: 'Exam', hi: 'परीक्षा', barCls: 'bg-amber-500', chipCls: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'admin', label: 'Admin', hi: 'प्रशासन', barCls: 'bg-indigo-500', chipCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { id: 'followup', label: 'Follow-up', hi: 'फ़ॉलो-अप', barCls: 'bg-emerald-500', chipCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTaskStatus(task: TaskItem): TaskStatus {
  if (task.status === 'todo' || task.status === 'in_progress' || task.status === 'done') {
    return task.status;
  }
  return task.done ? 'done' : 'todo';
}

function formatDueDate(isoDate: string, lang: 'en' | 'hi'): string {
  if (!ISO_DATE_RE.test(isoDate)) return isoDate;
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function formatTimeAgo(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function emptyMeta(): TaskCardMeta {
  return { labels: [], checklist: [], comments: [] };
}

function renderSimpleFormatting(text: string): React.ReactNode {
  const lines = (text || '').split('\n');
  return (
    <div className="space-y-1 text-xs text-slate-700 leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        if (trimmed.startsWith('## ')) {
          return (
            <p key={i} className="text-sm font-bold text-slate-900 pt-1">
              {trimmed.slice(3)}
            </p>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <p key={i} className="pl-3 flex items-start gap-1.5">
              <span className="text-slate-400">•</span>
              <span>{renderInlineBoldItalic(trimmed.slice(2))}</span>
            </p>
          );
        }
        return <p key={i}>{renderInlineBoldItalic(trimmed)}</p>;
      })}
    </div>
  );
}

function renderInlineBoldItalic(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-bold text-slate-900">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx} className="italic">{part.slice(1, -1)}</em>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function Tasks() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.school_id, membership?.id, branch].join('/');

  if (!membership?.school_id) return null;
  return <TasksKanban key={scope} scope={scope} />;
}

function TasksKanban({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const currentUser = useGlobalStore((s) => s.currentUser);
  const authorName = currentUser?.full_name || 'You';
  const queryClient = useQueryClient();
  const queryKey = ['operations-tasks', scope];
  const todayIso = getTodayIso();

  // Per-card metadata (labels, checklists, comments/activity) persisted in DB via PersonalTask JSON columns
  const [metaMap, setMetaMap] = useState<Record<string, TaskCardMeta>>({});

  const updateMeta = (taskId: string, updater: (prev: TaskCardMeta) => TaskCardMeta) => {
    setMetaMap((prev) => {
      const current = prev[taskId] || emptyMeta();
      const updated = updater(current);
      // Persist to backend asynchronously
      apiClient
        .patch(`${TASKS_URL}${taskId}/`, {
          labels_json: updated.labels,
          checklist_json: updated.checklist,
          comments_json: updated.comments,
        })
        .catch(() => {
          showToast({ type: 'error', title: tr('Could not sync card details', 'कार्ड विवरण सिंक नहीं हो सका') });
        });
      return { ...prev, [taskId]: updated };
    });
  };

  // Trello-style inline quick-add per status column (title only)
  const [addingInCol, setAddingInCol] = useState<TaskStatus | null>(null);
  const [quickTitle, setQuickTitle] = useState('');

  // Trello-style full card detail drawer
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [editDueDate, setEditDueDate] = useState(todayIso);
  const [editStatus, setEditStatus] = useState<TaskStatus>('todo');
  const [editError, setEditError] = useState<string | null>(null);
  const [newCheckItem, setNewCheckItem] = useState('');
  const [newComment, setNewComment] = useState('');
  const descRef = useRef<HTMLTextAreaElement>(null);

  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [commentDeleteTarget, setCommentDeleteTarget] = useState<{ taskId: string; commentId: string } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetCol, setDropTargetCol] = useState<'overdue' | TaskStatus | null>(null);

  const tasksQuery = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ results: TaskItem[] }>(TASKS_URL, { signal });
      const rows = res.data.results ?? [];
      setMetaMap((prev) => {
        const next: Record<string, TaskCardMeta> = { ...prev };
        for (const row of rows) {
          next[row.id] = {
            labels: Array.isArray(row.labels_json) ? row.labels_json : [],
            checklist: Array.isArray(row.checklist_json) ? row.checklist_json : [],
            comments: Array.isArray(row.comments_json) ? row.comments_json : [],
          };
        }
        return next;
      });
      return rows;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: {
      title: string;
      status: TaskStatus;
      description?: string;
      due_date?: string;
    }) => {
      const res = await apiClient.post<TaskItem>(TASKS_URL, {
        title: payload.title,
        description: payload.description ?? '',
        due_date: payload.due_date ?? getTodayIso(),
        status: payload.status,
        done: payload.status === 'done',
      });
      return res.data;
    },
    onSuccess: (created) => {
      setQuickTitle('');
      setAddingInCol(null);
      if (created?.id) {
        updateMeta(created.id, (m) => ({
          ...m,
          comments: [
            {
              id: `act-${Date.now()}`,
              author: authorName,
              text: tr('created this card.', 'ने यह कार्ड बनाया।'),
              createdAt: new Date().toISOString(),
              kind: 'activity',
            },
            ...m.comments,
          ],
        }));
      }
      showToast({ type: 'success', title: tr('Task created', 'कार्य बन गया') });
    },
    onError: () => {
      showToast({ type: 'error', title: tr('Failed to create task', 'कार्य बनाने में विफल') });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      title?: string;
      description?: string;
      due_date?: string;
      status: TaskStatus;
    }) => {
      const { id, ...body } = payload;
      await apiClient.patch(`${TASKS_URL}${id}/`, {
        ...body,
        done: body.status === 'done',
      });
    },
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Task updated', 'कार्य अपडेट हुआ') });
    },
    onError: () => {
      showToast({ type: 'error', title: tr('Failed to update task', 'कार्य अपडेट करने में विफल') });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${TASKS_URL}${id}/`);
    },
    onSuccess: (_res, id) => {
      setMetaMap((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setDeleteTarget(null);
      setEditingTask(null);
      showToast({ type: 'success', title: tr('Task deleted', 'कार्य हटाया गया') });
    },
    onError: () => {
      showToast({ type: 'error', title: tr('Failed to delete task', 'कार्य हटाने में विफल') });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const openTaskDrawer = (task: TaskItem) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditDescription(task.description ?? '');
    setIsEditingDesc(!(task.description || '').trim());
    setEditDueDate(task.due_date || getTodayIso());
    setEditStatus(getTaskStatus(task));
    setEditError(null);
    setNewCheckItem('');
    setNewComment('');
  };

  const handleQuickAddSubmit = (status: TaskStatus) => {
    const cleaned = quickTitle.trim();
    if (!cleaned || createMutation.isPending) return;
    createMutation.mutate({ title: cleaned, status });
  };

  const handleSaveDrawer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editingTask) return;
    const cleaned = editTitle.trim();
    if (!cleaned) {
      setEditError(tr('Task title is required.', 'कार्य शीर्षक आवश्यक है।'));
      return;
    }
    if (!ISO_DATE_RE.test(editDueDate)) {
      setEditError(tr('Select a valid due date.', 'मान्य नियत तिथि चुनें।'));
      return;
    }
    const prevStatus = getTaskStatus(editingTask);
    updateMutation.mutate(
      {
        id: editingTask.id,
        title: cleaned,
        description: editDescription.trim(),
        due_date: editDueDate,
        status: editStatus,
      },
      {
        onSuccess: () => {
          if (prevStatus !== editStatus) {
            const labelMap: Record<TaskStatus, string> = {
              todo: tr('To Do', 'करने हेतु'),
              in_progress: tr('In Progress', 'प्रगति पर'),
              done: tr('Completed', 'पूर्ण'),
            };
            updateMeta(editingTask.id, (m) => ({
              ...m,
              comments: [
                {
                  id: `act-${Date.now()}`,
                  author: authorName,
                  text: tr(`moved this card to ${labelMap[editStatus]}.`, `ने इस कार्ड को ${labelMap[editStatus]} में ले जाया।`),
                  createdAt: new Date().toISOString(),
                  kind: 'activity',
                },
                ...m.comments,
              ],
            }));
          }
          setEditingTask(null);
        },
      },
    );
  };

  const insertDescFormatting = (snippet: string) => {
    const el = descRef.current;
    if (!el) {
      setEditDescription((prev) => `${prev}${snippet.replace('{text}', 'text')}`);
      return;
    }
    const start = el.selectionStart ?? editDescription.length;
    const end = el.selectionEnd ?? editDescription.length;
    const selected = editDescription.slice(start, end);
    const inserted = snippet.includes('{text}') ? snippet.replace('{text}', selected || 'text') : snippet;
    const next = `${editDescription.slice(0, start)}${inserted}${editDescription.slice(end)}`;
    setEditDescription(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + inserted.length, start + inserted.length);
    }, 0);
  };

  const handleToggleLabel = (taskId: string, labelId: string) => {
    updateMeta(taskId, (m) => ({
      ...m,
      labels: m.labels.includes(labelId)
        ? m.labels.filter((l) => l !== labelId)
        : [...m.labels, labelId],
    }));
  };

  const handleAddChecklistItem = () => {
    if (!editingTask || !newCheckItem.trim()) return;
    const text = newCheckItem.trim();
    updateMeta(editingTask.id, (m) => ({
      ...m,
      checklist: [...m.checklist, { id: `chk-${Date.now()}`, text, done: false }],
    }));
    setNewCheckItem('');
  };

  const handleAddComment = () => {
    if (!editingTask || !newComment.trim()) return;
    const text = newComment.trim();
    updateMeta(editingTask.id, (m) => ({
      ...m,
      comments: [
        {
          id: `cmt-${Date.now()}`,
          author: authorName,
          text,
          createdAt: new Date().toISOString(),
          kind: 'comment',
        },
        ...m.comments,
      ],
    }));
    setNewComment('');
  };

  const tasks = tasksQuery.data ?? [];

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (task) =>
        task.title.toLowerCase().includes(q) ||
        (task.description || '').toLowerCase().includes(q) ||
        task.due_date.includes(q)
    );
  }, [tasks, search]);

  const columns = useMemo(
    () => [
      {
        id: 'overdue' as const,
        dropStatus: null as TaskStatus | null,
        title: tr('Overdue', 'विलंबित'),
        icon: <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />,
        headerCls: 'bg-rose-50 border-rose-200 text-rose-800',
        badgeCls: 'bg-rose-100 text-rose-700 border-rose-200',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) !== 'done' && t.due_date < todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      },
      {
        id: 'todo' as const,
        dropStatus: 'todo' as TaskStatus,
        title: tr('To Do', 'करने हेतु'),
        icon: <ClipboardList className="h-4 w-4 text-slate-700 shrink-0" />,
        headerCls: 'bg-slate-100 border-slate-200 text-slate-800',
        badgeCls: 'bg-white text-slate-700 border-slate-300',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) === 'todo' && t.due_date >= todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      },
      {
        id: 'in_progress' as const,
        dropStatus: 'in_progress' as TaskStatus,
        title: tr('In Progress', 'प्रगति पर'),
        icon: <Clock className="h-4 w-4 text-orange-600 shrink-0" />,
        headerCls: 'bg-orange-50 border-orange-200 text-orange-800',
        badgeCls: 'bg-orange-100 text-orange-700 border-orange-200',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) === 'in_progress' && t.due_date >= todayIso)
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      },
      {
        id: 'done' as const,
        dropStatus: 'done' as TaskStatus,
        title: tr('Completed', 'पूर्ण'),
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />,
        headerCls: 'bg-emerald-50 border-emerald-200 text-emerald-800',
        badgeCls: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        items: filteredTasks
          .filter((t) => getTaskStatus(t) === 'done')
          .sort((a, b) => b.due_date.localeCompare(a.due_date)),
      },
    ],
    [filteredTasks, todayIso, lang]
  );

  const handleDropOnColumn = (targetStatus: TaskStatus | null) => {
    setDropTargetCol(null);
    if (!draggingId || !targetStatus) {
      setDraggingId(null);
      return;
    }
    const task = tasks.find((t) => t.id === draggingId);
    setDraggingId(null);
    if (!task) return;
    if (getTaskStatus(task) !== targetStatus) {
      updateMutation.mutate({ id: task.id, status: targetStatus });
      const labelMap: Record<TaskStatus, string> = {
        todo: tr('To Do', 'करने हेतु'),
        in_progress: tr('In Progress', 'प्रगति पर'),
        done: tr('Completed', 'पूर्ण'),
      };
      updateMeta(task.id, (m) => ({
        ...m,
        comments: [
          {
            id: `act-${Date.now()}`,
            author: authorName,
            text: tr(`moved this card to ${labelMap[targetStatus]}.`, `ने इस कार्ड को ${labelMap[targetStatus]} में ले जाया।`),
            createdAt: new Date().toISOString(),
            kind: 'activity',
          },
          ...m.comments,
        ],
      }));
    }
  };

  const activeMeta = editingTask ? metaMap[editingTask.id] || emptyMeta() : emptyMeta();
  const activeChecklistDone = activeMeta.checklist.filter((c) => c.done).length;
  const activeChecklistPct =
    activeMeta.checklist.length > 0
      ? Math.round((activeChecklistDone / activeMeta.checklist.length) * 100)
      : 0;

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Compact Toolbar — creation lives inside each column (Trello-style) */}
      <VFPageToolbar>
        <VFSearchBar
          size="sm"
          className="w-full sm:w-72"
          value={search}
          onSearch={setSearch}
          placeholder={tr('Search tasks…', 'कार्य खोजें…')}
          showShortcut={false}
        />

        <VFButton
          variant="outline"
          size="sm"
          className="h-8 rounded-[4px] shrink-0"
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          disabled={tasksQuery.isFetching}
          onClick={() => void tasksQuery.refetch()}
        >
          {tr('Refresh', 'रीफ़्रेश')}
        </VFButton>
      </VFPageToolbar>

      {/* 4-Column Clean Trello-Style Kanban Board */}
      {tasksQuery.isError ? (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {tr('Unable to load tasks. Please try refreshing.', 'कार्य लोड करने में असमर्थ। कृपया पुनः प्रयास करें।')}
        </div>
      ) : tasksQuery.isPending ? (
        <VFCard className="flex-1 min-h-0">
          <VFLoadingTable rows={5} cols={4} />
        </VFCard>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 overflow-y-auto xl:overflow-hidden">
          {columns.map((col) => {
            const isDropActive = dropTargetCol === col.id && col.dropStatus !== null;
            const isAddingHere = col.dropStatus !== null && addingInCol === col.dropStatus;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  if (!col.dropStatus) return;
                  e.preventDefault();
                  setDropTargetCol(col.id);
                }}
                onDragLeave={() => {
                  if (dropTargetCol === col.id) setDropTargetCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnColumn(col.dropStatus);
                }}
                className={cn(
                  'flex flex-col min-h-0 h-full rounded-[4px] border bg-slate-100/80 transition-colors overflow-hidden',
                  isDropActive ? 'border-primary ring-2 ring-primary/15' : 'border-border'
                )}
              >
                {/* Column Header */}
                <div
                  className={cn(
                    'flex items-center justify-between px-3.5 py-2.5 border-b shrink-0',
                    col.headerCls
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {col.icon}
                    <span className="text-xs font-extrabold uppercase tracking-wide truncate">
                      {col.title}
                    </span>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 text-[11px] font-mono font-bold rounded-[4px] border',
                      col.badgeCls
                    )}
                  >
                    {col.items.length}
                  </span>
                </div>

                {/* Scrollable Cards Stack — Clean Trello Cards (zero action button clutter!) */}
                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2.5 space-y-2">
                  {col.items.length === 0 && !isAddingHere ? (
                    <VFEmptyState
                      compact
                      className="min-h-[120px]"
                      icon={col.icon}
                      title={
                        col.id === 'overdue'
                          ? tr('No overdue tasks', 'कोई विलंबित कार्य नहीं')
                          : col.id === 'todo'
                          ? tr('No tasks in To Do', 'करने हेतु कोई कार्य नहीं')
                          : col.id === 'in_progress'
                          ? tr('Nothing in progress', 'कोई कार्य प्रगति पर नहीं')
                          : tr('Nothing completed yet', 'अभी कुछ पूर्ण नहीं')
                      }
                      description={
                        col.id === 'overdue'
                          ? tr('All due dates are on track.', 'सभी नियत तिथियाँ समय पर हैं।')
                          : col.id === 'done'
                          ? tr('Completed tasks appear here.', 'पूर्ण कार्य यहाँ दिखेंगे।')
                          : tr('Use + Add task below to create one.', 'नीचे + कार्य जोड़ें से नया कार्य बनाएं।')
                      }
                    />
                  ) : (
                    col.items.map((task) => {
                      const status = getTaskStatus(task);
                      const isOverdue = status !== 'done' && task.due_date < todayIso;
                      const isDueToday = status !== 'done' && task.due_date === todayIso;
                      const meta = metaMap[task.id] || emptyMeta();
                      const checkDone = meta.checklist.filter((c) => c.done).length;
                      const commentCount = meta.comments.filter((c) => c.kind !== 'activity').length;

                      return (
                        <div
                          key={task.id}
                          draggable
                          onClick={() => openTaskDrawer(task)}
                          onDragStart={() => setDraggingId(task.id)}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDropTargetCol(null);
                          }}
                          className={cn(
                            'group/card rounded-[4px] border bg-white p-3 shadow-xs space-y-2 cursor-pointer hover:border-primary/60 transition-colors',
                            isOverdue ? 'border-rose-300' : 'border-border',
                            draggingId === task.id && 'opacity-50'
                          )}
                        >
                          {/* Subtle Label Color Bars */}
                          {meta.labels.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap">
                              {meta.labels.map((lid) => {
                                const def = LABEL_OPTIONS.find((l) => l.id === lid);
                                if (!def) return null;
                                return (
                                  <span
                                    key={lid}
                                    title={lang === 'hi' ? def.hi : def.label}
                                    className={cn('h-1.5 w-9 rounded-[2px]', def.barCls)}
                                  />
                                );
                              })}
                            </div>
                          )}

                          {/* Card Title + Hover Edit Icon */}
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={cn(
                                'text-sm font-semibold leading-snug break-words flex-1 min-w-0',
                                status === 'done'
                                  ? 'line-through text-muted-foreground'
                                  : 'text-slate-900'
                              )}
                            >
                              {task.title}
                            </p>
                            <Pencil className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover/card:opacity-100 shrink-0 mt-0.5 transition-opacity" />
                          </div>

                          {/* Compact Trello-Style Metadata Badges Row */}
                          <div className="flex items-center gap-2 flex-wrap text-[11px]">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] font-mono font-semibold border',
                                status === 'done'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : isOverdue
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : isDueToday
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-slate-50 text-slate-600 border-border',
                              )}
                            >
                              <Calendar className="h-3 w-3 shrink-0" />
                              {formatDueDate(task.due_date, lang)}
                            </span>

                            {Boolean(task.description?.trim()) && (
                              <span
                                className="inline-flex items-center text-slate-500"
                                title={tr('Has description', 'विवरण उपलब्ध')}
                              >
                                <AlignLeft className="h-3.5 w-3.5" />
                              </span>
                            )}

                            {meta.checklist.length > 0 && (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 font-mono font-semibold',
                                  checkDone === meta.checklist.length
                                    ? 'text-emerald-700'
                                    : 'text-slate-600',
                                )}
                                title={tr('Checklist progress', 'चेकलिस्ट प्रगति')}
                              >
                                <CheckSquare className="h-3.5 w-3.5" />
                                {checkDone}/{meta.checklist.length}
                              </span>
                            )}

                            {commentCount > 0 && (
                              <span
                                className="inline-flex items-center gap-1 font-mono text-slate-600"
                                title={tr('Comments', 'टिप्पणियाँ')}
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                {commentCount}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Trello-style inline composer right inside this column */}
                  {col.dropStatus !== null && isAddingHere && (
                    <div className="rounded-[4px] border border-primary/50 bg-white p-2.5 shadow-sm space-y-2">
                      <VFInput
                        autoFocus
                        type="text"
                        maxLength={180}
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleQuickAddSubmit(col.dropStatus!);
                          } else if (e.key === 'Escape') {
                            setAddingInCol(null);
                            setQuickTitle('');
                          }
                        }}
                        placeholder={tr('Enter task title…', 'कार्य शीर्षक लिखें…')}
                        className="h-8 text-xs font-medium bg-slate-50"
                      />
                      <div className="flex items-center gap-1.5">
                        <VFButton
                          size="sm"
                          className="h-8 px-3 rounded-[4px] font-bold"
                          disabled={!quickTitle.trim()}
                          isLoading={createMutation.isPending}
                          onClick={() => handleQuickAddSubmit(col.dropStatus!)}
                        >
                          {tr('Add', 'जोड़ें')}
                        </VFButton>
                        <VFButton
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setAddingInCol(null);
                            setQuickTitle('');
                          }}
                          className="h-8 w-8 text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          aria-label={tr('Cancel', 'रद्द करें')}
                        >
                          <X className="h-4 w-4" />
                        </VFButton>
                      </div>
                    </div>
                  )}
                </div>

                {/* Column Footer: + Add task (status columns only) */}
                {col.dropStatus !== null && !isAddingHere && (
                  <div className="p-2 border-t border-border/80 bg-slate-100/90 shrink-0">
                    <VFButton
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setAddingInCol(col.dropStatus);
                        setQuickTitle('');
                      }}
                      className="w-full h-8 px-2.5 justify-start font-bold text-slate-700 hover:text-slate-900 hover:bg-white border border-transparent hover:border-border"
                      leftIcon={<Plus className="h-4 w-4 shrink-0" />}
                    >
                      {tr('Add task', 'कार्य जोड़ें')}
                    </VFButton>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Trello-Style Rich Card Detail Drawer ── */}
      <VFDrawer
        isOpen={Boolean(editingTask)}
        onClose={() => {
          if (!updateMutation.isPending) setEditingTask(null);
        }}
        title={tr('Card Details', 'कार्य कार्ड विवरण')}
        description={
          editingTask
            ? tr(
                'Format notes, manage checklist, add comments, move list, or delete.',
                'विवरण फ़ॉर्मेट करें, चेकलिस्ट जोड़ें, टिप्पणी करें, सूची बदलें या हटाएं।',
              )
            : undefined
        }
        className="max-w-3xl"
        bodyClassName="p-4 sm:p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setEditingTask(null)}
            >
              {tr('Close', 'बंद करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="rounded-[4px] font-bold"
              isLoading={updateMutation.isPending}
              onClick={() => handleSaveDrawer()}
            >
              {tr('Save Changes', 'परिवर्तन सेव करें')}
            </VFButton>
          </div>
        }
      >
        {editingTask && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT MAIN COLUMN: Title, Labels, Description, Checklist, Comments */}
            <div className="lg:col-span-8 space-y-5 min-w-0">
              <div className="space-y-2">
                <VFInput
                  label={tr('Title', 'शीर्षक')}
                  value={editTitle}
                  maxLength={180}
                  required
                  disabled={updateMutation.isPending}
                  onChange={(e) => {
                    setEditTitle(e.target.value);
                    if (editError) setEditError(null);
                  }}
                />
                {activeMeta.labels.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeMeta.labels.map((lid) => {
                      const def = LABEL_OPTIONS.find((l) => l.id === lid);
                      if (!def) return null;
                      return (
                        <VFBadge
                          key={lid}
                          variant="outline"
                          className={cn('text-[10px] min-h-[22px] px-2 rounded-[3px] border', def.chipCls)}
                        >
                          {lang === 'hi' ? def.hi : def.label}
                        </VFBadge>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Description with Formatting Toolbar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <AlignLeft className="h-3.5 w-3.5" />
                    {tr('Description', 'विवरण')}
                  </h4>
                  <VFButton
                    type="button"
                    size="sm"
                    variant="link"
                    onClick={() => setIsEditingDesc((v) => !v)}
                    className="h-auto text-xs font-bold"
                  >
                    {isEditingDesc ? tr('Preview', 'प्रीव्यू') : tr('Edit', 'एडिट')}
                  </VFButton>
                </div>

                {isEditingDesc ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1 bg-slate-100 border border-border rounded-[4px] p-1 w-fit">
                      <VFButton
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => insertDescFormatting('\n## Heading\n')}
                        className="h-8 w-8 rounded-[4px] hover:bg-white text-xs font-bold"
                        title={tr('Heading', 'शीर्षक')}
                      >
                        <Heading2 className="h-3.5 w-3.5" />
                      </VFButton>
                      <VFButton
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => insertDescFormatting('**{text}**')}
                        className="h-8 w-8 rounded-[4px] hover:bg-white text-xs font-bold"
                        title={tr('Bold', 'बोल्ड')}
                      >
                        <Bold className="h-3.5 w-3.5" />
                      </VFButton>
                      <VFButton
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => insertDescFormatting('*{text}*')}
                        className="h-8 w-8 rounded-[4px] hover:bg-white text-xs font-bold"
                        title={tr('Italic', 'इटैलिक')}
                      >
                        <Italic className="h-3.5 w-3.5" />
                      </VFButton>
                      <VFButton
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => insertDescFormatting('\n- Item\n')}
                        className="h-8 w-8 rounded-[4px] hover:bg-white text-xs font-bold"
                        title={tr('Bullet list', 'सूची')}
                      >
                        <List className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                    <VFTextarea
                      ref={descRef}
                      rows={4}
                      maxLength={2000}
                      placeholder={tr('Add detailed notes (supports **bold**, *italic*, ## heading, - list)…', 'विस्तृत विवरण लिखें…')}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                    />
                  </div>
                ) : (
                  <div
                    onClick={() => setIsEditingDesc(true)}
                    className="rounded-[4px] border border-border bg-slate-50 p-3 min-h-[72px] cursor-pointer hover:border-slate-300 transition-colors"
                  >
                    {editDescription.trim() ? (
                      renderSimpleFormatting(editDescription)
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {tr('Click to add a formatted description…', 'विवरण जोड़ने के लिए क्लिक करें…')}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Checklist Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <CheckSquare className="h-3.5 w-3.5" />
                    {tr('Checklist', 'चेकलिस्ट')}
                  </h4>
                  {activeMeta.checklist.length > 0 && (
                    <span className="font-mono text-[11px] font-bold text-slate-600">
                      {activeChecklistDone}/{activeMeta.checklist.length} ({activeChecklistPct}%)
                    </span>
                  )}
                </div>

                {activeMeta.checklist.length > 0 && (
                  <div className="w-full h-1.5 rounded-[2px] bg-slate-200 overflow-hidden">
                    <div
                      className={cn(
                        'h-full transition-all',
                        activeChecklistPct === 100 ? 'bg-emerald-600' : 'bg-primary',
                      )}
                      style={{ width: `${activeChecklistPct}%` }}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  {activeMeta.checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-[4px] border border-border bg-white hover:bg-slate-50"
                    >
                      <div
                        className={cn(
                          'min-w-0 flex-1',
                          item.done && '[&_label]:line-through [&_label]:text-muted-foreground',
                        )}
                      >
                        <VFCheckbox
                          checked={item.done}
                          onChange={() =>
                            updateMeta(editingTask.id, (m) => ({
                              ...m,
                              checklist: m.checklist.map((c) =>
                                c.id === item.id ? { ...c, done: !c.done } : c,
                              ),
                            }))
                          }
                          label={item.text}
                          className="accent-emerald-600"
                        />
                      </div>
                      <VFButton
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          updateMeta(editingTask.id, (m) => ({
                            ...m,
                            checklist: m.checklist.filter((c) => c.id !== item.id),
                          }))
                        }
                        className="h-8 w-8 text-slate-700 hover:text-rose-700 shrink-0"
                        aria-label={tr('Remove item', 'आइटम हटाएं')}
                      >
                        <X className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <VFInput
                    className="h-8 text-xs"
                    placeholder={tr('Add checklist item…', 'नया चेकलिस्ट आइटम जोड़ें…')}
                    value={newCheckItem}
                    onChange={(e) => setNewCheckItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklistItem();
                      }
                    }}
                  />
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 px-3 rounded-[4px] shrink-0"
                    disabled={!newCheckItem.trim()}
                    onClick={handleAddChecklistItem}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </VFButton>
                </div>
              </div>

              {/* Comments & Activity Feed */}
              <div className="space-y-2.5 pt-2 border-t border-border/70">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5" />
                  {tr('Comments & Activity', 'टिप्पणियाँ और गतिविधि')}
                </h4>

                <div className="flex items-start gap-2">
                  <div className="h-8 w-8 rounded-[4px] bg-orange-100 text-orange-900 border border-orange-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                    {authorName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <VFTextarea
                      rows={2}
                      placeholder={tr('Write a comment or update…', 'टिप्पणी या अपडेट लिखें…')}
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          handleAddComment();
                        }
                      }}
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground">
                        {tr('Ctrl+Enter to send', 'भेजने के लिए Ctrl+Enter')}
                      </span>
                      <VFButton
                        size="sm"
                        className="h-8 px-3 text-xs rounded-[4px]"
                        leftIcon={<Send className="h-3 w-3" />}
                        disabled={!newComment.trim()}
                        onClick={handleAddComment}
                      >
                        {tr('Post', 'पोस्ट')}
                      </VFButton>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 max-h-52 overflow-y-auto no-scrollbar pr-0.5">
                  {activeMeta.comments.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-2">
                      {tr('No comments or activity yet.', 'अभी कोई टिप्पणी नहीं है।')}
                    </p>
                  ) : (
                    activeMeta.comments.map((entry) => (
                      <div key={entry.id} className="flex items-start gap-2">
                        <div
                          className={cn(
                            'h-7 w-7 rounded-[4px] text-[10px] font-bold flex items-center justify-center shrink-0',
                            entry.kind === 'activity'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-orange-100 text-orange-800',
                          )}
                        >
                          {entry.author.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          {entry.kind === 'activity' ? (
                            <p className="text-xs text-muted-foreground pt-1">
                              <strong className="text-foreground">{entry.author}</strong> {entry.text}
                              <span className="ml-1.5 text-[10px] font-mono">
                                {formatTimeAgo(entry.createdAt)}
                              </span>
                            </p>
                          ) : (
                            <div className="rounded-[4px] border border-border bg-slate-50 px-3 py-2 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-foreground">
                                  {entry.author}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-mono text-muted-foreground">
                                    {formatTimeAgo(entry.createdAt)}
                                  </span>
                                  <VFButton
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    onClick={() =>
                                      setCommentDeleteTarget({
                                        taskId: editingTask.id,
                                        commentId: entry.id,
                                      })
                                    }
                                    className="h-8 w-8 text-slate-700 hover:text-rose-700"
                                    title={tr('Delete comment', 'हटाएं')}
                                    aria-label={tr('Delete comment', 'हटाएं')}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </VFButton>
                                </div>
                              </div>
                              <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                                {entry.text}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {editError && (
                <p role="alert" className="text-xs text-destructive font-medium">
                  {editError}
                </p>
              )}
            </div>

            {/* RIGHT ACTION RAIL (Classic Trello Sidebar) */}
            <div className="lg:col-span-4 space-y-4 lg:border-l lg:border-border/80 lg:pl-4">
              {/* Move Status */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Move to List', 'स्थिति बदलें')}
                </span>
                <div className="grid grid-cols-1 gap-1">
                  {([
                    { id: 'todo', label: tr('To Do', 'करने हेतु') },
                    { id: 'in_progress', label: tr('In Progress', 'प्रगति पर') },
                    { id: 'done', label: tr('Completed', 'पूर्ण') },
                  ] as const).map((opt) => (
                    <VFButton
                      key={opt.id}
                      type="button"
                      size="sm"
                      variant={editStatus === opt.id ? 'primary' : 'outline'}
                      onClick={() => setEditStatus(opt.id)}
                      className="h-8 px-3 rounded-[4px] justify-between font-bold"
                    >
                      <span>{opt.label}</span>
                      {editStatus === opt.id && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </VFButton>
                  ))}
                </div>
              </div>

              {/* Due Date */}
              <VFDatePicker
                label={tr('Due Date', 'नियत तिथि')}
                value={editDueDate}
                required
                disabled={updateMutation.isPending}
                onChange={(e) => {
                  setEditDueDate(e.target.value);
                  if (editError) setEditError(null);
                }}
              />

              {/* Labels Picker */}
              <div className="space-y-1.5">
                <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <Tag className="h-3 w-3" />
                  {tr('Labels', 'लेबल')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {LABEL_OPTIONS.map((lbl) => {
                    const selected = activeMeta.labels.includes(lbl.id);
                    return (
                      <VFButton
                        key={lbl.id}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleLabel(editingTask.id, lbl.id)}
                        className={cn(
                          'h-8 px-2.5 rounded-[4px] text-[11px] font-bold',
                          selected
                            ? lbl.chipCls
                            : 'bg-slate-200 text-slate-900 border-slate-400 hover:bg-slate-300',
                        )}
                      >
                        {lang === 'hi' ? lbl.hi : lbl.label}
                      </VFButton>
                    );
                  })}
                </div>
              </div>

              {/* Secondary Card Actions (Duplicate & Delete live here ONLY) */}
              <div className="space-y-1.5 pt-3 border-t border-border/80">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Actions', 'कार्य')}
                </span>
                <VFButton
                  variant="outline"
                  size="sm"
                  className="w-full justify-start h-8 rounded-[4px]"
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                  disabled={createMutation.isPending}
                  onClick={() => {
                    createMutation.mutate({
                      title: `${editTitle.trim() || editingTask.title} (Copy)`,
                      description: editDescription,
                      due_date: editDueDate,
                      status: editStatus,
                    });
                    setEditingTask(null);
                  }}
                >
                  {tr('Duplicate Card', 'कार्ड की कॉपी बनाएं')}
                </VFButton>
                <VFButton
                  variant="danger"
                  size="sm"
                  className="w-full justify-start h-8 rounded-[4px]"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  disabled={updateMutation.isPending || deleteMutation.isPending}
                  onClick={() => setDeleteTarget(editingTask)}
                >
                  {tr('Delete Card', 'कार्ड हटाएं')}
                </VFButton>
              </div>
            </div>
          </div>
        )}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        variant="danger"
        isLoading={deleteMutation.isPending}
        title={tr('Delete Task', 'कार्य हटाएं')}
        description={
          deleteTarget
            ? tr(
                `Are you sure you want to delete "${deleteTarget.title}"?`,
                `क्या आप वाकई "${deleteTarget.title}" को हटाना चाहते हैं?`
              )
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
      />

      <VFConfirmDialog
        isOpen={Boolean(commentDeleteTarget)}
        onClose={() => setCommentDeleteTarget(null)}
        onConfirm={() => {
          if (!commentDeleteTarget) return;
          updateMeta(commentDeleteTarget.taskId, (m) => ({
            ...m,
            comments: m.comments.filter((c) => c.id !== commentDeleteTarget.commentId),
          }));
          setCommentDeleteTarget(null);
        }}
        variant="danger"
        title={tr('Delete Comment', 'टिप्पणी हटाएं')}
        description={tr(
          'Are you sure you want to delete this comment?',
          'क्या आप वाकई इस टिप्पणी को हटाना चाहते हैं?',
        )}
        confirmLabel={tr('Delete', 'हटाएं')}
        cancelLabel={tr('Cancel', 'रद्द करें')}
      />
    </VFPageContainer>
  );
}
