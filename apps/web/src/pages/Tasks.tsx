import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  AlertTriangle,
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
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
}

const TASKS_URL = '/api/v1/operations/tasks/';
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
    year: 'numeric',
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
  const queryClient = useQueryClient();
  const queryKey = ['operations-tasks', scope];
  const todayIso = getTodayIso();

  // Trello-style inline quick-add per status column (title only)
  const [addingInCol, setAddingInCol] = useState<TaskStatus | null>(null);
  const [quickTitle, setQuickTitle] = useState('');

  // Full task editor Drawer (opened by clicking any card)
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDueDate, setEditDueDate] = useState(todayIso);
  const [editStatus, setEditStatus] = useState<TaskStatus>('todo');
  const [editError, setEditError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetCol, setDropTargetCol] = useState<'overdue' | TaskStatus | null>(null);

  const tasksQuery = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get<{ results: TaskItem[] }>(TASKS_URL, { signal });
      return res.data.results ?? [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (payload: { title: string; status: TaskStatus }) => {
      const res = await apiClient.post<TaskItem>(TASKS_URL, {
        title: payload.title,
        description: '',
        due_date: getTodayIso(),
        status: payload.status,
        done: payload.status === 'done',
      });
      return res.data;
    },
    onSuccess: () => {
      setQuickTitle('');
      setAddingInCol(null);
      toast.success(tr('Task created', 'कार्य बन गया'));
    },
    onError: () => {
      toast.error(tr('Failed to create task', 'कार्य बनाने में विफल'));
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
      toast.success(tr('Task updated', 'कार्य अपडेट हुआ'));
    },
    onError: () => {
      toast.error(tr('Failed to update task', 'कार्य अपडेट करने में विफल'));
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${TASKS_URL}${id}/`);
    },
    onSuccess: () => {
      setDeleteTarget(null);
      setEditingTask(null);
      toast.success(tr('Task deleted', 'कार्य हटाया गया'));
    },
    onError: () => {
      toast.error(tr('Failed to delete task', 'कार्य हटाने में विफल'));
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const openTaskDrawer = (task: TaskItem) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditDescription(task.description ?? '');
    setEditDueDate(task.due_date || getTodayIso());
    setEditStatus(getTaskStatus(task));
    setEditError(null);
  };

  const handleQuickAddSubmit = (status: TaskStatus) => {
    const cleaned = quickTitle.trim();
    if (!cleaned || createMutation.isPending) return;
    createMutation.mutate({ title: cleaned, status });
  };

  const handleSaveDrawer = (e: React.FormEvent) => {
    e.preventDefault();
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
    updateMutation.mutate(
      {
        id: editingTask.id,
        title: cleaned,
        description: editDescription.trim(),
        due_date: editDueDate,
        status: editStatus,
      },
      { onSuccess: () => setEditingTask(null) }
    );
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
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Minimal Toolbar — creation lives inside each column (Trello-style) */}
      <VFPageToolbar>
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-[4px] bg-orange-50 border border-orange-200 flex items-center justify-center shrink-0">
            <ClipboardList className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-black text-slate-900 leading-tight truncate">
              {tr('My tasks', 'मेरे कार्य')}
            </h1>
            <p className="text-xs text-muted-foreground truncate mt-0.5">
              {tr(
                'Add a card directly in any column. Click a card to edit date, status & notes.',
                'किसी भी कॉलम में सीधे कार्ड जोड़ें। तिथि, स्थिति व नोट्स के लिए कार्ड पर क्लिक करें।'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <VFSearchBar
            size="sm"
            className="w-56"
            value={search}
            onSearch={setSearch}
            placeholder={tr('Search tasks…', 'कार्य खोजें…')}
            showShortcut={false}
          />
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            disabled={tasksQuery.isFetching}
            onClick={() => void tasksQuery.refetch()}
          >
            {tr('Refresh', 'रीफ़्रेश')}
          </VFButton>
        </div>
      </VFPageToolbar>

      {/* 4-Column Trello-Style Kanban Board */}
      {tasksQuery.isError ? (
        <div
          role="alert"
          className="rounded-[4px] border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {tr('Unable to load tasks. Please try refreshing.', 'कार्य लोड करने में असमर्थ। कृपया पुनः प्रयास करें।')}
        </div>
      ) : tasksQuery.isPending ? (
        <VFCard className="p-4 flex-1 min-h-0">
          <VFLoadingTable rows={5} cols={4} />
        </VFCard>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 overflow-hidden">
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

                {/* Scrollable Cards Stack */}
                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2.5 space-y-2.5">
                  {col.items.length === 0 && !isAddingHere ? (
                    <VFEmptyState
                      compact
                      className="min-h-[130px]"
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
                      const isUpdating =
                        updateMutation.isPending && updateMutation.variables?.id === task.id;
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
                            'group/card rounded-[4px] border bg-white p-3.5 shadow-xs space-y-2.5 cursor-pointer hover:border-slate-400 transition-colors',
                            isOverdue ? 'border-rose-300' : 'border-border',
                            draggingId === task.id && 'opacity-50'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={cn(
                                'text-sm font-bold leading-snug break-words flex-1 min-w-0',
                                status === 'done'
                                  ? 'line-through text-muted-foreground'
                                  : 'text-slate-900'
                              )}
                            >
                              {task.title}
                            </p>
                            <Pencil className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover/card:opacity-100 shrink-0 mt-0.5 transition-opacity" />
                          </div>

                          {task.description && (
                            <p className="text-xs text-slate-600 line-clamp-2 flex items-start gap-1.5 leading-relaxed">
                              <AlignLeft className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span>{task.description}</span>
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-600">
                              <Calendar className="h-3 w-3 shrink-0" />
                              {formatDueDate(task.due_date, lang)}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {isOverdue && status === 'in_progress' && (
                                <VFBadge variant="primary" className="h-5 px-1.5 rounded-[4px] text-[11px]">
                                  {tr('In Progress', 'प्रगति पर')}
                                </VFBadge>
                              )}
                              {isOverdue ? (
                                <VFBadge variant="danger" className="h-5 px-1.5 rounded-[4px] text-[11px]">
                                  <AlertTriangle className="h-3 w-3 mr-1" />
                                  {tr('Overdue', 'विलंबित')}
                                </VFBadge>
                              ) : isDueToday ? (
                                <VFBadge variant="warning" className="h-5 px-1.5 rounded-[4px] text-[11px]">
                                  {tr('Today', 'आज')}
                                </VFBadge>
                              ) : null}
                            </div>
                          </div>

                          <div
                            className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-200"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {status === 'todo' && (
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  disabled={isUpdating}
                                  className="h-7 px-2 text-[11px] rounded-[4px] font-bold"
                                  rightIcon={<ArrowRight className="h-3 w-3" />}
                                  onClick={() =>
                                    updateMutation.mutate({ id: task.id, status: 'in_progress' })
                                  }
                                >
                                  {tr('Start', 'शुरू')}
                                </VFButton>
                              )}
                              {status === 'in_progress' && (
                                <>
                                  <VFButton
                                    size="sm"
                                    variant="outline"
                                    disabled={isUpdating}
                                    className="h-7 px-2 text-[11px] rounded-[4px]"
                                    leftIcon={<ArrowLeft className="h-3 w-3" />}
                                    onClick={() =>
                                      updateMutation.mutate({ id: task.id, status: 'todo' })
                                    }
                                  >
                                    {tr('To Do', 'वापस')}
                                  </VFButton>
                                  <VFButton
                                    size="sm"
                                    variant="secondary"
                                    disabled={isUpdating}
                                    className="h-7 px-2 text-[11px] rounded-[4px] font-bold"
                                    leftIcon={<CheckCircle2 className="h-3 w-3" />}
                                    onClick={() =>
                                      updateMutation.mutate({ id: task.id, status: 'done' })
                                    }
                                  >
                                    {tr('Done', 'पूर्ण')}
                                  </VFButton>
                                </>
                              )}
                              {status === 'done' && (
                                <VFButton
                                  size="sm"
                                  variant="outline"
                                  disabled={isUpdating}
                                  className="h-7 px-2 text-[11px] rounded-[4px] font-bold"
                                  leftIcon={<RotateCcw className="h-3 w-3" />}
                                  onClick={() =>
                                    updateMutation.mutate({ id: task.id, status: 'todo' })
                                  }
                                >
                                  {tr('Reopen', 'पुनः खोलें')}
                                </VFButton>
                              )}
                            </div>

                            <VFButton
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 rounded-[4px] hover:bg-rose-50 shrink-0"
                              aria-label={tr('Delete task', 'कार्य हटाएं')}
                              onClick={() => setDeleteTarget(task)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </VFButton>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Trello-style inline composer right inside this column */}
                  {col.dropStatus !== null && isAddingHere && (
                    <div className="rounded-[4px] border border-primary/50 bg-white p-2.5 shadow-sm space-y-2">
                      <input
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
                        className="w-full h-9 px-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-border rounded-[4px] focus:outline-none focus:border-primary"
                      />
                      <div className="flex items-center gap-1.5">
                        <VFButton
                          size="sm"
                          className="h-7 px-3 rounded-[4px] font-bold"
                          disabled={!quickTitle.trim()}
                          isLoading={createMutation.isPending}
                          onClick={() => handleQuickAddSubmit(col.dropStatus!)}
                        >
                          {tr('Add', 'जोड़ें')}
                        </VFButton>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingInCol(null);
                            setQuickTitle('');
                          }}
                          className="h-7 w-7 rounded-[4px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          aria-label={tr('Cancel', 'रद्द करें')}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Column Footer: + Add task (status columns only) */}
                {col.dropStatus !== null && !isAddingHere && (
                  <div className="p-2 border-t border-border/80 bg-slate-100/90 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingInCol(col.dropStatus);
                        setQuickTitle('');
                      }}
                      className="w-full h-8 px-2.5 rounded-[4px] flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-white border border-transparent hover:border-border transition-colors cursor-pointer"
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <span>{tr('Add task', 'कार्य जोड़ें')}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Full Task Editor Drawer (opened by clicking any card) */}
      <VFDrawer
        isOpen={Boolean(editingTask)}
        onClose={() => {
          if (!updateMutation.isPending) setEditingTask(null);
        }}
        title={tr('Edit Task Details', 'कार्य विवरण संपादित करें')}
        description={
          editingTask
            ? tr('Update title, due date, status, or notes.', 'शीर्षक, तिथि, स्थिति या नोट्स अपडेट करें।')
            : undefined
        }
        className="max-w-lg"
        bodyClassName="p-5 space-y-4"
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px] border-rose-200 text-rose-700 hover:bg-rose-50"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              disabled={updateMutation.isPending || deleteMutation.isPending}
              onClick={() => editingTask && setDeleteTarget(editingTask)}
            >
              {tr('Delete', 'हटाएं')}
            </VFButton>
            <div className="flex items-center gap-2">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setEditingTask(null)}
              >
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="rounded-[4px] font-bold"
                isLoading={updateMutation.isPending}
                onClick={handleSaveDrawer}
              >
                {tr('Save Changes', 'परिवर्तन सेव करें')}
              </VFButton>
            </div>
          </div>
        }
      >
        <form onSubmit={handleSaveDrawer} className="space-y-4">
          <VFInput
            label={tr('Task Title', 'कार्य शीर्षक')}
            value={editTitle}
            maxLength={180}
            required
            disabled={updateMutation.isPending}
            onChange={(e) => {
              setEditTitle(e.target.value);
              if (editError) setEditError(null);
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            <VFSelect
              label={tr('Status', 'स्थिति')}
              value={editStatus}
              disabled={updateMutation.isPending}
              onChange={(e) => setEditStatus(String(e.target.value) as TaskStatus)}
              options={[
                { label: tr('To Do', 'करने हेतु'), value: 'todo' },
                { label: tr('In Progress', 'प्रगति पर'), value: 'in_progress' },
                { label: tr('Completed', 'पूर्ण'), value: 'done' },
              ]}
            />
          </div>

          <VFTextarea
            label={tr('Notes / Details', 'नोट्स / विवरण')}
            rows={5}
            maxLength={2000}
            placeholder={tr('Add checklist notes, class references, or details…', 'अतिरिक्त विवरण या नोट्स लिखें…')}
            value={editDescription}
            disabled={updateMutation.isPending}
            onChange={(e) => setEditDescription(e.target.value)}
          />

          {editError && (
            <p role="alert" className="text-xs text-destructive font-medium">
              {editError}
            </p>
          )}
        </form>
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
    </VFPageContainer>
  );
}
